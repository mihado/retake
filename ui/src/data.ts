// The one place that touches TanStack DB (1.0 release candidate). UI code imports only from this file,
// so an API change in the RC touches this file and nothing else.
import { useMemo, useSyncExternalStore } from 'react'
import { QueryClient } from '@tanstack/react-query'
import { createCollection } from '@tanstack/db'
import { queryCollectionOptions } from '@tanstack/query-db-collection'
import { useLiveQuery, eq, or } from '@tanstack/react-db'
import { apiPostJson, getList, getMap, getNotes, getScript, getPeaks, notesPath, peaksPath, scriptPath } from './api'
import { author, browserId, BASE } from './config'
import type { Note, Reply, ScriptResponse } from './types'
import * as drafts from './drafts'
import type { Shape } from './drawing'

export { useLiveQuery, eq, or }

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

export const scriptQueryKey = (vid: string, lang: 'vie' | 'eng', board?: string) => ['script', vid, lang, board || ''] as const
export const peaksQueryKey = (vid: string, lang: 'vie' | 'eng', board?: string) => ['peaks', vid, lang, board || ''] as const
export const mapQueryKey = ['map'] as const

// ---------------------------------------------------------------- outbox: every write is kept until the server has it
export type OutboxEntry = {
  uid: string
  scope: string
  path: string
  body: Record<string, unknown>
  label: string
  createdAt: number
  attempts: number
  error?: string
}

const OUTBOX_KEY = 'retake-outbox-v1'
const outboxListeners = new Set<() => void>()
let outboxVersion = 0
let outboxCache: Record<string, OutboxEntry> | null = null

function readOutbox(): Record<string, OutboxEntry> {
  if (outboxCache) return outboxCache
  try { outboxCache = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '{}') || {} } catch { outboxCache = {} }
  return outboxCache!
}
function writeOutbox(o: Record<string, OutboxEntry>) {
  outboxCache = o
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(o)) } catch { /* storage full/off: still tries in memory */ }
  outboxVersion++
  for (const cb of [...outboxListeners]) cb()
}
export function subscribeOutbox(cb: () => void) {
  outboxListeners.add(cb)
  return () => { outboxListeners.delete(cb) }
}
export function outboxVersionNow() { return outboxVersion }

const activeSends = new Map<string, Promise<unknown>>()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function enqueue(entry: Omit<OutboxEntry, 'createdAt' | 'attempts'>): OutboxEntry {
  const o = readOutbox()
  const had = o[entry.uid]
  const full: OutboxEntry = had ? { ...had, ...entry, error: had.error } : { ...entry, createdAt: Date.now(), attempts: 0 }
  o[entry.uid] = full
  writeOutbox({ ...o })
  return full
}

function patchEntry(uid: string, patch: Partial<OutboxEntry>) {
  const o = readOutbox()
  const e = o[uid]
  if (!e) return
  o[uid] = { ...e, ...patch }
  writeOutbox({ ...o })
}

/** Send one outbox entry, trying again until the server has it. The entry stays in localStorage meanwhile. */
function sendEntry(uid: string): Promise<unknown> {
  const going = activeSends.get(uid)
  if (going) return going
  const run = (async () => {
    let entry = readOutbox()[uid]
    if (!entry) return null
    for (;;) {
      const cur = readOutbox()[uid]
      if (!cur) return null
      entry = cur
      try {
        const res = await apiPostJson<unknown>(entry.path, entry.body)
        const o = readOutbox()
        delete o[uid]
        writeOutbox({ ...o })
        return res
      } catch (e) {
        const err = e as Error & { status?: number }
        const attempts = (entry.attempts || 0) + 1
        const msg = String(err?.message || 'not saved')
        patchEntry(uid, { attempts, error: msg })
        // 4xx answers (except too fast 429) will not get better by themselves, but keep the words and keep trying slower
        const wait = Math.min(8000, (err.status && err.status < 500 && err.status !== 429 ? 6000 : 1200) + attempts * 400)
        await sleep(wait)
        if (!readOutbox()[uid]) return null
      }
    }
  })().finally(() => { activeSends.delete(uid) })
  activeSends.set(uid, run)
  return run
}

