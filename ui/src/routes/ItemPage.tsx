import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { ArrowUp, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, PanelRight } from 'lucide-react'
import { apiGet, getFilm, getListData, getProject, getWave } from '../api'
import {
  addNote, bringBackItem, bringBackNote, chooseReply, deleteNote, discardItem, discardNote, editNote, promptName, replyNote,
  sceneStore, setAnswer, setNoteStatus, subscribeNamePrompt,
  useLiveNotes, useLiveAnswers, useOutbox, type AnswerRow, type SceneStore,
} from '../data'
import { W, LANGS, UI_LANG } from '../i18n'
import { allowNew, BASE, browserId, oldPageHref, READ_ONLY, rememberScriptLang, ROOT_HREF, scriptLang as storedScriptLang } from '../config'
import { cancelPlayAll } from '../playall'
import type { Note, WaveData } from '../types'
import * as T from '../engine/timing'
import { snapshotPicture, snapshotVideo, type DrawTool, type Shape } from '../drawing'
import { clearNoteDraft, loadNoteDraft, saveNoteDraft } from '../drafts'
import { ButtonGroup } from '../components/ButtonGroup'
import { ToolsColumn } from '../components/ToolsColumn'
import { NoteCard } from '../components/NotesPanel'
import { HelpDialog } from '../components/HelpDialog'
import { NameDialog } from '../components/NameDialog'
import { WayBack } from '../components/WayBack'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../components/ui/dropdown-menu'

type Ver = { v: number; fps?: number; width?: number; height?: number; duration?: number; langs?: string[]; audio?: boolean; ready?: boolean; poster?: number; film?: boolean; script?: boolean }
type Vid = { id: string; title: string; latest?: number; kind?: string; versions?: Ver[]; notes?: { total?: number } }
type Film = { shots: [number, string][]; lines: [number, number][]; texts: string[] }

