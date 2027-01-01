import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUp } from 'lucide-react'
import { eq, or, useLiveQuery } from '../data'
import type { Note, Reply, SceneScript, Verdict, Wording } from '../types'
import type { SceneEngine, EngineSnap } from '../engine/player'
import type { NotePayload, OutboxEntry, SceneStore, WordRow } from '../data'
import { addNote, bringBackNote, chooseReply, deleteNote, discardNote, editNote, promptName, replyNote, setNoteStatus, useOutbox } from '../data'
import { BASE, browserId, READ_ONLY } from '../config'
import { W } from '../i18n'
import * as T from '../engine/timing'
import { snapshotPicture, snapshotVideo } from '../drawing'
import type { Shape } from '../drawing'
import { LineEditor } from './LineEditor'
import { clearNoteDraft, loadNoteDraft } from '../drafts'
import { ButtonGroup } from './ButtonGroup'

type Props = {
  store: SceneStore
  script: SceneScript
  agent: string
  vid: string
  lang: 'vie' | 'eng'
  board?: string
  engine: SceneEngine
  snap: EngineSnap
  links: { id: string; title: string; notes: number }[]
  titleOf?: (id: string) => string
  onStatusDone?: (n: Note, status: string) => void
  selectedNote: number | null
  editingLine: boolean
  setEditingLine: (v: boolean) => void
  setSelectedNote: (v: number | null) => void
  verdicts: Record<string, Verdict>
  wording: Record<string, Wording>
  wordsRows: WordRow[]
  notes: Note[]
  draftText: string
  setDraftText: (v: string) => void
  strokes: Shape[]
  setStrokes: (v: Shape[]) => void
  draftKey: string
  noteAPI: React.MutableRefObject<{ focus: () => void; typeChar: (c: string) => void }>
  onSelectNote: (n: Note) => void
  onCloseSide?: () => void
}

