import { useEffect, useRef, useState } from 'react'
import type { Line, SceneScript, Verdict, Wording } from '../types'
import type { SceneEngine } from '../engine/player'
import type { OutboxEntry, SceneStore, WordRow } from '../data'
import { promptName, saveTakeNo, saveVerdict, saveWords, undoRedo } from '../data'
import { fetchVoice, getScript } from '../api'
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
  const [playing, setPlaying] = useState('')
  const audioRef = useRef<HTMLAudioElement | null>(null)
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
      const row: WordRow = wordRow || { id: lineId, own: '', verdict: '', take: 0, sig: '', vsig: '', undo: false, redo: false }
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

  const w = wording[lineId] || {}
  const changed = T.changed(line, script.translation)
  const oldWords = T.oldWords(line)
  const currentOwn = w.own || ''
  const currentTake = (wordRow?.take ?? w.take ?? Number(line.take)) || 0
  type Version = { key: string; name: string; words: string; kind: 'old' | 'new' | 'own' | 'cut' }
  const versions: Version[] = []
  const put = (words: string, name: string, key: string, kind: Version['kind']) => {
    if (!T.same(words) || versions.some((v) => T.same(v.words) === T.same(words))) return
    versions.push({ key, name, words, kind })
  }
  if (line.kind === 'cut') {
    put(oldWords, W.vOld, 'old', 'old')
  } else {
    if (changed) { put(oldWords, W.vOld, 'old', 'old'); put(line.text || '', W.vNew, 'new', 'new') }
    else put(line.text || '', W.vScript, 'script', 'new')
    for (const e of line.earlier || []) put(e.was || '', W.vOld, 'old-earlier', 'old')
    for (const words of w.earlier || []) if (T.same(words) !== T.same(w.say_as)) put(words, W.vYou, 'own-earlier', 'own')
    if (currentOwn) put(currentOwn, W.vYou, 'own', 'own')
    for (const words of [currentOwn, (line.earlier || []).map((e) => e.was || '').at(-1) || '']) {
      if (words && T.same(words) === T.same(T.nowText(line, wording, verdicts, script.translation)) && !currentOwn) put(words, W.now, 'script-now', 'new')
    }
  }
  const chosenKey = (): string => {
    if (line.kind === 'cut') return verdicts[lineId]?.verdict === 'old' ? 'old' : ''
    if (currentOwn) return 'own'
    if (changed) return verdicts[lineId]?.verdict === 'old' ? 'old' : verdicts[lineId]?.verdict === 'good' ? 'new' : ''
    return 'script'
  }
  const chosenNow = chosenKey()
  const isChosen = (v: Version) => {
    if (line.kind === 'cut') return chosenNow === v.key
    if (currentOwn) return T.same(v.words) === T.same(currentOwn)
    if (changed) return v.key === 'old' ? verdicts[lineId]?.verdict === 'old' : v.key === 'new' ? verdicts[lineId]?.verdict === 'good' : false
    return v.key === 'script' || v.key === 'old' ? T.same(v.words) === T.same(line.text || '') : false
  }

  const takeVersion = async (v: Version) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      const row: WordRow = wordRow || { id: lineId, own: '', verdict: '', take: currentTake, sig: '', vsig: '', undo: false, redo: false }
      const lineText = line.text || ''
      if (line.kind === 'cut') {
        await saveVerdict(store, row, v.key === 'old' ? 'old' : 'good')
      } else if (changed && v.kind === 'old' && T.same(v.words) === T.same(oldWords)) {
        await saveWords(store, row, '', lineText)
        await saveVerdict(store, row, 'old')
      } else if (v.kind === 'new' && T.same(v.words) === T.same(lineText)) {
        await saveWords(store, row, '', lineText)
        if (changed) await saveVerdict(store, row, 'good')
      } else {
        await saveWords(store, row, v.words, lineText)
        if (changed) await saveVerdict(store, row, null)
      }
      drafts.clearLineDraft(vid, lang, lineId)
      setText(T.same(v.words) === T.same(lineText) ? lineText : v.words)
      baseRef.current = T.same(v.words) === T.same(lineText) ? lineText : v.words
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const hear = async (v: Version) => {
    const key = `${v.key}:${v.words}`
    if (playing === key) { audioRef.current?.pause(); setPlaying(''); return }
    const req = v.kind === 'old' ? { line: lineId, which: 'old' as const }
      : v.kind === 'new' && T.same(v.words) === T.same(line.text || '') ? { line: lineId, which: 'new' as const, take: currentTake }
        : { line: lineId, which: 'text' as const, text: v.words, take: T.same(v.words) === T.same(currentOwn) ? currentTake : 0 }
    try {
      const made = await fetchVoice(vid, 1, lang, store.board, req)
      audioRef.current?.pause()
      const a = new Audio(made.url)
      audioRef.current = a
      a.onended = a.onpause = () => setPlaying('')
      setPlaying(key)
      a.play().catch(() => setPlaying(''))
    } catch { setPlaying('') }
  }

  const anotherTake = async () => {
    if (busyRef.current) return
    const row: WordRow = wordRow || { id: lineId, own: '', verdict: '', take: currentTake, sig: '', vsig: '', undo: false, redo: false }
    const nextTake = Math.max(0, currentTake + 1)
    busyRef.current = true
    setBusy(true)
    try {
      await saveTakeNo(store, row, nextTake)
      const base = T.nowSaid(line, wording, verdicts)
      try {
        const made = await fetchVoice(vid, 1, lang, store.board, { ...base, take: nextTake })
        audioRef.current?.pause()
        const a = new Audio(made.url)
        audioRef.current = a
        a.onended = a.onpause = () => setPlaying('')
        setPlaying(`take:${nextTake}`)
        a.play().catch(() => setPlaying(''))
      } catch { /* the take number is kept even if no voice now */ }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <div className="card lineedit" data-line={lineId}>
      <button className="le-back btn small ghost" type="button" onClick={onClose}>← {W.backToNotes}</button>
      <div className="le-head">
        <h2 className="le-title">{W.editLine}{shotOfLine ? ` · ${W.shot(String(shotOfLine.s.num ?? ''))}` : ''}</h2>
        <span style={{ flex: 1 }} />
        <button
          className="btn small" type="button" title={`${W.undoBtn} (⌘Z)`} aria-label={W.undoBtn}
          disabled={!canUndo || busy} onClick={() => history(true)}
        >{W.undoBtn}</button>
        <button
          className="btn small" type="button" title={`${W.redoBtn} (⇧⌘Z)`} aria-label={W.redoBtn}
          disabled={!canRedo || busy} onClick={() => history(false)}
        >{W.redoBtn}</button>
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
        <span className="le-hint" role="status">
          {pending.length ? (pending[0].error ? W.retrying : W.saving) : W.enterHint}
        </span>
        <button className="btn small primary" type="button" disabled={!text.trim() || busy} onClick={() => saveAndPlay()}>
          {W.savePlay}
        </button>
      </div>
      <details className="le-history">
        <summary>{W.lineHistory}</summary>
        <div className="le-versions" aria-label={W.versionsOfLine}>
          <div className="le-versions-head">
            <b>{W.versionsOfLine}</b>
            <span className="le-take">{W.voiceTake(currentTake)}</span>
            <button className="btn small" type="button" disabled={busy} onClick={anotherTake}>{W.anotherTake}</button>
          </div>
          {versions.map((v, vi) => (
            <div className={`le-ver${isChosen(v) ? ' on' : ''}`} key={`${v.key}:${vi}`} data-version={v.key}>
              <button
                className="le-ver-hear" type="button" title={`${W.listen} — ${v.name}`}
                aria-label={`${W.listen}: ${v.name}`}
                onClick={() => hear(v)}
              >{playing === `${v.key}:${v.words}` ? '❚❚' : '▶'}</button>
              <div className="le-ver-txt"><small>{v.name}</small><span>{v.words}</span></div>
              <button
                className={`btn small${isChosen(v) ? ' primary' : ''}`} type="button"
                aria-pressed={isChosen(v)} aria-label={`${W.useVersion}: ${v.name}`} disabled={busy}
                onClick={() => takeVersion(v)}
              >{isChosen(v) ? `✓ ${W.useVersion}` : W.useVersion}</button>
            </div>
          ))}
          {w.say_as && <div className="le-sayas"><span>{W.saidAs}: </span>{w.say_as}</div>}
        </div>
      </details>
    </div>
  )
}
