import { BASE, clipPreviewUrl, scriptPreviewUrl } from '../config'
import { fetchVoice, getFilm, getWave } from '../api'
import type { FilmData, Note, SceneScript, Verdict, WaveData, Wording } from '../types'
import * as T from './timing'

export type EngineDom = {
  canvas: HTMLCanvasElement
  img: HTMLImageElement
  clip: HTMLVideoElement
  film: HTMLVideoElement
  svg: SVGSVGElement
  timeNow: HTMLElement
  stage: HTMLElement
}

export type EngineSnap = {
  playing: boolean
  filmMode: boolean
  rate: number
  total: number
  activeLine: number
  activeShot: string
  openLineId: string | null
  changedIndex: number
  changedTimes: number[]
  changedIds: string[]
  dirOn: boolean
  filmRow: string
  voiceNotice: string
  making: string
  ready: boolean
  filmDur: number
  shownToken: string
  clipReady: boolean
}

export type EngineOpts = {
  vid: string
  data: SceneScript
  version: number
  lang: 'vie' | 'eng'
  board?: string
  boardVersion?: string
  verdicts: Record<string, Verdict>
  wording: Record<string, Wording>
  shapes: Map<string, { dur: number; peaks: number[] }>
  notes: Note[]
  filmMode: boolean
  voiceAvailable: boolean
  onNoteClick?: (n: Note) => void
  onHelp?: () => void
}

type VoiceMade = { url: string; dur: number; peaks: number[] }
type BarMark = { x: number; y: number; n: Note; t: number }

const COLORS = { open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' }
const NOTE_COLOUR = (n: Note) => (COLORS as Record<string, string>)[n.status || ''] || '#2F6BFF'
const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  return e
}

export class SceneEngine {
  opts: EngineOpts
  dom: EngineDom | null = null
  data: SceneScript
  vid: string
  version: number
  lang: 'vie' | 'eng'
  board?: string
  boardVersion?: string
  verdicts: Record<string, Verdict>
  wording: Record<string, Wording>
  shapes: Map<string, VoiceMade>
  voiceAvailable: boolean
  notes: Note[]
  filmMode: boolean
  filmData: FilmData | null = null
  filmWave: WaveData | null = null
  filmRows: T.FilmRow[] = []
  filmDur = 0
  filmRowId = ''

  time = 0
  playing = false
  rate = 1
  dirOn = true
  openLineId: string | null = null
  activeLine = -1
  activeShot = ''
  changedIndex = -1
  changedTimes: number[] = []
  changedIds: string[] = []
  voiceNotice = ''
  making = ''
  ready = false

  shots: T.TimedShot[] = []
  timed: T.TimedLine[] = []
  total = 0

  audio: HTMLAudioElement
  scrubAudio: HTMLAudioElement
  scrubAt = 0
  scrubStop = 0
  scrubTick = 0
  scrubPending: number | null = null
  wasPlaying = false
  barDown: { x: number; t: number; mark: BarMark | null; moved: boolean } | null = null
  barMarks: BarMark[] = []

  raf = 0
  lastNow = 0
  lastDraw = 0
  listeners = new Set<() => void>()
  snap: EngineSnap
  snapshotCache: EngineSnap
  frameTimes: number[] = []

  shownShotId = ''
  shownToken = ''
  shownUrl = ''
  wantedUrl = ''
  loadedImages = new Set<string>()
  clipName = ''
  clipArmed = false
  clipShown = false
  lastDirKey = ''
  dirHelpOpen = false

  pumping = false
  abort = new AbortController()
  retryAt = 0
  destroyed = false
  resizeObs: ResizeObserver | null = null
  filmLoaded = false
  onFrame?: (ts: number) => void

  constructor(opts: EngineOpts) {
    this.opts = opts
    this.data = opts.data
    this.vid = opts.vid
    this.version = opts.version
    this.lang = opts.lang
    this.board = opts.board
    this.boardVersion = opts.boardVersion
    this.verdicts = opts.verdicts
    this.wording = opts.wording
    this.shapes = opts.shapes as Map<string, VoiceMade>
    this.voiceAvailable = opts.voiceAvailable
    this.notes = opts.notes
    this.filmMode = opts.filmMode
    this.audio = new Audio()
    this.audio.preload = 'auto'
    this.scrubAudio = new Audio()
    this.snap = this.buildSnap()
    this.snapshotCache = this.snap
    this.recompute()
    if (this.filmMode) this.loadFilm()
  }

  // ------------------------------------------------------------ data
  ctx(): T.TimingCtx {
    return { data: this.data, wording: this.wording, verdicts: this.verdicts, shapes: this.shapes as unknown as T.Shapes, board: this.board }
  }

  recompute(keepLine = false) {
    const oldTimed = this.timed
    const oldTime = this.time
    this.shots = T.shotsAt(this.ctx())
    this.timed = T.timing(this.ctx())
    this.total = T.totalTime(this.ctx())
    if (this.filmMode) this.filmDur = this.computeFilmDur()
    if (this.filmMode) this.filmRows = T.buildFilmRows(this.ctx(), this.filmData, this.filmDur || this.total)
    if (keepLine) {
      const r = oldTimed.find((x) => x.start <= oldTime && oldTime < x.end + Math.max(0, (oldTimed[oldTimed.indexOf(x) + 1]?.start ?? this.total) - x.end))
        || oldTimed.filter((x) => x.start <= oldTime).at(-1)
      if (r) {
        const nr = this.timed.find((x) => x.x === r.x)
        if (nr) {
          const frac = Math.max(0, oldTime - r.start)
          this.time = nr.start + Math.min(frac, nr.dur)
        }
      }
    }
    this.time = Math.max(0, Math.min(this.time, this.total || 0))
    this.computeChanged()
    this.snapshotCache = this.buildSnap()
    this.notify()
  }

  computeChanged() {
    const news = this.data.scene?.news || []
    const tl = this.timed
    const rows: { id: string; t: number }[] = []
    for (const id of new Set(news.map(String))) {
      if (this.verdicts[id]?.verdict) continue
      const line = T.lineOf(this.data, id)
      if (!line || line.kind === 'cut') continue
      const r = tl.find((x) => x.x === line)
      rows.push({ id, t: r ? r.start : (line.t0 ?? 0) })
    }
    rows.sort((a, b) => a.t - b.t)
    this.changedIds = rows.map((r) => r.id)
    this.changedTimes = rows.map((r) => r.t)
    this.changedIndex = this.currentChangedIndex()
  }

  currentChangedIndex() {
    const t = this.filmMode ? this.filmTime() : this.time
    let cur = -1
    for (let i = 0; i < this.changedTimes.length; i++) if (this.changedTimes[i] <= t + 0.08) cur = i
    return cur
  }