const NOTE_COL: Record<string, string> = { open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' }
const NOTE_BADGE: Record<string, { bg: string; fg: string }> = { open: { bg: '#1F56E0', fg: '#fff' }, still_there: { bg: '#B42318', fg: '#fff' }, fixed: { bg: '#FFB020', fg: '#1D1D1F' }, approved: { bg: '#34C759', fg: '#1D1D1F' } }

export function NotesPanel(p: Props) {
  const { store, script, agent, vid, lang, board, engine, snap, links, titleOf, selectedNote, setSelectedNote, verdicts, wording, wordsRows, notes, draftText, setDraftText, strokes, setStrokes, draftKey, noteAPI, onSelectNote, onCloseSide } = p
  const [tab, setTab] = useState<'todo' | 'fixed' | 'all'>('todo')
  const [editingId, setEditingId] = useState<number | null>(null)
  const editingRef = useRef<number | null>(null)
  editingRef.current = editingId
  const col = store.notes
  const outbox = useOutbox(store)
  const taRef = useRef<HTMLTextAreaElement | null>(null)
  const sideRef = useRef<HTMLElement | null>(null)
  const sendingRef = useRef(false)

  const todoQ = useLiveQuery({
    query: (q) => q.from({ note: col }).where(({ note }) => or(eq(note.status, 'open'), eq(note.status, 'still_there'))),
  })
  const fixedQ = useLiveQuery({ query: (q) => q.from({ note: col }).where(({ note }) => eq(note.status, 'fixed')) })
  const approvedQ = useLiveQuery({ query: (q) => q.from({ note: col }).where(({ note }) => eq(note.status, 'approved')) })

  const hasQuestion = (n: Note) => (n.replies || []).some((r) => r.choices && r.choices.length)
  const isPending = (n: Note) => !!(n as Note & { __pending?: boolean }).__pending
  const all = useMemo(() => {
    const sorted = [...notes].sort((a, b) => {
      const qa = hasQuestion(a) ? 1 : 0, qb = hasQuestion(b) ? 1 : 0
      if (qa !== qb) return qb - qa
      const pa = isPending(a) ? 1 : 0, pb = isPending(b) ? 1 : 0
      if (pa !== pb) return pb - pa
      return b.id - a.id
    })
    return sorted
  }, [notes])
  const todoCount = (todoQ.data || []).length
  const fixedCount = (fixedQ.data || []).length + (approvedQ.data || []).length
  const shown = tab === 'todo'
    ? all.filter((n) => n.status === 'open' || n.status === 'still_there')
    : tab === 'fixed'
      ? all.filter((n) => n.status === 'fixed' || n.status === 'approved')
      : all

  useEffect(() => {
    if (selectedNote == null) return
    const n = all.find((x) => x.id === selectedNote)
    if (!n) return
    const going = n.status === 'open' || n.status === 'still_there'
    const done = n.status === 'fixed' || n.status === 'approved'
    if (tab === 'todo' && !going) setTab('all')
    else if (tab === 'fixed' && !done) {
      if (n.status === 'still_there' || n.status === 'open') setTab('todo')
      else setTab('all')
    }
  }, [selectedNote, all, tab])

  useEffect(() => {
    if (p.editingLine || selectedNote == null) return
    const scroll = sideRef.current?.querySelector<HTMLElement>('.notes-scroll')
    const note = scroll?.querySelector<HTMLElement>('.note.picked')
    if (!scroll || !note) return
    const panel = scroll.getBoundingClientRect()
    const card = note.getBoundingClientRect()
    if (card.top < panel.top || card.top >= panel.bottom) scroll.scrollTop += card.top - panel.top
  }, [selectedNote, tab, p.editingLine])

  const ctx = engine.ctx()
  const shots = T.shotsAt(ctx)
  const t = snap.filmMode ? engine.filmTime() : engine.time
  const a = T.shotNow(shots, t)
  const openLine = script.lines.find((x) => String(x.id) === snap.openLineId) || null
  const openWordRow = openLine ? wordsRows.find((r) => r.id === String(openLine.id)) : undefined
  let moment = ''
  if (openLine && !snap.filmMode) {
    const r = engine.timed.find((x) => String(x.x.id) === String(openLine.id))
    const as = T.shotNow(shots, r?.start ?? 0)
    moment = `${as ? W.shot(String(as.s.num ?? '')) + ' · ' : ''}${T.nowText(openLine, wording, verdicts, script.translation)}`
  } else if (snap.filmMode) {
    const row = T.filmRowAt(engine.filmRows, t)
    const cell = row ? script.shots.find((sh) => String(sh.id) === String(row.cellId)) : null
    moment = `${cell ? W.shot(String(cell.num ?? '')) + ' · ' : ''}${clockTenth(t)}`
  } else if (a) {
    const k = Math.max(0, T.pictureIndex(a, t))
    moment = `${W.shot(String(a.s.num ?? ''))}, ${W.picture} ${k + 1}, ${clockTenth(t)}`
  }

  noteAPI.current = {
    focus: () => { taRef.current?.focus() },
    typeChar: (c: string) => {
      if (READ_ONLY) return
      setDraftText(draftText + c)
      requestAnimationFrame(() => {
        const el = taRef.current
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length) }
      })
    },
  }

  // the field grows downwards with the words, up to 40 % of the card, and pushes the list down
  useEffect(() => {
    const el = taRef.current
    if (!el) return
    const cardH = sideRef.current?.clientHeight || 600
    const maxH = Math.max(70, Math.round(cardH * 0.4) - 44)
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, maxH)}px`
    el.style.overflowY = el.scrollHeight > maxH ? 'auto' : 'hidden'
  }, [draftText, p.editingLine])

  const editedNote = editingId != null ? all.find((n) => n.id === editingId) || null : null

  const cancelEdit = () => {
    setEditingId(null)
    const d = loadNoteDraft(vid, lang, draftKey)
    setDraftText(d?.text || '')
    setStrokes(d?.strokes || [])
  }

  const startEdit = (n: Note) => {
    if (READ_ONLY || !n.mine) return
    if (n.status !== 'open' && n.status !== 'still_there') return
    onSelectNote(n)
    setEditingId(n.id)
    setSelectedNote(n.id)
    setDraftText(n.text || '')
    setStrokes(n.drawing || [])
    requestAnimationFrame(() => taRef.current?.focus())
  }

  const editSnapshot = (strokesNow: Shape[]) => {
    if (snap.filmMode) return snapshotVideo(engine.dom?.film, strokesNow) ?? undefined
    return snapshotPicture(engine.dom?.img, strokesNow) ?? undefined
  }

  const send = async () => {
    if (READ_ONLY || sendingRef.current) return
    const text = draftText.trim()
    if (!text) { taRef.current?.focus(); return }
    sendingRef.current = true
    try {
      const aName = await promptName()
      if (!aName) return
      if (editingId != null) {
        const n = all.find((x) => x.id === editingId)
        if (!n || n.id < 0) return
        const image = editSnapshot(strokes)
        await editNote(store, n, text, strokes, image).catch(() => {})
        setEditingId(null)
        clearNoteDraft(vid, lang, draftKey)
        setDraftText('')
        setStrokes([])
        return
      }
      const clientId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      const langBody = script.bilingual ? (script.translation ? 'eng' : 'vie') : undefined
      const common: Record<string, unknown> = {
        version: 1, text, author: aName, browser: browserId(), client: clientId,
        ...(langBody ? { lang: langBody } : {}),
        ...(lang === 'eng' ? { script_lang: 'en' } : {}),
        ...(board ? { board_version: +board } : {}),
      }
      let body: NotePayload
      if (snap.filmMode) {
        // the film is the clock: the note is on the film's picture at this moment
        const ft = Math.round(engine.filmTime() * 1000) / 1000
        const row = T.filmRowAt(engine.filmRows, ft)
        const cell = row ? script.shots.find((sh) => String(sh.id) === String(row.cellId)) : null
        const filmId = script.scene?.film?.id || ''
        const image = strokes.length ? snapshotVideo(engine.dom?.film, strokes) ?? undefined : undefined
        body = {
          ...common,
          t: ft,
          ...(cell ? { shot: String(cell.id), of: String(cell.name ?? cell.id), into: Math.max(0, +(ft - (row?.start ?? ft)).toFixed(2)) } : {}),
          ...(filmId ? { pic: `film:${filmId}` } : {}),
          ...(strokes.length ? { drawing: strokes, ...(image ? { image } : {}) } : {}),
        } as NotePayload
      } else if (openLine && !strokes.length) {
        const row = engine.timed.find((r) => String(r.x.id) === String(openLine.id))
        body = { ...common, t: row?.start ?? 0, line_id: String(openLine.id) } as NotePayload
      } else {
        const ctxNow = engine.ctx()
        const sh = T.shotsAt(ctxNow)
        const now = engine.time
        const cell = T.shotNow(sh, now)
        if (!cell) return
        const k = Math.max(0, T.pictureIndex(cell, now))
        const pic = T.pictureFile(cell, k) || (T.displayToken(cell, k).split('~').pop() || '')
        const image = strokes.length ? snapshotPicture(engine.dom?.img, strokes) ?? undefined : undefined
        body = {
          ...common,
          t: Math.round(now * 1000) / 1000,
          shot: String(cell.s.id),
          pic,
          of: String(cell.s.name ?? cell.s.id),
          into: Math.max(0, +(now - cell.t).toFixed(2)),
          ...(strokes.length ? { drawing: strokes, ...(image ? { image } : {}) } : {}),
        } as NotePayload
      }
      addNote(store, body)
      clearNoteDraft(vid, lang, draftKey)
      setDraftText('')
      setStrokes([])
      setSelectedNote(null)
    } finally {
      sendingRef.current = false
    }
  }

  const choose = async (n: Note, replyIndex: number, choice: string) => {
    if (READ_ONLY) return
    const aName = await promptName()
    if (!aName) return
    chooseReply(store, n, replyIndex, choice).catch(() => {})
  }
  const reply = (n: Note, text: string) => {
    if (READ_ONLY) return
    replyNote(store, n, text).catch(() => {})
  }
  const del = async (n: Note) => {
    if (READ_ONLY) return
    const aName = await promptName()
    if (!aName) return
    deleteNote(store, n).catch(() => {})
  }
  const status = async (n: Note, st: string, comment = '') => {
    if (READ_ONLY) return
    await setNoteStatus(store, n, st, comment).catch(() => {})
    if (st === 'still_there' || st === 'open') setTab('todo')
    p.onStatusDone?.(n, st)
  }
  const discard = async (n: Note, why = '') => {
    if (READ_ONLY) return
    await discardNote(store, n, why).catch(() => {})
  }
  const bringBack = async (n: Note) => {
    if (READ_ONLY) return
    await bringBackNote(store, n).catch(() => {})
  }

  if (p.editingLine && openLine && !snap.filmMode && !READ_ONLY && !editedNote) {
    return (
      <aside className="side" aria-label={W.editLine} ref={sideRef}>
        <div className="side-top editor-pane">
          <LineEditor
            key={openLine.id}
            script={script} vid={vid} lang={lang} line={openLine} wording={wording} verdicts={verdicts}
            wordRow={openWordRow} engine={engine} store={store} outbox={outbox}
            onClose={() => p.setEditingLine(false)}
          />
        </div>
      </aside>
    )
  }

  return (
    <aside className="side" aria-label={W.notes} ref={sideRef}>
      <div className="side-top">
        <div className="compose">
          <div className="when">
            <span className="moment" title={moment}>{moment}</span>
            {editedNote ? (
              <>
                <span className="compose-on">{W.edit} #{editedNote.num ?? editedNote.id}</span>
                <button className="btn small ghost" type="button" onClick={cancelEdit}>{W.close}</button>
              </>
            ) : openLine && !snap.filmMode && !READ_ONLY ? (
              <button className="compose-on btn small ghost" type="button" onClick={() => p.setEditingLine(true)}>{W.editLine}</button>
            ) : <span className="compose-on">{W.onPicture}</span>}
          </div>
          <div className="field">
            <textarea
              ref={taRef}
              rows={1}
              value={READ_ONLY ? '' : draftText}
              readOnly={READ_ONLY}
              placeholder={W.askBox(askWho(script, notes, agent))}
              aria-label={W.askBox(askWho(script, notes, agent))}
              onFocus={() => { if (engine.playing) engine.pause() }}
              onChange={(e) => { if (!READ_ONLY) setDraftText(e.target.value) }}
              onKeyDown={(e) => {
                if (READ_ONLY) return
                if (e.nativeEvent.isComposing || e.keyCode === 229 || (e.nativeEvent as KeyboardEvent).keyCode === 229) return
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); send() }
                else if (e.key === 'Escape') { e.preventDefault(); if (editedNote) cancelEdit(); else e.currentTarget.blur() }
              }}
            />
            {strokes.length > 0 && (
              <div className="field-draws">
                {strokes.map((s, i) => (
                  <span className="drawthumb" key={i}>
                    <StrokeThumb shape={s} />
                    <button type="button" aria-label={W.removeDrawing} title={W.removeDrawing} onClick={() => { if (!READ_ONLY) setStrokes(strokes.filter((_, j) => j !== i)) }}>×</button>
                  </span>
                ))}
              </div>
            )}
            <button className="sendbtn" type="button" title={editedNote ? W.saveChange : W.send} aria-label={editedNote ? W.saveChange : W.send} disabled={READ_ONLY || !draftText.trim()} onClick={send}>
              <ArrowUp size={15} strokeWidth={2.2} />
            </button>
          </div>
        </div>
        {outbox.length > 0 && (
          <div className="outbox" role="status">
            <b>{W.outboxN(outbox.length)}</b>
            {outbox[outbox.length - 1].error && <small>{outbox[outbox.length - 1].error}</small>}
          </div>
        )}
        <div className="notes-head">
          <h2>{W.notes}</h2>
          <span style={{ flex: 1 }} />
          {onCloseSide && <button className="side-x iconbtn" type="button" title={W.closeNotes} aria-label={W.closeNotes} onClick={onCloseSide}>×</button>}
          <ButtonGroup
            attached
            ariaLabel={W.notes}
            options={[
              { key: 'todo', text: W.toDo, active: tab === 'todo', onClick: () => setTab('todo'), label: tab === 'todo' && todoCount > 0 ? <span className="venue">{todoCount}</span> : undefined },
              { key: 'fixed', text: W.fixed, active: tab === 'fixed', onClick: () => setTab('fixed'), label: tab === 'fixed' && fixedCount > 0 ? <span className="venue">{fixedCount}</span> : undefined },
              { key: 'all', text: W.all, active: tab === 'all', onClick: () => setTab('all') },
            ]}
          />
        </div>
      </div>
      <div className="notes-scroll">
        <div className="notes">
          {shown.length === 0 ? (
            <div className="nonotes">{W.nothingForYou}</div>
          ) : shown.map((n) => (
            <NoteCard
              key={n.id}
              n={n}
              selected={selectedNote === n.id}
              vid={vid}
              titleOf={titleOf}
              editing={editingId === n.id}
              onClick={() => { if (selectedNote === n.id) setSelectedNote(null); else onSelectNote(n) }}
              onChoose={(note, ri, choice) => choose(note, ri, choice)}
              onReply={reply}
              onDelete={del}
              onEdit={startEdit}
              onStatus={status}
              onDiscard={discard}
              onBringBack={bringBack}
            />
          ))}
        </div>
        {links.length > 0 && (
          <div className="side-links">
            {links.map((l) => (
              <button key={l.id} className="related" type="button" onClick={() => { location.hash = `#/${l.id}` }}>
                {W.oldNotes(l.title, l.notes)}
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}

