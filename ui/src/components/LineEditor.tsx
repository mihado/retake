import { useEffect, useRef, useState } from 'react'
import type { Line, SceneScript, Verdict, Wording } from '../types'
import type { SceneEngine } from '../engine/player'
import type { OutboxEntry, SceneStore, WordRow } from '../data'
import { promptName, saveWords, undoRedo } from '../data'
import { getScript } from '../api'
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

type Conflict = { theirs: string; yours: string }

export function LineEditor({ script, vid, lang, line, wording, verdicts, wordRow, engine, store, outbox, onClose }: Props) {
  const original = T.nowText(line, wording, verdicts, script.translation)
  const [text, setText] = useState(() => drafts.loadLineDraft(vid, lang, String(line.id)) ?? original)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState<Conflict | null>(null)
  const taRef = useRef<HTMLTextAreaElement | null>(null)
  const busyRef = useRef(false)
  // the words this edit is based on: what the person saw when they opened the line
  const baseRef = useRef(original)
  const lineId = String(line.id)

  useEffect(() => {
    setText(drafts.loadLineDraft(vid, lang, lineId) ?? T.nowText(line, wording, verdicts, script.translation))
    baseRef.current = T.nowText(line, wording, verdicts, script.translation)
    setConflict(null)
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

  const freshText = (fresh: Awaited<ReturnType<typeof getScript>>): string | null => {
    const fl = fresh.script.lines.find((x) => String(x.id) === lineId)
    if (!fl) return null
    return T.nowText(fl, fresh.wording || {}, fresh.verdicts || {}, fresh.script.translation)
  }

  const saveAndPlay = async (baseOverride?: string) => {
    const own = text.trim()
    if (!own || busyRef.current) return
    const a = await promptName()
    if (!a) return
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      let base = baseRef.current
      if (baseOverride == null) {
        // the wording API has no "based on" conflict answer: compare with the server just before sending
        try {
          const fresh = await getScript(vid, lang, store.board)
          const cur = freshText(fresh)
          const mineFinal = own === (line.text || '') ? (line.text || '') : own
          if (cur != null && T.same(cur) !== T.same(baseRef.current) && T.same(cur) !== T.same(mineFinal)) {
            setConflict({ theirs: cur, yours: own })
            return
          }
          if (cur != null) base = cur
        } catch { /* the server cannot tell just now: send the base we know */ }
      } else {
        base = baseOverride
      }
      setConflict(null)
      const row: WordRow = wordRow || { id: lineId, own: '', verdict: '', sig: '', vsig: '', undo: false, redo: false }
      const lineText = line.text || ''
      const normalized = own === lineText ? '' : own
      const nextWording: Record<string, Wording> = {
        ...wording,
        [lineId]: { ...(wording[lineId] || {}), own: normalized },
      }
      // the words are heard at once: the engine takes them before the server answers
      engine.setWords(verdicts, nextWording)
      const rowTimed = engine.timed.find((r) => String(r.x.id) === lineId)
      const start = rowTimed?.start ?? 0
      engine.seek(start)
      if (!engine.filmMode) engine.play()
      baseRef.current = own
      await saveWords(store, row, own, lineText, base).catch(() => {})
      busyRef.current = false
      setBusy(false)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const useTheirs = () => {
    if (!conflict) return
    drafts.clearLineDraft(vid, lang, lineId)
    setText(conflict.theirs)
    baseRef.current = conflict.theirs
    setConflict(null)
  }
  const useMine = () => {
    if (!conflict) return
    const base = conflict.theirs
    setConflict(null)
    void saveAndPlay(base)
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
      {conflict && (
        <div className="le-conflict" role="alertdialog" aria-label={W.lineConflict}>
          <p className="le-conflict-head">{W.lineConflict}</p>
          <div className="le-conflict-col"><b>{W.theirs}</b><p>{conflict.theirs}</p></div>
          <div className="le-conflict-col"><b>{W.yours}</b><p>{conflict.yours}</p></div>
          <div className="le-conflict-actions">
            <button className="btn small" type="button" onClick={useTheirs}>{W.useTheirs}</button>
            <button className="btn small primary" type="button" onClick={useMine}>{W.useMine}</button>
          </div>
        </div>
      )}
      <textarea
        ref={taRef}
        className="le-input"
        rows={2}
        value={text}
        spellCheck={false}
        aria-label={W.editLine}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229 || (e.nativeEvent as KeyboardEvent).keyCode === 229) return
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveAndPlay() }
          else if (e.key === 'Escape') { e.preventDefault(); giveUp() }
        }}
      />
      <div className="le-foot">
        <span className="le-hint">
          {pending.length ? (pending[0].error ? `${W.retrying}` : W.saving) : W.enterHint}
        </span>
        <span style={{ flex: 1 }} />
        <button className="btn small primary" type="button" disabled={!text.trim() || busy} onClick={() => saveAndPlay()}>
          {W.savePlay}
        </button>
      </div>
    </div>
  )
}