  filmTime() {
    const v = this.dom?.film
    return v ? (v.currentTime || 0) : this.time
  }

  computeFilmDur() {
    const v = this.dom?.film
    if (v && isFinite(v.duration) && v.duration > 0) return v.duration
    const fs = this.filmData?.shots || []
    if (fs.length) return (+fs[fs.length - 1][0] || 0) + 4
    return 0
  }

  async loadFilm() {
    try {
      const film = this.data.scene?.film
      if (!film) return
      const [fd, wv] = await Promise.all([
        getFilm(film.id, film.v).catch(() => null),
        getWave(film.id, film.v).catch(() => null),
      ])
      if (this.destroyed) return
      this.filmData = (this.lang === 'eng' ? (fd?.en || fd?.vi) : fd?.vi) || null
      this.filmWave = wv
      this.filmDur = this.computeFilmDur()
      this.filmRows = T.buildFilmRows(this.ctx(), this.filmData, this.filmDur || this.total)
      this.notify()
    } catch { /* film timeline stays without rows */ }
  }

  // ------------------------------------------------------------ store
  buildSnap(): EngineSnap {
    return {
      playing: this.playing,
      filmMode: this.filmMode,
      rate: this.rate,
      total: this.filmMode ? (this.filmDur || this.total) : this.total,
      activeLine: this.activeLine,
      activeShot: this.activeShot,
      openLineId: this.openLineId,
      changedIndex: this.changedIndex,
      changedTimes: this.changedTimes,
      changedIds: this.changedIds,
      dirOn: this.dirOn,
      filmRow: this.filmRowId,
      voiceNotice: this.voiceNotice,
      making: this.making,
      ready: this.ready,
      filmDur: this.filmDur,
      shownToken: this.shownToken,
      clipReady: this.clipShown,
    }
  }