function StrokeThumb({ shape }: { shape: Shape }) {
  const c = shape.color
  if (shape.type === 'pen') {
    const pts = shape.pts.map(([x, y]) => `${(x * 30 + 2).toFixed(1)},${(y * 22 + 2).toFixed(1)}`).join(' ')
    return <svg viewBox="0 0 34 26" aria-hidden="true"><polyline points={pts} fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
  }
  const [ax, ay, bx, by] = [shape.a[0] * 30 + 2, shape.a[1] * 22 + 2, shape.b[0] * 30 + 2, shape.b[1] * 22 + 2]
  if (shape.type === 'box') return <svg viewBox="0 0 34 26" aria-hidden="true"><rect x={Math.min(ax, bx)} y={Math.min(ay, by)} width={Math.abs(bx - ax)} height={Math.abs(by - ay)} fill="none" stroke={c} strokeWidth="2" /></svg>
  if (shape.type === 'circle') return <svg viewBox="0 0 34 26" aria-hidden="true"><ellipse cx={(ax + bx) / 2} cy={(ay + by) / 2} rx={Math.abs(bx - ax) / 2} ry={Math.abs(by - ay) / 2} fill="none" stroke={c} strokeWidth="2" /></svg>
  return <svg viewBox="0 0 34 26" aria-hidden="true"><line x1={ax} y1={ay} x2={bx} y2={by} stroke={c} strokeWidth="2" strokeLinecap="round" /></svg>
}

