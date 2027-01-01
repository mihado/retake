import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { eq, or, useLiveQuery } from '../data'
import type { Note, SceneScript, Verdict, Wording } from '../types'
import type { SceneEngine, EngineSnap } from '../engine/player'
import type { NotePayload, OutboxEntry, SceneStore, WordRow } from '../data'
import { addNote, chooseReply, deleteNote, promptName, replyNote, useOutbox } from '../data'
import { BASE, browserId, READ_ONLY } from '../config'
import { W } from '../i18n'
import * as T from '../engine/timing'
import { snapshotPicture, snapshotVideo } from '../drawing'
import type { Shape } from '../drawing'
import { LineEditor } from './LineEditor'
import { clearNoteDraft } from '../drafts'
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
  selectedNote: number | null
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
  const { store, script, agent, vid, lang, board, engine, snap, links, selectedNote, setSelectedNote, verdicts, wording, wordsRows, notes, draftText, setDraftText, strokes, setStrokes, draftKey, noteAPI, onSelectNote, onCloseSide } = p
  const [tab, setTab] = useState<'todo' | 'fixed' | 'all'>('todo')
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
    else if (tab === 'fixed' && !done) setTab('all')
  }, [selectedNote, all, tab])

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
    moment = `${as ? W.shot(String(as.s.num ?? '')) + ' · ' : ''}${T.nowText(openLine, wording, verdicts, script.translation).slice(0, 34)}`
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
  }, [draftText])

  const send = async () => {
    if (READ_ONLY || sendingRef.current) return
    const text = draftText.trim()
    if (!text) { taRef.current?.focus(); return }
    sendingRef.current = true
    try {
      const aName = await promptName()
      if (!aName) return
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

  return (
    <aside className="side" aria-label={W.notes} ref={sideRef}>
      <div className="side-top">
        {openLine && !READ_ONLY && (
          <LineEditor
            script={script} vid={vid} lang={lang} line={openLine} wording={wording} verdicts={verdicts}
            wordRow={openWordRow} engine={engine} store={store} outbox={outbox}
            onClose={() => { engine.openLine(null); setSelectedNote(null) }}
          />
        )}
        <div className="compose">
          <div className="when">
            <span className="moment">{moment}</span>
            <span className="compose-on">{openLine && !snap.filmMode ? W.editLine : W.onPicture}</span>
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
                else if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur() }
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
            <button className="sendbtn" type="button" title={W.send} aria-label={W.send} disabled={READ_ONLY || !draftText.trim()} onClick={send}>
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
              { key: 'todo', text: W.toDo, active: tab === 'todo', onClick: () => setTab('todo'), label: tab === 'todo' && todoCount > 0 && <span className="venue">{todoCount}</span> },
              { key: 'fixed', text: W.fixed, active: tab === 'fixed', onClick: () => setTab('fixed') },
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
              onClick={() => { if (selectedNote === n.id) setSelectedNote(null); else onSelectNote(n) }}
              onChoose={(note, ri, choice) => choose(note, ri, choice)}
              onReply={reply}
              onDelete={del}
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

export function NoteCard({ n, selected, vid, onClick, onChoose, onReply, onDelete }: {
  n: Note
  selected: boolean
  vid: string
  onClick: () => void
  onChoose: (n: Note, ri: number, choice: string) => void
  onReply: (n: Note, text: string) => void
  onDelete: (n: Note) => void
}) {
  const [replyText, setReplyText] = useState('')
  const replies = n.replies || []
  const pending = !!(n as Note & { __pending?: boolean }).__pending
  return (
    <div
      className={`note${selected ? ' picked' : ''}${pending ? ' pending' : ''}`}
      onClick={onClick}
    >
      <div className="nmeta">
        <span className="num" style={{ background: (NOTE_BADGE[n.status || ''] || { bg: 'var(--accent-badge)', fg: '#fff' }).bg, color: (NOTE_BADGE[n.status || ''] || { bg: '', fg: '#fff' }).fg }}>{n.num ?? (n.id > 0 ? n.id : '…')}</span>
        {n.status && <span className={`label ${n.status}`}>{pending ? W.saving : statusLabel(n.status)}</span>}
        {n.author && <span>{n.author}</span>}
        {n.mine && n.id > 0 && !READ_ONLY && (
          <button
            className="nx" type="button" title={W.deleteNote} aria-label={W.deleteNote}
            onClick={(e) => { e.stopPropagation(); onDelete(n) }}
          >×</button>
        )}
      </div>
      {n.text && <div className="ntext" lang={n.lang === 'eng' ? 'en' : n.lang === 'vie' ? 'vi' : undefined}>{n.text}</div>}
      {!!n.image && (
        <a
          className="nimg-link"
          href={`${BASE}/img/${vid}/${n.id}.jpg`}
          target="_blank"
          rel="noopener"
          aria-label={W.notePicture(n.num ?? n.id)}
          onClick={(e) => e.stopPropagation()}
        >
          <img
            className="nimg"
            loading="lazy"
            alt=""
            src={String(n.image).startsWith('data:') ? String(n.image) : `${BASE}/img/${vid}/${n.id}.jpg`}
          />
        </a>
      )}
      {replies.some((r) => (r.text && r.kind !== 'status') || r.wording || (r.choices && r.choices.length) || r.say_as) && (
        <div className="replies">
          {replies.map((r, ri) => {
            const show = (r.text && r.kind !== 'status') || r.wording || (r.choices && r.choices.length) || r.say_as
            if (!show) return null
            const rp = !!(r as { __pending?: boolean }).__pending
            return (
              <div key={ri} className={`reply${rp ? ' pending' : ''}`}>
                {r.author && <b>{r.author}</b>}
                {(r.wording || (r.text && r.kind !== 'status')) && <div className="ntext">{r.wording || r.text}</div>}
                {r.choices && r.choices.length > 0 && (
                  <div className="choices">
                    {r.choices.map((c) => {
                      const on = r.chosen === c
                      return (
                        <button
                          key={c}
                          type="button"
                          className={`choice${on ? ' chosen' : ''}`}
                          disabled={READ_ONLY || n.id < 0}
                          aria-pressed={on}
                          onClick={(e) => { e.stopPropagation(); if (!READ_ONLY && n.id >= 0) onChoose(n, ri, c) }}
                        >{on ? `✓ ${c}` : c}</button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      {selected && n.id > 0 && !READ_ONLY && (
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

