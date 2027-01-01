import { BASE, READ_ONLY, clipPreviewUrl, scriptPreviewUrl } from '../config'
import { getFilm, getWave } from '../api'
import { loadVoice, peekVoice, voiceCacheKey } from './voiceCache'
import type { FilmData, Note, SceneScript, Verdict, WaveData, Wording } from '../types'
import * as T from './timing'
import { applyCameraOn, drawDirOn } from './picture'
import { drawWaveform } from './waveform'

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
  agent?: string
  filmMode: boolean
  voiceAvailable: boolean
  onNoteClick?: (n: Note) => void
  onHelp?: () => void
  onEnded?: () => void
  onPrefetchNext?: () => void
}

type VoiceMade = { url: string; dur: number; peaks: number[] }
type BarMark = { x: number; y: number; n: Note; t: number }

const COLORS = { open: '#2F6BFF', still_there: '#FF3B30', fixed: '#FFB020', approved: '#34C759' }
const WARM_DEBOUNCE = 180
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
  agent: string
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
  clipRangesCache: T.ShotSpan[] = []
  marksCache: T.NoteMark[] = []
  colors = { ink: '#1D1D1F', fill: 'rgba(0,0,0,.05)', muted: '#5E5E63', acc: '#2F6BFF' }
  colorsAt = 0

  audioEls: [HTMLAudioElement, HTMLAudioElement]
  activeIdx = 0
  activeKey = ''
  activeRowId = ''
  audioAnchorAudio = 0
  audioAnchorPerf = 0
  audioEpoch = 0
  lastPumpCheck = 0
  voiceWaitKey = ''
  voiceWaitSince = 0
  silentKey = ''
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
  prefetchFired = false
  abort = new AbortController()
  retryAt = 0
  destroyed = false
  warmTimer: number | null = null
  warmSeq = 0
  warmBudget = 0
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
    this.agent = opts.agent || ''
    this.filmMode = opts.filmMode
    const mkAudio = () => {
      const a = new Audio()
      a.preload = 'auto'
      a.preservesPitch = true
      return a
    }
    this.audioEls = [mkAudio(), mkAudio()]
    this.scrubAudio = new Audio()
    this.snap = this.buildSnap()
    this.snapshotCache = this.snap
    this.recompute()
    if (this.filmMode) this.loadFilm()
    else this.scheduleWarm()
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
    this.clipRangesCache = T.clipRanges(this.ctx())
    this.recomputeMarks()
    if (this.filmMode) this.filmDur = this.computeFilmDur()
    if (this.filmMode) this.filmRows = T.buildFilmRows(this.ctx(), this.filmData, this.filmDur || this.total)
    if (keepLine) {
      const r = oldTimed.find((x) => x.start <= oldTime && oldTime < x.end + Math.max(0, (oldTimed[oldTimed.indexOf(x) + 1]?.start ?? this.total) - x.end))
        || oldTimed.filter((x) => x.start <= oldTime).at(-1)
      if (r) {
        const nr = this.timed.find((x) => x.x === r.x)
        if (nr) {
          const oldIdx = oldTimed.indexOf(r)
          const newIdx = this.timed.indexOf(nr)
          if (oldTime < r.end - 1e-4) {
            // inside the line itself: keep the position in the line, clamped to its new length
            const frac = Math.max(0, oldTime - r.start)
            this.time = nr.start + Math.min(frac, nr.dur)
          } else {
            // in the silence after the line (a shot without words may live here): keep the distance before the next line
            const oldNext = oldTimed[oldIdx + 1]?.start ?? this.total
            const newNext = this.timed[newIdx + 1]?.start ?? this.total
            this.time = Math.max(nr.end, Math.min(newNext, oldTime + (newNext - oldNext)))
          }
        }
      }
    }
    this.time = Math.max(0, Math.min(this.time, this.total || 0))
    this.computeChanged()
    this.snapshotCache = this.buildSnap()
    this.notify()
  }

  recomputeMarks() {
    this.marksCache = T.noteMarks(this.ctx(), this.notes)
  }

  setNotes(notes: Note[]) {
    this.notes = notes
    this.recomputeMarks()
    this.draw()
  }

  computeChanged() {
    const tl = this.timed
    const rows: { id: string; t: number }[] = []
    for (const line of this.data.lines) {
      if (!T.changedByUs(line, this.verdicts, this.agent)) continue
      const id = String(line.id)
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
        getWave(film.id, film.v, film.a).catch(() => null),
      ])
      if (this.destroyed) return
      this.filmData = (this.lang === 'eng' ? (fd?.en || fd?.vi) : fd?.vi) || null
      this.filmWave = wv
      this.filmDur = this.computeFilmDur()
      this.filmRows = T.buildFilmRows(this.ctx(), this.filmData, this.filmDur || this.total)
      this.recomputeMarks()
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
      ended: () => { this.playing = false; this.notify(); try { this.opts.onEnded?.() } catch { /* ignore */ } },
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
    v.src = `${BASE}/media/${film.id}/${film.v}${film.a ? `?a=${film.a}` : ''}`
  }

  destroy() {
    this.destroyed = true
    cancelAnimationFrame(this.raf)
    this.cancelWarm()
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
    try {
      for (const a of this.audioEls) { a.dataset.fading = ''; a.pause(); a.removeAttribute('src') }
    } catch { /* ignore */ }
    // Voice URLs belong to the shared voice cache, not to one view: revoking them here
    // would poison later openings (and prefetched scenes) with a dead blob URL.
  }

  get activeEl() { return this.audioEls[this.activeIdx] }
  get preloadEl() { return this.audioEls[1 - this.activeIdx] }

  fadeOutEl(el: HTMLAudioElement | null, ms = 10) {
    if (!el) return
    let paused = false
    try { paused = el.paused } catch { /* ignore */ }
    if (paused) return
    el.dataset.fading = '1'
    const startVol = el.volume
    const t0 = performance.now()
    const step = () => {
      if (el.dataset.fading !== '1') return
      const p = Math.min(1, (performance.now() - t0) / Math.max(1, ms))
      try { el.volume = Math.max(0, startVol * (1 - p)) } catch { /* ignore */ }
      if (p < 1 && !el.paused) window.setTimeout(step, 2)
      else {
        if (el.dataset.fading === '1') { try { el.pause() } catch { /* ignore */ } }
        el.volume = 1
        delete el.dataset.fading
      }
    }
    step()
  }

  stopSound(fade = true) {
    this.audioEpoch++
    const el = this.activeEl
    if (fade) this.fadeOutEl(el)
    else { try { if (!el.paused) el.pause() } catch { /* ignore */ } }
    if (this.preloadEl && !this.preloadEl.paused) this.fadeOutEl(this.preloadEl)
    this.activeKey = ''
    this.activeRowId = ''
  }

  finishLineSound() {
    // a line's sound is never cut: it has reached its own end; the next line waits its gap
    this.audioEpoch++
    this.activeKey = ''
    this.activeRowId = ''
  }

  startLineSound(row: T.TimedLine, key: string, url: string, ts: number) {
    this.audioEpoch++
    const epoch = this.audioEpoch
    let el = this.activeEl
    if (this.activeEl.dataset.url === url && this.activeEl.dataset.key === key) {
      // the same line again (resume after pause, or a jump inside it)
    } else if (this.preloadEl.dataset.url === url && this.preloadEl.dataset.key === key) {
      // the next line was already loaded in the other element: swap, no load, no seek at a normal start
      this.activeIdx = 1 - this.activeIdx
      el = this.activeEl
    } else {
      el.dataset.key = key
      el.dataset.url = url
      el.src = url
      el.preload = 'auto'
      el.load()
    }
    delete el.dataset.fading
    el.volume = 1
    el.preservesPitch = true
    el.playbackRate = this.rate
    this.activeKey = key
    this.activeRowId = String(row.x.id)
    const offset = Math.max(0, this.time - row.start)
    const begin = (seek: boolean) => {
      if (this.destroyed || this.audioEpoch !== epoch || !this.playing) return
      if (seek) { try { el.currentTime = offset } catch { /* ignore */ } }
      this.audioAnchorAudio = seek ? offset : 0
      this.audioAnchorPerf = ts
      el.play().catch(() => { /* the browser may ask for a tap */ })
    }
    if (offset > 0.025) {
      // starting in the middle of a line: seek once, when the sound knows its length
      if (el.readyState >= 1) begin(true)
      else {
        const once = () => { el.removeEventListener('loadedmetadata', once); begin(true) }
        el.addEventListener('loadedmetadata', once)
      }
    } else {
      // a line's normal start: no seek at all, the sound starts at 0 by itself
      if (el.readyState >= 1) begin(false)
      else {
        const once = () => { el.removeEventListener('loadedmetadata', once); begin(false) }
        el.addEventListener('loadedmetadata', once)
      }
    }
    void ts
  }

  preloadNext(row: T.TimedLine) {
    const say = this.timed.filter((r) => r.x.kind === 'say' && r.x.translation !== 'missing')
    const at = say.indexOf(row)
    if (at < 0) return
    let next: T.TimedLine | undefined
    let key = ''
    let url = ''
    for (let i = at + 1; i < say.length; i++) {
      const k = T.voiceKey(T.nowSaid(say[i].x, this.wording, this.verdicts))
      const made = this.shapes.get(k)
      if (made?.url) { next = say[i]; key = k; url = made.url; break }
    }
    if (!next) return
    const el = this.preloadEl
    if (el.dataset.key === key && el.dataset.url === url) return
    if (el.dataset.fading === '1') { el.dataset.fading = ''; el.volume = 1 }
    el.dataset.key = key
    el.dataset.url = url
    el.preservesPitch = true
    el.playbackRate = this.rate
    el.src = url
    el.preload = 'auto'
    el.load()
  }

  // The sound is the clock while a line sounds: its own currentTime, smoothed with performance.now
  // between updates for 60 pictures a second. Never the other way round.
  syncSound(ts: number, dt: number) {
    const t = this.time
    const row = this.timed.find((r) => t >= r.start - 1e-4 && t < r.end)
    const say = !!(row && row.x.kind === 'say' && row.x.translation !== 'missing')
    const key = row && say ? T.voiceKey(T.nowSaid(row.x, this.wording, this.verdicts)) : ''
    let made = key ? this.shapes.get(key) : null
    if (key && !made?.url) {
      const req = T.nowSaid(row!.x, this.wording, this.verdicts)
      const got = peekVoice(voiceCacheKey(this.vid, this.version, this.lang, this.boardVersion, req))
      if (got) { this.shapes.set(key, got); made = got }
    }
    const url = made?.url || ''
    if (row && say) {
      if (!url) {
        if (this.activeKey) this.stopSound(true)
        if (this.silentKey === key) {
          // waited 8 s for the sound: the film goes on through this line, silent, for the line's own length
          this.time += dt * this.rate
          if (this.time >= row.end) { this.time = row.end; this.silentKey = '' }
          return
        }
        if (this.voiceWaitKey !== key) { this.voiceWaitKey = key; this.voiceWaitSince = ts }
        this.making = 'Making the voice …'
        this.time = row.start
        if (this.voiceAvailable) this.pumpVoices()
        if (ts - this.voiceWaitSince >= 8000) {
          this.silentKey = key
          this.voiceWaitKey = ''
          this.making = ''
        }
        return
      }
      this.voiceWaitKey = ''
      this.silentKey = ''
      if (this.activeKey !== key || this.activeRowId !== String(row.x.id)) {
        if (this.activeKey) this.stopSound(true)
        this.startLineSound(row, key, url, ts)
      }
      const el = this.activeEl
      if (this.activeKey === key) {
        const fileEnd = isFinite(el.duration) && el.duration > 0 ? el.duration : Math.max(0.05, made?.dur || (row.end - row.start))
        if (el.ended) {
          // the line's sound has played to its own end (files end silent)
          this.time = Math.max(row.end, row.start + fileEnd)
          this.finishLineSound()
        } else if (!el.paused && el.readyState >= 2) {
          const raw = el.currentTime || 0
          if (Math.abs(raw - this.audioAnchorAudio) > 0.0005 || this.audioAnchorPerf === 0) {
            this.audioAnchorAudio = raw
            this.audioAnchorPerf = ts
          }
          const predicted = this.audioAnchorAudio + ((ts - this.audioAnchorPerf) / 1000) * this.rate
          const off = Math.max(0, Math.min(predicted, fileEnd))
          this.time = row.start + off
        }
      }
    } else {
      this.voiceWaitKey = ''
      this.silentKey = ''
      if (this.activeKey) this.finishLineSound()
      const prev = this.time
      let nt = prev + dt * this.rate
      // land exactly on the next line's start: a normal start needs no seek at all
      const nextRow = this.timed.find((r) => r.start > prev + 1e-4 && r.start <= nt && r.x.kind === 'say' && r.x.translation !== 'missing')
      if (nextRow) nt = nextRow.start
      this.time = nt
      if (this.time >= this.total) {
        this.time = this.total
        this.playing = false
        this.stopSound(false)
        try { this.opts.onEnded?.() } catch { /* ignore */ }
      }
    }
    if (this.playing && ts - this.lastPumpCheck > 200) {
      this.lastPumpCheck = ts
      if (row) this.preloadNext(row)
      if (this.voiceAvailable) this.pumpVoices()
    }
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
    this.cancelWarm()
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
      this.stopSound(true)
    }
    this.notify()
    if (!this.filmMode) this.scheduleWarm()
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
    if (this.playing) this.stopSound(true)
    this.time = Math.max(0, Math.min(this.total, t))
    this.afterTime()
  }

  afterTime() {
    this.updateActive(true)
    this.notify()
    this.draw()
    this.scheduleWarm()
  }

  setWords(verdicts: Record<string, Verdict>, wording: Record<string, Wording>, agent?: string) {
    this.verdicts = verdicts
    this.wording = wording
    if (agent != null) this.agent = agent
    this.recompute(true)
    this.updateActive(true)
    this.draw()
    this.scheduleWarm()
  }

  setRate(r: number) {
    this.rate = r
    if (this.filmMode) {
      const v = this.dom?.film
      if (v) { v.preservesPitch = true; v.playbackRate = r }
    } else {
      for (const a of this.audioEls) { a.preservesPitch = true; a.playbackRate = r }
      this.scrubAudio.playbackRate = r
      // keep the playhead where it is: anchor the smoothed sound clock again at the new speed
      const el = this.activeEl
      if (this.activeKey && !el.paused) {
        this.audioAnchorAudio = el.currentTime || 0
        this.audioAnchorPerf = performance.now()
      }
    }
    this.notify()
  }

  setDir(on: boolean) {
    this.dirOn = on
    this.lastDirKey = ''
    this.notify()
  }

  toggleDir(force?: boolean) {
    if (!this.data.shots.length) return
    this.dirOn = force ?? !this.dirOn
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
    const fid = this.data.scene?.film?.id || ''
    for (const m of this.marksCache) {
      // a note written on the film itself already has the film's time
      if (String(m.n.pic || '').startsWith('film:')) {
        if (String(m.n.pic) === `film:${fid}` && m.n.t != null) out.push({ ...m, t: +m.n.t })
        continue
      }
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
  canWarm() {
    return this.lang === 'eng' && !this.filmMode && !READ_ONLY && this.voiceAvailable && !this.destroyed
  }

  cancelWarm() {
    if (this.warmTimer != null) { window.clearTimeout(this.warmTimer); this.warmTimer = null }
    this.warmSeq++
    this.warmBudget = 0
  }

  scheduleWarm() {
    this.cancelWarm()
    if (!this.canWarm() || this.playing) return
    this.warmTimer = window.setTimeout(() => {
      this.warmTimer = null
      if (!this.canWarm() || this.playing || this.destroyed) return
      this.warmBudget = 2
      this.pumpVoices()
    }, WARM_DEBOUNCE)
  }

  commitShape(key: string, made: VoiceMade) {
    this.shapes.set(key, made)
    this.voiceNotice = ''
    const at = this.time
    this.recompute(true)
    if (!this.playing) {
      // an answer arriving while stopped is not a transport action: keep the playhead exactly where it was
      this.time = Math.max(0, Math.min(this.total || 0, at))
      this.updateActive(true)
    }
    this.draw()
  }

  async pumpVoices() {
    if (this.pumping || this.filmMode || !this.voiceAvailable || this.destroyed) return
    const warm = !this.playing
    if (warm && (!this.canWarm() || this.warmBudget <= 0)) return
    if (performance.now() < this.retryAt) {
      if (warm) this.warmBudget = 0
      return
    }
    const seq = this.warmSeq
    const at = this.time
    const say = this.timed.filter((r) => r.x.kind === 'say' && r.x.translation !== 'missing')
    const first = say.findIndex((r) => r.end > at)
    const from = first < 0 ? (warm ? say.length : 0) : first
    const upcoming = say.slice(from, from + 2)
    for (const r of warm ? upcoming : say) {
      const req = T.nowSaid(r.x, this.wording, this.verdicts)
      const k = T.voiceKey(req)
      if (this.shapes.get(k)?.url) continue
      const got = peekVoice(voiceCacheKey(this.vid, this.version, this.lang, this.boardVersion, req))
      if (got) {
        if (warm) this.commitShape(k, got)
        else this.shapes.set(k, got)
      }
    }
    const ready = (r: T.TimedLine) => {
      const made = this.shapes.get(T.voiceKey(T.nowSaid(r.x, this.wording, this.verdicts)))
      return warm ? !!made : !!made?.url
    }
    const missing = upcoming.filter((r) => !ready(r))
    this.making = missing.length ? `Making the voice: ${upcoming.length - missing.length} of ${upcoming.length}` : ''
    this.notify()
    const row = missing[0]
    if (!row) {
      this.making = ''
      if (warm) this.warmBudget = 0
      return
    }
    const req = T.nowSaid(row.x, this.wording, this.verdicts)
    const key = T.voiceKey(req)
    if (warm) this.warmBudget--
    this.pumping = true
    try {
      const made = await loadVoice(this.vid, this.version, this.lang, this.boardVersion, req, this.abort.signal)
      if (!this.destroyed && (!warm || (seq === this.warmSeq && !this.playing))) this.commitShape(key, made)
    } catch (e) {
      if (!this.destroyed) {
        const err = e as Error
        if (err.name !== 'AbortError' && (!warm || seq === this.warmSeq)) {
          this.voiceNotice = "The voice isn't answering. The text still works."
          this.retryAt = performance.now() + 8000
        }
      }
    } finally {
      this.pumping = false
      if (!this.destroyed) {
        this.making = ''
        this.notify()
      }
    }
    if (this.destroyed) return
    if (this.playing || this.warmBudget > 0) this.pumpVoices()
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
      this.onFrame?.(ts)
      this.maybePrefetchNext(t, this.filmDur || this.total)
      return
    }
    if (this.playing) {
      this.syncSound(ts, dt)
    }
    const t = this.time
    this.renderBoardFrame(t)
    this.updateActive(false)
    this.updateTimeLabel(t)
    this.draw()
    this.notify()
    this.onFrame?.(ts)
    if (this.playing) this.maybePrefetchNext(t, this.total)
  }

  maybePrefetchNext(t: number, dur: number) {
    if (this.prefetchFired || !this.opts.onPrefetchNext || !dur) return
    const left = dur - t
    if (left >= 0 && left < Math.min(30, Math.max(8, dur * 0.3))) {
      this.prefetchFired = true
      try { this.opts.onPrefetchNext() } catch { /* ignore */ }
    }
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
    if (!this.clipArmed || !name) return
    const ctx = this.ctx()
    const ranges = this.clipRangesCache.length ? this.clipRangesCache : T.clipRanges(ctx)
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
    if (a.s.clip) this.ensureClip(a.s.clip, t)
    const files = a.s.images || []
    const k = T.pictureIndex(a, t)
    const token = k >= 0 ? T.displayToken(a, k) : ''
    if (token) this.setPicture(token)
    const clip = this.dom?.clip
    let clipReady = false
    if (a.s.clip && clip) {
      const ranges = this.clipRangesCache.length ? this.clipRangesCache : T.clipRanges(this.ctx())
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
    const dirKey = `${sid}|${token}|${this.dirOn}|${stage?.clientWidth || 0}x${stage?.clientHeight || 0}`
    if (dirKey !== this.lastDirKey) {
      this.lastDirKey = dirKey
      this.drawDir(a)
    }
  }

  applyCamera(a: T.TimedShot, t: number) { applyCameraOn(this, a, t) }

  drawDir(a: T.TimedShot | null) { drawDirOn(this, a) }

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
    drawWaveform(this, g, w, h, d)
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