  getSnapshot = () => this.snapshotCache

  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => { this.listeners.delete(cb) }
  }

  notify() {
    const next = this.buildSnap()
    const prev = this.snapshotCache
    let changed = false
    for (const k of Object.keys(next) as (keyof EngineSnap)[]) {
      const a = next[k], b = prev[k]
      if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length || a.some((v, i) => v !== b[i])) { changed = true; break }
      } else if (a !== b) { changed = true; break }
    }
    if (!changed) return
    this.snapshotCache = next
    for (const cb of [...this.listeners]) cb()
  }

  // ------------------------------------------------------------ dom
  attach(dom: EngineDom) {
    this.dom = dom
    this.imgEl = dom.img
    const c = dom.canvas
    c.addEventListener('pointerdown', this.onPointerDown)
    c.addEventListener('pointermove', this.onPointerMove)
    c.addEventListener('pointerup', this.onPointerUp)
    c.addEventListener('pointercancel', this.onPointerCancel)
    this.filmEvents = {
      loadedmetadata: () => {
        this.filmDur = this.computeFilmDur()
        this.filmRows = T.buildFilmRows(this.ctx(), this.filmData, this.filmDur || this.total)
        this.filmRows.forEach((fr) => { /* rows ready */ })
        this.notify()
      },
      ended: () => { this.playing = false; this.notify() },
      play: () => { if (this.filmMode) { this.playing = true; this.lastNow = performance.now(); this.notify() } },
      pause: () => { if (this.filmMode) { this.playing = false; this.notify() } },
    }
    for (const [k, f] of Object.entries(this.filmEvents)) dom.film.addEventListener(k, f)
    if (this.filmMode) this.setupFilm()
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => { this.lastDirKey = ''; this.draw() })
      this.resizeObs.observe(dom.stage)
    }
    this.clipArmed = true
    this.lastNow = performance.now()
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
  }
  imgEl: HTMLImageElement | null = null
  filmEvents: Record<string, EventListener> | null = null

  setupFilm() {
    const v = this.dom?.film
    const film = this.data.scene?.film
    if (!v || !film || this.filmLoaded) return
    this.filmLoaded = true
    v.muted = false
    v.controls = false
    v.playsInline = true
    v.src = `${BASE}/media/${film.id}/${film.v}`
  }

  destroy() {
    this.destroyed = true
    cancelAnimationFrame(this.raf)
    this.abort.abort()
    this.scrubHush()
    this.resizeObs?.disconnect()
    const dom = this.dom
    if (dom) {
      dom.canvas.removeEventListener('pointerdown', this.onPointerDown)
      dom.canvas.removeEventListener('pointermove', this.onPointerMove)
      dom.canvas.removeEventListener('pointerup', this.onPointerUp)
      dom.canvas.removeEventListener('pointercancel', this.onPointerCancel)
      if (this.filmEvents) for (const [k, f] of Object.entries(this.filmEvents)) dom.film.removeEventListener(k, f)
      dom.film.pause()
      dom.clip.pause()
      dom.clip.removeAttribute('src')
    }
    try { this.audio.pause(); this.audio.removeAttribute('src') } catch { /* ignore */ }
    for (const v of this.shapes.values()) if (v.url) URL.revokeObjectURL(v.url)
  }

  // ------------------------------------------------------------ transport
  play() {
    if (this.filmMode) {
      const v = this.dom?.film
      if (!v) return
      if (v.ended || (isFinite(v.duration) && v.currentTime >= v.duration - 0.05)) v.currentTime = 0
      this.playing = true
      v.play().catch(() => { this.playing = false; this.notify() })
      this.notify()
      return
    }
    if (this.data.translation && !this.voiceAvailable) return
    if (this.playing) return
    if (this.total > 0 && this.time >= this.total - 0.02) this.time = 0
    this.playing = true
    this.lastNow = performance.now()
    this.voiceNotice = ''
    this.pumpVoices()
    this.notify()
  }

  pause() {
    if (this.filmMode) {
      this.dom?.film.pause()
      this.playing = false
    } else {
      this.playing = false
      this.audio.pause()
    }
    this.notify()
  }

  toggle() {
    if (this.playing) this.pause()
    else this.play()
  }

  seek(t: number) {
    if (this.filmMode) {
      const v = this.dom?.film
      const dur = this.filmDur || this.total
      const tt = Math.max(0, Math.min(Math.max(0, dur - 0.01), t))
      if (v) { try { v.currentTime = tt } catch { /* ignore */ } }
      this.time = tt
      this.afterTime()
      return
    }
    this.time = Math.max(0, Math.min(this.total, t))
    this.afterTime()
  }

  afterTime() {
    if (this.playing) this.syncAudio(true)
    this.updateActive(true)
    this.notify()
    this.draw()
  }

  setRate(r: number) {
    this.rate = r
    if (this.filmMode) { if (this.dom?.film) this.dom.film.playbackRate = r }
    else { this.audio.playbackRate = r; this.scrubAudio.playbackRate = r }
    this.notify()
  }

  setDir(on: boolean) {
    this.dirOn = on
    this.lastDirKey = ''
    this.notify()
  }

  toggleDir(force?: boolean) {
    if (!this.data.shots.length) return
    const next = force != null ? !!force : (!this.playing ? !this.dirOn : true)
    this.dirOn = next
    if (this.dirOn && this.playing) this.pause()
    this.lastDirKey = ''
    this.draw()
    this.notify()
  }

  openLine(id: string | null, jump = false) {
    this.openLineId = id
    if (jump && id) {
      const line = T.lineOf(this.data, id)
      if (line) {
        const r = this.timed.find((x) => x.x === line)
        const t = r ? r.start : (line.t0 ?? 0)
        if (this.filmMode) {
          const row = this.filmRows.find((fr) => fr.cellId && (this.data.shots.find((s) => s.id === fr.cellId)?.lines || []).map(String).includes(String(id)))
          if (row) this.seek(row.start)
        } else {
          const was = this.playing
          if (was) this.pause()
          this.seek(t)
          if (was) this.play()
        }
        void t
      }
    }
    this.notify()
  }

  selectShot(id: string) {
    if (this.filmMode) {
      const row = this.filmRows.find((r) => r.cellId === id)
      if (row) this.seek(row.start)
      return
    }
    const a = this.shots.find((x) => String(x.s.id) === String(id))
    if (!a) return
    if (this.playing) this.pause()
    this.seek(Math.min(Math.max(0, this.total - 0.001), a.t + 0.001))
  }

  stepPicture(dir: number) {
    if (this.filmMode) {
      const list = this.filmSeekPoints()
      const t = this.filmTime()
      const i = Math.max(0, list.findLastIndex((x) => x <= t + 0.02))
      const j = dir > 0 ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1)
      this.seek(list[j] ?? 0)
      return
    }
    const list = T.pictureTimes(this.ctx())
    if (!list.length) return
    const t = this.time
    let i = list.findLastIndex((x) => x <= t + 0.02)
    if (i < 0) i = 0
    const j = dir > 0 ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1)
    this.seek(list[j] + 0.001)
  }

  filmSeekPoints() {
    return this.filmNoteMarks().map((m) => m.t).concat(this.filmRows.map((r) => r.start)).sort((a, b) => a - b)
  }

  gotoChanged(id: string, keepPlaying?: boolean) {
    const idx = this.changedIds.indexOf(id)
    if (idx < 0) return
    const t = this.changedTimes[idx]
    const was = keepPlaying != null ? keepPlaying : this.playing
    this.openLineId = id
    if (this.filmMode) {
      if (this.playing) this.pause()
      this.seek(t)
      if (was) this.play()
    } else {
      if (this.playing) this.pause()
      this.seek(Math.max(0, Math.min((this.total || 1) - 0.001, t)))
      if (was) this.play()
    }
    this.notify()
  }

  jumpChanged(dir: number) {
    if (!this.changedIds.length) return
    const t = this.filmMode ? this.filmTime() : this.time
    let hit = -1
    if (dir > 0) hit = this.changedTimes.findIndex((x) => x > t + 0.05)
    else {
      for (let i = this.changedTimes.length - 1; i >= 0; i--) if (this.changedTimes[i] < t - 0.05) { hit = i; break }
    }
    if (hit < 0) return
    this.gotoChanged(this.changedIds[hit], this.playing)
  }

  filmNoteMarks(): T.NoteMark[] {
    if (!this.filmRows.length) return []
    const rows = this.shots
    const out: T.NoteMark[] = []
    for (const m of T.noteMarks(this.ctx(), this.notes)) {
      const a = rows.find((x) => m.t >= x.t - 0.01 && m.t < x.end + 0.01) || rows.at(-1)
      const fr = a && this.filmRows.find((r) => r.cellId === String(a.s.id))
      if (!fr || !a) continue
      const frac = Math.max(0, Math.min(1, (m.t - a.t) / Math.max(0.01, a.end - a.t)))
      out.push({ ...m, t: fr.start + frac * (fr.end - fr.start) })
    }
    return out
  }

  jumpBar(dir: number) {
    if (this.filmMode) {
      const t = this.filmTime()
      const marks = this.filmNoteMarks().map((m) => m.t).filter((x) => (dir > 0 ? x > t + 0.15 : x < t - 0.15)).sort((a, b) => a - b)
      const t2 = dir > 0 ? marks[0] : marks.at(-1)
      if (t2 != null) { this.seek(t2); return }
      const rows = this.filmRows.slice().sort((a, b) => a.start - b.start)
      const next = dir > 0 ? rows.find((r) => r.start > t + 0.05) : [...rows].reverse().find((r) => r.start < t - 0.05)
      if (next) this.seek(next.start)
      return
    }
    this.jumpChanged(dir)
  }

  // ------------------------------------------------------------ voice
  async pumpVoices() {
    if (this.pumping || this.filmMode || !this.voiceAvailable || this.destroyed) return
    if (!this.playing) return
    if (performance.now() < this.retryAt) return
    const at = this.time
    const say = this.timed.filter((r) => r.x.kind === 'say' && r.x.translation !== 'missing')
    const idx = Math.max(0, say.findIndex((r) => r.end > at))
    const upcoming = say.slice(idx, idx + 2)
    const hasVoice = (r: T.TimedLine) => !!this.shapes.get(T.voiceKey(T.nowSaid(r.x, this.wording, this.verdicts)))?.url
    const missing = upcoming.filter((r) => !hasVoice(r))
    this.making = missing.length ? `Making the voice: ${upcoming.length - missing.length} of ${upcoming.length}` : ''
    this.notify()
    const row = missing[0]
    if (!row) { this.making = ''; return }
    this.pumping = true
    const req = T.nowSaid(row.x, this.wording, this.verdicts)
    const key = T.voiceKey(req)
    try {
      const made = await fetchVoice(this.vid, this.version, this.lang, this.boardVersion, req, this.abort.signal)
      if (this.destroyed) { URL.revokeObjectURL(made.url); return }
      this.shapes.set(key, made)
      this.voiceNotice = ''
      this.recompute(true)
      if (this.playing) this.syncAudio(true)
      this.draw()
    } catch (e) {
      if (this.destroyed) return
      const err = e as Error
      if (err.name === 'AbortError') return
      this.voiceNotice = "The voice isn't answering. The text still works."
      this.retryAt = performance.now() + 8000
    } finally {
      this.pumping = false
      this.making = ''
      this.notify()
    }
    if (this.playing && !this.destroyed) this.pumpVoices()
  }

  syncAudio(forceSeek = false) {
    if (this.filmMode) return
    const t = this.time
    const row = this.timed.find((r) => t >= r.start - 1e-4 && t < r.end)
    const say = row && row.x.kind === 'say' && row.x.translation !== 'missing'
    const key = row && say ? T.voiceKey(T.nowSaid(row.x, this.wording, this.verdicts)) : ''
    const made = key ? this.shapes.get(key) : null
    if (!row || !made || !made.url) {
      if (!this.audio.paused) this.audio.pause()
      return
    }
    const offset = Math.max(0, Math.min(made.dur - 0.01, t - row.start))
    this.audio.playbackRate = this.rate
    if (this.audio.dataset.key !== key || this.audio.src !== made.url) {
      this.audio.dataset.key = key
      this.audio.src = made.url
      this.audio.currentTime = 0
      const setOff = () => { try { this.audio.currentTime = offset } catch { /* ignore */ } }
      if (this.audio.readyState >= 1) setOff()
      else this.audio.addEventListener('loadedmetadata', setOff, { once: true })
    } else if (forceSeek || Math.abs(this.audio.currentTime - offset) > 0.18) {
      if (!this.audio.seeking) { try { this.audio.currentTime = offset } catch { /* ignore */ } }
    }
    if (this.playing) {
      if (this.audio.paused) this.audio.play().catch(() => { /* the browser may ask for a tap */ })
    } else if (!this.audio.paused) this.audio.pause()
  }

  scrubHush() {
    clearTimeout(this.scrubStop)
    clearTimeout(this.scrubTick)
    this.scrubPending = null
    try { this.scrubAudio.pause() } catch { /* ignore */ }
  }

  scrubPlay(t: number) {
    this.scrubAt = performance.now()
    clearTimeout(this.scrubStop)
    try { this.scrubAudio.pause() } catch { /* ignore */ }
    if (this.filmMode) {
      const v = this.dom?.film
      if (v && this.filmDur) { try { v.currentTime = Math.max(0, Math.min(this.filmDur - 0.05, t)) } catch { /* ignore */ } }
      return
    }
    const row = this.timed.find((r) => r.x.kind === 'say' && t >= r.start && t < r.end)
    if (!row) return
    const key = T.voiceKey(T.nowSaid(row.x, this.wording, this.verdicts))
    const made = this.shapes.get(key)
    if (!made?.url) return
    const off = Math.max(0, Math.min(made.dur - 0.02, t - row.start))
    if (off >= made.dur - 0.01) return
    try {
      if (this.scrubAudio.src !== made.url) this.scrubAudio.src = made.url
      this.scrubAudio.playbackRate = this.rate
      if (this.scrubAudio.readyState >= 1) this.scrubAudio.currentTime = off
      else this.scrubAudio.onloadedmetadata = () => { this.scrubAudio.currentTime = off }
      this.scrubAudio.play().catch(() => { /* ignore */ })
      this.scrubStop = window.setTimeout(() => { try { this.scrubAudio.pause() } catch { /* ignore */ } }, 130)
    } catch { /* ignore */ }
  }

  scrubHear(t: number) {
    const now = performance.now()
    if (now - this.scrubAt < 80) {
      this.scrubPending = t
      clearTimeout(this.scrubTick)
      this.scrubTick = window.setTimeout(() => {
        if (this.scrubPending != null) {
          const p = this.scrubPending
          this.scrubPending = null
          this.scrubPlay(p)
        }
      }, 80 - (now - this.scrubAt) + 5)
      return
    }
    this.scrubPlay(t)
  }

  // ------------------------------------------------------------ timeline pointer
  canvasLocal(e: PointerEvent) {
    const c = this.dom!.canvas
    const r = c.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: c.clientWidth, h: c.clientHeight }
  }
  barDur() { return this.filmMode ? (this.filmDur || this.total) : this.total }
  timeAtX(x: number) {
    const c = this.dom!.canvas
    const w = c.clientWidth
    const PAD = 6
    const d = this.barDur()
    return Math.max(0, Math.min(d, ((x - PAD) / Math.max(1, w - 2 * PAD)) * d))
  }
  markAt(e: PointerEvent) {
    const { x, y } = this.canvasLocal(e)
    return this.barMarks.map((m) => ({ ...m, dx: Math.abs(m.x - x), dy: Math.abs(m.y - y) }))
      .filter((m) => m.dx < 10 && m.dy < 12).sort((a, b) => a.dx - b.dx)[0] || null
  }
  onPointerDown = (e: PointerEvent) => {
    if (!this.barDur()) return
    const c = this.dom!.canvas
    c.setPointerCapture(e.pointerId)
    this.wasPlaying = this.playing
    const { x } = this.canvasLocal(e)
    this.barDown = { x, t: this.timeAtX(x), mark: this.markAt(e), moved: false }
    if (this.playing) this.pause()
    this.scrubHush()
    if (!this.barDown.mark) {
      this.seek(this.barDown.t)
      if (!this.filmMode) this.scrubHear(this.barDown.t)
    }
  }
  onPointerMove = (e: PointerEvent) => {
    if (!this.barDown) return
    const { x } = this.canvasLocal(e)
    if (Math.abs(x - this.barDown.x) > 4) this.barDown.moved = true
    if (this.barDown.moved) {
      this.barDown.mark = null
      const t = this.timeAtX(x)
      this.seek(t)
      if (!this.filmMode) this.scrubHear(t)
    }
  }
  onPointerUp = () => {
    if (!this.barDown) return
    const d = this.barDown
    this.barDown = null
    this.scrubHush()
    if (!d.moved && d.mark) {
      this.opts.onNoteClick?.(d.mark.n)
    } else if (this.wasPlaying) {
      this.play()
    }
    this.wasPlaying = false
  }
  onPointerCancel = () => {
    this.barDown = null
    this.scrubHush()
    this.wasPlaying = false
  }

  // ------------------------------------------------------------ the frame loop
  loop(ts: number) {
    if (this.destroyed) return
    this.raf = requestAnimationFrame(this.loop)
    this.frameTimes.push(ts)
    while (this.frameTimes.length > 120 && this.frameTimes[0] < ts - 2000) this.frameTimes.shift()
    this.onFrame?.(ts)
    const dt = Math.min(0.1, (ts - this.lastNow) / 1000)
    this.lastNow = ts
    if (this.filmMode) {
      const v = this.dom?.film
      const t = v ? (v.currentTime || 0) : 0
      this.time = t
      if (v) {
        const playing = !v.paused && !v.ended
        if (playing !== this.playing) this.playing = playing
      }
      this.updateFilmActive(t)
      this.updateActive(false)
      this.updateTimeLabel(t)
      this.draw()
      this.notify()
      return
    }
    if (this.playing) {
      const row = this.timed.find((r) => this.time >= r.start - 1e-4 && this.time < r.end)
      const say = row && row.x.kind === 'say' && row.x.translation !== 'missing'
      const key = row && say ? T.voiceKey(T.nowSaid(row.x, this.wording, this.verdicts)) : ''
      const made = key ? this.shapes.get(key) : null
      const waiting = !!(say && !made?.url)
      if (waiting) {
        if (this.voiceAvailable) this.pumpVoices()
      } else {
        this.time += dt * this.rate
        if (this.time >= this.total) {
          this.time = this.total
          this.playing = false
          this.audio.pause()
        }
      }
      this.syncAudio(!waiting)
    } else if (!this.audio.paused) {
      this.audio.pause()
    }
    const t = this.time
    this.renderBoardFrame(t)
    this.updateActive(false)
    this.updateTimeLabel(t)
    this.draw()
    this.notify()
  }

  updateTimeLabel(t: number) {
    const el = this.dom?.timeNow
    if (!el) return
    const dur = this.filmMode ? (this.filmDur || this.total) : this.total
    const txt = `${T.clock(t)} / ${T.clock(dur)}`
    if (el.dataset.text !== txt) {
      el.dataset.text = txt
      el.textContent = txt
    }
  }

  lineAt(t: number): number {
    let at = -1
    for (const r of this.timed) {
      if (r.x.kind !== 'cut' && r.start <= t + 0.02) {
        const idx = this.data.lines.indexOf(r.x)
        if (idx >= 0) at = idx
      }
    }
    return at
  }

  updateActive(force: boolean) {
    if (this.filmMode) {
      const t = this.filmTime()
      const row = T.filmRowAt(this.filmRows, t)
      const rid = row?.cellId || ''
      let line = this.activeLine
      const cell = row ? this.data.shots.find((s) => String(s.id) === rid) : null
      if (cell) {
        const ids = (cell.lines || []).map(String)
        const idx = ids.map((id) => this.data.lines.findIndex((l) => String(l.id) === id)).find((i) => i >= 0)
        if (idx != null) line = idx
      }
      const changed = this.currentChangedIndex()
      if (force || rid !== this.filmRowId || line !== this.activeLine || changed !== this.changedIndex) {
        this.filmRowId = rid
        this.activeShot = rid
        this.activeLine = line
        this.changedIndex = changed
        this.notify()
      }
      return
    }
    const t = this.time
    const a = T.shotNow(this.shots, t)
    const sid = a ? String(a.s.id) : ''
    const line = this.lineAt(t)
    const changed = this.currentChangedIndex()
    if (force || sid !== this.activeShot || line !== this.activeLine || changed !== this.changedIndex) {
      this.activeShot = sid
      this.activeLine = line
      this.changedIndex = changed
      this.notify()
    }
  }

  updateFilmActive(t: number) {
    const row = T.filmRowAt(this.filmRows, t)
    if (!row) return
    if (row.cellId !== this.shownShotId) {
      this.shownShotId = row.cellId
      this.shownToken = ''
      this.lastDirKey = ''
    }
  }

  // ------------------------------------------------------------ picture (outside React)
  setPicture(token: string) {
    const img = this.imgEl
    if (!img) return
    const disp = token
    const url = scriptPreviewUrl(this.vid, disp, this.data.previews?.[disp])
    if (this.shownUrl === url) return
    this.wantedUrl = url
    if (this.loadedImages.has(url)) {
      this.shownUrl = url
      img.src = url
      return
    }
    const im = new Image()
    im.onload = () => {
      this.loadedImages.add(url)
      if (this.destroyed || this.wantedUrl !== url) return
      this.shownUrl = url
      img.src = url
    }
    im.src = url
  }

  ensureClip(name: string, t: number) {
    if (!this.clipArmed) return
    const ctx = this.ctx()
    const ranges = T.clipRanges(ctx)
    const r = ranges.find((x) => t >= x.base - 6 && t <= x.end + 2)
    if (!r) return
    const v = this.dom?.clip
    if (!v) return
    const key = `${this.vid}/${r.name}`
    if (this.clipName === key) return
    this.clipName = key
    v.dataset.name = r.name
    const ch = this.data.clip_previews?.[r.name]
    const src = clipPreviewUrl(this.vid, r.name, ch)
    if (v.dataset.src !== src) {
      v.hidden = true
      v.dataset.src = src
      v.src = src
      v.load()
    }
    void name
  }

  renderBoardFrame(t: number) {
    if (this.filmMode) {
      const v = this.dom?.film
      if (v) { v.hidden = false }
      const img = this.imgEl
      if (img) img.hidden = true
      const clip = this.dom?.clip
      if (clip) { clip.hidden = true; if (!clip.paused) clip.pause() }
      this.clipShown = false
      this.shownToken = ''
      this.lastDirKey = ''
      return
    }
    const a = T.shotNow(this.shots, t)
    if (!a) return
    const sid = String(a.s.id)
    this.ensureClip(a.s.clip || '', t)
    const files = a.s.images || []
    const k = T.pictureIndex(a, t)
    const token = k >= 0 ? T.displayToken(a, k) : ''
    if (token) this.setPicture(token)
    const clip = this.dom?.clip
    let clipReady = false
    if (a.s.clip && clip) {
      const ranges = T.clipRanges(this.ctx())
      const range = ranges.find((r) => r.id === (a.s.clip_base || a.s.id) && r.name === a.s.clip)
      if (range && clip.dataset.name === range.name && clip.readyState >= 2 && !clip.error) {
        clipReady = true
        const local = Math.max(0, t - a.t)
        const from = Number.isFinite(a.s.clip_from) ? (a.s.clip_from as number) : 0
        const part = Number.isFinite(a.s.clip_len) ? (a.s.clip_len as number) : (a.end - a.t)
        const ct = from + Math.min(local, Math.max(0, part - 0.001))
        const maxT = (clip.duration || 0) > 0 ? Math.max(0, clip.duration - 0.02) : ct
        const target = Math.min(ct, maxT)
        clip.muted = true
        clip.hidden = false
        if (this.playing) {
          if (clip.paused) clip.play().catch(() => { /* ignore */ })
          if (Math.abs(clip.currentTime - target) > 0.12 && !clip.seeking) { try { clip.currentTime = target } catch { /* ignore */ } }
        } else {
          if (!clip.paused) clip.pause()
          if (Math.abs(clip.currentTime - target) > 0.005 && !clip.seeking) { try { clip.currentTime = target } catch { /* ignore */ } }
        }
      }
    }
    if (!clipReady && clip && !clip.hidden) {
      clip.hidden = true
      if (!clip.paused) clip.pause()
    }
    this.clipShown = clipReady
    const img = this.imgEl
    if (img) {
      img.hidden = !token
    }
    const stage = this.dom?.stage
    if (stage) stage.classList.toggle('nopic', !token && !clipReady)
    this.shownToken = token
    this.shownShotId = sid
    this.applyCamera(a, t)
    const dirKey = `${sid}|${token}|${this.dirOn}|${this.playing}|${this.filmMode}|${stage?.clientWidth || 0}x${stage?.clientHeight || 0}`
    if (dirKey !== this.lastDirKey) {
      this.lastDirKey = dirKey
      this.drawDir(a)
    }
  }

  applyCamera(a: T.TimedShot, t: number) {
    const img = this.imgEl
    const clip = this.dom?.clip
    const clear = () => {
      if (img && img.style.transform) { img.style.transform = ''; img.style.transformOrigin = '' }
      if (clip && clip.style.transform) { clip.style.transform = ''; clip.style.transformOrigin = '' }
    }
    const s = a.s, cam = s.camera
    if (!this.playing || !cam || !cam.from || !cam.to || cam.move === 'hold') { clear(); return }
    const dur = Math.max(0.01, (cam.at?.[1] ?? (a.end - a.t)) - (cam.at?.[0] ?? 0))
    const local = (t - a.t) - (cam.at?.[0] ?? 0)
    let p = Math.max(0, Math.min(1, local / dur))
    if (cam.ease === 'in-out') p = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
    const A = cam.from, B = cam.to
    const mix = (i: number) => (+A[i] || 0) + ((+B[i] || 0) - (+A[i] || 0)) * p
    const x = mix(0), y = mix(1), w = Math.max(0.01, mix(2)), h = Math.max(0.01, mix(3))
    const tr = `translate(${(-x / w) * 100}%, ${(-y / h) * 100}%) scale(${1 / w}, ${1 / h})`
    for (const e of [img, clip]) {
      if (!e) continue
      e.style.transformOrigin = '0 0'
      e.style.transform = tr
    }
  }

  // ------------------------------------------------------------ signs (direction notes) drawn over the picture
  drawDir(a: T.TimedShot | null) {
    const svg = this.dom?.svg
    if (!svg) return
    while (svg.firstChild) svg.removeChild(svg.firstChild)
    const on = !this.filmMode && this.dirOn && !this.playing && !!a
    if (!on || !a) { svg.style.display = 'none'; return }
    const s = a.s
    const stage = this.dom!.stage
    const w = stage.clientWidth, h = stage.clientHeight
    if (!w || !h) { svg.style.display = 'none'; return }
    svg.style.display = 'block'
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    const r = { x: 0, y: 0, w, h }
    const P = (x: number, y: number): [number, number] => [r.x + (+x || 0) * r.w, r.y + (+y || 0) * r.h]
    const fs = Math.max(10, Math.min(15, Math.min(r.w, r.h) * 0.026))
    const chip = (x: number, y: number, text: string, color = '#fff', bg = 'rgba(18,18,20,.82)', align: 'left' | 'right' | 'center' = 'left', parent: Element = svg): [number, number, number, number] => {
      const pad = fs * 0.5, cw = text.length * fs * 0.56 + pad * 2, ch = fs * 1.55
      let px = x, py = y
      if (align === 'right') px -= cw; else if (align === 'center') px -= cw / 2
      px = Math.max(r.x + 4, Math.min(r.x + r.w - cw - 4, px))
      py = Math.max(r.y + 4, Math.min(r.y + r.h - ch - 4, py))
      parent.append(svgEl('rect', { x: px, y: py, width: cw, height: ch, rx: 4, fill: bg }))
      const t = svgEl('text', { x: px + pad, y: py + ch * 0.7, fill: color, 'font-size': fs, 'font-family': 'system-ui, sans-serif', 'font-weight': 600 })
      t.textContent = text
      parent.append(t)
      return [px, py, cw, ch]
    }
    const head = (x1: number, y1: number, x2: number, y2: number, color: string, width = 2.6, dash = '', parent: Element = svg, hl = Math.max(9, fs * 0.65)) => {
      if (Math.hypot(x2 - x1, y2 - y1) < 2) return
      const ang = Math.atan2(y2 - y1, x2 - x1)
      const bx = x2 - Math.cos(ang) * hl, by = y2 - Math.sin(ang) * hl
      const line = (col: string, lw: number) => svgEl('line', { x1, y1, x2: bx, y2: by, stroke: col, 'stroke-width': lw, 'stroke-linecap': 'round', ...(dash ? { 'stroke-dasharray': dash } : {}) })
      parent.append(line('rgba(255,255,255,.9)', width + 2.4), line(color, width))
      const nx = -Math.sin(ang), ny = Math.cos(ang), hw = hl * 0.46
      const pts: [number, number][] = [[x2, y2], [bx + nx * hw, by + ny * hw], [bx - nx * hw, by - ny * hw]]
      parent.append(svgEl('polygon', { points: pts.map((p) => p.map((v) => +v.toFixed(1)).join(',')).join(' '), fill: color, stroke: 'rgba(255,255,255,.95)', 'stroke-width': 1.5 }))
    }
    const cam = s.camera
    if (cam && cam.from && cam.to && cam.move !== 'hold') {
      const A = cam.from, B = cam.to
      const fr = (arr: number[]) => [r.x + arr[0] * r.w, r.y + arr[1] * r.h, arr[2] * r.w, arr[3] * r.h]
      for (const [arr, strong] of [[A, true], [B, false]] as [number[], boolean][]) {
        if (!arr) continue
        const [x, y, cw, ch] = fr(arr)
        const col = strong ? '#3AD1FF' : 'rgba(58,209,255,.55)'
        const rect = (stroke: string, sw: number) => svgEl('rect', { x, y, width: cw, height: ch, fill: 'none', stroke, 'stroke-width': sw, 'stroke-dasharray': strong ? `${fs * 0.6} ${fs * 0.4}` : `${fs * 0.3} ${fs * 0.4}`, rx: 2 })
        svg.append(rect('rgba(255,255,255,.85)', strong ? 4.2 : 3), rect(col, strong ? 2.4 : 1.5))
      }
      for (const [cx, cy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const ax = r.x + (A[0] + cx * A[2]) * r.w, ay = r.y + (A[1] + cy * A[3]) * r.h
        const bx = r.x + (B[0] + cx * B[2]) * r.w, by = r.y + (B[1] + cy * B[3]) * r.h
        head(ax, ay, bx, by, '#3AD1FF', 2.2)
      }
    }
    const layerY = (l: { what?: string; speed?: number; to?: string }, i: number) => {
      const t = String(l.what || '').toLowerCase()
      let y = 0.58
      if (/(water|lake|river|sea|wave|rapids|stream|white water|reflection|hull)/.test(t)) y = 0.78
      else if (/(hill|mountain|mist|cloud|sky|rain|forest|tree|roof|horizon|far)/.test(t)) y = 0.31
      else if (/(ground|earth|road|path|floor|bank|grass|field|gravel|shore)/.test(t)) y = 0.72
      else if (/(fire|smoke|lamp|light|ember)/.test(t)) y = 0.52
      return Math.max(0.12, Math.min(0.88, y + (i % 2 ? 0.08 : 0) - (i > 2 ? 0.06 : 0)))
    }
    const placed: number[][] = []
    const overlaps = (a2: number[], b: number[], m = 4) => !(a2[0] + a2[2] + m <= b[0] || b[0] + b[2] + m <= a2[0] || a2[1] + a2[3] + m <= b[1] || b[1] + b[3] + m <= a2[1])
    const figureWords = /\b(anya|grandmother|grandfather|father|mother|uncle|aunt|sister|brother|man|woman|boy|girl|baby|child|children|people|person|figure|someone|soldier|men|women|villager|boatman|she|he|they|him|her)\b/i
    const placeMoveLabel = (text: string, x1: number, y1: number, x2: number, y2: number, isFigure: boolean) => {
      const pad = fs * 0.5, cw = text.length * fs * 0.56 + pad * 2, ch = fs * 1.55
      const ang = Math.atan2(y2 - y1, x2 - x1), cx0 = Math.cos(ang), sy0 = Math.sin(ang)
      const away = [-cx0, -sy0], p1 = [-sy0, cx0], p2 = [sy0, -cx0]
      const dirs = [away, p1, p2, [away[0] * 0.7 + p1[0] * 0.7, away[1] * 0.7 + p1[1] * 0.7], [away[0] * 0.7 + p2[0] * 0.7, away[1] * 0.7 + p2[1] * 0.7], [p1[0] * 0.7 + cx0 * 0.7, p1[1] * 0.7 + sy0 * 0.7], [p2[0] * 0.7 + cx0 * 0.7, p2[1] * 0.7 + sy0 * 0.7]]
      const gaps = isFigure ? [50, 66, 84, 102, 118] : [12, 20, 32, 45, 110, 120]
      for (const gap of gaps) for (const [dx, dy] of dirs) {
        const len = Math.hypot(dx, dy)
        if (len < 0.2) continue
        const nx = dx / len, ny = dy / len, ext = Math.abs(nx) * cw / 2 + Math.abs(ny) * ch / 2
        const cx = x1 + nx * (gap + ext), cy = y1 + ny * (gap + ext), box = [cx - cw / 2, cy - ch / 2, cw, ch]
        if (box[0] < r.x + 4 || box[1] < r.y + 4 || box[0] + cw > r.x + r.w - 4 || box[1] + ch > r.y + r.h - 4) continue
        if (placed.some((b) => overlaps(box, b))) continue
        placed.push(box)
        return { box, gap }
      }
      const cx = Math.max(r.x + 4 + cw / 2, Math.min(r.x + r.w - 4 - cw / 2, x1 + 16)), cy = Math.max(r.y + 4 + ch / 2, Math.min(r.y + r.h - 4 - ch / 2, y1))
      const box = [cx - cw / 2, cy - ch / 2, cw, ch]
      placed.push(box)
      return { box, gap: 16 }
    }
    for (const m of s.moves || []) {
      if (!m || !m.from || !m.to) continue
      const [x1, y1] = P(m.from[0], m.from[1]), [x2, y2] = P(m.to[0], m.to[1])
      const g = svgEl('g')
      const ttl = svgEl('title')
      ttl.textContent = [m.who, m.how].filter(Boolean).join(': ') || 'start'
      g.append(ttl)
      head(x1, y1, x2, y2, '#FF4D3A', 3.4, '', g, 18)
      g.append(svgEl('circle', { cx: x1, cy: y1, r: 4.5, fill: '#FF4D3A', stroke: '#fff', 'stroke-width': 1.5 }))
      const dur = Math.max(0, (+(m.at?.[1] ?? 0)) - (+(m.at?.[0] ?? 0)))
      const text = `start${dur > 0 ? ` · ${dur.toFixed(1)} s` : ''}`
      const isFigure = figureWords.test(String(m.who || ''))
      const { box, gap } = placeMoveLabel(text, x1, y1, x2, y2, isFigure)
      chip(box[0], box[1], text, '#fff', 'rgba(255,77,58,.92)', 'left', g)
      if (isFigure || gap > 26) {
        const ex = Math.max(box[0], Math.min(box[0] + box[2], x1))
        const ey = Math.max(box[1], Math.min(box[1] + box[3], y1))
        const seg = (col: string, lw: number) => svgEl('line', { x1: ex, y1: ey, x2: x1, y2: y1, stroke: col, 'stroke-width': lw, 'stroke-linecap': 'round' })
        g.append(seg('rgba(255,255,255,.75)', 2.6), seg('#74777c', 1.2))
      }
      svg.append(g)
    }
    ;(s.layers || []).forEach((l, i) => {
      if (!l) return
      const dir = String(l.to || 'right').toLowerCase()
      const sp = `${l.what || ''} ${l.speed != null ? `${l.speed} %/s` : ''}`.trim()
      const pad = fs * 0.5, tw = sp.length * fs * 0.56 + pad * 2, th = fs * 1.55, margin = 8, ahl = Math.max(8, fs * 0.55)
      if (dir === 'left' || dir === 'right') {
        const y = r.y + r.h * layerY(l, i)
        const right = dir === 'right'
        const bx = right ? r.x + r.w - margin - tw : r.x + margin
        const by = Math.max(r.y + margin, Math.min(r.y + r.h - margin - th, y - th / 2))
        const cy = by + th / 2, ar = Math.max(16, fs * 1.4)
        chip(bx, by, sp, '#fff', 'rgba(18,18,20,.82)', 'left')
        if (right) head(bx - ar - 4, cy, bx - 4, cy, '#FFD23F', 2.2, '', svg, ahl)
        else head(bx + tw + 4, cy, bx + tw + ar + 4, cy, '#FFD23F', 2.2, '', svg, ahl)
      } else if (dir === 'up' || dir === 'down') {
        const down = dir === 'down'
        const x = r.x + r.w * (0.18 + 0.16 * (i % 4))
        const bx = Math.max(r.x + margin, Math.min(r.x + r.w - margin - tw - 24, x - tw / 2))
        const by = down ? r.y + r.h - margin - th : r.y + margin
        const cy = by + th / 2, ar = Math.max(16, fs * 1.4), ax = bx + tw + 8
        chip(bx, by, sp, '#fff', 'rgba(18,18,20,.82)', 'left')
        if (down) head(ax, cy - ar / 2, ax, cy + ar / 2, '#FFD23F', 2.2, '', svg, ahl)
        else head(ax, cy + ar / 2, ax, cy - ar / 2, '#FFD23F', 2.2, '', svg, ahl)
      }
    })
    const dur = Number(a.end - a.t) || Number(s.secs) || 0
    const parts = [s.size, s.angle, s.lens, cam?.move, dur ? `${dur.toFixed(1)} s` : ''].map((v) => String(v || '').trim()).filter(Boolean)
    if (parts.length) chip(r.x + fs * 0.7, r.y + r.h - fs * 2.25, parts.join(' · '), '#fff', 'rgba(18,18,20,.82)')
  }

  // ------------------------------------------------------------ timeline drawing (every frame, outside React)
  draw() {
    const c = this.dom?.canvas
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    const w = c.clientWidth, h = c.clientHeight
    const d = this.filmMode ? (this.filmDur || this.total) : this.total
    if (!w || !h || !d) return
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
    }
    const g = c.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    const cs = getComputedStyle(document.documentElement)
    const v = (n: string) => cs.getPropertyValue(n).trim()
    const ink = v('--text'), fill = v('--fill'), muted = v('--muted'), acc = v('--accent')
    const PAD = 6
    const X = (t: number) => PAD + (Math.max(0, Math.min(d, t)) / d) * (w - 2 * PAD)
    const head = this.filmMode ? this.filmTime() : this.time
    const px = X(head)
    g.fillStyle = muted
    g.globalAlpha = 0.45
    if (this.filmMode) { for (const r of this.filmRows) g.fillRect(Math.round(X(r.start)), 0, 1, 5) }
    else { for (const a of this.shots) g.fillRect(Math.round(X(a.t)), 0, 1, 5) }
    g.globalAlpha = 1
    const mid = h / 2, amp = Math.max(10, h / 2 - 2)
    const bar = (x: number, val: number) => {
      const a = Math.max(1, Math.min(1, val) * amp)
      g.fillStyle = ink
      g.globalAlpha = x <= px ? 0.95 : 0.26
      g.fillRect(x, mid - a, 1.5, a * 2)
    }
    if (this.filmMode) {
      const pk = this.filmWave?.peaks || []
      const rate = this.filmWave?.rate || 20
      if (pk.length) {
        let mx = 0
        for (const p of pk) if (p > mx) mx = p
        if (mx <= 0) mx = 1
        for (let x = Math.floor(PAD); x < w - PAD; x += 2) {
          const ta = ((x - PAD) / (w - 2 * PAD)) * d, tb = ((x + 2 - PAD) / (w - 2 * PAD)) * d
          const k0 = Math.max(0, Math.floor(ta * rate)), k1 = Math.min(pk.length, Math.max(k0 + 1, Math.ceil(tb * rate)))
          let p = 0
          for (let k = k0; k < k1; k++) p = Math.max(p, pk[k] || 0)
          bar(x, p / mx)
        }
      }
    } else {
      let pmax = 0
      const peaksOf: { t0: number; dur: number; peaks: number[] | null }[] = []
      for (const r of this.timed) {
        if (r.x.kind !== 'say' || r.x.translation === 'missing') continue
        const made = this.shapes.get(T.voiceKey(T.nowSaid(r.x, this.wording, this.verdicts)))
        const peaks = made?.peaks || null
        if (peaks) for (const p of peaks) if (p > pmax) pmax = p
        peaksOf.push({ t0: r.start, dur: r.dur, peaks })
      }
      if (pmax <= 0) pmax = 1
      for (const s of peaksOf) {
        const x0 = X(s.t0), x1 = X(s.t0 + s.dur)
        if (x1 < PAD || x0 > w - PAD) continue
        if (!s.peaks) {
          g.fillStyle = fill
          g.fillRect(Math.max(PAD, x0), mid - 1, Math.max(1, Math.min(w - PAD, x1) - Math.max(PAD, x0) - 1), 2)
          continue
        }
        const xa = Math.max(PAD, Math.floor(x0)), xb = Math.min(w - PAD, x1)
        for (let x = xa; x < xb; x += 2) {
          const ta = ((x - PAD) / (w - 2 * PAD)) * d, tb = ((x + 2 - PAD) / (w - 2 * PAD)) * d
          const k0 = Math.max(0, Math.floor(((ta - s.t0) / s.dur) * s.peaks.length))
          const k1 = Math.min(s.peaks.length, Math.max(k0 + 1, Math.ceil(((tb - s.t0) / s.dur) * s.peaks.length)))
          let p = 0
          for (let k = k0; k < k1; k++) p = Math.max(p, s.peaks[k])
          bar(x, p / pmax)
        }
      }
    }
    g.globalAlpha = 1
    this.barMarks = []
    const marks = this.filmMode ? this.filmNoteMarks() : T.noteMarks(this.ctx(), this.notes)
    for (const m of marks) {
      const x = X(m.t), y = 7
      if (x < PAD - 6 || x > w - PAD + 6) continue
      const col = NOTE_COLOUR(m.n)
      const full = m.n.status === 'open' || m.n.status === 'still_there'
      g.globalAlpha = m.gone ? 0.5 : 1
      g.beginPath()
      g.arc(x, y, this.openLineId != null && m.n.line_id === this.openLineId ? 4.5 : 3.5, 0, Math.PI * 2)
      g.lineWidth = 1.4
      if (full) { g.fillStyle = col; g.fill() } else { g.strokeStyle = col; g.stroke() }
      g.globalAlpha = 1
      this.barMarks.push({ x, y, n: m.n, t: m.t })
    }
    g.fillStyle = acc
    g.fillRect(px - 1, 0, 2, h)
    g.beginPath()
    g.moveTo(px - 5, 0)
    g.lineTo(px + 5, 0)
    g.lineTo(px + 5, 5)
    g.lineTo(px, 10)
    g.lineTo(px - 5, 5)
    g.closePath()
    g.fill()
  }

  // measured, for the report: frames in the last second and the longest gap
  frameStats() {
    const now = performance.now()
    const recent = this.frameTimes.filter((t) => t >= now - 1000)
    let maxGap = 0
    for (let i = 1; i < recent.length; i++) maxGap = Math.max(maxGap, recent[i] - recent[i - 1])
    return { fps: recent.length, maxGapMs: Math.round(maxGap * 10) / 10 }
  }
}
