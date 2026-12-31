import { useEffect, useMemo, useState } from 'react'
import { eq, or, useLiveQuery } from '@tanstack/react-db'
import type { Note, SceneScript } from '../types'
import type { SceneEngine, EngineSnap } from '../engine/player'
import { W } from '../i18n'
import * as T from '../engine/timing'

type Col = ReturnType<typeof import('../db').notesCollection>

type Props = {
  col: Col
  script: SceneScript
  agent: string
  vid: string
  engine: SceneEngine
  snap: EngineSnap
  links: { id: string; title: string; notes: number }[]
  selectedNote: number | null
  onSelectNote: (n: Note | null) => void
}

const NOTE_COL: Record<string, string> = { open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' }

export function NotesPanel({ col, script, agent, vid, engine, snap, links, selectedNote, onSelectNote }: Props) {
  const [tab, setTab] = useState<'todo' | 'fixed' | 'all'>('todo')
  const allQ = useLiveQuery({ query: (q) => q.from({ note: col }) })
  const openQ = useLiveQuery({ query: (q) => q.from({ note: col }).where(({ note }) => eq(note.status, 'open')) })
  const stillQ = useLiveQuery({ query: (q) => q.from({ note: col }).where(({ note }) => eq(note.status, 'still_there')) })
  const fixedQ = useLiveQuery({ query: (q) => q.from({ note: col }).where(({ note }) => eq(note.status, 'fixed')) })
  const approvedQ = useLiveQuery({ query: (q) => q.from({ note: col }).where(({ note }) => eq(note.status, 'approved')) })
  const todoQ = useLiveQuery({
    query: (q) => q.from({ note: col }).where(({ note }) => or(eq(note.status, 'open'), eq(note.status, 'still_there'))),
  })

  const all = useMemo(() => [...((allQ.data || []) as Note[])].sort((a, b) => (a.num ?? a.id) - (b.num ?? b.id)), [allQ.data])
  useEffect(() => {
    if (selectedNote == null) return
    const n = all.find((x) => x.id === selectedNote)
    if (!n) return
    const going = n.status === 'open' || n.status === 'still_there'
    const done = n.status === 'fixed' || n.status === 'approved'
    if (tab === 'todo' && !going) setTab('all')
    else if (tab === 'fixed' && !done) setTab('all')
  }, [selectedNote, all, tab])
  const todoCount = Math.max((todoQ.data || []).length, (openQ.data || []).length + (stillQ.data || []).length)
  const fixedCount = (fixedQ.data || []).length + (approvedQ.data || []).length
  const shown = tab === 'todo'
    ? all.filter((n) => n.status === 'open' || n.status === 'still_there')
    : tab === 'fixed'
      ? all.filter((n) => n.status === 'fixed' || n.status === 'approved')
      : all

  // the moment the compose card speaks about (the shot and picture under the playhead)
  const ctx = engine.ctx()
  const shots = T.shotsAt(ctx)
  const t = snap.filmMode ? engine.filmTime() : engine.time
  const a = T.shotNow(shots, t)
  const moment = a ? (() => {
    const k = Math.max(0, T.pictureIndex(a, t))
    return `${W.shot(String(a.s.num ?? ''))}, ${W.picture} ${k + 1}, ${clockTenth(t)}`
  })() : ''

  return (
    <aside className="side" aria-label={W.notes}>
      {links.map((l) => (
        <button
          key={l.id}
          className="asklink"
          type="button"
          onClick={() => { location.hash = `#/${l.id}` }}
        >{W.oldNotes(l.title, l.notes)}</button>
      ))}
      <div className="card compose">
        <div className="when"><span className="moment">{moment}</span></div>
        <div className="placeholder">{W.askBox(askWho(script, engine.notes, agent))}</div>
      </div>
      <div className="listhead">
        <h2>{W.notes}</h2>
        <span style={{ flex: 1 }} />
        <div className="tabs" role="tablist" aria-label={W.notes}>
          {([
            ['todo', W.toDo, todoCount],
            ['fixed', W.fixed, fixedCount],
            ['all', W.all, all.length],
          ] as const).map(([k, label, count]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={tab === k ? 'on' : ''}
              onClick={() => setTab(k)}
            >{label}{count > 0 && <span className="cnt">{count}</span>}</button>
          ))}
        </div>
      </div>
      <div className="notes">
        {shown.length === 0 ? (
          <div className="nonotes">{W.nothingForYou}</div>
        ) : shown.map((n) => (
          <NoteCard key={n.id} n={n} selected={selectedNote === n.id} onClick={() => onSelectNote(n)} />
        ))}
      </div>
    </aside>
  )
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

function NoteCard({ n, selected, onClick }: { n: Note; selected: boolean; onClick: () => void }) {
  const replies = (n.replies || []).filter((r) => (r.text && r.kind !== 'status') || r.wording || (r.choices && r.choices.length) || (r.say_as))
  return (
    <div
      className={`note${selected ? ' picked' : ''}`}
      style={selected ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent)' } : undefined}
      onClick={onClick}
    >
      <div className="nmeta">
        <span className="num" style={{ background: NOTE_COL[n.status || ''] || 'var(--accent)' }}>{n.num ?? n.id}</span>
        {n.status && <span className={`label ${n.status}`}>{statusLabel(n.status)}</span>}
        {n.author && <span>{n.author}</span>}
      </div>
      {n.text && <div className="ntext">{n.text}</div>}
      {replies.length > 0 && (
        <div className="replies">
          {replies.map((r, i) => (
            <div key={i} className="reply">
              {r.author && <b>{r.author}</b>}
              {(r.wording || r.text) && <div className="ntext">{r.wording || r.text}</div>}
              {r.choices && r.choices.length > 0 && (
                <div className="choices">
                  {r.choices.map((c) => (
                    <span key={c} className={`choice${r.chosen === c ? ' chosen' : ''}`}>{c}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