function askWho(script: SceneScript, notes: Note[], agent: string) {
  const helper = notes.flatMap((n) => n.replies || []).find((r) => r.kind === 'agent')?.author
  return agent || helper || 'Agent'
}

function clockTenth(t: number) {
  t = Math.max(0, t || 0)
  const m = Math.floor(t / 60)
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`
}

const statusLabel = (s?: string) => ({
  open: W.open, still_there: W.stillThere, fixed: W.fixedLabel, approved: W.approved, discarded: W.discarded,
} as Record<string, string>)[s || ''] || s || ''

// "new answer": the agent's replies the reviewer has not opened yet; the same localStorage key as the old page
function readSeen(vid: string): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(`retake-seen-${vid}`) || '{}') || {} } catch { return {} }
}
function writeSeen(vid: string, id: number | string, count: number) {
  try {
    const s = readSeen(vid)
    s[String(id)] = count
    localStorage.setItem(`retake-seen-${vid}`, JSON.stringify(s))
  } catch { /* ignore */ }
}

function noteImageHash(n: Note) {
  const s = JSON.stringify([n.text || '', n.drawing || [], n.image || ''])
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h).toString(36)
}

function replyShown(r: Reply) {
  return !!((r.text && r.kind !== 'status') || r.wording || (r.choices && r.choices.length) || (Array.isArray(r.attach) && r.attach.length) || r.see || r.say_as)
}

export type NoteCardProps = {
  n: Note
  selected: boolean
  vid: string
  titleOf?: (id: string) => string
  editing?: boolean
  onClick: () => void
  onChoose: (n: Note, ri: number, choice: string) => void
  onReply: (n: Note, text: string) => void
  onDelete: (n: Note) => void
  onEdit?: (n: Note) => void
  onStatus?: (n: Note, status: string, comment?: string) => void
  onDiscard?: (n: Note, why?: string) => void
  onBringBack?: (n: Note) => void
}

export function NoteCard({ n, selected, vid, titleOf, editing, onClick, onChoose, onReply, onDelete, onEdit, onStatus, onDiscard, onBringBack }: NoteCardProps) {
  const [replyText, setReplyText] = useState('')
  const [openReplies, setOpenReplies] = useState(false)
  const [openChange, setOpenChange] = useState<Record<number, boolean>>({})
  const [discarding, setDiscarding] = useState(false)
  const [why, setWhy] = useState('')
  const [reopening, setReopening] = useState(false)
  const [reopenWhy, setReopenWhy] = useState('')
  const reopenInputRef = useRef<HTMLInputElement | null>(null)
  const reopenBtnRef = useRef<HTMLButtonElement | null>(null)
  const replies = n.replies || []
  const pending = !!(n as Note & { __pending?: boolean }).__pending
  const theirs = replies.filter((r) => r.kind === 'agent')
  useEffect(() => {
    if (n.status !== 'fixed') { setReopening(false); setReopenWhy('') }
  }, [n.status])
  useEffect(() => {
    if (reopening) reopenInputRef.current?.focus()
  }, [reopening])
  const cancelReopen = () => {
    setReopening(false); setReopenWhy('')
    requestAnimationFrame(() => reopenBtnRef.current?.focus())
  }
  const confirmReopen = () => {
    if (!onStatus || pending || n.id < 0) return
    onStatus(n, 'still_there', reopenWhy.trim())
    setReopening(false); setReopenWhy('')
  }
  const [seenCount, setSeenCount] = useState(() => readSeen(vid)[String(n.id)] || 0)
  useEffect(() => {
    if (!selected) return
    if (seenCount !== theirs.length) { writeSeen(vid, n.id, theirs.length); setSeenCount(theirs.length) }
  }, [selected, theirs.length, vid, n.id, seenCount])
  const unread = theirs.length > seenCount && n.status !== 'approved' && n.status !== 'discarded' && theirs.length > 0
  const whole = replies.map((r, ri) => ({ r, ri })).filter(({ r }) => replyShown(r))
  let visible = whole
  if (whole.length > 2 && !openReplies) {
    let oi = -1
    for (let i = whole.length - 1; i >= 0; i--) if (whole[i].r.choices?.length) { oi = i; break }
    const blocked = oi >= 0 && whole.slice(oi + 1).some(({ r }) => r.kind !== 'agent' && r.kind !== 'status' && r.text)
    if (oi < 0 || whole[oi].r.chosen || n.status === 'approved' || n.status === 'discarded' || blocked) oi = -1
    if (oi < 0) {
      for (let i = whole.length - 1; i >= 0; i--) {
        const att = whole[i].r.attach
        if (Array.isArray(att) && att.length) { oi = i; break }
      }
    }
    const lastIdx = whole.length - 1
    const pick = oi >= 0 && oi !== lastIdx ? [whole[oi], whole[lastIdx]] : [whole[lastIdx]]
    visible = pick
  }
  const folded = whole.length - visible.length
  const own = !!n.mine && !READ_ONLY
  return (
    <div
      className={`note${selected ? ' picked' : ''}${pending ? ' pending' : ''}${editing ? ' editing' : ''}${n.status === 'discarded' ? ' discarded' : ''}`}
      onClick={onClick}
    >
      <div className="nmeta">
        <span className="num" style={{ background: (NOTE_BADGE[n.status || ''] || { bg: 'var(--accent-badge)', fg: '#fff' }).bg, color: (NOTE_BADGE[n.status || ''] || { bg: '', fg: '#fff' }).fg }}>{n.num ?? (n.id > 0 ? n.id : '…')}</span>
        {n.status && <span className={`label status-${n.status}`}>{pending ? W.saving : statusLabel(n.status)}</span>}
        {unread && <span className="label new-answer">{W.newAnswer}</span>}
        {n.author && <span>{n.author}</span>}
        {own && n.id > 0 && (
          <button
            className="nx" type="button" title={W.deleteNote} aria-label={W.deleteNote}
            onClick={(e) => { e.stopPropagation(); onDelete(n) }}
          >×</button>
        )}
      </div>
      {n.text && <div className="ntext" lang={n.lang === 'eng' ? 'en' : n.lang === 'vie' ? 'vi' : undefined}>{n.text}{(n.drawing || []).length ? <span className="drawmark" aria-hidden="true"> ✎</span> : null}</div>}
      {!!n.image && (
        <a
          className="nimg-link"
          href={`${BASE}/img/${vid}/${n.id}.jpg?m=${noteImageHash(n)}`}
          target="_blank"
          rel="noopener"
          aria-label={W.notePicture(n.num ?? n.id)}
          onClick={(e) => e.stopPropagation()}
        >
          <img
            className="nimg"
            loading="lazy"
            alt=""
            src={String(n.image).startsWith('data:') ? String(n.image) : `${BASE}/img/${vid}/${n.id}.jpg?m=${noteImageHash(n)}`}
          />
        </a>
      )}
      {whole.length > 0 && (
        <div className="replies">
          {folded > 0 && (
            <button className="earlier" type="button" onClick={(e) => { e.stopPropagation(); setOpenReplies(true) }}>{W.earlierN(folded)}</button>
          )}
          {openReplies && whole.length > 2 && (
            <button className="earlier" type="button" onClick={(e) => { e.stopPropagation(); setOpenReplies(false) }}>{W.fewer}</button>
          )}
          {visible.map(({ r, ri }) => {
            const rp = !!(r as { __pending?: boolean }).__pending
            const choices = r.choices && r.choices.length > 0 ? r.choices : null
            const chosen = r.chosen || ''
            const canPick = !!choices && !READ_ONLY && !pending && n.id >= 0 && n.status !== 'discarded' && !rp
            const pick = (c: string) => {
              if (!canPick) return
              onChoose(n, ri, c)
              setOpenChange((prev) => (prev[ri] ? { ...prev, [ri]: false } : prev))
            }
            const choiceButtons = choices ? choices.map((c) => {
              const on = chosen === c
              return (
                <button
                  key={c}
                  type="button"
                  className={`choice${on ? ' chosen' : ''}`}
                  disabled={!canPick}
                  aria-pressed={on}
                  onClick={(e) => { e.stopPropagation(); pick(c) }}
                >{on ? `✓ ${c}` : c}</button>
              )
            }) : null
            const choiceLabel = r.author ? W.replyTo(r.author) : W.answerQuestion
            return (
              <div key={ri} className={`reply${rp ? ' pending' : ''}${r.kind === 'agent' ? ' agent' : ''}`}>
                {r.author && <b>{r.author}</b>}
                {(r.wording || (r.text && r.kind !== 'status')) && <div className="ntext">{r.wording || r.text}</div>}
                {r.say_as && <div className="sayas"><span>{W.saidAs}: </span>{r.say_as}</div>}
                {Array.isArray(r.attach) && r.attach.length > 0 && <ReplyAtt vid={vid} attach={r.attach as Att[]} />}
                {choices && (chosen ? (
                  <>
                    <div className="reply-answer">
                      <span className="answered-choice">{W.answeredChoice(chosen)}</span>
                      {canPick && (
                        <button
                          className="answer-change"
                          type="button"
                          aria-expanded={!!openChange[ri]}
                          onClick={(e) => { e.stopPropagation(); setOpenChange((prev) => ({ ...prev, [ri]: !prev[ri] })) }}
                        >{W.changeAnswer}</button>
                      )}
                    </div>
                    {canPick && openChange[ri] && (
                      <div className="choices" role="group" aria-label={W.changeAnswer}>{choiceButtons}</div>
                    )}
                  </>
                ) : (
                  <div className="choice-block">
                    <div className="choice-label">{choiceLabel}</div>
                    <div className="choices" role="group" aria-label={choiceLabel}>{choiceButtons}</div>
                  </div>
                ))}
                {r.see && (
                  <button
                    className="see-item"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      try { sessionStorage.setItem('retake-back', JSON.stringify({ hash: location.hash, item: r.see })) } catch { /* ignore */ }
                      location.hash = `#/${r.see}`
                    }}
                  >→ {titleOf?.(String(r.see)) || r.see}</button>
                )}
              </div>
            )
          })}
        </div>
      )}
      {n.status === 'discarded' && (
        <div className="gone-line">
          <span>{W.discarded}{n.discarded?.why ? ` · ${n.discarded.why}` : ''}</span>
          {onBringBack && !READ_ONLY && <button className="btn small" type="button" aria-label={`${W.bringBack} ${n.num ?? n.id}`} onClick={(e) => { e.stopPropagation(); onBringBack(n) }}>{W.bringBack}</button>}
        </div>
      )}
      {n.status !== 'discarded' && !READ_ONLY && (
        <>
          {n.status === 'fixed' && onStatus && (
            <div className="fix-review" role="group" aria-label={W.reviewThisFix} onClick={(e) => e.stopPropagation()}>
              <div className="fix-review-label">{W.reviewThisFix}</div>
              {reopening ? (
                <div className="reopen-form">
                  <input
                    ref={reopenInputRef}
                    value={reopenWhy}
                    maxLength={600}
                    placeholder={W.stillTherePh}
                    aria-label={W.stillTherePh}
                    disabled={pending || n.id < 0}
                    onChange={(e) => setReopenWhy(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing || e.keyCode === 229 || (e.nativeEvent as KeyboardEvent).keyCode === 229) return
                      if (e.key === 'Escape') { e.preventDefault(); cancelReopen() }
                      if (e.key === 'Enter') { e.preventDefault(); confirmReopen() }
                    }}
                  />
                  <button
                    className="btn small primary" type="button"
                    disabled={pending || n.id < 0}
                    onClick={confirmReopen}
                  >{W.confirmReopen}</button>
                  <button
                    className="btn small" type="button"
                    onClick={cancelReopen}
                  >{W.cancel}</button>
                </div>
              ) : (
                <div className="fix-review-row">
                  <button
                    className="btn small primary" type="button"
                    disabled={pending || n.id < 0}
                    onClick={() => { if (!pending && n.id >= 0) onStatus(n, 'approved') }}
                  >{W.approveFix}</button>
                  <button
                    ref={reopenBtnRef}
                    className="btn small" type="button"
                    disabled={pending || n.id < 0}
                    onClick={() => { if (!pending && n.id >= 0) setReopening(true) }}
                  >{W.reopenNote}</button>
                </div>
              )}
            </div>
          )}
          <div className="note-acts" onClick={(e) => e.stopPropagation()}>
            {own && (n.status === 'open' || n.status === 'still_there') && onEdit && (
              <button className="btn small ghost" type="button" onClick={() => onEdit(n)}>{W.edit}</button>
            )}
            {onDiscard && !discarding && n.id > 0 && (
              <button
                className="btn small ghost" type="button"
                onClick={() => { setReopening(false); setReopenWhy(''); setDiscarding(true) }}
              >{W.discard}</button>
            )}
          </div>
        </>
      )}
      {discarding && onDiscard && (
        <div className="discard-form" onClick={(e) => e.stopPropagation()}>
          <input
            value={why}
            maxLength={600}
            placeholder={W.why}
            aria-label={W.why}
            onChange={(e) => setWhy(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.preventDefault(); setDiscarding(false) }
              if (e.key === 'Enter') { e.preventDefault(); onDiscard(n, why.trim()); setDiscarding(false); setWhy('') }
            }}
          />
          <button className="btn small primary" type="button" onClick={() => { onDiscard(n, why.trim()); setDiscarding(false); setWhy('') }}>{W.discard}</button>
          <button className="btn small" type="button" onClick={() => setDiscarding(false)}>{W.close}</button>
        </div>
      )}
      {selected && n.id > 0 && !READ_ONLY && n.status !== 'discarded' && (
        <div className="note-reply" onClick={(e) => e.stopPropagation()}>
          <input
            value={replyText}
            placeholder={W.replyPh}
            aria-label={W.replyPh}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && replyText.trim()) { e.preventDefault(); onReply(n, replyText.trim()); setReplyText('') }
            }}
          />
          <button
            className="btn small" type="button" disabled={!replyText.trim()}
            onClick={() => { onReply(n, replyText.trim()); setReplyText('') }}
          >{W.reply}</button>
        </div>
      )}
    </div>
  )
}