const fmtT = (t: number) => `${Math.floor((t || 0) / 60)}:${(Math.max(0, t || 0) % 60).toFixed(1).padStart(4, '0')}`
const clock = (t: number) => `${Math.floor((t || 0) / 60)}:${String(Math.floor((t || 0) % 60)).padStart(2, '0')}`
const NOTE_COL: Record<string, string> = { open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' }

function parseHash() {
  const raw = (location.hash || '').replace(/^#/, '')
  const qi = raw.indexOf('?')
  const qs = new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : '')
  const segs = raw.split('?')[0].split('/').filter(Boolean)
  const vid = segs[0] || ''
  let version: number | null = null
  let noteId: number | null = null
  for (let i = 1; i < segs.length; i++) {
    if (/^v\d+$/.test(segs[i])) version = +segs[i].slice(1)
    if (segs[i] === 'note' && segs[i + 1] != null && /^-?\d+$/.test(segs[i + 1])) noteId = +segs[i + 1]
  }
  const tv = qs.get('t')
  const t = tv != null && tv !== '' && Number.isFinite(+tv) ? +tv : null
  return { vid, version, noteId, t, isScene: vid.startsWith('scene-') }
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

export function ItemRoute() {
  const loc = useLocation()
  const parsed = useMemo(() => parseHash(), [loc.href, loc.pathname, loc.search])
  const projectQ = useQuery({ queryKey: ['project'], queryFn: getProject, staleTime: 20_000 })
  if (parsed.isScene) return <OldRedirect />
  if (projectQ.isLoading) return <div className="loading">{W.loading}</div>
  const video = (projectQ.data?.videos || []).find((v) => v.id === parsed.vid) as Vid | undefined
  if (!video || (video.kind !== 'film' && video.kind !== 'picture')) return <OldRedirect />
  const key = `${parsed.vid}|${parsed.version ?? 'latest'}|${parsed.noteId ?? ''}`
  return <ItemPage key={key} video={video} parsed={parsed} />
}

function ItemPage({ video, parsed }: { video: Vid; parsed: { vid: string; version: number | null; noteId: number | null; t?: number | null } }) {
  const vid = parsed.vid
  const kind = video.kind === 'picture' ? 'picture' : 'clip'
  const listQ = useQuery({ queryKey: ['list'], queryFn: getListData, staleTime: 5000 })
  const projectQ = useQuery({ queryKey: ['project'], queryFn: getProject, staleTime: 20_000 })
  const listRow = useMemo(() => {
    const d = listQ.data
    if (!d) return undefined
    const rows = [...(d.items || []), ...(d.older || []), ...(d.replaced || []), ...(d.discarded || []), ...(d.main ? [d.main] : [])]
    return rows.find((r) => r.id === vid)
  }, [listQ.data, vid])
  const title = listRow?.title || video.title || vid
  const versions = useMemo(() => [...(video.versions || [])].sort((a, b) => a.v - b.v), [video.versions])
  const latest = video.latest || versions.at(-1)?.v || 1
  const curV = versions.find((x) => x.v === parsed.version) || versions.find((x) => x.v === latest) || versions[0]
  const v = curV?.v ?? 1
  const kindOf = (t: number) => kind
  void kindOf
  const [lang, setLang] = useState<'vie' | 'eng'>(() => storedScriptLang())
  const langs = curV?.langs || []
  const trackIdx = Math.max(0, langs.findIndex((l) => l === (lang === 'eng' ? 'eng' : 'vie')))
  const hasLangTrack = langs.length > 1 || (langs.length === 1 && (langs[0] === 'vie' || langs[0] === 'eng'))
  const langCode = langs[trackIdx] || ''
  const mediaUrl = `${BASE}/media/${vid}/${v}${kind === 'clip' && trackIdx ? `?a=${trackIdx}` : ''}`

  const store = useMemo(() => sceneStore(vid, 'vie'), [vid])
  const notes = useLiveNotes(store)
  const answers = useLiveAnswers(store)
  const outbox = useOutbox(store)
  const answerRow: AnswerRow | undefined = answers[0]

  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [tool, setTool] = useState<DrawTool>('arrow')
  const [color, setColor] = useState('#FF4D3A')
  const [strokes, setStrokes] = useState<Shape[]>([])
  const [draftText, setDraftText] = useState('')
  const [selectedNote, setSelectedNote] = useState<number | null>(parsed.noteId)
  const [rangeA, setRangeA] = useState<number | null>(null)
  const [rangeB, setRangeB] = useState<number | null>(null)
  const [compareMode, setCompareMode] = useState<'off' | 'wipe' | 'side'>('off')
  const [compareVer, setCompareVer] = useState<number>(() => (versions.find((x) => x.v === latest - 1)?.v ?? versions.find((x) => x.v !== v)?.v ?? v))
  const [soloBefore, setSoloBefore] = useState(false)
  const [cmpX, setCmpX] = useState(0.5)
  const [loopOn, setLoopOn] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [discardingItem, setDiscardingItem] = useState(false)
  const [itemWhy, setItemWhy] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const [nameOpen, setNameOpen] = useState(false)
  const [sideOpen, setSideOpen] = useState(() => !window.matchMedia('(max-width: 900px)').matches)
  const [slot, setSlot] = useState('') // current shot/line caption under the clip timeline
  const [picSize, setPicSize] = useState({ w: curV?.width || 0, h: curV?.height || 0 })
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 })
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const otherVideoRef = useRef<HTMLVideoElement | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const drawRef = useRef<HTMLCanvasElement | null>(null)
  const tlRef = useRef<HTMLCanvasElement | null>(null)
  const timeNowRef = useRef<HTMLSpanElement | null>(null)
  const taRef = useRef<HTMLTextAreaElement | null>(null)
  const sideRef = useRef<HTMLElement | null>(null)
  const timeRef = useRef(0)
  const durationRef = useRef(curV?.duration || 0)
  const playingRef = useRef(false)
  const rateRef = useRef(1)
  const wasPlayingScrub = useRef(false)
  const downRef = useRef<{ x: number; y: number; moved: boolean; stroke: Shape | null; mode: 'click' | 'pan' | 'scrub' } | null>(null)
  const panRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const draftKey = `item:${vid}:v${v}:${kind}:${lang}`
  const loadedDraft = useRef('')
  const noteAPI = useRef<{ focus: () => void; typeChar: (c: string) => void }>({ focus: () => {}, typeChar: () => {} })
  const noteApplied = useRef<string | null>(null)
  const marksRef = useRef<{ x: number; y: number; n: Note }[]>([])
  const initialT = useRef<number | null>(parsed.t ?? null)
  const appliedInitial = useRef(false)
  const pendingCompareSeek = useRef<number | null>(null)
  const loopRef = useRef(false); loopRef.current = loopOn
  const rangeARef = useRef<number | null>(null); rangeARef.current = rangeA
  const rangeBRef = useRef<number | null>(null); rangeBRef.current = rangeB
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinchRef = useRef<{ dist: number; mid: { x: number; y: number }; zoom: number; pan: { x: number; y: number } } | null>(null)
  const wasPinchRef = useRef(false)
  const editingRef = useRef<number | null>(null); editingRef.current = editingId
  const titleOf = (id: string) => {
    const d = listQ.data
    if (d) {
      const rows = [...(d.items || []), ...(d.older || []), ...(d.replaced || []), ...(d.discarded || []), ...(d.main ? [d.main] : [])]
      const r = rows.find((x) => x.id === id)
      if (r?.title) return r.title
    }
    return (projectQ.data?.videos || []).find((x) => x.id === id)?.title || id
  }

  useEffect(() => subscribeNamePrompt(() => setNameOpen(true)), [])
  useEffect(() => { document.title = `${title} · Retake` }, [title])
  useEffect(() => { document.documentElement.lang = UI_LANG === 'pt' ? 'pt-BR' : 'en' }, [])

  // queries: wave and film map for clips
  const waveQ = useQuery({
    queryKey: ['wave', vid, v, trackIdx],
    queryFn: () => apiGet<WaveData>(`/api/wave/${vid}/${v}${trackIdx ? `?a=${trackIdx}` : ''}`),
    enabled: kind === 'clip', staleTime: 60_000,
  })
  const filmQ = useQuery({
    queryKey: ['film', vid, v],
    queryFn: () => getFilm(vid, v),
    enabled: kind === 'clip' && !!curV?.film, staleTime: 60_000,
  })
  const film: Film | null = useMemo(() => {
    const f = filmQ.data
    if (!f) return null
    return langCode === 'eng' ? (f.en || f.vi) : (f.vi || f.en)
  }, [filmQ.data, langCode])

  const hasSound = !!(waveQ.data?.peaks && waveQ.data.peaks.length > 0)
  const otherV = versions.find((x) => x.v === compareVer && x.v !== v)?.v ?? versions.find((x) => x.v !== v)?.v ?? v
  const otherUrl = `${BASE}/media/${vid}/${otherV}${kind === 'clip' && trackIdx ? `?a=${trackIdx}` : ''}`
  const canCompare = versions.length > 1 && compareMode !== 'off'

  // draft restore/save per item/version
  useEffect(() => {
    if (READ_ONLY || editingId != null) return
    if (loadedDraft.current === draftKey) return
    const d = loadNoteDraft(vid, lang, draftKey)
    loadedDraft.current = draftKey
    setDraftText(d?.text || '')
    setStrokes(d?.strokes || [])
  }, [draftKey, vid, lang, editingId])
  useEffect(() => {
    if (READ_ONLY || editingId != null || loadedDraft.current !== draftKey) return
    saveNoteDraft(vid, lang, draftKey, { text: draftText, strokes })
  }, [draftText, strokes, draftKey, vid, lang, editingId])

  const moment = () => {
    if (kind === 'picture') return `${title} · v${v}`
    const r = rangeA != null ? rangeA : timeRef.current
    return `${fmtT(r)}${rangeB != null ? ` → ${fmtT(rangeB)}` : ''} · v${v}`
  }
  const [momentText, setMomentText] = useState('')
  useEffect(() => { setMomentText(kind === 'picture' ? `${title} · v${v}` : `${fmtT(rangeA ?? timeRef.current)}${rangeB != null ? ` → ${fmtT(rangeB)}` : ''} · v${v}`) }, [rangeA, rangeB, v, kind, title, playing])

  // zoom/pan for pictures
  const fitScale = () => {
    const st = stageRef.current
    if (!st || !picSize.w || !picSize.h) return 1
    return Math.min(st.clientWidth / picSize.w, st.clientHeight / picSize.h)
  }
  const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }) }
  useEffect(() => { resetView(); setCompareMode('off') }, [v])
  useEffect(() => {
    if (kind !== 'picture' || !imgRef.current) return
    const im = imgRef.current
    const done = () => setPicSize({ w: im.naturalWidth, h: im.naturalHeight })
    if (im.complete && im.naturalWidth) done()
    im.addEventListener('load', done)
    return () => im.removeEventListener('load', done)
  }, [mediaUrl, kind])
  useEffect(() => {
    const st = stageRef.current
    if (!st) return
    const obs = new ResizeObserver(() => setStageSize({ w: st.clientWidth, h: st.clientHeight }))
    obs.observe(st)
    setStageSize({ w: st.clientWidth, h: st.clientHeight })
    return () => obs.disconnect()
  }, [compareMode, kind])
  const zoomAt = (cx: number, cy: number, k: number) => {
    setZoom((z) => {
      const nz = Math.max(1, Math.min(8, z * k))
      setPan((p) => ({ x: cx - (cx - p.x) * (nz / z), y: cy - (cy - p.y) * (nz / z) }))
      return nz
    })
  }
  const panBy = (dx: number, dy: number) => setPan((p) => ({ ...p, x: p.x + dx, y: p.y + dy }))

  // picture content rectangle inside the stage (for drawing normalized coordinates)
  const contentRect = () => {
    const st = stageRef.current
    if (!st) return { x: 0, y: 0, w: 1, h: 1 }
    if (kind === 'picture') {
      const im = imgRef.current
      const bw = stageSize.w, bh = stageSize.h
      if (!im || !picSize.w || !picSize.h) return { x: 0, y: 0, w: bw, h: bh }
      const fit = Math.min(bw / picSize.w, bh / picSize.h)
      return { x: pan.x + (bw - picSize.w * fit) / 2, y: pan.y + (bh - picSize.h * fit) / 2, w: picSize.w * fit * zoom, h: picSize.h * fit * zoom }
    }
    return { x: 0, y: 0, w: stageSize.w, h: stageSize.h }
  }
  const pointAt = (e: React.PointerEvent) => {
    const st = stageRef.current!.getBoundingClientRect()
    const r = contentRect()
    const x = (e.clientX - st.left - r.x) / Math.max(1, r.w), y = (e.clientY - st.top - r.y) / Math.max(1, r.h)
    return [+Math.max(0, Math.min(1, x)).toFixed(4), +Math.max(0, Math.min(1, y)).toFixed(4)] as [number, number]
  }

  const selNote = selectedNote != null ? notes.find((n) => n.id === selectedNote) : null
  const savedStrokes = selNote && editingId !== selNote.id && (selNote.version == null || selNote.version === v) ? (selNote.drawing || []) : []

  // paint the drawing layer
  const paintDraw = useCallback(() => {
    const c = drawRef.current
    if (!c) return
    const st = stageRef.current
    if (!st) return
    if (READ_ONLY) { const g = c.getContext('2d'); g?.clearRect(0, 0, c.width, c.height); return }
    const bw = st.clientWidth, bh = st.clientHeight
    const dpr = window.devicePixelRatio || 1
    if (c.width !== Math.round(bw * dpr) || c.height !== Math.round(bh * dpr)) { c.width = Math.round(bw * dpr); c.height = Math.round(bh * dpr) }
    const g = c.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, bw, bh)
    const all = [...savedStrokes, ...strokes]
    if (!all.length) return
    const r = contentRect()
    g.save(); g.translate(r.x, r.y)
    paintStrokesLocal(g, all, r.w, r.h, Math.max(2.2, r.w / 380))
    g.restore()
  }, [strokes, savedStrokes, zoom, pan, picSize, stageSize, kind])
  useEffect(() => { paintDraw() }, [paintDraw])

  // clip playing state sync
  const setPlayingBoth = (on: boolean) => {
    playingRef.current = on
    setPlaying(on)
    if (kind === 'clip') {
      const o = otherVideoRef.current
      if (on) { if (o) { o.currentTime = videoRef.current?.currentTime || 0; o.playbackRate = rateRef.current; o.play().catch(() => {}) } }
      else o?.pause()
    }
  }
  const togglePlay = () => {
    if (kind !== 'clip') return
    const el = videoRef.current
    if (!el) return
    if (el.paused) {
      if (el.ended || (durationRef.current && el.currentTime >= durationRef.current - 0.03)) el.currentTime = 0
      el.playbackRate = rateRef.current
      el.preservesPitch = true
      el.play().then(() => setPlayingBoth(true)).catch(() => {})
    } else { el.pause(); setPlayingBoth(false) }
  }
  const seekTo = (t: number, pause = false) => {
    if (kind !== 'clip') return
    const el = videoRef.current
    if (!el) return
    const dur = durationRef.current || el.duration || 0
    const tt = Math.max(0, Math.min(Math.max(0, dur - 0.001), t))
    if (pause && !el.paused) { el.pause(); setPlayingBoth(false) }
    try { el.currentTime = tt } catch { /* ignore */ }
    timeRef.current = tt
    const o = otherVideoRef.current
    if (o) { try { o.currentTime = tt } catch { /* ignore */ } }
    if (timeNowRef.current) timeNowRef.current.textContent = `${clock(tt)} / ${clock(dur)}`
    setMomentText(`${fmtT(rangeA ?? tt)}${rangeB != null ? ` → ${fmtT(rangeB)}` : ''} · v${v}`)
    drawTimeline()
  }
  const stepFrame = (dir: number) => {
    if (kind !== 'clip') return
    const fps = curV?.fps || 30
    const el = videoRef.current
    if (!el) return
    const t = timeRef.current
    const fr = Math.round(t * fps) + dir
    seekTo(Math.max(0, fr / fps), true)
  }

  // video events: keep duration/state and other video in sync; never seek during normal playing
  useEffect(() => {
    const el = videoRef.current
    if (!el || kind !== 'clip') return
    const onMeta = () => {
      durationRef.current = el.duration || curV?.duration || 0
      el.preservesPitch = true
      el.playbackRate = rateRef.current
      const o = otherVideoRef.current
      if (o) { o.currentTime = el.currentTime || 0; o.playbackRate = rateRef.current }
      if (timeNowRef.current) timeNowRef.current.textContent = `${clock(el.currentTime)} / ${clock(durationRef.current)}`
      if (pendingCompareSeek.current != null) {
        const pt = pendingCompareSeek.current
        pendingCompareSeek.current = null
        appliedInitial.current = true
        seekTo(pt, true)
      } else if (!appliedInitial.current && initialT.current != null) {
        appliedInitial.current = true
        seekTo(initialT.current, true)
      } else if (!appliedInitial.current) appliedInitial.current = true
    }
    const onPlay = () => setPlayingBoth(true)
    const onPause = () => { if (!el.ended) setPlayingBoth(false) }
    const onEnded = () => setPlayingBoth(false)
    const onSeeked = () => {
      timeRef.current = el.currentTime || 0
      const o = otherVideoRef.current
      if (o && Math.abs((o.currentTime || 0) - (el.currentTime || 0)) > 0.03) { try { o.currentTime = el.currentTime } catch { /* ignore */ } }
    }
    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('play', onPlay)
    el.addEventListener('pause', onPause)
    el.addEventListener('ended', onEnded)
    el.addEventListener('seeked', onSeeked)
    if (el.readyState >= 1) onMeta()
    return () => {
      el.removeEventListener('loadedmetadata', onMeta)
      el.removeEventListener('play', onPlay)
      el.removeEventListener('pause', onPause)
      el.removeEventListener('ended', onEnded)
      el.removeEventListener('seeked', onSeeked)
    }
  }, [kind, mediaUrl, compareMode, v, trackIdx])

  // rAF: clock, timeline, captions, other video sync — outside React
  const drawTimeline = useCallback(() => {
    const c = tlRef.current
    if (!c || kind !== 'clip') return
    const dpr = window.devicePixelRatio || 1
    const w = c.clientWidth, h = c.clientHeight
    const d = durationRef.current || curV?.duration || 0
    if (!w || !h || !d) return
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) }
    const g = c.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    const cs = getComputedStyle(document.documentElement)
    const ink = cs.getPropertyValue('--text').trim() || '#1D1D1F'
    const fill = cs.getPropertyValue('--fill').trim() || 'rgba(0,0,0,.05)'
    const muted = cs.getPropertyValue('--muted').trim() || '#5E5E63'
    const acc = cs.getPropertyValue('--accent').trim() || '#2F6BFF'
    const PAD = 8
    const X = (t: number) => PAD + (Math.max(0, Math.min(d, t)) / d) * (w - 2 * PAD)
    const head = timeRef.current
    const px = X(head)
    const tall = h > 80
    const RULE = tall ? 20 : 0
    const BAND = tall ? 20 : 0
    g.font = `12px ${cs.getPropertyValue('--font').trim() || 'sans-serif'}`
    g.textBaseline = 'middle'
    if (tall) {
      const step = [1, 2, 5, 10, 15, 30, 60, 120].find((s) => (s / d) * w >= 64) || 300
      g.fillStyle = muted
      for (let t = 0; t <= d; t += step) {
        const x = X(t)
        g.fillRect(x, RULE - 5, 1, 5)
        g.fillText(clock(t), x + 3, RULE / 2)
      }
      const shots = film?.shots || []
      if (shots.length) {
        shots.forEach(([st, name], i) => {
          const end = shots[i + 1]?.[0] ?? d
          const x0 = X(st), x1 = X(end), now = head >= st && head < end
          g.fillStyle = now ? acc : fill
          g.globalAlpha = now ? 0.22 : i % 2 ? 0.8 : 1
          g.fillRect(x0 + 1, RULE + 1, Math.max(1, x1 - x0 - 2), BAND - 2)
          g.globalAlpha = 1
          const label = String(name || '')
          if (g.measureText(label).width < x1 - x0 - 10) { g.fillStyle = ink; g.fillText(label, x0 + 5, RULE + BAND / 2 + 1) }
        })
      }
    }
    const pk = waveQ.data?.peaks || []
    const markY = tall || pk.length ? RULE + BAND + 8 : Math.round(h / 2)
    const top = markY + 6
    const mid = top + (h - top) / 2
    const amp = Math.max(6, (h - top) / 2 - 3)
    if (pk.length) {
      let mx = 100
      const pr = waveQ.data?.rate || 20
      for (let x = Math.floor(PAD); x < w - PAD; x += 2) {
        const ta = ((x - PAD) / (w - 2 * PAD)) * d, tb = ((x + 2 - PAD) / (w - 2 * PAD)) * d
        const k0 = Math.max(0, Math.floor(ta * pr)), k1 = Math.min(pk.length, Math.max(k0 + 1, Math.ceil(tb * pr)))
        let p = 0
        for (let k = k0; k < k1; k++) p = Math.max(p, pk[k] || 0)
        const a = Math.max(1, Math.min(1, p / mx) * amp)
        g.fillStyle = ink; g.globalAlpha = x <= px ? 0.62 : 0.24
        g.fillRect(x, mid - a, 1.4, a * 2)
      }
      g.globalAlpha = 1
    }
    marksRef.current = []
    for (const n of notes) {
      if (n.version != null && n.version !== v) continue
      if (n.t == null) continue
      const x = X(n.t)
      if (x < PAD - 6 || x > w - PAD + 6) continue
      if (n.t2 != null && n.t2 > n.t) {
        g.fillStyle = NOTE_COL[n.status || ''] || acc; g.globalAlpha = 0.22
        g.fillRect(X(n.t), top, Math.max(1, X(n.t2) - X(n.t)), h - top)
        g.globalAlpha = 1
      }
      const col = NOTE_COL[n.status || ''] || acc
      const full = n.status === 'open' || n.status === 'still_there'
      g.beginPath(); g.arc(x, markY, selectedNote === n.id ? 5.5 : 4, 0, Math.PI * 2); g.lineWidth = 1.5
      if (full) { g.fillStyle = col; g.fill() } else { g.strokeStyle = col; g.stroke() }
      marksRef.current.push({ x, y: markY, n })
    }
    if (rangeA != null) {
      const xa = X(rangeA), xb = X(rangeB ?? rangeA)
      g.fillStyle = acc; g.globalAlpha = 0.16
      g.fillRect(xa, top, Math.max(2, xb - xa), h - top)
      g.globalAlpha = 1
    }
    g.fillStyle = acc
    g.fillRect(px - 1, 0, 2, h)
    g.beginPath(); g.moveTo(px - 6, 0); g.lineTo(px + 6, 0); g.lineTo(px + 6, 6); g.lineTo(px, 12); g.lineTo(px - 6, 6); g.closePath(); g.fill()
  }, [kind, film, notes, selectedNote, rangeA, rangeB, waveQ.data, curV, v])

  useEffect(() => {
    if (kind !== 'clip') return
    let raf = 0
    let lastSlot = ''
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const el = videoRef.current
      if (!el) return
      const t = el.currentTime || 0
      timeRef.current = t
      if (timeNowRef.current) {
        const txt = `${clock(t)} / ${clock(durationRef.current || el.duration || 0)}`
        if (timeNowRef.current.textContent !== txt) {
          timeNowRef.current.textContent = txt
          tlRef.current?.setAttribute('aria-valuetext', txt)
        }
      }
      if (loopRef.current && rangeARef.current != null && rangeBRef.current != null && !el.paused && t >= rangeBRef.current - 0.01) {
        seekTo(rangeARef.current)
      }
      const o = otherVideoRef.current
      if (o && !el.paused && playingRef.current) {
        if (o.paused) { o.play().catch(() => {}) }
        if (Math.abs((o.currentTime || 0) - t) > 0.12) { try { o.currentTime = t } catch { /* ignore */ } }
      } else if (o && el.paused && Math.abs((o.currentTime || 0) - t) > 0.02) {
        try { o.currentTime = t } catch { /* ignore */ }
      }
      if (marksRef.current.some((m) => Math.abs((m.n.t ?? 0) - t) < 0.04) || film) {
        let txt = ''
        if (film?.shots?.length) {
          const sh = [...film.shots].reverse().find(([st]) => st <= t + 0.001) || film.shots[0]
          let line = ''
          if (film.lines?.length && film.texts?.length) {
            for (let i = 0; i < film.lines.length; i++) if (t >= film.lines[i][0] && t <= film.lines[i][1] + 0.3) line = film.texts[i] || ''
          }
          txt = `${String(sh[1] || '').replace(/^\d+\s+/, '')}${line ? ` · ${line}` : ''}`
        }
        if (txt !== lastSlot) { lastSlot = txt; setSlot(txt) }
      }
      drawTimeline()
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [kind, drawTimeline, film, v, compareMode, trackIdx])

  useEffect(() => { drawTimeline() }, [drawTimeline, stageSize, compareMode])

  // timeline pointer: click a note mark or scrub
  useEffect(() => {
    const c = tlRef.current
    if (!c || kind !== 'clip') return
    let down: { x: number; t: number; was: boolean; mark: { n: Note } | null; moved: boolean } | null = null
    const local = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    const timeAt = (x: number) => {
      const w = c.clientWidth, PAD = 8, d = durationRef.current || curV?.duration || 0
      return Math.max(0, Math.min(d, ((x - PAD) / Math.max(1, w - 2 * PAD)) * d))
    }
    const onDown = (e: PointerEvent) => {
      const { x, y } = local(e)
      const mark = marksRef.current.map((m) => ({ ...m, dx: Math.abs(m.x - x), dy: Math.abs(m.y - y) })).filter((m) => m.dx < 10 && m.dy < 12).sort((a, b) => a.dx - b.dx)[0] || null
      c.setPointerCapture(e.pointerId)
      const el = videoRef.current
      const was = !!el && !el.paused
      if (el && !el.paused) { el.pause(); setPlayingBoth(false) }
      down = { x, t: timeAt(x), was, mark, moved: false }
      if (!mark) seekTo(timeAt(x), true)
    }
    const onMove = (e: PointerEvent) => {
      if (!down) return
      const { x } = local(e)
      if (Math.abs(x - down.x) > 4) down.moved = true
      if (down.moved) { down.mark = null; seekTo(timeAt(x), true) }
    }
    const onUp = () => {
      if (!down) return
      const d = down; down = null
      if (!d.moved && d.mark) { openNote(d.mark.n) }
      else if (d.was) { videoRef.current?.play().catch(() => {}) }
    }
    c.addEventListener('pointerdown', onDown)
    c.addEventListener('pointermove', onMove)
    c.addEventListener('pointerup', onUp)
    c.addEventListener('pointercancel', () => { down = null })
    return () => {
      c.removeEventListener('pointerdown', onDown)
      c.removeEventListener('pointermove', onMove)
      c.removeEventListener('pointerup', onUp)
    }
  }, [kind, curV])

  // notes actions (same outbox collection as scenes)
  const editedNote = editingId != null ? notes.find((n) => n.id === editingId) || null : null
  const startEdit = (n: Note) => {
    if (READ_ONLY || !n.mine) return
    if (n.status !== 'open' && n.status !== 'still_there') return
    openNote(n)
    setEditingId(n.id)
    setSelectedNote(n.id)
    setDraftText(n.text || '')
    setStrokes(n.drawing || [])
    requestAnimationFrame(() => taRef.current?.focus())
  }
  const cancelEdit = () => {
    setEditingId(null)
    const d = loadNoteDraft(vid, lang, draftKey)
    setDraftText(d?.text || '')
    setStrokes(d?.strokes || [])
  }
  const sendNote = async () => {
    if (READ_ONLY) return
    const text = draftText.trim()
    if (!text) { taRef.current?.focus(); return }
    const aName = await promptName()
    if (!aName) return
    if (editingId != null) {
      const n = notes.find((x) => x.id === editingId)
      if (!n || n.id < 0) return
      const image = kind === 'picture' ? snapshotPicture(imgRef.current, strokes) ?? undefined : snapshotVideo(videoRef.current, strokes) ?? undefined
      await editNote(store, n, text, strokes, image).catch(() => {})
      setEditingId(null)
      clearNoteDraft(vid, lang, draftKey)
      setDraftText(''); setStrokes([])
      return
    }
    const common = { text, author: aName, browser: browserId(), version: v }
    let body: Record<string, unknown>
    if (kind === 'picture') {
      const img = imgRef.current
      const image = strokes.length ? snapshotPicture(img, strokes) ?? undefined : undefined
      body = { ...common, t: 0, t2: null, ...(langCode ? { lang: langCode } : {}), ...(strokes.length ? { drawing: strokes, ...(image ? { image } : {}) } : {}) }
    } else {
      const el = videoRef.current
      const t = rangeA != null ? rangeA : Math.round((el?.currentTime || 0) * 1000) / 1000
      const t2 = rangeB != null && rangeB > t ? Math.round(rangeB * 1000) / 1000 : null
      const image = strokes.length ? snapshotVideo(el, strokes) ?? undefined : undefined
      body = { ...common, t, ...(t2 != null ? { t2 } : {}), ...(langCode ? { lang: langCode } : {}), ...(strokes.length ? { drawing: strokes, ...(image ? { image } : {}) } : {}) }
    }
    addNote(store, body as never)
    clearNoteDraft(vid, lang, draftKey)
    setDraftText(''); setStrokes([]); setRangeA(null); setRangeB(null); setLoopOn(false); setSelectedNote(null)
  }
  const openNote = useCallback((n: Note) => {
    setSelectedNote(n.id)
    if (kind !== 'clip') return
    if (n.version != null && n.version !== v) {
      location.hash = `#/${vid}/v${n.version}/note/${n.num ?? n.id}`
      return
    }
    const el = videoRef.current
    if (el && !el.paused) { el.pause(); setPlayingBoth(false) }
    if (n.t != null) seekTo(n.t, true)
  }, [kind, v, vid])
  useEffect(() => {
    if (parsed.noteId == null || !notes.length) return
    const k = `${vid}:${parsed.noteId}`
    if (noteApplied.current === k) return
    const n = notes.find((x) => (x.num ?? x.id) === parsed.noteId || x.id === parsed.noteId)
    if (!n) return
    noteApplied.current = k
    openNote(n)
  }, [parsed.noteId, notes, openNote, vid])

  // keys: space play, arrows frame / shift 1 s, I/O range, Escape clears, typing starts note when stopped
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && t.closest('input, textarea, select, [contenteditable="true"]')) return
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) return
      const onControl = !!(t && t.closest('button, a, [role="menuitem"]'))
      const k = e.key
      if (k === ' ' || k === 'k' || k === 'K') { if (onControl || kind !== 'clip') return; e.preventDefault(); togglePlay(); return }
      if ((k === 'b' || k === 'B') && compareMode !== 'off') { e.preventDefault(); setSoloBefore(true); return }
      if (kind === 'clip' && k === '\\') { e.preventDefault(); setLoopOn((v) => !v); return }
      if (kind === 'clip' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
        e.preventDefault()
        const dir = k === 'ArrowRight' ? 1 : -1
        if (e.shiftKey) seekTo(timeRef.current + dir, true)
        else stepFrame(dir)
        return
      }
      if (kind === 'clip' && (k === 'i' || k === 'I')) { e.preventDefault(); setRangeA(Math.round(timeRef.current * 1000) / 1000); setRangeB(null); return }
      if (kind === 'clip' && (k === 'o' || k === 'O')) { e.preventDefault(); if (rangeA != null && timeRef.current > rangeA) setRangeB(Math.round(timeRef.current * 1000) / 1000); return }
      if (k === 'Escape') { if (sideOpen && window.matchMedia('(max-width: 900px)').matches) { setSideOpen(false); return } setRangeA(null); setRangeB(null); setLoopOn(false); setSelectedNote(null); return }
      if (k === '?') { e.preventDefault(); setHelpOpen(true); return }
      if (!READ_ONLY && k.length === 1 && k !== ' ' && !playingRef.current) {
        e.preventDefault()
        noteAPI.current.typeChar(k)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [kind, rangeA, rangeB, sideOpen, compareMode])

  useEffect(() => {
    const up = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && t.closest('input, textarea, select, [contenteditable="true"]')) return
      if ((e.key === 'b' || e.key === 'B') && compareMode !== 'off') setSoloBefore(false)
    }
    window.addEventListener('keyup', up)
    return () => window.removeEventListener('keyup', up)
  }, [compareMode])

  // field height: grows downwards up to 40 % of the card
  useEffect(() => {
    const el = taRef.current
    if (!el) return
    const cardH = sideRef.current?.clientHeight || 600
    const maxH = Math.max(70, Math.round(cardH * 0.4) - 44)
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, maxH)}px`
    el.style.overflowY = el.scrollHeight > maxH ? 'auto' : 'hidden'
  }, [draftText, momentText])

  noteAPI.current = {
    focus: () => taRef.current?.focus(),
    typeChar: (c: string) => {
      if (READ_ONLY) return
      setDraftText((prev) => prev + c)
      requestAnimationFrame(() => { const el = taRef.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length) } })
    },
  }

  const choose = async (n: Note, ri: number, choice: string) => { if (READ_ONLY) return; const a = await promptName(); if (a) chooseReply(store, n, ri, choice).catch(() => {}) }
  const reply = (n: Note, text: string) => { if (!READ_ONLY) replyNote(store, n, text).catch(() => {}) }
  const del = async (n: Note) => { if (READ_ONLY) return; const a = await promptName(); if (a) deleteNote(store, n).catch(() => {}) }
  const statusNote = async (n: Note, st: string, comment = '') => {
    if (READ_ONLY) return
    await setNoteStatus(store, n, st, comment).catch(() => {})
    if (st === 'still_there' || st === 'open') setTab('todo')
  }
  const discardNoteNow = async (n: Note, why = '') => { if (!READ_ONLY) await discardNote(store, n, why).catch(() => {}) }
  const bringBackNoteNow = async (n: Note) => { if (!READ_ONLY) await bringBackNote(store, n).catch(() => {}) }
  const doDiscardItem = async () => {
    if (READ_ONLY || !vid) return
    await discardItem(vid, vid, itemWhy.trim()).catch(() => {})
    setDiscardingItem(false); setItemWhy('')
    await listQ.refetch().catch(() => {})
    await store.notes.utils.refetch().catch(() => {})
  }
  const doBringBackItem = async () => {
    if (READ_ONLY) return
    await bringBackItem(vid, vid).catch(() => {})
    await listQ.refetch().catch(() => {})
    await store.notes.utils.refetch().catch(() => {})
  }
  const answer = async (choice: string) => { if (READ_ONLY || !answerRow) return; const a = await promptName(); if (a) setAnswer(store, answerRow, choice).catch(() => {}) }

  // stage pointer: picture zoom/pan/draw and two-finger pinch; clip click play / drag draw
  const onStagePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, select, input, .zoombar')) return
    const st = stageRef.current
    if (!st) return
    if (kind === 'clip') {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      const el = videoRef.current
      if (!el) return
      if (!el.paused) { el.pause(); setPlayingBoth(false); downRef.current = null; return }
      if (READ_ONLY) { togglePlay(); return }
      try { st.setPointerCapture(e.pointerId) } catch { /* ignore */ }
      const p = pointAt(e)
      const stroke: Shape = tool === 'pen' ? { type: 'pen', color, pts: [p] } : { type: tool, color, a: p, b: p }
      downRef.current = { x: e.clientX, y: e.clientY, moved: false, stroke, mode: 'click' }
      return
    }
    // picture: keep track of touches for a two-finger pinch or pan
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()]
      const a = pts[0], b = pts[1]
      const r = st.getBoundingClientRect()
      const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
      const mid = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }
      pinchRef.current = { dist, mid, zoom, pan: { ...pan } }
      wasPinchRef.current = true
      downRef.current = null
      panRef.current = null
      for (const id of pointersRef.current.keys()) { try { st.setPointerCapture(id) } catch { /* ignore */ } }
      return
    }
    if (wasPinchRef.current) return
    // picture: pan with space or middle button, otherwise draw (stopped always)
    if (e.button === 0 && !panRef.current) {
      if (e.shiftKey && e.altKey) { panRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; try { st.setPointerCapture(e.pointerId) } catch { /* ignore */ } return }
      if (READ_ONLY) return
      try { st.setPointerCapture(e.pointerId) } catch { /* ignore */ }
      const p = pointAt(e)
      const stroke: Shape = tool === 'pen' ? { type: 'pen', color, pts: [p] } : { type: tool, color, a: p, b: p }
      downRef.current = { x: e.clientX, y: e.clientY, moved: false, stroke, mode: 'click' }
    }
  }
  const onStagePointerMove = (e: React.PointerEvent) => {
    if (kind === 'picture' && pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinchRef.current && pointersRef.current.size >= 2) {
        const st = stageRef.current
        const pts = [...pointersRef.current.values()]
        const a = pts[0], b = pts[1]
        const r = st!.getBoundingClientRect()
        const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
        const mid = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top }
        const pr = pinchRef.current
        const nz = Math.max(1, Math.min(8, pr.zoom * (dist / pr.dist)))
        const ratio = nz / pr.zoom
        setZoom(nz)
        setPan({ x: mid.x - (pr.mid.x - pr.pan.x) * ratio + (pr.mid.x - pr.mid.x), y: mid.y - (pr.mid.y - pr.pan.y) * ratio })
        return
      }
    }
    if (panRef.current) {
      const pr = panRef.current
      const dx = e.clientX - pr.x, dy = e.clientY - pr.y
      setPan({ x: pr.px + dx, y: pr.py + dy })
      return
    }
    const d = downRef.current
    if (!d || !d.stroke) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true
    if (!d.moved) return
    const p = pointAt(e)
    if (d.stroke.type === 'pen') {
      const last = d.stroke.pts[d.stroke.pts.length - 1]
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.004) d.stroke.pts.push(p)
    } else d.stroke.b = p
    paintStrokesLocalNow(strokes.concat([d.stroke]))
  }
  const onStagePointerUp = (e: React.PointerEvent) => {
    const st = stageRef.current
    if (kind === 'picture') {
      pointersRef.current.delete(e.pointerId)
      try { st?.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
      if (pointersRef.current.size < 2) pinchRef.current = null
      if (wasPinchRef.current) {
        if (pointersRef.current.size === 0) wasPinchRef.current = false
        downRef.current = null
        return
      }
    }
    try { st?.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
    if (panRef.current) { panRef.current = null; return }
    const d = downRef.current
    downRef.current = null
    if (!d) return
    if (kind === 'clip' && !d.moved) { paintDraw(); togglePlay(); return }
    const s = d.stroke
    if (s && d.moved) {
      const ok = s.type === 'pen' ? s.pts.length >= 2 : Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.01
      if (ok) setStrokes([...strokes, s])
      else paintDraw()
    } else paintDraw()
  }
  useEffect(() => {
    const st = stageRef.current
    if (!st || kind !== 'picture') return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (READ_ONLY) return
      const r = st.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top
      if (e.ctrlKey || e.metaKey) zoomAt(cx, cy, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.01))
      else panBy(-e.deltaX, -e.deltaY)
    }
    st.addEventListener('wheel', onWheel, { passive: false })
    return () => st.removeEventListener('wheel', onWheel)
  }, [kind, zoom, pan, READ_ONLY, stageSize, compareMode])

  const renderPicture = () => {
    const fit = fitScale()
    const w = picSize.w * fit, h = picSize.h * fit
    return (
      <img
        ref={imgRef}
        className="item-img"
        alt={title}
        draggable={false}
        src={mediaUrl}
        style={{
          width: picSize.w ? w : undefined, height: picSize.h ? h : undefined,
          left: (stageSize.w - w) / 2, top: (stageSize.h - h) / 2,
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0',
          display: picSize.w ? 'block' : 'none',
        }}
      />
    )
  }
  const videoNode = (ref: React.RefObject<HTMLVideoElement | null>, src: string, primary: boolean) => (
    <video
      key={`${src}|${primary}|${compareMode}|${kind}`}
      ref={ref}
      className="item-video"
      src={src}
      playsInline
      preload="auto"
      muted={!primary}
      controls={false}
      aria-label={title}
      onClick={() => { if (primary && kind === 'clip') togglePlay() }}
    />
  )

  const onCmpDown = (e: React.PointerEvent) => {
    if (!canCompare) return
    if ((e.target as HTMLElement).closest('button')) return
    e.stopPropagation()
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const set = (x: number) => setCmpX(Math.max(0, Math.min(1, (x - r.left) / Math.max(1, r.width))))
    set(e.clientX)
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* ignore */ }
  }
  const onCmpMove = (e: React.PointerEvent) => {
    if (!canCompare || !(e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) return
    e.stopPropagation()
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    setCmpX(Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))))
  }
  const cmpLabels = () => {
    const newer = v > otherV
    return { cur: `${newer ? W.now : W.before} · v${v}`, oth: `${newer ? W.before : W.now} · v${otherV}` }
  }
  const cmpOther = () => kind === 'picture'
    ? <img className="cmp-img" src={otherUrl} alt="" draggable={false} />
    : videoNode(otherVideoRef, otherUrl, false)
  const cmpMain = () => kind === 'picture'
    ? <img className="cmp-img" src={mediaUrl} alt={title} draggable={false} />
    : videoNode(videoRef, mediaUrl, true)
  const mainStage = () => {
    const labels = cmpLabels()
    if (compareMode === 'wipe' && canCompare) {
      return (
        <div
          className={`cmp-wrap cmp-slider${soloBefore ? ' solo' : ''}`}
          role="slider"
          tabIndex={0}
          aria-label={W.compareSlider}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(cmpX * 100)}
          aria-valuetext={`${Math.round(cmpX * 100)}%`}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault(); e.stopPropagation()
              setCmpX((x) => Math.max(0, Math.min(1, x + (e.key === 'ArrowRight' ? 0.05 : -0.05))))
            }
          }}
          onPointerDown={onCmpDown}
          onPointerMove={onCmpMove}
          onPointerUp={(e) => { e.stopPropagation(); try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId) } catch { /* ignore */ } }}
          onPointerCancel={(e) => { e.stopPropagation() }}
        >
          <div className="cmp-layer other">{cmpOther()}</div>
          <div className="cmp-layer main" style={{ clipPath: soloBefore ? 'none' : `inset(0 0 0 ${cmpX * 100}%)`, visibility: soloBefore ? 'hidden' : 'visible' }}>{cmpMain()}</div>
          {!soloBefore && <span className="cmp-wipe-line" style={{ left: `${cmpX * 100}%` }} aria-hidden="true" />}
          <span className="cmp-tag l">{soloBefore ? labels.oth : labels.cur}</span>
          {!soloBefore && <span className="cmp-tag r">{labels.oth}</span>}
        </div>
      )
    }
    if (compareMode === 'side' && canCompare) {
      return (
        <div className={`side-by-side${soloBefore ? ' solo' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
          <div className="cmp-pane other">{cmpOther()}<span className="cmp-tag l">{labels.oth}</span></div>
          <div className="cmp-pane now" style={{ visibility: soloBefore ? 'hidden' : 'visible' }}>{cmpMain()}<span className="cmp-tag r">{labels.cur}</span></div>
        </div>
      )
    }
    if (kind === 'picture') return renderPicture()
    return videoNode(videoRef, mediaUrl, true)
  }

  // header groups
  const newest4 = [...versions].sort((a, b) => b.v - a.v).slice(0, 4)
  const shownVers = versions.filter((x) => newest4.some((n) => n.v === x.v) || x.v === v)
  const hiddenVers = versions.filter((x) => !shownVers.some((s) => s.v === x.v))
  const goVer = (nv: number) => {
    const cur = kind === 'clip' ? (timeRef.current || videoRef.current?.currentTime || 0) : 0
    const q = kind === 'clip' && cur > 0.03 ? `?t=${cur.toFixed(3)}` : ''
    location.hash = `#/${vid}/v${nv}${q}`
  }
  const noteTime = (n: Note) => {
    const parts: string[] = []
    if (kind === 'clip' && n.t != null) parts.push(`${fmtT(n.t)}${n.t2 != null ? ` → ${fmtT(n.t2)}` : ''}`)
    if (n.version != null && n.version !== v) parts.push(`v${n.version}`)
    return parts.join(' · ')
  }
  const [tab, setTab] = useState<'todo' | 'fixed' | 'all'>('todo')
  const noteRows = [...notes].sort((a, b) => b.id - a.id)
  const shownNotes = (() => {
    const f = (n: Note) => {
      if (selectedNote === n.id) return true
      if (tab === 'todo') return n.status === 'open' || n.status === 'still_there'
      if (tab === 'fixed') return n.status === 'fixed' || n.status === 'approved'
      return true
    }
    return noteRows.filter(f)
  })()
  const todoCount = notes.filter((n) => n.status === 'open' || n.status === 'still_there').length
  const fixedCount = notes.filter((n) => n.status === 'fixed' || n.status === 'approved').length

  return (
    <>
      <div className={`shell item-shell${sideOpen ? ' side-open' : ' no-side'}`}>
        <header className="top">
          <button className="iconbtn" title={W.back} aria-label={W.back} onClick={() => { cancelPlayAll(); if (allowNew('front')) location.hash = '#/'; else location.href = ROOT_HREF }}><ChevronLeft size={18} strokeWidth={2} /></button>
          <ButtonGroup
            className="scene-group"
            options={[{ key: 'title', wide: true, text: title, title }]}
          />
          <ButtonGroup
            className="ver-group"
            ariaLabel={W.versions}
            options={shownVers.map((x) => ({ key: `v${x.v}`, text: `v${x.v}`, active: x.v === v, title: `v${x.v}`, onClick: () => goVer(x.v) }))}
          />
          {hiddenVers.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger className="iconbtn" title={W.moreVersions} aria-label={W.moreVersions}><ChevronDown size={16} strokeWidth={2} /></DropdownMenuTrigger>
              <DropdownMenuContent align="start" sideOffset={6} className="menu-content">
                {versions.map((x) => (
                  <DropdownMenuItem key={x.v} onClick={() => goVer(x.v)}>v{x.v}{x.v === latest ? ` · ${W.latest}` : ''}{x.v === v ? ' ✓' : ''}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {versions.length > 1 && (
            <div className="compare-group">
              <ButtonGroup
                className="cmp-group"
                ariaLabel={W.compare}
                options={[
                  { key: 'wipe', text: W.wipe, active: compareMode === 'wipe', title: W.compareSlider, onClick: () => { pendingCompareSeek.current = kind === 'clip' ? (timeRef.current || videoRef.current?.currentTime || 0) : null; setCompareMode((m) => (m === 'wipe' ? 'off' : 'wipe')); setSoloBefore(false) } },
                  { key: 'side', text: W.sideBySide, active: compareMode === 'side', title: W.compareSide, onClick: () => { pendingCompareSeek.current = kind === 'clip' ? (timeRef.current || videoRef.current?.currentTime || 0) : null; setCompareMode((m) => (m === 'side' ? 'off' : 'side')); setSoloBefore(false) } },
                ]}
              />
              {compareMode !== 'off' && (
                <button
                  className={`btn small cmp-ab${soloBefore ? ' on' : ''}`}
                  type="button"
                  aria-pressed={soloBefore}
                  title={W.compareAB}
                  onClick={() => setSoloBefore((v) => !v)}
                >{W.compareAB}</button>
              )}
              {compareMode !== 'off' && (
                <select className="hdr-select" aria-label={W.compareWith} value={otherV} onChange={(e) => setCompareVer(+e.target.value)}>
                  {versions.filter((x) => x.v !== v).map((x) => <option key={x.v} value={x.v}>v{x.v}</option>)}
                </select>
              )}
            </div>
          )}
          <button className="iconbtn" title={W.notesPanel} aria-label={W.notesPanel} aria-pressed={sideOpen} aria-expanded={sideOpen} onClick={() => setSideOpen((s) => !s)}><PanelRight size={18} strokeWidth={2} /></button>
          <DropdownMenu>
            <DropdownMenuTrigger className="iconbtn" title={W.menu} aria-label={W.menu}><MoreHorizontal size={18} strokeWidth={2} /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="menu-content">
              {hasLangTrack && (
                <div className="menu-row" role="group" aria-label={W.language}>
                  <span>{W.language}</span>
                  {(['vie', 'eng'] as const).filter((l) => langs.includes(l)).map((l) => (
                    <button key={l} className={lang === l ? 'on' : ''} aria-pressed={lang === l} onClick={() => { if (lang !== l) { rememberScriptLang(l); setLang(l) } }}>{LANGS[l]}</button>
                  ))}
                </div>
              )}
              <DropdownMenuItem onClick={() => setNameOpen(true)}>{W.who}{storedAuthor() ? `: ${storedAuthor()}` : ''}</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setHelpOpen(true)}>{W.help}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => { window.location.href = oldPageHref(location.hash) }}>{W.oldPage}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        {listRow && (
          <div className={`item-gone-bar${listRow.discarded ? ' discarded' : ''}`}>
            {listRow.discarded ? (
              <>
                <span>{W.discarded}{listRow.discarded.why ? ` · ${listRow.discarded.why}` : ''}</span>
                <button className="btn small" type="button" disabled={READ_ONLY} onClick={doBringBackItem}>{W.bringBack}</button>
              </>
            ) : discardingItem ? (
              <>
                <input
                  value={itemWhy}
                  maxLength={600}
                  placeholder={W.why}
                  aria-label={W.why}
                  onChange={(e) => setItemWhy(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') { e.preventDefault(); setDiscardingItem(false) }
                    if (e.key === 'Enter') { e.preventDefault(); doDiscardItem() }
                  }}
                />
                <button className="btn small primary" type="button" disabled={READ_ONLY} onClick={doDiscardItem}>{W.discard}</button>
                <button className="btn small" type="button" onClick={() => setDiscardingItem(false)}>{W.close}</button>
              </>
            ) : (
              <button className="btn small ghost" type="button" disabled={READ_ONLY} onClick={() => setDiscardingItem(true)}>{W.discard}</button>
            )}
          </div>
        )}
        <div className="shell-grid">
          <ToolsColumn pt={UI_LANG === 'pt'} tool={tool} color={color} onTool={setTool} onColor={setColor} onUndo={() => setStrokes((s) => s.slice(0, -1))} canUndo={strokes.length > 0} disabled={READ_ONLY} />
          <main className="main-col item-main">
            <div className="item-sticky">
              <div className="item-stage-wrap" style={{ ['--ratio' as string]: kind === 'picture' ? String((picSize.w || curV?.width || 16) / (picSize.h || curV?.height || 9)) : String((curV?.width || 1280) / (curV?.height || 720)) }}>
                <div
                  ref={stageRef}
                  aria-label={title}
                  className={`item-stage ${kind}${kind === 'picture' && zoom > 1.001 ? ' zoomed' : ''}`}
                  onPointerDown={onStagePointerDown}
                  onPointerMove={onStagePointerMove}
                  onPointerUp={onStagePointerUp}
                  onPointerCancel={onStagePointerUp}
                >
                  {mainStage()}
                  <canvas ref={drawRef} className="item-draw" aria-hidden="true" />
                  {kind === 'picture' && !READ_ONLY && (
                    <div className="zoombar">
                      <button className="btn small" type="button" title={W.zoomOut} aria-label={W.zoomOut} onClick={() => zoomAt(stageSize.w / 2, stageSize.h / 2, 1 / 1.5)}>−</button>
                      <button className="btn small" type="button" title={W.zoomFit} aria-label={W.zoomFit} onClick={resetView}>{W.zoomFit}</button>
                      <button className="btn small" type="button" title={W.zoomIn} aria-label={W.zoomIn} onClick={() => zoomAt(stageSize.w / 2, stageSize.h / 2, 1.5)}>+</button>
                      <span>{Math.round(zoom * 100)}%</span>
                    </div>
                  )}
                </div>
              </div>
              {kind === 'clip' && (
                <div className="itembar">
                  <div className="bar">
                    <button className="play" type="button" title={W.playPause} aria-label={W.playPause} aria-pressed={playing} onClick={togglePlay}>
                      <svg className="i-play" viewBox="0 0 16 16"><path d="M4 2.2v11.6L13.6 8z" /></svg>
                      <svg className="i-pause" viewBox="0 0 16 16"><path d="M3.5 2h3.2v12H3.5zM9.3 2h3.2v12H9.3z" /></svg>
                    </button>
                    <ButtonGroup
                      options={[
                        { key: 'b1s', text: '−1s', title: W.back1s, onClick: () => seekTo(timeRef.current - 1, true) },
                        { key: 'bf', text: '−1f', title: W.back1f, onClick: () => stepFrame(-1) },
                        { key: 'ff', text: '+1f', title: W.fwd1f, onClick: () => stepFrame(1) },
                        { key: 'f1s', text: '+1s', title: W.fwd1s, onClick: () => seekTo(timeRef.current + 1, true) },
                      ]}
                    />
                    <select className="speed" title={W.speed} aria-label={W.speed} value={String(rate)} onChange={(e) => {
                      const nr = +e.target.value
                      rateRef.current = nr; setRate(nr)
                      const el = videoRef.current
                      if (el) { el.preservesPitch = true; el.playbackRate = nr }
                      const o = otherVideoRef.current
                      if (o) { o.preservesPitch = true; o.playbackRate = nr }
                    }}>
                      {[0.25, 0.5, 1, 1.5, 2].map((r) => <option key={r} value={r}>{r}×</option>)}
                    </select>
                    <span className="tc"><span ref={timeNowRef}>0:00 / {clock(curV?.duration || 0)}</span></span>
                    <button
                      className="fullscreen-btn"
                      type="button"
                      title={W.fullScreen}
                      aria-label={W.fullScreen}
                      onClick={() => { (stageRef.current?.parentElement || stageRef.current)?.requestFullscreen?.() }}
                    >⛶</button>
                  </div>
                  <div className={`item-tl${hasSound ? '' : ' nosound'}`}><canvas ref={tlRef} role="slider" tabIndex={0} aria-label={W.timeline} aria-valuemin={0} aria-valuemax={Math.round(curV?.duration || 0)} /></div>
                  {slot && <div className="bunder">{slot}</div>}
                </div>
              )}
            </div>
          </main>
          {sideOpen && <button className="side-backdrop" type="button" aria-label={W.closeNotes} onClick={() => setSideOpen(false)} />}
          <aside className="side" aria-label={W.notes} ref={sideRef}>
            <div className="side-top">
              <div className="compose">
                <div className="when">
                  <span className="moment">{momentText || moment()}</span>
                  {editedNote ? (
                    <>
                      <span className="compose-on">{W.edit} #{editedNote.num ?? editedNote.id}</span>
                      <button className="btn small ghost" type="button" onClick={cancelEdit}>{W.close}</button>
                    </>
                  ) : (
                    <span className="compose-on">{kind === 'picture' ? W.onPicture : (rangeA != null ? W.rangeWord : W.timeWord)}</span>
                  )}
                </div>
                {kind === 'clip' && !READ_ONLY && (
                  <div className="range-row">
                    <ButtonGroup
                      attached
                      options={[
                        { key: 'a', text: rangeA != null ? `${W.startWord} ${fmtT(rangeA)}` : `${W.startWord} (I)`, onClick: () => { setRangeA(Math.round(timeRef.current * 1000) / 1000); setRangeB(null) } },
                        { key: 'b', text: rangeB != null ? `${W.endWord} ${fmtT(rangeB)}` : `${W.endWord} (O)`, onClick: () => { if (rangeA != null && timeRef.current > rangeA) setRangeB(Math.round(timeRef.current * 1000) / 1000) } },
                        { key: 'loop', text: W.loop, active: loopOn, title: W.loop, onClick: () => setLoopOn((v) => !v) },
                        ...(rangeA != null ? [{ key: 'x', text: '×', title: W.clearRange, onClick: () => { setRangeA(null); setRangeB(null); setLoopOn(false) } }] : []),
                      ]}
                    />
                  </div>
                )}
                <div className="field">
                  <textarea
                    ref={taRef}
                    rows={1}
                    value={READ_ONLY ? '' : draftText}
                    readOnly={READ_ONLY}
                    placeholder={W.askBox('Anya')}
                    aria-label={W.askBox('Anya')}
                    onFocus={() => { if (kind === 'clip') { const el = videoRef.current; if (el && !el.paused) { el.pause(); setPlayingBoth(false) } } }}
                    onChange={(e) => { if (!READ_ONLY) setDraftText(e.target.value) }}
                    onKeyDown={(e) => {
                      if (READ_ONLY) return
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); sendNote() }
                      else if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur() }
                    }}
                  />
                  {strokes.length > 0 && (
                    <div className="field-draws">
                      {strokes.map((s, i) => (
                        <span className="drawthumb" key={i}>
                          <StrokeThumb shape={s} />
                          <button type="button" aria-label={W.removeDrawing} title={W.removeDrawing} onClick={() => setStrokes(strokes.filter((_, j) => j !== i))}>×</button>
                        </span>
                      ))}
                    </div>
                  )}
                  <button className="sendbtn" type="button" title={editedNote ? W.saveChange : W.send} aria-label={editedNote ? W.saveChange : W.send} disabled={READ_ONLY || !draftText.trim()} onClick={sendNote}><ArrowUp size={15} strokeWidth={2.2} /></button>
                </div>
              </div>
              {outbox.length > 0 && (
                <div className="outbox" role="status"><b>{W.outboxN(outbox.length)}</b>{outbox[outbox.length - 1].error && <small>{outbox[outbox.length - 1].error}</small>}</div>
              )}
              <div className="notes-head">
                <h2>{W.notes}</h2>
                <span style={{ flex: 1 }} />
                <button className="side-x iconbtn" type="button" title={W.closeNotes} aria-label={W.closeNotes} onClick={() => setSideOpen(false)}>×</button>
                <ButtonGroup
                  attached
                  ariaLabel={W.notes}
                  options={[
                    { key: 'todo', text: W.toDo, active: tab === 'todo', onClick: () => setTab('todo'), label: tab === 'todo' && todoCount > 0 ? <span className="venue">{todoCount}</span> : undefined },
                    { key: 'fixed', text: W.fixed, active: tab === 'fixed', onClick: () => setTab('fixed') },
                    { key: 'all', text: W.all, active: tab === 'all', onClick: () => setTab('all') },
                  ]}
                />
              </div>
            </div>
            <div className="notes-scroll">
              <div className="notes">
                {answerRow && answerRow.choices.length > 0 && (
                  <div className="note question">
                    <div className="nmeta"><span className="num" style={{ background: 'var(--accent-badge)' }}>?</span><span>{answerRow.title}</span></div>
                    {answerRow.text && <div className="ntext">{answerRow.text}</div>}
                    {answerRow.choice ? (
                      <div className="choices"><span className="choice chosen">✓ {answerRow.choice}</span></div>
                    ) : (
                      <div className="choices">
                        {answerRow.choices.map((c) => (
                          <button key={c} type="button" className="choice" disabled={READ_ONLY} onClick={(e) => { e.stopPropagation(); answer(c) }}>{c}</button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {shownNotes.length === 0 && !(answerRow && answerRow.choices.length > 0) ? (
                  <div className="nonotes">{W.nothingForYou}</div>
                ) : shownNotes.map((n) => (
                  <div key={n.id} className="note-wrap">
                    {noteTime(n) && <div className="note-when">{noteTime(n)}</div>}
                    <NoteCard
                      n={n}
                      vid={vid}
                      titleOf={titleOf}
                      editing={editingId === n.id}
                      selected={selectedNote === n.id}
                      onClick={() => openNote(n)}
                      onChoose={(note, ri, choice) => choose(note, ri, choice)}
                      onReply={reply}
                      onDelete={del}
                      onEdit={startEdit}
                      onStatus={statusNote}
                      onDiscard={discardNoteNow}
                      onBringBack={bringBackNoteNow}
                    />
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
      <HelpDialog open={helpOpen} onOpen={setHelpOpen} keys={W.itemHelpKeys} steps={W.itemSteps} />
      <NameDialog open={nameOpen} onOpen={setNameOpen} />
      <WayBack />
    </>
  )
}

function storedAuthor() {
  try { return localStorage.getItem('retake-author') || '' } catch { return '' }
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

// local stroke painter used by the item stage (same geometry as drawing.ts)
function paintStrokesLocal(g: CanvasRenderingContext2D, strokes: Shape[], w: number, h: number, lw: number) {
  g.lineWidth = lw
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const s of strokes) {
    g.strokeStyle = g.fillStyle = s.color
    g.beginPath()
    if (s.type === 'pen') {
      s.pts.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)))
      g.stroke()
      continue
    }
    const [ax, ay] = [s.a[0] * w, s.a[1] * h], [bx, by] = [s.b[0] * w, s.b[1] * h]
    if (s.type === 'box') g.strokeRect(ax, ay, bx - ax, by - ay)
    else if (s.type === 'circle') { g.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, 7); g.stroke() }
    else {
      g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke()
      const a = Math.atan2(by - ay, bx - ax), r = g.lineWidth * 4
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - r * Math.cos(a - 0.45), by - r * Math.sin(a - 0.45)); g.lineTo(bx - r * Math.cos(a + 0.45), by - r * Math.sin(a + 0.45)); g.fill()
    }
  }
}

function paintStrokesLocalNow(strokes: Shape[]) {
  const c = document.querySelector('.item-draw') as HTMLCanvasElement | null
  const st = document.querySelector('.item-stage') as HTMLElement | null
  if (!c || !st) return
  const bw = st.clientWidth, bh = st.clientHeight, dpr = window.devicePixelRatio || 1
  if (c.width !== Math.round(bw * dpr) || c.height !== Math.round(bh * dpr)) { c.width = Math.round(bw * dpr); c.height = Math.round(bh * dpr) }
  const g = c.getContext('2d')
  if (!g) return
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, bw, bh)
  paintStrokesLocal(g, strokes, bw, bh, Math.max(2.2, bw / 380))
}
