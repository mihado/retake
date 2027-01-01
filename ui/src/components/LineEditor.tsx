import { useEffect, useRef, useState } from 'react'
import type { Line, SceneScript, Verdict, Wording } from '../types'
import type { SceneEngine } from '../engine/player'
import type { OutboxEntry, SceneStore, WordRow } from '../data'
import { promptName, saveWords, undoRedo } from '../data'
import * as drafts from '../drafts'
import * as T from '../engine/timing'
import { W } from '../i18n'

type Props = {
  script: SceneScript
  vid: string
  lang: 'vie' | 'eng'
  line: Line
  wording: Record<string, Wording>
  verdicts: Record<string, Verdict>
  wordRow?: WordRow
  engine: SceneEngine
  store: SceneStore
  outbox: OutboxEntry[]
  onClose: () => void
}

export function LineEditor({ script, vid, lang, line, wording, verdicts, wordRow, engine, store, outbox, onClose }: Props) {
  const original = T.nowText(line, wording, verdicts, script.translation)
  const [text, setText] = useState(() => drafts.loadLineDraft(vid, lang, String(line.id)) ?? original)
  const [busy, setBusy] = useState(false)
  const taRef = useRef<HTMLTextAreaElement | null>(null)
  const lineId = String(line.id)

  useEffect(() => {
    setText(drafts.loadLineDraft(vid, lang, lineId) ?? T.nowText(line, wording, verdicts, script.translation))
    const t = window.setTimeout(() => { taRef.current?.focus(); const v = taRef.current?.value || ''; taRef.current?.setSelectionRange(v.length, v.length) }, 30)
    return () => window.clearTimeout(t)
    // when another line is chosen the editor starts again from the server words (or its draft)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineId])

  // once the server has the words and they match what is in the box, the draft is done
  useEffect(() => {
    const d = drafts.loadLineDraft(vid, lang, lineId)
    if (d != null && !outbox.some((e) => e.path.includes('/api/wording/'))) {
      if (original.trim() === d.trim()) drafts.clearLineDraft(vid, lang, lineId)
    }
  }, [original, outbox, vid, lang, lineId])

  const onChange = (v: string) => {
    setText(v)
    if (v.trim() === original.trim()) drafts.clearLineDraft(vid, lang, lineId)
    else drafts.saveLineDraft(vid, lang, lineId, v)
  }

  const saveAndPlay = async () => {
    const own = text.trim()
    if (!own || busy) return
    const a = await promptName()
    if (!a) return
    const row: WordRow = wordRow || { id: lineId, own: '', verdict: '', sig: '', vsig: '', undo: false, redo: false }
    const lineText = line.text || ''
    const nextWording: Record<string, Wording> = {
      ...wording,
      [lineId]: { ...(wording[lineId] || {}), own: own === lineText ? '' : own },
    }
    // the words are heard at once: the engine takes them before the server answers
    engine.setWords(verdicts, nextWording)
    const rowTimed = engine.timed.find((r) => String(r.x.id) === lineId)
    const start = rowTimed?.start ?? 0
    engine.seek(start)
    if (!engine.filmMode) engine.play()
    setBusy(true)
    saveWords(store, row, own, lineText)
      .then(() => { setBusy(false) })
      .catch(() => { setBusy(false) })
  }

  const giveUp = () => {
    drafts.clearLineDraft(vid, lang, lineId)
    setText(original)
    onClose()
  }

  const history = async (back: boolean) => {
    if (!wordRow || busy) return
    setBusy(true)
    try { await undoRedo(store, wordRow, back) } finally { setBusy(false) }
  }

  const pending = outbox.filter((e) => e.path.includes('/api/wording/') || e.path.includes('/api/undo/') || e.path.includes('/api/redo/'))
  const canUndo = !!wordRow?.undo
  const canRedo = !!wordRow?.redo
  const shotOfLine = engine.shots.find((a) => (a.s.lines || []).map(String).includes(lineId))

  return (
    <div className="card lineedit" data-line={lineId}>
      <div className="le-head">
        <span className="le-title">{W.editLine}{shotOfLine ? ` · ${W.shot(String(shotOfLine.s.num ?? ''))}` : ''}</span>
        <span style={{ flex: 1 }} />
        <button
          className="btn small" type="button" title={`${W.undoBtn} (⌘Z)`} aria-label={W.undoBtn}
          disabled={!canUndo || busy} onClick={() => history(true)}
        >{W.undoBtn}</button>
        <button
          className="btn small" type="button" title={`${W.redoBtn} (⇧⌘Z)`} aria-label={W.redoBtn}
          disabled={!canRedo || busy} onClick={() => history(false)}
        >{W.redoBtn}</button>
        <button className="le-x" type="button" aria-label={W.close} title={W.close} onClick={giveUp}>×</button>
      </div>
      <textarea
        ref={taRef}
        className="le-input"
        rows={2}
        value={text}
        spellCheck={false}
        aria-label={W.editLine}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveAndPlay() }
          else if (e.key === 'Escape') { e.preventDefault(); giveUp() }
        }}
      />
      <div className="le-foot">
        <span className="le-hint">
          {pending.length ? (pending[0].error ? `${W.retrying}` : W.saving) : W.enterHint}
        </span>
        <span style={{ flex: 1 }} />
        <button className="btn small primary" type="button" disabled={!text.trim() || busy} onClick={saveAndPlay}>
          {W.savePlay}
        </button>
      </div>
    </div>
  )
}
