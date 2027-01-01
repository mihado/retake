// Sound is the clock: play S2, S3, S17 for 60 s each at 1x and S3 at 1.5x on a COPY server and check:
//  - no currentTime seeks during normal playing (only a line started in its middle may seek)
//  - no play/pause inside a line (pauses only when a line's sound has ended)
//  - the playhead and the sounding line's currentTime never differ by more than 60 ms
//  - the page still makes 60 pictures a second
//  - once, the page's sound output is recorded and compared with the voice file: no click (no larger
//    jump between neighbouring samples than the file itself has)
//
//   BASE=http://127.0.0.1:18793/p/<token>/new/ PLAYWRIGHT=... CHROME=... [AUDIO_SECONDS=60] node tests/audio.mjs
// (run against a copy server, never the live one; voices must be available from POST /api/voice/<scene>)
const pw = await import(process.env.PLAYWRIGHT || (process.env.HOME + '/.cache/ms-playwright-go/1.50.1/package/index.mjs'))
const CHROME = process.env.CHROME || (process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1217/chrome-headless-shell-linux64/chrome-headless-shell')
const BASE = process.env.BASE
const SECONDS = +(process.env.AUDIO_SECONDS || 60)
const TOKEN = (BASE.match(/\/p\/([^/]+)\//) || [])[1] || ''
const API = BASE.replace(/new\/?$/, '')
if (!BASE || !TOKEN) { console.error('set BASE to the copy server new page, e.g. http://127.0.0.1:18793/p/<token>/new/'); process.exit(2) }
const headers = { 'X-Retake-Name': 'AudioTest', 'X-Retake-Browser': 'AudioTestBrowser1234567890' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const scenarios = [
  { scene: 'scene-s2', rate: 1 },
  { scene: 'scene-s3', rate: 1 },
  { scene: 'scene-s17', rate: 1 },
  { scene: 'scene-s3', rate: 1.5 },
].filter((s) => !process.env.AUDIO_SCEN || process.env.AUDIO_SCEN.split(',').includes(`${s.scene}@${s.rate}`))

const init = () => {
  localStorage.setItem('retake-author', 'AudioTest')
  localStorage.setItem('retake-browser', 'AudioTestBrowser1234567890')
  window.__ev = []
  window.__frames = 0
  const raf = window.requestAnimationFrame.bind(window)
  const tick = () => { window.__frames++; raf(tick) }
  raf(tick)
  const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
    get() { return desc.get.call(this) },
    set(v) {
      if (this.tagName === 'AUDIO' && this.src && !this.__quiet) window.__ev.push({ t: performance.now(), k: 'seek', v: +Number(v).toFixed(3), rs: this.readyState })
      return desc.set.call(this, v)
    },
    configurable: true,
  })
  const play = HTMLMediaElement.prototype.play
  const pause = HTMLMediaElement.prototype.pause
  HTMLMediaElement.prototype.play = function () {
    if (this.tagName === 'AUDIO' && this.src) window.__ev.push({ t: performance.now(), k: 'play', ct: +this.currentTime.toFixed(3), key: this.dataset.key || '' })
    return play.call(this)
  }
  HTMLMediaElement.prototype.pause = function () {
    if (this.tagName === 'AUDIO' && this.src) window.__ev.push({ t: performance.now(), k: 'pause', ct: +this.currentTime.toFixed(3), ended: this.ended, dur: +(this.duration || 0).toFixed(3), key: this.dataset.key || '' })
    return pause.call(this)
  }
  window.__stat = { on: false, maxApart: 0, active: 0, rawUpdates: 0, prevRaw: -1, prevKey: '', rawIntervalMax: 0, prevRawAt: 0 }
  window.__sampler = (ts) => {
    const st = window.__stat
    if (!st.on || !window.__rtEngine) return
    const e = window.__rtEngine
    if (!e.playing || !e.activeKey) return
    const el = e.activeEl
    if (!el || el.paused || !e.activeRowId) return
    const row = e.timed.find((r) => String(r.x.id) === e.activeRowId)
    if (!row) return
    st.active++
    const ct = el.currentTime || 0
    if (ct !== st.prevRaw || e.activeKey !== st.prevKey) {
      st.rawUpdates++
      const diff = Math.abs((e.time - row.start) - ct)
      if (diff > st.maxApart) st.maxApart = diff
      if (st.prevRawAt && e.activeKey === st.prevKey) st.rawIntervalMax = Math.max(st.rawIntervalMax, performance.now() - st.prevRawAt)
      st.prevRaw = ct; st.prevKey = e.activeKey; st.prevRawAt = performance.now()
    }
  }
  // an output tap for the sound recording (only records while __capturing)
  const OrigAudio = window.Audio
  window.__tap = { ctx: null, node: null, chunks: [], capturing: false, tapped: new WeakSet(), worklet: false }
  window.__ensureTap = async () => {
    const tap = window.__tap
    if (!tap.ctx) {
      tap.ctx = new (window.AudioContext || window.webkitAudioContext)()
      try {
        const url = new URL('./assets/rec-worklet.js', location.href).href
        await tap.ctx.audioWorklet.addModule(url)
        tap.node = new AudioWorkletNode(tap.ctx, 'retake-capture')
        tap.worklet = true
      } catch (e) {
        tap.err = String(e)
        // fallback: ScriptProcessor (may drop blocks under load)
        tap.node = tap.ctx.createScriptProcessor(1024, 1, 1)
      }
      tap.node.port && (tap.node.port.onmessage = (e) => { if (tap.capturing) { tap.chunks.push(e.data); tap.node.port.postMessage({ on: true }) } })
      if (tap.worklet) tap.node.port.onmessage = (e) => { if (tap.capturing) tap.chunks.push(e.data) }
      else tap.node.onaudioprocess = (e) => { if (tap.capturing) tap.chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))) }
      tap.node.connect(tap.ctx.destination)
    }
    if (tap.ctx.state === 'suspended') await tap.ctx.resume()
    if (tap.worklet) tap.node.port.postMessage({ on: true })
    const el = window.__rtEngine
    if (el) for (const a of (el.audioEls || [])) tapElement(a)
    return tap.ctx.sampleRate
  }
  function tapElement(a) {
    const tap = window.__tap
    if (!tap.ctx || !tap.node || tap.tapped.has(a)) return
    try {
      const src = tap.ctx.createMediaElementSource(a)
      src.connect(tap.node)
      tap.tapped.add(a)
    } catch { /* already tapped or not allowed */ }
  }
  window.Audio = function (...args) {
    const a = new OrigAudio(...args)
    const tap = window.__tap
    if (tap && tap.ctx) tapElement(a)
    return a
  }
  window.Audio.prototype = OrigAudio.prototype
}