function resumeOutbox(scope: string, after: () => void) {
  const o = readOutbox()
  for (const [uid, e] of Object.entries(o)) {
    if (e.scope !== scope) continue
    if (activeSends.has(uid)) continue
    sendEntry(uid).then(after).catch(() => {})
  }
}

// ---------------------------------------------------------------- name
const nameWaiters: (() => void)[] = []
let nameResolvers: ((n: string) => void)[] = []
export function subscribeNamePrompt(cb: () => void) {
  nameWaiters.push(cb)
  return () => { const i = nameWaiters.indexOf(cb); if (i >= 0) nameWaiters.splice(i, 1) }
}
export function promptName(): Promise<string> {
  const a = author()
  if (a) return Promise.resolve(a)
  return new Promise((res) => {
    nameResolvers.push(res)
    for (const cb of [...nameWaiters]) cb()
  })
}
export function resolveName(name: string): string {
  const n = name.trim().slice(0, 60)
  if (!n) return ''
  try { localStorage.setItem('retake-author', n) } catch { /* ignore */ }
  const rs = nameResolvers
  nameResolvers = []
  for (const r of rs) r(n)
  return n
}
export function currentAuthor() { return author() }

export function newStep(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
}

// ---------------------------------------------------------------- collections (one store per scene/language/board)
export type WordRow = {
  id: string
  own: string
  verdict: string
  take: number
  sig: string
  vsig: string
  undo: boolean
  redo: boolean
  __op?:
    | { type: 'word'; step: string; line: string; own: string; base?: string }
    | { type: 'verdict'; step: string; line: string; verdict: string | null }
    | { type: 'take'; step: string; line: string; take: number }
}
export type LockRow = {
  id: string
  lock: string
  __op?: { type: 'lock'; id: string; choice: string }
}
export type AnswerRow = {
  id: string
  choices: string[]
  choice: string
  text: string
  title: string
  note?: number
  reply?: number
  __op?: { type: 'answer' | 'choose'; id: string; choice: string }
}

function noteKey(n: Note) { return `${n.id}` }

function makeNotesCollection(store: SceneStore, vid: string, lang: 'vie' | 'eng', board?: string) {
  return createCollection(
    queryCollectionOptions<Note, (ctx: { signal: AbortSignal }) => Promise<Note[]>>({
      id: `notes:${vid}:${lang}:${board || ''}`,
      queryKey: ['notes', vid, lang, board || ''] as const,
      queryClient,
      queryFn: async () => (await getNotes(vid, lang, board)).notes,
      getKey: noteKey,
      staleTime: 0,
      refetchInterval: 4000,
      onInsert: async ({ transaction, collection }) => {
        for (const m of transaction.mutations) {
          const note = m.modified as Note & { __body?: Record<string, unknown>; __outboxUid?: string }
          const body = note.__body || noteBodyFromRecord(note)
          const uid = String(note.__outboxUid || m.key)
          enqueue({ uid, scope: store.vid, path: `/api/notes/${vid}`, body, label: `note: ${String(body.text || '').slice(0, 28)}` })
          await sendEntry(uid)
        }
        await collection.utils.refetch()
      },
      onUpdate: async ({ transaction, collection }) => {
        for (const m of transaction.mutations) {
          const orig = m.original as Note
          const mod = m.modified as Note & { __op?: NoteOp }
          const op = mod.__op
          if (!op) continue
          let path = ''
          let body: Record<string, unknown> = {}
          let label = ''
          if (op.type === 'reply') {
            path = `/api/notes/${vid}/${orig.id}`
            body = { action: 'reply', text: op.text, author: author() }
            label = `reply: ${op.text.slice(0, 28)}`
          } else if (op.type === 'choose') {
            path = `/api/choose/${vid}`
            body = { note: op.noteId, reply: op.reply, choice: op.choice, author: author() }
            label = `answer: ${op.choice}`
          } else if (op.type === 'status') {
            path = `/api/notes/${vid}/${orig.id}`
            body = { action: 'status', status: op.status, author: author(), ...(op.comment ? { comment: op.comment } : {}) }
            label = `note ${orig.id}: ${op.status}`
          } else if (op.type === 'edit') {
            path = `/api/notes/${vid}/${orig.id}`
            body = { action: 'edit', text: op.text, drawing: op.drawing || [], author: author(), browser: browserId(), ...(op.image ? { image: op.image } : {}) }
            label = `edit note ${orig.id}: ${op.text.slice(0, 24)}`
          }
          const uid = `note-op:${op.type}:${orig.id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`
          enqueue({ uid, scope: store.vid, path, body, label })
          await sendEntry(uid)
        }
        await collection.utils.refetch()
      },
      onDelete: async ({ transaction, collection }) => {
        for (const m of transaction.mutations) {
          const orig = m.original as Note
          if (orig.id < 0) continue
          const uid = `note-del:${orig.id}:${Date.now()}`
          enqueue({ uid, scope: store.vid, path: `/api/notes/${vid}/${orig.id}`, body: { action: 'delete', author: author(), browser: browserId() }, label: `delete note ${orig.id}` })
          await sendEntry(uid)
        }
        await collection.utils.refetch()
      },
    }),
  )
}

