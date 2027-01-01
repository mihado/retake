import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { allowNew, oldPageHref, rememberScriptLang, scriptLang as storedScriptLang, READ_ONLY } from '../config'
import { decodePeaks, getMap, getPeaks, getProject, getScript, isOffline, subscribeConnection } from '../api'
import {
  mergeWords, sceneStore, scriptQueryKey, peaksQueryKey, mapQueryKey, setLock, subscribeNamePrompt,
  useLiveNotes, useLiveWords, useLiveLocks,
  type SceneStore, type WordRow, type LockRow,
} from '../data'
import { SceneEngine, type EngineSnap } from '../engine/player'
import * as T from '../engine/timing'
import { W, UI_LANG } from '../i18n'
import type { Note, SceneInfo, SceneMap, SceneScript, ScriptResponse, Verdict, Wording } from '../types'
import type { DrawTool, Shape } from '../drawing'
import { clearNoteDraft, loadNoteDraft, saveNoteDraft } from '../drafts'
import { Header } from '../components/Header'
import { playAllEnded, playAllTake, subscribePlayAll } from '../playall'
import { prefetchNextScene } from '../prefetch'
import { ToolsColumn } from '../components/ToolsColumn'
import { StageArea } from '../components/StageArea'
import { ScriptRows } from '../components/ScriptRows'
import { NotesPanel } from '../components/NotesPanel'
import { HelpDialog } from '../components/HelpDialog'
import { NameDialog } from '../components/NameDialog'
import { WayBack } from '../components/WayBack'

type Parsed = { vid: string; tail: string[]; board?: string; filmMode: boolean; noteId: number | null; noteById: boolean; shot?: string; t: number | null; line?: string; editLine: boolean }
type SceneAddress = Omit<Parsed, 'tail'> & { lang: 'vie' | 'eng' }