type Att = { label?: string; file?: string; kind?: string }

function ReplyAtt({ vid, attach }: { vid: string; attach: Att[] }) {
  const [light, setLight] = useState<Att | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    if (!light) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setLight(null) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [light])
  useEffect(() => () => { audioRef.current?.pause() }, [])
  const playSound = (label: string, url: string) => {
    if (playing === label) { audioRef.current?.pause(); setPlaying(null); return }
    audioRef.current?.pause()
    const a = audioRef.current || new Audio()
    audioRef.current = a
    a.src = url
    a.onended = a.onpause = () => setPlaying(null)
    setPlaying(label)
    a.play().catch(() => setPlaying(null))
  }
  const urlOf = (a: Att) => `${BASE}/attach/${vid}/${encodeURIComponent(String(a.file || ''))}`
  return (
    <>
      {attach.map((a, i) => {
        const url = urlOf(a)
        const label = a.label || a.file || ''
        if (a.kind === 'sound') {
          return (
            <div className="att sound" key={i} onClick={(e) => e.stopPropagation()}>
              <button
                className="att-play" type="button"
                aria-label={`${playing === label ? W.stop : W.playOne} ${label}`}
                title={`${playing === label ? W.stop : W.playOne} ${label}`}
                onClick={(e) => { e.stopPropagation(); playSound(label, url) }}
              >{playing === label ? '❚❚' : '▶'}</button>
              <span className="att-label">{label}</span>
            </div>
          )
        }
        if (a.kind === 'film') {
          return (
            <div className="att film" key={i} onClick={(e) => e.stopPropagation()}>
              <video className="att-thumb" aria-label={label} src={`${url}#t=0.1`} muted preload="metadata" playsInline onClick={(e) => { e.stopPropagation(); setLight(a) }} />
              <span className="att-label">{label}</span>
            </div>
          )
        }
        return (
          <div className="att picture" key={i} onClick={(e) => e.stopPropagation()}>
            <img className="att-thumb" src={url} alt={label} loading="lazy" onClick={(e) => { e.stopPropagation(); setLight(a) }} />
            <span className="att-label">{label}</span>
          </div>
        )
      })}
      {light && createPortal(
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={light.label || ''} onClick={() => setLight(null)}>
          {light.kind === 'film'
            ? <video src={urlOf(light)} aria-label={light.label || ''} controls autoPlay playsInline onClick={(e) => e.stopPropagation()} />
            : <img src={urlOf(light)} alt={light.label || ''} onClick={(e) => e.stopPropagation()} />}
          <button className="lightbox-x" type="button" aria-label={W.close} title={W.close} onClick={() => setLight(null)}>×</button>
        </div>,
        document.body,
      )}
    </>
  )
}