type NoteOp =
  | { type: 'reply'; text: string }
  | { type: 'choose'; noteId: number; reply: number; choice: string }
  | { type: 'status'; status: string; comment?: string }
  | { type: 'edit'; text: string; drawing?: Shape[]; image?: string | null }

function noteBodyFromRecord(n: Note): Record<string, unknown> {
  return {
    version: n.version ?? 1, t: n.t ?? 0, text: n.text ?? '', author: n.author || author(), browser: browserId(),
    ...(n.lang ? { lang: n.lang } : {}), ...(n.line_id != null ? { line_id: n.line_id } : {}),
    ...(n.shot != null ? { shot: n.shot, pic: n.pic, of: n.of, into: n.into } : {}),
    ...(n.drawing ? { drawing: n.drawing } : {}),
  }
}

function makeWordsCollection(store: SceneStore, vid: string, lang: 'vie' | 'eng', board?: string) {
  return createCollection(
    queryCollectionOptions<WordRow, (ctx: { signal: AbortSignal }) => Promise<WordRow[]>>({
      id: `words:${vid}:${lang}:${board || ''}`,
      queryKey: ['words', vid, lang, board || ''] as const,
      queryClient,
      queryFn: async () => {
        const r = await queryClient.fetchQuery({
          queryKey: scriptQueryKey(vid, lang, board),
          queryFn: () => getScript(vid, lang, board),
          staleTime: 20_000,
        })
        return wordsFromScript(r)
      },
      getKey: (w) => w.id,
      staleTime: 0,
      refetchInterval: 8000,
      onUpdate: async ({ transaction, collection }) => {
        for (const m of transaction.mutations) {
          const row = m.modified as WordRow & { __op?: WordRow['__op'] }
          const op = row.__op
          if (!op) continue
          const uid = `word-op:${op.type}:${op.line}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`
          const script_lang = lang === 'eng' ? 'en' : undefined
          const orig = m.original as WordRow
          if (op.type === 'word') {
            enqueue({
              uid, scope: store.vid, path: `/api/wording/${vid}`, label: `line: ${op.own.slice(0, 28)}`,
              body: { version: 1, line: op.line, author: author(), own: op.own, sig: orig.sig, step: op.step, ...(op.base != null ? { base: op.base } : {}), ...(script_lang ? { script_lang } : {}) },
            })
          } else if (op.type === 'verdict') {
            enqueue({
              uid, scope: store.vid, path: `/api/verdict/${vid}`, label: `line answer: ${op.verdict ?? 'clear'}`,
              body: { version: 1, line: op.line, author: author(), verdict: op.verdict, sig: orig.vsig || orig.sig, step: op.step, ...(script_lang ? { script_lang } : {}) },
            })
          } else if (op.type === 'take') {
            enqueue({
              uid, scope: store.vid, path: `/api/wording/${vid}`, label: `line take: ${op.take}`,
              body: { version: 1, line: op.line, author: author(), take: op.take, sig: orig.sig, step: op.step, ...(script_lang ? { script_lang } : {}) },
            })
          }
          const res = await sendEntry(uid) as ScriptResponse | undefined
          if (op.type === 'word') drafts.clearLineDraftIfMatches(vid, lang, op.line, op.own)
          void res
        }
        queryClient.invalidateQueries({ queryKey: scriptQueryKey(vid, lang, board) })
        await collection.utils.refetch()
      },
    }),
  )
}