function parseHash(): Parsed {
  const raw = (location.hash || '').replace(/^#/, '')
  const qi = raw.indexOf('?')
  const pathPart = qi >= 0 ? raw.slice(0, qi) : raw
  const query = qi >= 0 ? raw.slice(qi + 1) : ''
  const qs = new URLSearchParams(query)
  const segs = pathPart.split('/').filter(Boolean)
  const vid = segs[0] || ''
  const tail = segs.slice(1)
  const b = qs.get('board') || ''
  const board = /^\d+$/.test(b) ? b : undefined
  const filmMode = tail[0] === 'film'
  const noteId = tail[0] === 'note' && tail[1] != null && /^-?\d+$/.test(tail[1]) ? +tail[1] : null
  const tv = qs.get('t')
  const tn = tv != null && tv !== '' && Number.isFinite(+tv) ? +tv : null
  const shot = qs.get('shot') || undefined
  const line = qs.get('line') || undefined
  const note = qs.get('note')
  const selectedNote = noteId ?? (note && /^-?\d+$/.test(note) ? +note : null)
  return { vid, tail, board, filmMode, noteId: selectedNote, noteById: noteId == null, shot, t: tn, line, editLine: !!line && selectedNote == null && qs.get('panel') !== 'notes' }
}

function OfflineLine() {
  const off = useSyncExternalStore(subscribeConnection, isOffline, isOffline)
  if (!off) return null
  return <div className="offline-line" role="status">{W.notConnected}</div>
}

export function OldRedirect() {
  useEffect(() => {
    const href = oldPageHref(location.hash || '#/')
    // the old routes can re-render for one moment as the hash changes: only send away if still here
    const id = window.setTimeout(() => { window.location.replace(href) }, 0)
    return () => window.clearTimeout(id)
  }, [])
  return <div className="loading">{W.loading}</div>
}

export function SceneRoute() {
  const loc = useLocation()
  const parsed = useMemo(() => parseHash(), [loc.href, loc.pathname, loc.search])
  const { vid, board, filmMode: wantFilm, noteId, noteById, shot, t, line, editLine } = parsed
  const [lang, setLang] = useState<'vie' | 'eng'>(() => storedScriptLang())
  const allowed = allowNew('scene')
  const isScene = vid.startsWith('scene-')

  useEffect(() => {
    if (!allowed && isScene) window.location.replace(oldPageHref(location.hash))
  }, [allowed, isScene])

  const store = useMemo(() => (allowed && isScene ? sceneStore(vid, lang, board) : null), [allowed, isScene, vid, lang, board])
  const notes = useLiveNotes(store)
  const wordsRows = useLiveWords(store)
  const locks = useLiveLocks(store)

  const mapQ = useQuery({ queryKey: mapQueryKey, queryFn: getMap, staleTime: 30_000 })
  const projectQ = useQuery({ queryKey: ['project'], queryFn: getProject, staleTime: 30_000 })
  const scriptQ = useQuery({
    queryKey: scriptQueryKey(vid, lang, board),
    queryFn: () => getScript(vid, lang, board),
    enabled: allowed && isScene,
    staleTime: 20_000,
  })
  const peaksQ = useQuery({
    queryKey: peaksQueryKey(vid, lang, board),
    queryFn: () => getPeaks(vid, lang, board),
    enabled: allowed && isScene,
    staleTime: 20_000,
  })

  const onLang = useCallback((l: 'vie' | 'eng') => {
    rememberScriptLang(l)
    setLang(l)
  }, [])

  useEffect(() => {
    document.documentElement.lang = UI_LANG === 'pt' ? 'pt-BR' : 'en'
  }, [])

  if (!isScene) return <OldRedirect />
  if (!allowed) return <div className="loading">{W.loading}</div>
  if (scriptQ.isLoading || peaksQ.isLoading) return <div className="loading">{W.loading}<OfflineLine /></div>
  if (!scriptQ.data || !store) return <div className="loading">{W.loading}<OfflineLine /></div>

  const res = scriptQ.data
  const script = res.script
  const filmMode = wantFilm && !!script.scene?.film
  const mergedNow = mergeWords(res, wordsRows)
  const decoded = decodePeaks(peaksQ.data?.peaks)
  const shapes = new Map<string, { dur: number; peaks: number[] }>()
  for (const line of script.lines) {
    if (line.kind !== 'say' || line.translation === 'missing') continue
    const got = decoded.get(String(line.id))
    if (got) shapes.set(T.voiceKey(T.nowSaid(line, mergedNow.wording, mergedNow.verdicts)), got)
  }
  const sceneInfo = (mapQ.data?.parts || []).flatMap((p) => p.scenes).find(
    (s: SceneInfo) => s.id === script.scene?.id || `scene-${s.id.toLowerCase()}` === vid,
  ) || null

  const key = `${vid}|${lang}|${board || ''}|${filmMode ? 'film' : 'board'}|${script.translation || ''}`
  return (
    <SceneSession
      key={key}
      meta={{ vid, lang, board, filmMode, noteId, noteById, shot, t, line, editLine }}
      script={script}
      resp={res}
      merged={mergedNow}
      wordsRows={wordsRows}
      store={store}
      notes={notes}
      locks={locks}
      shapes={shapes}
      voiceAvailable={res.voice !== false && (!script.translation || res.voice === true)}
      agent={res.agent || ''}
      map={mapQ.data || null}
      sceneInfo={sceneInfo}
      projectVideos={projectQ.data?.videos || []}
      onLang={onLang}
    />
  )
}

type SessionProps = {
  meta: SceneAddress
  script: SceneScript
  resp: ScriptResponse
  merged: { wording: Record<string, Wording>; verdicts: Record<string, Verdict>; history: Record<string, { undo?: boolean; redo?: boolean }> }
  wordsRows: WordRow[]
  store: SceneStore
  notes: Note[]
  locks: LockRow[]
  shapes: Map<string, { dur: number; peaks: number[] }>
  voiceAvailable: boolean
  agent: string
  map: SceneMap | null
  sceneInfo: SceneInfo | null
  projectVideos: { id: string; title: string; latest?: number; notes?: { total?: number } }[]
  onLang: (l: 'vie' | 'eng') => void
}

function SceneSession(props: SessionProps) {
  const { meta, script, resp, wordsRows, store, notes, locks } = props
  const { vid, lang, board, filmMode, noteId } = meta
  const [engine, setEngine] = useState<SceneEngine | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [nameOpen, setNameOpen] = useState(false)
  const [sideOpen, setSideOpen] = useState(() => !!meta.line || meta.noteId != null || !window.matchMedia('(max-width: 900px)').matches)
  const [selectedNote, setSelectedNote] = useState<number | null>(null)
  const openNoteRef = useRef<(n: Note) => void>(() => {})
  const merged = useMemo(() => mergeWords(resp, wordsRows), [resp, wordsRows])
  const mergedRef = useRef(merged)
  mergedRef.current = merged
  const agent = resp.agent || ''

  useEffect(() => subscribeNamePrompt(() => setNameOpen(true)), [])

  useEffect(() => {
    const onOnline = () => { store.refetchAll().catch(() => {}) }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [store])

  useEffect(() => {
    const e = new SceneEngine({
      vid,
      data: script,
      version: 1,
      lang,
      boardVersion: board,
      verdicts: mergedRef.current.verdicts,
      wording: mergedRef.current.wording,
      shapes: props.shapes,
      notes,
      agent,
      filmMode,
      voiceAvailable: props.voiceAvailable,
      onNoteClick: (n) => openNoteRef.current(n),
      onEnded: () => playAllEnded(vid),
      onPrefetchNext: () => prefetchNextScene(vid, lang),
    })
    ;(window as unknown as { __rtEngine?: SceneEngine }).__rtEngine = e
    setEngine(e)
    return () => {
      e.destroy()
      setEngine(null)
    }
    // the engine lives for one scene/language/board/film view; refetches and saved words keep playing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vid, lang, board, filmMode, script])

  // a saved (or optimistically changed) line goes to the engine at once
  useEffect(() => {
    if (!engine) return
    engine.setWords(merged.verdicts, merged.wording)
  }, [engine, merged.verdicts, merged.wording])

  useEffect(() => {
    document.title = `${script.title} · Retake`
  }, [script.title])

  useEffect(() => {
    if (!engine) return
    engine.setNotes(notes)
  }, [engine, notes])

  const links = useMemo(() => {
    const out: { id: string; title: string; notes: number }[] = []
    const byId = new Map(props.projectVideos.map((v) => [v.id, v]))
    const boards = props.sceneInfo?.boards || []
    for (const id of boards.slice(1)) {
      const v = byId.get(id)
      const total = v?.notes?.total || 0
      if (!total) continue
      const known: Record<string, string> = {
        'uncle-memory-board': "The uncle's memory",
        'river-board': 'The old river: only say it, or show it',
      }
      const pretty = id.replace(/-board$/, '').replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
      out.push({ id, title: v?.title && v.title !== id ? v.title : (known[id] || pretty), notes: total })
    }
    for (const id of props.sceneInfo?.films || []) {
      const v = byId.get(id)
      const total = v?.notes?.total || 0
      if (!total) continue
      const base = script.title.replace(/^S\d+\w?\s*·\s*/, '')
      out.push({ id, title: `${base}, version ${v?.latest || 1}`, notes: total })
    }
    return out
  }, [props.sceneInfo, props.projectVideos, script.title])

  if (!engine) return <div className="loading">{W.loading}</div>
  return (
    <>
      <SceneView
        engine={engine}
        meta={meta}
        script={script}
        merged={merged}
        wordsRows={wordsRows}
        store={store}
        notes={notes}
        locks={locks}
        map={props.map}
        links={links}
        titleOf={(id) => props.projectVideos.find((v) => v.id === id)?.title || id}
        agent={agent}
        onLang={props.onLang}
        helpOpen={helpOpen}
        setHelpOpen={setHelpOpen}
        sideOpen={sideOpen}
        setSideOpen={setSideOpen}
        selectedNote={selectedNote}
        setSelectedNote={setSelectedNote}
        openNoteRef={openNoteRef}
        onWho={() => setNameOpen(true)}
      />
      <NameDialog open={nameOpen} onOpen={setNameOpen} />
    </>
  )
}

type ViewProps = {
  engine: SceneEngine
  meta: SceneAddress
  script: SceneScript
  merged: { wording: Record<string, Wording>; verdicts: Record<string, Verdict>; history: Record<string, { undo?: boolean; redo?: boolean }> }
  wordsRows: WordRow[]
  store: SceneStore
  notes: Note[]
  locks: LockRow[]
  map: SceneMap | null
  links: { id: string; title: string; notes: number }[]
  titleOf: (id: string) => string
  agent: string
  onLang: (l: 'vie' | 'eng') => void
  helpOpen: boolean
  setHelpOpen: (v: boolean) => void
  sideOpen: boolean
  setSideOpen: React.Dispatch<React.SetStateAction<boolean>>
  selectedNote: number | null
  setSelectedNote: (v: number | null) => void
  openNoteRef: React.MutableRefObject<(n: Note) => void>
  onWho: () => void
}

function SceneView(p: ViewProps) {
  const { engine, meta, script, merged, wordsRows, store, notes, locks, map, links, titleOf, agent, onLang } = p
  const snap: EngineSnap = useSyncExternalStore(engine.subscribe, engine.getSnapshot)
  const mainRef = useRef<HTMLDivElement | null>(null)
  const followPausedUntil = useRef(0)
  const noteApplied = useRef<string | null>(null)
  const noteAPI = useRef<{ focus: () => void; typeChar: (c: string) => void }>({ focus: () => {}, typeChar: () => {} })

  const [tool, setTool] = useState<DrawTool>('arrow')
  const [color, setColor] = useState('#FF4D3A')
  const [draftText, setDraftText] = useState('')
  const [strokes, setStrokes] = useState<Shape[]>([])
  const loadedDraftKey = useRef<string>('')
  const [urlReady, setUrlReady] = useState(false)
  const [editingLine, setEditingLine] = useState(!!meta.editLine)

  // on load, the address brings back the shot, the time and the open line
  useEffect(() => {
    if (meta.t != null && Number.isFinite(meta.t)) engine.seek(meta.t)
    else if (meta.shot) engine.selectShot(meta.shot)
    if (meta.line) engine.openLine(meta.line, false)
    setUrlReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine])

  // play all: start this scene when it is the one waiting, and follow the plan when it ends
  useEffect(() => {
    const check = () => {
      if (!playAllTake(meta.vid)) return
      let tries = 0
      const go = () => {
        if (!engine.filmMode || engine.dom?.film) { engine.play(); return }
        if (tries++ < 60) window.setTimeout(go, 50)
      }
      go()
    }
    const un = subscribePlayAll(check)
    check()
    return un
  }, [engine, meta.vid])

  // while stopped, the address keeps the scene, shot/time, selected line and note
  useEffect(() => {
    if (!urlReady || snap.playing) return
    const time = snap.filmMode ? (engine.dom?.film?.currentTime ?? engine.time) : engine.time
    const q = new URLSearchParams((location.hash.split('?')[1] || ''))
    if (snap.activeShot) q.set('shot', snap.activeShot); else q.delete('shot')
    if (Number.isFinite(time)) q.set('t', (Math.round(time * 100) / 100).toFixed(2))
    if (snap.openLineId) q.set('line', String(snap.openLineId)); else q.delete('line')
    if (snap.openLineId && !editingLine) q.set('panel', 'notes'); else q.delete('panel')
    if (p.selectedNote != null) q.set('note', String(p.selectedNote)); else q.delete('note')
    const pathPart = (location.hash || '#/').replace(/^#/, '').split('?')[0] || '/'
    const next = `#${pathPart}${q.toString() ? `?${q}` : ''}`
    if (location.hash !== next) window.history.replaceState(null, '', `${location.pathname}${location.search}${next}`)
  }, [urlReady, snap, engine, p.selectedNote, editingLine])

  const draftKey = snap.openLineId ? `line:${snap.openLineId}` : `pic:${snap.activeShot || ''}`

  // a draft belongs to the line or the picture it was typed on, and survives a reload
  useEffect(() => {
    if (snap.filmMode || snap.playing) return
    if (loadedDraftKey.current === draftKey) return
    const d = loadNoteDraft(meta.vid, meta.lang, draftKey)
    loadedDraftKey.current = draftKey
    setDraftText(d?.text || '')
    setStrokes(d?.strokes || [])
  }, [draftKey, snap.playing, snap.filmMode, meta.vid, meta.lang])

  useEffect(() => {
    if (snap.filmMode) return
    if (loadedDraftKey.current !== draftKey) return
    saveNoteDraft(meta.vid, meta.lang, draftKey, { text: draftText, strokes })
  }, [draftText, strokes, draftKey, snap.filmMode, meta.vid, meta.lang])

  p.openNoteRef.current = (n: Note) => {
    setEditingLine(false)
    p.setSideOpen(true)
    p.setSelectedNote(n.id)
    if (engine.playing) engine.pause()
    if (engine.filmMode) {
      if (n.pic && String(n.pic).startsWith('film:')) {
        if (n.t != null) engine.seek(+n.t)
      } else {
        const mark = T.noteMarks(engine.ctx(), [n])[0]
        if (mark) {
          const rows = engine.shots
          const a = rows.find((r) => mark.t >= r.t - 0.01 && mark.t < r.end + 0.01) || rows.at(-1)
          const fr = a ? engine.filmRows.find((r) => r.cellId === String(a.s.id)) : null
          if (fr && a) {
            const frac = Math.max(0, Math.min(1, (mark.t - a.t) / Math.max(0.01, a.end - a.t)))
            engine.seek(fr.start + frac * (fr.end - fr.start))
          }
        }
      }
    } else if (n.pic) {
      const spot = T.noteSpot(engine.ctx(), n)
      if (spot && spot.t != null) engine.seek(spot.t)
    } else {
      const mark = T.noteMarks(engine.ctx(), [n])[0]
      if (mark) engine.seek(mark.t)
      else if (n.t != null) engine.seek(+n.t)
    }
    engine.openLine(n.line_id == null ? null : String(n.line_id))
  }

  // #/scene-s2/note/1: open the note and go to its time once notes arrive
  useEffect(() => {
    if (meta.noteId == null || !notes.length) return
    const key = `${meta.vid}:${meta.noteById ? 'id' : 'num'}:${meta.noteId}`
    if (noteApplied.current === key) return
    const n = meta.noteById
      ? notes.find((x) => x.id === meta.noteId)
      : notes.find((x) => x.num === meta.noteId) ?? notes.find((x) => x.id === meta.noteId)
    if (!n) return
    noteApplied.current = key
    p.openNoteRef.current(n)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.noteId, meta.noteById, meta.vid, notes])

  const sceneId = script.scene?.id || ''
  const lockRow = locks.find((l) => l.id === sceneId)
  const mapLock = (map?.parts || []).flatMap((part) => part.scenes).find((s) => s.id === sceneId)?.lock || ''
  const lockValue = (lockRow?.lock ?? mapLock) || script.scene?.lock || ''
  const onLock = (choice: string) => {
    if (!sceneId) return
    setLock(store, sceneId, choice).catch(() => {})
    if (choice === 'not yet') noteAPI.current.focus()
  }

  // keys: space/K play, arrows one picture (shift: one second), P previous change, N signs, ? help,
  // and stopped typing (not on a line's box) starts a note on this picture
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && t.closest('input, textarea, select, [contenteditable="true"]')) return
      if (e.defaultPrevented) return
      if (document.querySelector('[role="dialog"]')) return
      const onControl = !!(t && t.closest('button, a, summary, [role="menuitem"]'))
      const k = e.key
      if (k === ' ') {
        if (onControl) return
        e.preventDefault()
        engine.toggle()
        return
      }
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        e.preventDefault()
        const d = k === 'ArrowRight' ? 1 : -1
        if (e.shiftKey) {
          const cur = engine.filmMode ? engine.filmTime() : engine.time
          const dur = engine.filmMode ? (engine.filmDur || engine.total) : engine.total
          engine.seek(Math.max(0, Math.min(Math.max(0, dur - 0.01), cur + d)))
        } else {
          engine.stepPicture(d)
        }
        return
      }
      if (k === 'Escape' && p.sideOpen && window.matchMedia('(max-width: 900px)').matches) {
        e.preventDefault()
        p.setSideOpen(false)
        return
      }
      // any letter (and ?) while stopped starts a note on this picture; signs, changes and help are in the menu
      if (!READ_ONLY && k.length === 1 && !snap.playing && snap.openLineId == null) {
        e.preventDefault()
        noteAPI.current.typeChar(k)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine, p, snap.filmMode, snap.playing, snap.openLineId])

  // scroll the script with the played shot (until the reader scrolls by hand)
  useEffect(() => {
    const box = mainRef.current
    if (!box) return
    const pause = () => { followPausedUntil.current = performance.now() + 5000 }
    box.addEventListener('wheel', pause, { passive: true })
    box.addEventListener('touchmove', pause, { passive: true })
    return () => {
      box.removeEventListener('wheel', pause)
      box.removeEventListener('touchmove', pause)
    }
  }, [])

  useLayoutEffect(() => {
    if (!snap.playing || !snap.activeShot) return
    if (performance.now() < followPausedUntil.current) return
    const box = mainRef.current
    if (!box || box.scrollHeight <= box.clientHeight + 4) return
    const row = box.querySelector(`[data-shot="${CSS.escape(snap.activeShot)}"]`) as HTMLElement | null
    const stick = box.querySelector('.bstick') as HTMLElement | null
    if (!row || !stick) return
    const br = box.getBoundingClientRect()
    const rr = row.getBoundingClientRect()
    const top = br.top + stick.offsetHeight + 6
    const bottom = br.bottom - 10
    if (rr.top < top) box.scrollBy({ top: rr.top - top, behavior: 'smooth' })
    else if (rr.bottom > bottom) box.scrollBy({ top: rr.bottom - bottom, behavior: 'smooth' })
  }, [snap.activeShot, snap.playing])

  // a selected note's saved drawing is shown on the picture it belongs to (board or film)
  let savedStrokes: Shape[] = []
  const selNote = p.selectedNote != null ? notes.find((n) => n.id === p.selectedNote) : null
  if (selNote?.drawing?.length) {
    if (snap.filmMode) {
      const fid = script.scene?.film?.id || ''
      if (String(selNote.pic || '').startsWith('film:')) {
        if (String(selNote.pic) === `film:${fid}`) savedStrokes = selNote.drawing
      } else if (String(selNote.shot ?? '') === snap.activeShot) savedStrokes = selNote.drawing
    } else if (selNote.pic) {
      const a = T.shotNow(engine.shots, engine.time)
      if (a) {
        const spot = T.noteSpot(engine.ctx(), selNote)
        const k = Math.max(0, T.pictureIndex(a, engine.time))
        if (spot && spot.cell && String(spot.cell.id) === String(a.s.id) && spot.k === k) savedStrokes = selNote.drawing
      }
    } else if (selNote.line_id == null || String(selNote.line_id) === String(snap.openLineId ?? '')) {
      savedStrokes = selNote.drawing
    }
  }

  const fixedNotes = notes.filter((n) => n.status === 'fixed').sort((a, b) => a.id - b.id)
  const curFixIdx = p.selectedNote != null ? fixedNotes.findIndex((n) => n.id === p.selectedNote) : -1
  const stepFix = (dir: number) => {
    if (!fixedNotes.length) return
    let i = curFixIdx
    if (i < 0) i = dir < 0 ? fixedNotes.length - 1 : 0
    else i = Math.max(0, Math.min(fixedNotes.length - 1, i + dir))
    p.openNoteRef.current(fixedNotes[i])
  }
  const fixes = fixedNotes.length ? {
    total: fixedNotes.length,
    index: curFixIdx,
    onPrev: () => stepFix(-1),
    onNext: () => stepFix(1),
    onShow: () => stepFix(0),
  } : undefined
  const onStatusDone = (n: Note, status: string) => {
    if (status !== 'approved') return
    const remaining = fixedNotes.filter((x) => x.id !== n.id)
    if (!remaining.length) return
    const next = fixedNotes.slice(curFixIdx + 1).find((x) => x.id !== n.id) || remaining[0]
    p.openNoteRef.current(next)
  }

  return (
    <>
      <div className={`shell${p.sideOpen ? ' side-open' : ' no-side'}`}>
        <Header
          script={script}
          map={map}
          engine={engine}
          snap={snap}
          vid={meta.vid}
          lang={meta.lang}
          onLang={onLang}
          sideOpen={p.sideOpen}
          onToggleSide={() => p.setSideOpen((v) => !v)}
          onHelp={() => p.setHelpOpen(true)}
          lockValue={lockValue}
          onLock={onLock}
          onWho={p.onWho}
          fixes={fixes}
        />
        <OfflineLine />
        <div className="shell-grid">
          <ToolsColumn
            pt={UI_LANG === 'pt'}
            tool={tool}
            color={color}
            onTool={setTool}
            onColor={setColor}
            onUndo={() => setStrokes((s) => s.slice(0, -1))}
            canUndo={strokes.length > 0}
            disabled={READ_ONLY}
          />
          <main className="main-col" ref={mainRef}>
            <StageArea
              engine={engine}
              snap={snap}
              script={script}
              onHelp={() => p.setHelpOpen(true)}
              tool={tool}
              color={color}
              strokes={strokes}
              savedStrokes={savedStrokes}
              onStrokes={setStrokes}
              onStartDrawing={() => { engine.openLine(null); p.setSelectedNote(null) }}
              canDraw={!READ_ONLY}
            />
            <ScriptRows
              script={script}
              vid={meta.vid}
              snap={snap}
              engine={engine}
              notes={notes}
              verdicts={merged.verdicts}
              wording={merged.wording}
              agent={agent}
              onSelectLine={(id) => {
                p.setSelectedNote(null)
                setEditingLine(true)
                p.setSideOpen(true)
                engine.openLine(id, true)
              }}
              onOpenNote={(n) => p.openNoteRef.current(n)}
            />
          </main>
          {p.sideOpen && <button className="side-backdrop" type="button" aria-label={W.closeNotes} onClick={() => p.setSideOpen(false)} />}
          <NotesPanel
            store={store}
            script={script}
            agent={agent}
            vid={meta.vid}
            lang={meta.lang}
            board={meta.board}
            engine={engine}
            snap={snap}
            links={links}
            titleOf={titleOf}
            onStatusDone={onStatusDone}
            selectedNote={p.selectedNote}
            editingLine={editingLine}
            setEditingLine={setEditingLine}
            setSelectedNote={p.setSelectedNote}
            verdicts={merged.verdicts}
            wording={merged.wording}
            wordsRows={wordsRows}
            notes={notes}
            draftText={draftText}
            setDraftText={setDraftText}
            strokes={strokes}
            setStrokes={setStrokes}
            draftKey={draftKey}
            noteAPI={noteAPI}
            onSelectNote={(n) => p.openNoteRef.current(n)}
            onCloseSide={() => p.setSideOpen(false)}
          />
        </div>
      </div>
      <HelpDialog open={p.helpOpen} onOpen={p.setHelpOpen} />
      <WayBack />
    </>
  )
}