async function voiceFile(scene, line) {
  const r = await fetch(API + `api/voice/${scene}`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: 1, line, which: 'new', take: 0 }),
  })
  if (!r.ok) throw new Error('voice ' + line + ': ' + r.status)
  const b = Buffer.from(await r.arrayBuffer())
  const rate = b.readUInt32LE(24)
  const n = (b.length - 44) / 2
  let maxDelta = 0, peak = 0
  let prev = b.readInt16LE(44) / 32768
  for (let i = 1; i < n; i++) {
    const v = b.readInt16LE(44 + i * 2) / 32768
    maxDelta = Math.max(maxDelta, Math.abs(v - prev))
    peak = Math.max(peak, Math.abs(v))
    prev = v
  }
  return { rate, maxDelta, peak, duration: n / rate }
}

const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required'] })
const results = []
let failed = false
try {
  for (const sc of scenarios) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const p = await ctx.newPage()
    const errs = []
    p.on('pageerror', (e) => errs.push(e.message))
    await p.addInitScript(init)
    await p.goto(BASE + '#/' + sc.scene)
    for (let i = 0; i < 200; i++) { try { if (await p.evaluate(() => !!window.__rtEngine && !!document.querySelector('.bstage .bpic:not([hidden])')?.naturalWidth)) break } catch { /* ignore */ } await sleep(80) }
    await sleep(400)
    if (sc.rate !== 1) await p.locator('.bbar select.speed').selectOption(String(sc.rate))
    const capture = !!(sc.scene === 'scene-s2' && sc.rate === 1)
    let sampleRate = 0
    if (capture) sampleRate = await p.evaluate(async () => { const r = await window.__ensureTap(); window.__tap.chunks = []; window.__tap.capturing = true; return r })
    const t0 = Date.now()
    const frames0 = await p.evaluate(() => window.__frames)
    await p.locator('.bbar .play').click()
    await p.evaluate(() => { window.__stat.on = true; if (window.__rtEngine) window.__rtEngine.onFrame = window.__sampler })
    let capturedAt = null
    const deadline = Date.now() + SECONDS * 1000
    let captureDone = false
    while (Date.now() < deadline) {
      await sleep(capture && !captureDone ? Math.min(50, Math.max(0, 7200 - (Date.now() - t0))) : 200)
      if (capture && !captureDone && Date.now() - t0 >= 7200) {
        captureDone = true
        capturedAt = await p.evaluate(() => { window.__tap.capturing = false; const total = window.__tap.chunks.reduce((a, c) => a + c.length, 0); const out = new Float32Array(total); let o = 0; for (const c of window.__tap.chunks) { out.set(c, o); o += c.length } return Array.from(out) })
      }
    }
    const stat = await p.evaluate(() => { window.__stat.on = false; return window.__stat })
    const frames1 = await p.evaluate(() => window.__frames)
    // the state just before the test stops playback: the clock must have moved and every finished line must have sounded
    const beforeStop = await p.evaluate(() => {
      const e = window.__rtEngine
      const rows = e.timed.filter((r) => r.x.kind === 'say' && r.x.translation !== 'missing').map((r) => {
        const ids = [...e.shapes.keys()].filter((k) => k.includes(`"line":"${r.x.id}"`))
        return { line: String(r.x.id), start: r.start, end: r.end, keys: ids }
      })
      return { time: e.time, total: e.total, rate: e.rate, rows }
    })
    // stop by hand; events after this are the test stopping playback, not the player
    await p.evaluate(() => { window.__stat.on = false; window.__rtEngine.pause(); window.__ev.push({ t: performance.now(), k: 'stop' }) })
    await sleep(150)
    const data = await p.evaluate(() => ({ ev: window.__ev, frames: window.__frames, playing: window.__rtEngine.playing }))
    const ev = data.ev
    const stopAt = ev.find((e) => e.k === 'stop')?.t ?? Infinity
    const during = ev.filter((e) => e.t < stopAt)
    const seeks = during.filter((e) => e.k === 'seek')
    // a pause is fine only when the sound has reached its own end
    const badPauses = during.filter((e) => e.k === 'pause' && !e.ended && !(e.dur > 0 && e.ct >= e.dur - 0.035))
    const badPlays = during.filter((e) => e.k === 'play' && e.ct > 0.05)
    const fps = (frames1 - frames0) / ((Date.now() - t0) / 1000)
    const playKeys = new Set(during.filter((e) => e.k === 'play').map((e) => e.key))
    const finishedRows = beforeStop.rows.filter((r) => r.end <= beforeStop.time - 0.3)
    const playedLines = finishedRows.filter((r) => r.keys.some((k) => playKeys.has(k)))
    const clockAdvanced = beforeStop.time >= Math.min(beforeStop.total, SECONDS * sc.rate * 0.6)
    const maxApart = stat.maxApart
    const r = { scene: sc.scene, rate: sc.rate, seconds: SECONDS, seeks: seeks.length, plays: during.filter((e) => e.k === 'play').length, badPlays: badPlays.length, pauses: during.filter((e) => e.k === 'pause').length, badPauses: badPauses.length, clockAdvanceSec: +beforeStop.time.toFixed(1), clockAdvanced, finishedLines: finishedRows.length, linesPlayed: playedLines.length, allLinesPlayed: finishedRows.length > 0 && playedLines.length === finishedRows.length, maxApartMs: Math.round(maxApart * 1000), rawIntervalMaxMs: Math.round(stat.rawIntervalMax), activeSamples: stat.active, rawUpdates: stat.rawUpdates, fps: Math.round(fps * 10) / 10, errors: errs }
    if (capture && capturedAt && sampleRate) {
      // compare the recorded page output with the voice files of the first two lines
      const f0 = await voiceFile(sc.scene, 'p2-002')
      const f1 = await voiceFile(sc.scene, 'p2-003')
      // the files decoded by the same browser resampler (so overshoot of resampling is in the baseline too)
      const fileDeltaResampled = await p.evaluate(async ({ token, headers: hd }) => {
        const ctx = window.__tap.ctx
        const deltaFor = async (line) => {
          const r = await fetch(`/p/${token}/api/voice/scene-s2`, { method: 'POST', headers: { ...hd, 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, line, which: 'new', take: 0 }) })
          const ab = await r.arrayBuffer()
          const audio = await ctx.decodeAudioData(ab)
          const d = audio.getChannelData(0)
          let md = 0, prev = d[0] || 0
          for (let i = 1; i < d.length; i++) { md = Math.max(md, Math.abs(d[i] - prev)); prev = d[i] }
          return md
        }
        return Math.max(await deltaFor('p2-002'), await deltaFor('p2-003'))
      }, { token: TOKEN, headers })
      const out = capturedAt
      let peak = 0, rms = 0, maxDelta = 0, maxAt = 0, prev = out[0] || 0, top = []
      for (let i = 1; i < out.length; i++) {
        const v = out[i]
        peak = Math.max(peak, Math.abs(v))
        rms += v * v
        const d = Math.abs(v - prev)
        if (d > maxDelta) { maxDelta = d; maxAt = i }
        if (d > 0.12) top.push(i)
        prev = v
      }
      rms = Math.sqrt(rms / Math.max(1, out.length))
      const fileDelta = Math.max(f0.maxDelta, f1.maxDelta)
      const fileDeltaSameRate = Math.max(fileDeltaResampled, 0.001)
      const worklet = await p.evaluate(() => ({ ok: !!window.__tap.worklet, err: window.__tap.err || '', url: new URL('./assets/rec-worklet.js', location.href).href }))
      r.recording = { worklet, sampleRate, samples: out.length, seconds: +(out.length / sampleRate).toFixed(2), peak: +peak.toFixed(3), rms: +rms.toFixed(4), maxDelta: +maxDelta.toFixed(4), maxAt, maxAtSec: +(maxAt / sampleRate).toFixed(2), bigJumps: top.length, firstBig: top.slice(0, 5).map((i) => ({ i, sec: +(i / sampleRate).toFixed(2) })), fileMaxDelta: +fileDelta.toFixed(4), fileDeltaAtPageRate: +fileDeltaSameRate.toFixed(4), files: [f0.duration, f1.duration].map((x) => +x.toFixed(2)) }
      r.recording.noClick = out.length > sampleRate * 2 && peak > 0.02 && maxDelta <= fileDeltaSameRate * 1.15 + 0.003
    }
    results.push(r)
    console.log(JSON.stringify(r))
    const ok = r.seeks === 0 && r.badPlays === 0 && r.badPauses === 0 && r.clockAdvanced && r.allLinesPlayed && r.maxApartMs <= 60 && r.fps >= 55 && r.errors.length === 0 && (!r.recording || r.recording.noClick)
    if (!ok) failed = true
    await ctx.close()
  }
} finally {
  await browser.close()
}
console.log(JSON.stringify({ ok: !failed, scenarios: results.length }))
if (failed) process.exitCode = 1