function wordsFromScript(r: ScriptResponse): WordRow[] {
  const hist = r.history || {}
  return r.script.lines.map((l) => {
    const id = String(l.id)
    const h = hist[id] as { undo?: boolean; redo?: boolean } | undefined
    return {
      id,
      own: r.wording?.[id]?.own || '',
      verdict: r.verdicts?.[id]?.verdict || '',
      take: r.wording?.[id]?.take ?? (Number(l.take) || 0),
      sig: r.sigs?.[id] || '',
      vsig: r.verdict_sigs?.[id] || r.sigs?.[id] || '',
      undo: !!h?.undo,
      redo: !!h?.redo,
    }
  })
}

function makeLocksCollection(store: SceneStore, vid: string, lang: 'vie' | 'eng' = 'vie', board?: string) {
  return createCollection(
    queryCollectionOptions<LockRow, (ctx: { signal: AbortSignal }) => Promise<LockRow[]>>({
      id: `locks:${vid}:${lang}:${board || ''}`,
      queryKey: ['locks', vid, lang, board || ''] as const,
      queryClient,
      queryFn: async () => {
        const map = await getMap()
        return map.parts.flatMap((p) => p.scenes.map((s) => ({ id: s.id, lock: s.lock || '' })))
      },
      getKey: (l) => l.id,
      staleTime: 0,
      refetchInterval: 6000,
      onInsert: async ({ transaction, collection }) => {
        for (const m of transaction.mutations) await sendLock(store, vid, m.modified as LockRow)
        await collection.utils.refetch()
      },
      onUpdate: async ({ transaction, collection }) => {
        for (const m of transaction.mutations) await sendLock(store, vid, m.modified as LockRow)
        await collection.utils.refetch()
      },
    }),
  )
}

async function sendLock(store: SceneStore, vid: string, row: LockRow) {
  const choice = row.lock
  const id = row.id
  const uid = `lock:${id}:${Date.now()}`
  enqueue({ uid, scope: store.vid, path: `/api/answer/scene-${id.toLowerCase()}`, body: { choice, author: author() }, label: `lock: ${choice}` })
  await sendEntry(uid)
  queryClient.invalidateQueries({ queryKey: mapQueryKey })
  void vid
}

function makeAnswersCollection(store: SceneStore, vid: string, lang: 'vie' | 'eng' = 'vie', board?: string) {
  return createCollection(
    queryCollectionOptions<AnswerRow, (ctx: { signal: AbortSignal }) => Promise<AnswerRow[]>>({
      id: `answers:${vid}:${lang}:${board || ''}`,
      queryKey: ['answers', vid, lang, board || ''] as const,
      queryClient,
      queryFn: async () => {
        const list = await queryClient.fetchQuery({ queryKey: ['list'], queryFn: getList, staleTime: 5000 })
        const rows = [...(Array.isArray(list.items) ? list.items : []), ...(Array.isArray(list.older) ? list.older : []), ...(Array.isArray(list.replaced) ? list.replaced : []), ...(list.main && typeof list.main === 'object' ? [list.main] : [])] as Record<string, unknown>[]
        const row = rows.find((r) => String(r.id) === vid)
        if (!row) return []
        const ans = (row.answer || {}) as { choice?: string }
        return [{
          id: vid,
          choices: Array.isArray(row.choices) ? row.choices.map(String) : [],
          choice: ans.choice || '',
          text: String(row.text || ''),
          title: String(row.title || vid),
          ...(row.note != null ? { note: Number(row.note), reply: row.reply != null ? Number(row.reply) : 0 } : {}),
        }]
      },
      getKey: (r) => r.id,
      staleTime: 0,
      refetchInterval: 6000,
      onUpdate: async ({ transaction, collection }) => {
        for (const m of transaction.mutations) {
          const row = m.modified as AnswerRow & { __op?: AnswerRow['__op'] }
          const op = row.__op
          if (!op) continue
          const uid = `answer:${op.id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`
          const body: Record<string, unknown> = row.note != null
            ? { note: row.note, reply: row.reply ?? 0, choice: op.choice, author: author() }
            : { choice: op.choice, author: author() }
          enqueue({ uid, scope: store.vid, path: op.type === 'choose' ? `/api/choose/${op.id}` : `/api/answer/${op.id}`, body, label: `answer: ${op.choice}` })
          await sendEntry(uid)
        }
        queryClient.invalidateQueries({ queryKey: ['list'] })
        await collection.utils.refetch()
      },
    }),
  )
}

export type SceneStore = {
  vid: string
  lang: 'vie' | 'eng'
  board?: string
  notes: ReturnType<typeof makeNotesCollection>
  words: ReturnType<typeof makeWordsCollection>
  locks: ReturnType<typeof makeLocksCollection>
  answers: ReturnType<typeof makeAnswersCollection>
  refetchAll: () => Promise<void>
}

const stores = new Map<string, SceneStore>()

export function sceneStore(vid: string, lang: 'vie' | 'eng', board?: string): SceneStore {
  const key = `${vid}|${lang}|${board || ''}`
  const had = stores.get(key)
  if (had) return had
  const store = {} as SceneStore
  store.vid = vid
  store.lang = lang
  store.board = board
  store.notes = makeNotesCollection(store, vid, lang, board)
  store.words = makeWordsCollection(store, vid, lang, board)
  store.locks = makeLocksCollection(store, vid, lang, board)
  store.answers = makeAnswersCollection(store, vid, lang, board)
  store.refetchAll = async () => {
    await queryClient.invalidateQueries({ queryKey: scriptQueryKey(vid, lang, board) })
    await queryClient.invalidateQueries({ queryKey: peaksQueryKey(vid, lang, board) })
    await queryClient.invalidateQueries({ queryKey: mapQueryKey })
    await Promise.allSettled([store.notes.utils.refetch(), store.words.utils.refetch(), store.locks.utils.refetch(), store.answers.utils.refetch()])
  }
  stores.set(key, store)
  resumeOutbox(vid, () => { store.refetchAll().catch(() => {}) })
  return store
}

// ---------------------------------------------------------------- hooks (all live queries)
export function useLiveNotes(store: SceneStore | null): Note[] {
  const { data } = useLiveQuery({ query: (q) => (store ? q.from({ note: store.notes }) : undefined) })
  return useMemo(() => [...((data || []) as Note[])].sort((a, b) => a.id - b.id), [data])
}

export function useLiveWords(store: SceneStore | null): WordRow[] {
  const { data } = useLiveQuery({ query: (q) => (store ? q.from({ word: store.words }) : undefined) })
  return (data || []) as WordRow[]
}

export function useLiveLocks(store: SceneStore | null): LockRow[] {
  const { data } = useLiveQuery({ query: (q) => (store ? q.from({ lock: store.locks }) : undefined) })
  return (data || []) as LockRow[]
}

export function useLiveAnswers(store: SceneStore | null): AnswerRow[] {
  const { data } = useLiveQuery({ query: (q) => (store ? q.from({ answer: store.answers }) : undefined) })
  return (data || []) as AnswerRow[]
}

export async function setAnswer(store: SceneStore, row: AnswerRow, choice: string): Promise<void> {
  const a = await promptName()
  if (!a) return
  const tx = store.answers.update(row.id, (draft) => {
    const d = draft as AnswerRow & { __op?: AnswerRow['__op'] }
    d.choice = choice
    d.__op = { type: row.note != null ? 'choose' : 'answer', id: row.id, choice }
  })
  await tx.when('settled').catch(() => {})
}

export function useOutbox(store: SceneStore | null): OutboxEntry[] {
  const v = useSyncExternalStore(subscribeOutbox, outboxVersionNow, outboxVersionNow)
  return useMemo(() => {
    if (!store) return []
    return Object.values(readOutbox()).filter((e) => e.scope === store.vid).sort((a, b) => a.createdAt - b.createdAt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, store])
}

/** wording/verdicts merged from the words collection (optimistic) on top of the script answer */
export function mergeWords(res: ScriptResponse, rows: WordRow[]) {
  const wording: ScriptResponse['wording'] = { ...(res.wording || {}) }
  const verdicts: ScriptResponse['verdicts'] = { ...(res.verdicts || {}) }
  const hist: Record<string, { undo?: boolean; redo?: boolean }> = { ...((res.history || {}) as Record<string, { undo?: boolean; redo?: boolean }>) }
  for (const r of rows) {
    wording[r.id] = { ...(wording[r.id] || {}), own: r.own, take: r.take ?? wording[r.id]?.take ?? 0 }
    if (r.verdict) verdicts[r.id] = { ...(verdicts[r.id] || {}), verdict: r.verdict }
    else if (verdicts[r.id]?.verdict) { const v = { ...(verdicts[r.id] || {}) }; delete v.verdict; verdicts[r.id] = v }
    hist[r.id] = { undo: r.undo, redo: r.redo }
  }
  return { wording, verdicts, history: hist }
}

// ---------------------------------------------------------------- actions
let tmpIdCounter = -1

export type NotePayload = {
  version: number
  t: number
  text: string
  author: string
  browser: string
  lang?: string
  line_id?: string
  shot?: string
  pic?: string
  of?: string
  into?: number
  drawing?: Shape[]
  image?: string | null
  script_lang?: string
  board_version?: number
  [k: string]: unknown
}

export function addNote(store: SceneStore, body: NotePayload): { tx: unknown; tempId: number } {
  const tempId = tmpIdCounter--
  const uid = `new-note:${tempId}:${Date.now()}`
  const optimistic: Note & { __pending?: boolean; __body?: NotePayload; __outboxUid?: string } = {
    id: tempId,
    version: body.version,
    t: body.t,
    text: body.text,
    author: body.author,
    created: new Date().toISOString(),
    status: 'open',
    fixed_in: null,
    replies: [],
    drawing: body.drawing || [],
    image: body.image || null,
    mine: true,
    item: store.vid,
    ...(body.lang ? { lang: body.lang } : {}),
    ...(body.line_id != null ? { line_id: body.line_id } : {}),
    ...(body.shot != null ? { shot: body.shot, pic: body.pic, of: body.of, into: body.into } : {}),
    __pending: true,
    __body: body,
    __outboxUid: uid,
  }
  const tx = store.notes.insert(optimistic)
  return { tx, tempId }
}

export async function replyNote(store: SceneStore, note: Note, text: string): Promise<void> {
  const a = await promptName()
  if (!a) throw new Error('Missing author name.')
  const tx = store.notes.update(`${note.id}`, (draft) => {
    const d = draft as Note & { __op?: NoteOp }
    const replies = Array.isArray(d.replies) ? [...d.replies] : []
    replies.push({ author: a, text, at: new Date().toISOString(), kind: 'person', __pending: true } as Reply)
    d.replies = replies
    d.__op = { type: 'reply', text }
  })
  await tx.when('settled').catch(() => {})
}

export async function deleteNote(store: SceneStore, note: Note): Promise<void> {
  const a = await promptName()
  if (!a || note.id < 0) return
  const tx = store.notes.delete(`${note.id}`)
  await tx.when('settled').catch(() => {})
}

export async function editNote(store: SceneStore, note: Note, text: string, drawing: Shape[], image?: string | null): Promise<void> {
  const a = await promptName()
  if (!a || note.id < 0) return
  const tx = store.notes.update(`${note.id}`, (draft) => {
    const d = draft as Note & { __op?: NoteOp }
    d.text = text
    d.drawing = drawing
    if (image) d.image = image
    d.__op = { type: 'edit', text, drawing, image: image || null }
  })
  await tx.when('settled').catch(() => {})
}

export async function setNoteStatus(store: SceneStore, note: Note, status: string, comment = ''): Promise<void> {
  const a = await promptName()
  if (!a || note.id < 0) return
  const tx = store.notes.update(`${note.id}`, (draft) => {
    const d = draft as Note & { __op?: NoteOp }
    d.status = status
    d.__op = { type: 'status', status, ...(comment.trim() ? { comment: comment.trim() } : {}) }
  })
  await tx.when('settled').catch(() => {})
}

export async function discardNote(store: SceneStore, note: Note, why = ''): Promise<void> {
  const a = await promptName()
  if (!a || note.id < 0) return
  const uid = `discard-note:${store.vid}:${note.id}:${Date.now()}`
  enqueue({ uid, scope: store.vid, path: `/api/discard/${store.vid}`, body: { note: note.id, why, author: a }, label: `discard note ${note.id}` })
  await sendEntry(uid)
  await queryClient.invalidateQueries({ queryKey: ['notes', store.vid, store.lang, store.board || ''] })
  await store.notes.utils.refetch()
  queryClient.invalidateQueries({ queryKey: ['list'] })
}

export async function bringBackNote(store: SceneStore, note: Note): Promise<void> {
  const a = await promptName()
  if (!a || note.id < 0) return
  const uid = `undiscard-note:${store.vid}:${note.id}:${Date.now()}`
  enqueue({ uid, scope: store.vid, path: `/api/discard/${store.vid}`, body: { note: note.id, undo: true, author: a }, label: `bring back note ${note.id}` })
  await sendEntry(uid)
  await queryClient.invalidateQueries({ queryKey: ['notes', store.vid, store.lang, store.board || ''] })
  await store.notes.utils.refetch()
  queryClient.invalidateQueries({ queryKey: ['list'] })
}

export async function discardItem(scope: string, itemId: string, why = ''): Promise<void> {
  const a = await promptName()
  if (!a) return
  const uid = `discard-item:${itemId}:${Date.now()}`
  enqueue({ uid, scope, path: `/api/discard/${itemId}`, body: { why, author: a }, label: `discard ${itemId}` })
  await sendEntry(uid)
  queryClient.invalidateQueries({ queryKey: ['list'] })
}

export async function bringBackItem(scope: string, itemId: string): Promise<void> {
  const a = await promptName()
  if (!a) return
  const uid = `undiscard-item:${itemId}:${Date.now()}`
  enqueue({ uid, scope, path: `/api/discard/${itemId}`, body: { undo: true, author: a }, label: `bring back ${itemId}` })
  await sendEntry(uid)
  queryClient.invalidateQueries({ queryKey: ['list'] })
}

export async function chooseReply(store: SceneStore, note: Note, replyIndex: number, choice: string): Promise<void> {
  const a = await promptName()
  if (!a) return
  const tx = store.notes.update(`${note.id}`, (draft) => {
    const d = draft as Note & { __op?: NoteOp }
    const replies = Array.isArray(d.replies) ? [...d.replies] : []
    if (replies[replyIndex]) replies[replyIndex] = { ...replies[replyIndex], chosen: choice, __pending: true } as Reply
    d.replies = replies
    d.__op = { type: 'choose', noteId: note.id, reply: replyIndex, choice }
  })
  await tx.when('settled').catch(() => {})
}

export async function saveWords(store: SceneStore, row: WordRow, own: string, lineText: string, base?: string): Promise<unknown> {
  const a = await promptName()
  if (!a) throw new Error('Missing author name.')
  const step = newStep()
  const normalized = own === lineText ? '' : own
  const tx = store.words.update(row.id, (draft) => {
    const d = draft as WordRow & { __op?: WordRow['__op'] }
    d.own = normalized
    d.__op = { type: 'word', step, line: row.id, own: normalized, ...(base != null ? { base } : {}) }
  })
  return tx
}

export async function saveVerdict(store: SceneStore, row: WordRow, verdict: string | null): Promise<unknown> {
  const a = await promptName()
  if (!a) throw new Error('Missing author name.')
  const step = newStep()
  const tx = store.words.update(row.id, (draft) => {
    const d = draft as WordRow & { __op?: WordRow['__op'] }
    d.verdict = verdict || ''
    d.__op = { type: 'verdict', step, line: row.id, verdict }
  })
  await tx.when('settled').catch(() => {})
  return tx
}

export async function saveTakeNo(store: SceneStore, row: WordRow, take: number): Promise<void> {
  const a = await promptName()
  if (!a) throw new Error('Missing author name.')
  const step = newStep()
  const tx = store.words.update(row.id, (draft) => {
    const d = draft as WordRow & { __op?: WordRow['__op'] }
    d.take = take
    d.__op = { type: 'take', step, line: row.id, take }
  })
  await tx.when('settled').catch(() => {})
}

export async function undoRedo(store: SceneStore, row: WordRow, back: boolean): Promise<void> {
  const a = await promptName()
  if (!a) return
  const uid = `hist:${back ? 'undo' : 'redo'}:${row.id}:${Date.now()}`
  enqueue({
    uid, scope: store.vid, path: `/api/${back ? 'undo' : 'redo'}/${store.vid}`, label: back ? 'undo' : 'redo',
    body: { version: 1, line: row.id, author: a, ...(store.lang === 'eng' ? { script_lang: 'en' } : {}) },
  })
  await sendEntry(uid)
  queryClient.invalidateQueries({ queryKey: scriptQueryKey(store.vid, store.lang, store.board) })
  await store.words.utils.refetch()
}

export async function setLock(store: SceneStore, sceneId: string, choice: string): Promise<void> {
  const a = await promptName()
  if (!a) return
  const row = store.locks.get(sceneId)
  if (row) {
    const tx = store.locks.update(sceneId, (draft) => {
      const d = draft as LockRow & { __op?: LockRow['__op'] }
      d.lock = choice
      d.__op = { type: 'lock', id: sceneId, choice }
    })
    await tx.when('settled').catch(() => {})
  } else {
    store.locks.insert({ id: sceneId, lock: choice, __op: { type: 'lock', id: sceneId, choice } })
  }
}

/** answer a board question (scene asks): kept in the outbox until the server has it */
export async function answerItem(store: SceneStore, item: string, choice: string): Promise<void> {
  const a = await promptName()
  if (!a) return
  const uid = `answer:${item}:${Date.now()}`
  enqueue({ uid, scope: store.vid, path: `/api/answer/${item}`, body: { choice, author: a }, label: `answer: ${choice}` })
  await sendEntry(uid)
  queryClient.invalidateQueries({ queryKey: ['list'] })
}

export function noteDraftKey(vid: string, lang: string, target: string) { return `${vid}:${lang}:${target}` }
export const draftHelpers = drafts
export const apiBase = BASE
