// Focused regression: English storyboard voice warms on open and after a settled jump,
// paused, bounded to the current/next translated line, without touching playback or
// the playhead. Every API response and TTS WAV is intercepted; no request leaves the
// test for a POST.
//
// Run against the private preview proxy serving ./dist:
//   PLAYWRIGHT=/path/to/playwright-core/index.mjs CHROME=/path/to/chrome \
//   RETAKE_PREVIEW_URL=http://127.0.0.1:8794/p/<token>/new/ node ui/tests/voice-warm.mjs
import assert from 'node:assert/strict'

const pw = await import(process.env.PLAYWRIGHT)
const CHROME = process.env.CHROME
assert.ok(process.env.RETAKE_PREVIEW_URL, 'Set RETAKE_PREVIEW_URL to the new Retake page')
const BASE = process.env.RETAKE_PREVIEW_URL.replace(/\/?$/, '/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 8000, step = 40) => {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v } catch (e) { last = e }
    await sleep(step)
  }
  throw new Error('timed out: ' + (last?.stack || last || ''))
}

const LINE_SECONDS = { l1: 0.8, l2: 0.9, l3: 0.4, l4: 0.5, l5: 0.4 }
function makeWav(line) {
  const rate = 8000
  const n = Math.round((LINE_SECONDS[line] || 0.6) * rate)
  const buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4)
  buf.write('WAVE', 8); buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28)
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34)
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 7) * 11000), 44 + i * 2)
  return buf
}

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n1sAAAAASUVORK5CYII=', 'base64')

function scriptBody(english, voice) {
  const lines = english
    ? [
        { id: 'l1', kind: 'say', scene: 'S1', shots: ['shot-a'], text: 'Line one.', translation: 'current' },
        { id: 'l2', kind: 'say', scene: 'S1', shots: ['shot-a'], text: 'Line two.', translation: 'current' },
        { id: 'l3', kind: 'say', scene: 'S1', shots: ['shot-b'], text: 'Line three.', translation: 'current' },
        { id: 'l4', kind: 'say', scene: 'S1', shots: ['shot-c'], text: 'Line four.', translation: 'missing' },
        { id: 'l5', kind: 'say', scene: 'S1', shots: ['shot-d'], text: 'Line five.', translation: 'current' },
      ]
    : [
        { id: 'l1', kind: 'say', scene: 'S1', shots: ['shot-a'], text: 'Dong mot.' },
        { id: 'l2', kind: 'say', scene: 'S1', shots: ['shot-a'], text: 'Dong hai.' },
        { id: 'l3', kind: 'say', scene: 'S1', shots: ['shot-b'], text: 'Dong ba.' },
        { id: 'l4', kind: 'say', scene: 'S1', shots: ['shot-c'], text: 'Dong bon.' },
        { id: 'l5', kind: 'say', scene: 'S1', shots: ['shot-d'], text: 'Dong nam.' },
      ]
  const shots = [
    { id: 'shot-a', num: 1, title: 'A', lines: ['l1', 'l2'], images: ['a.png'], secs: 3 },
    { id: 'shot-b', num: 2, title: 'B', lines: ['l3'], images: ['b.png'], secs: 2 },
    { id: 'shot-c', num: 3, title: 'C', lines: ['l4'], images: ['c.png'], secs: 2 },
    { id: 'shot-d', num: 4, title: 'D', lines: ['l5'], images: ['d.png'], secs: 2 },
  ]
  const script = {
    title: 'Voice warm test',
    lang: english ? 'en' : 'vi',
    bilingual: true,
    ...(english ? { translation: true } : {}),
    lines,
    shots,
    scene: { id: 'S2', film: { id: 'film1', v: 1 }, view: { w: 1280, h: 582 } },
    previews: {},
    clip_previews: {},
  }
  return { script, verdicts: {}, wording: {}, voice, agent: '' }
}

const browser = await pw.chromium.launch({ executablePath: CHROME })
const report = {}
let strayPosts = 0

async function makePage({ lang = 'eng', voice = true, readOnly = false, cachedPeaks = [], voiceMode = 'ok', voiceDelay = 60 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' })
  const p = await ctx.newPage()
  const state = {
    cachedPeaks: [...cachedPeaks],
    voiceMode,
    voiceDelay,
    voiceRequests: [],
    voiceActive: 0,
    voiceMaxActive: 0,
    liveVoiceActive: 0,
    liveVoiceMax: 0,
    voiceFailed: [],
    voiceRouteErrors: [],
    otherPosts: [],
    holdResolvers: [],
    writes: [],
  }
  p.state = state
  p.errors = []
  p.on('pageerror', (e) => { if (!/Access is denied for this document/.test(e.message)) p.errors.push(e.stack || e.message) })
  p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) p.errors.push('console: ' + m.text()) })
  p.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/voice\//.test(r.url())) {
      state.liveVoiceActive++
      state.liveVoiceMax = Math.max(state.liveVoiceMax, state.liveVoiceActive)
    }
  })
  const done = (r, failed) => {
    if (r.method() !== 'POST' || !/\/api\/voice\//.test(r.url())) return
    state.liveVoiceActive = Math.max(0, state.liveVoiceActive - 1)
    if (failed) state.voiceFailed.push(r.url())
  }
  p.on('requestfinished', (r) => done(r, false))
  p.on('requestfailed', (r) => done(r, true))
  await p.addInitScript(({ storedLang }) => {
    try {
      localStorage.setItem('retake-author', 'VoiceWarmTest')
      localStorage.setItem('retake-browser', 'VoiceWarmBrowser1234567890')
      if (storedLang) localStorage.setItem('retake-lang', storedLang)
      else localStorage.removeItem('retake-lang')
    } catch { /* ignore */ }
    window.__revoked = []
    const orig = URL.revokeObjectURL.bind(URL)
    URL.revokeObjectURL = (u) => { window.__revoked.push(String(u)); return orig(u) }
  }, { storedLang: lang === 'eng' ? 'eng' : '' })
  await p.route('**/*', async (route) => {
    const req = route.request()
    const u = new URL(req.url())
    const pathname = u.pathname
    const path = pathname.replace(/^\/p\/[A-Za-z0-9_-]+/, '')
    const method = req.method()
    if (method !== 'GET' && method !== 'HEAD') {
      if (pathname.endsWith('/api/voice/scene-s2')) {
        let body = {}
        try { body = req.postDataJSON() || {} } catch { /* ignore */ }
        const rec = { method, line: body.line, which: body.which, take: body.take, script_lang: body.script_lang, version: body.version, board_version: body.board_version, at: Date.now() }
        state.voiceRequests.push(rec)
        state.voiceActive++
        state.voiceMaxActive = Math.max(state.voiceMaxActive, state.voiceActive)
        try {
          if (state.voiceMode === 'hold') {
            await new Promise((resolve) => state.holdResolvers.push(resolve))
          } else if (state.voiceDelay) {
            await sleep(state.voiceDelay)
          }
          if (state.voiceMode === 'fail') {
            return await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"voice down"}' })
          }
          return await route.fulfill({ status: 200, contentType: 'audio/wav', body: makeWav(body.line) })
        } catch (e) {
          state.voiceRouteErrors.push(String(e))
        } finally {
          state.voiceActive--
        }
        return
      }
      strayPosts++
      state.otherPosts.push(`${method} ${pathname}`)
      state.writes.push({ method, pathname, body: (() => { try { return req.postDataJSON() } catch { return null } })() })
      return route.abort()
    }
    if (pathname.includes('/api/script/scene-s2/')) {
      const english = u.searchParams.get('script_lang') === 'en'
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(scriptBody(english, voice)) })
    }
    if (path === '/api/peaks/scene-s2') {
      const english = u.searchParams.get('script_lang') === 'en'
      const peaks = {}
      if (english) {
        for (const id of state.cachedPeaks) {
          peaks[id] = { dur: LINE_SECONDS[id] || 0.6, peaks: Buffer.from([0, 80, 180, 240, 140, 40]).toString('base64') }
        }
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ peaks }) })
    }
    if (pathname.includes('/api/notes/scene-s2')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ notes: [], mtime: 0 }) })
    }
    if (pathname.includes('/api/map')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ title: 'T', parts: [{ id: '1', title: 'Part', scenes: [{ id: 'S2', title: 'Two', script: 'script-part-2' }] }] }) })
    }
    if (pathname.includes('/api/project')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ title: 'T', videos: [] }) })
    }
    if (pathname.includes('/api/film/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ vi: null, en: null }) })
    }
    if (pathname.includes('/api/wave/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rate: 20, peaks: [0.2, 0.4] }) })
    }
    if (pathname.includes('/media/film1/')) {
      return route.fulfill({ status: 200, contentType: 'video/mp4', body: Buffer.alloc(0) })
    }
    if (pathname.includes('/shot/') || pathname.includes('/preview/')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL })
    }
    if (pathname.includes('/new/build.json')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ build: 'voice-warm-test' }) })
    }
    if (req.resourceType() === 'document' && /\/new\/?$/.test(pathname)) {
      const res = await route.fetch()
      const html = (await res.text()).replace(/"readOnly":\s*(true|false)/, `"readOnly": ${readOnly}`)
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })
    }
    return route.continue()
  })
  return { ctx, p, state }
}

const waitEngine = (p) => until(() => p.evaluate(() => window.__rtEngine?.data?.scene?.id === 'S2'))
const shapeHas = (p, line) => p.evaluate((id) => {
  const e = window.__rtEngine
  if (!e) return false
  return [...e.shapes.keys()].some((k) => k.includes(`"line":"${id}"`)) || [...e.shapes.entries()].some(([k, v]) => k.includes(`"line":"${id}"`) && !!v?.peaks?.length)
}, line)
const info = (p) => p.evaluate(() => {
  const e = window.__rtEngine
  return {
    playing: e.playing,
    time: e.time,
    total: e.total,
    making: e.making,
    voiceNotice: e.voiceNotice,
    status: document.querySelector('.bunder.voicewait')?.textContent || '',
    shapes: [...e.shapes.keys()],
    lines: e.timed.filter((r) => r.x.kind === 'say' && r.x.translation !== 'missing').map((r) => ({ id: r.x.id, start: r.start, end: r.end, dur: r.dur })),
    shots: e.shots.map((a) => ({ id: String(a.s.id), t: a.t, end: a.end })),
  }
})
const releaseHolds = (state) => { const rs = state.holdResolvers.splice(0); for (const r of rs) r() }

try {
  // ---------- 1. English board opens paused: warm current+next, one at a time, visible feedback
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', voiceDelay: 220 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await until(() => state.voiceRequests.length === 1, 3000)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l1'], 'current line asked first')
      assert.equal(state.liveVoiceMax, 1, 'only one voice request in flight')
      const mid = await info(p)
      assert.equal(mid.playing, false, 'warming never auto-plays')
      assert.equal(mid.time, 0, 'warming never moves the playhead')
      assert.match(mid.making, /Making the voice/i, 'paused warming exposes progress')
      assert.match(mid.status, /Making the voice/i, 'loading feedback is visible in the stage status')
      await until(() => state.voiceRequests.length === 2, 3000)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l1', 'l2'], 'next translated spoken line warmed after current')
      assert.equal(state.liveVoiceMax, 1, 'requests stay serial')
      assert.equal(state.voiceMaxActive, 1, 'handler saw one request at a time')
      await until(async () => (await shapeHas(p, 'l1')) && (await shapeHas(p, 'l2')), 3000)
      await sleep(350)
      assert.equal(state.voiceRequests.length, 2, 'no full-board fanout: just the two-line window')
      assert.deepEqual(state.voiceRequests.map((r) => r.script_lang), ['en', 'en'])
      assert.ok(state.voiceRequests.every((r) => r.which === 'new' && r.version === 1))
      const done = await info(p)
      assert.equal(done.playing, false)
      assert.equal(done.time, 0)
      assert.equal(done.making, '', 'loading feedback clears when warm')
      assert.equal(done.status, '', 'status line disappears when done')
      assert.equal(done.voiceNotice, '')
      assert.deepEqual(p.errors, [])
      report.open = { posts: state.voiceRequests.map((r) => r.line), maxConcurrent: state.liveVoiceMax, feedback: mid.status, time: done.time, playing: done.playing }
    } finally { await ctx.close() }
  }

  // ---------- 2. cached waveform shape draws/answers without a speculative audio POST; playback still fetches
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', cachedPeaks: ['l1'], voiceDelay: 40 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      assert.ok(await shapeHas(p, 'l1'), 'cached waveform shape is present as soon as the engine exists')
      const cachedPeaks = await p.evaluate(() => [...window.__rtEngine.shapes.values()].some((v) => v?.peaks?.length > 0))
      assert.equal(cachedPeaks, true, 'cached shape has peaks for immediate drawing')
      await until(() => state.voiceRequests.length === 1, 2500)
      await until(() => shapeHas(p, 'l2'), 2500)
      await sleep(300)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l2'], 'cached l1 waveform needs no speculative audio request')
      await p.locator('.bbar .play').click()
      await until(() => state.voiceRequests.some((r) => r.line === 'l1'), 3000)
      assert.ok(state.voiceRequests.some((r) => r.line === 'l1'), 'normal playback fetches l1 audio when it needs it')
      await p.evaluate(() => window.__rtEngine.pause())
      assert.deepEqual(p.errors, [])
      report.cachedShape = { initialPosts: ['l2'], afterPlay: state.voiceRequests.map((r) => r.line) }
    } finally { await ctx.close() }
  }

  // ---------- 2b. pressing play lets the started line finish, then resumes playback; no delayed second speculative request
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', cachedPeaks: ['l1'], voiceMode: 'hold' })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await until(() => state.voiceRequests.length === 1, 2500)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l2'], 'paused warm is working on l2')
      await p.locator('.bbar .play').click()
      await sleep(300)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l2'], 'playback does not abort/resubmit the in-flight speculative line')
      assert.equal((await info(p)).playing, true, 'play still starts normally')
      state.voiceMode = 'ok'
      const t0 = Date.now()
      releaseHolds(state)
      await until(() => state.voiceRequests.length >= 2, 1500)
      const startedIn = Date.now() - t0
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l2', 'l1'], 'finished l2 is kept in cache; playback asks only for l1')
      assert.ok(startedIn < 700, `playback resumed promptly after the started line finished (${startedIn} ms)`)
      await until(() => p.evaluate(() => window.__rtEngine.activeKey !== ''), 2500)
      await sleep(300)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l2', 'l1'], 'no delayed second speculative request after Play')
      await p.evaluate(() => window.__rtEngine.pause())
      report.playbackPriority = { posts: state.voiceRequests.map((r) => r.line), startedIn, playing: true }
    } finally {
      releaseHolds(state)
      await ctx.close()
    }
  }

  // ---------- 3. debounce rapid seeking and settle on a shot (missing English skipped, next translated line warmed)
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', cachedPeaks: ['l1', 'l2'], voiceDelay: 80 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await sleep(350)
      assert.equal(state.voiceRequests.length, 0, 'opening with both cached shapes makes no speculative POST')
      await p.locator('.bsrow[data-shot="shot-b"] .bsrow-h').click()
      const settledAt = await p.evaluate(() => window.__rtEngine.time)
      await until(() => state.voiceRequests.length === 1, 2500)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l3'])
      await until(() => state.voiceRequests.length === 2, 3000)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l3', 'l5'], 'l4 is missing English and is skipped for translated l5')
      await until(async () => (await shapeHas(p, 'l3')) && (await shapeHas(p, 'l5')), 2500)
      await sleep(250)
      const warmed = await info(p)
      assert.equal(warmed.playing, false, 'settling does not auto-play')
      assert.ok(Math.abs(warmed.time - settledAt) < 1e-6, `settling keeps playhead (${settledAt} -> ${warmed.time})`)
      assert.ok(!state.voiceRequests.some((r) => r.line === 'l4'), 'missing translation is never requested')
      assert.deepEqual(p.errors, [])
      report.settle = { settledAt, after: warmed.time, posts: state.voiceRequests.map((r) => r.line) }
    } finally { await ctx.close() }
  }

  // ---------- 3b. rapid seeks are debounced; reassignment stops obsolete queued work; aborted line never loops
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', voiceDelay: 80 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      const seekTimes = await p.evaluate(() => {
        const e = window.__rtEngine
        const s = Object.fromEntries(e.shots.map((a) => [String(a.s.id), a.t]))
        e.seek(s['shot-d'] + 0.05)
        e.seek(s['shot-c'] + 0.05)
        e.seek(s['shot-b'] + 0.05)
        return { target: s['shot-b'] + 0.05, total: e.total }
      })
      await until(() => state.voiceRequests.length >= 1, 2500)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l3'], 'only the final settled window is fetched after rapid seeks')
      await until(() => state.voiceRequests.length === 2, 3000)
      await until(async () => (await shapeHas(p, 'l3')) && (await shapeHas(p, 'l5')), 2500)
      await sleep(250)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l3', 'l5'], 'obsolete seek targets never requested')
      const now = await info(p)
      assert.equal(now.playing, false)
      assert.ok(Math.abs(now.time - seekTimes.target) < 1e-6, 'rapid seek final playhead stays put while warming')
      report.debounce = { target: seekTimes.target, after: now.time, posts: state.voiceRequests.map((r) => r.line) }
    } finally { await ctx.close() }
  }

  // ---------- 4. jumping while a speculative request is in flight: one started line finishes, queued old work is dropped, latest target resumes
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', voiceMode: 'hold' })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await until(() => state.voiceRequests.length === 1, 2500)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l1'])
      const target = await p.evaluate(() => {
        const e = window.__rtEngine
        const d = e.shots.find((a) => String(a.s.id) === 'shot-d')
        e.seek(d.t + 0.05)
        return d.t + 0.05
      })
      await sleep(300)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l1'], 'jump drops queued l2 and waits for the one started request; no abort/resubmit')
      state.voiceMode = 'ok'
      releaseHolds(state)
      await until(() => state.voiceRequests.length === 2, 2500)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l1', 'l5'], 'latest paused target resumes after l1 finishes; obsolete l2 never starts')
      await until(() => shapeHas(p, 'l5'), 2500)
      await sleep(300)
      assert.equal(state.voiceRequests.length, 2, 'no speculative loop after finishing')
      assert.ok(!(await shapeHas(p, 'l1')), 'stale view does not apply the old shape to the new target')
      const now = await info(p)
      assert.equal(now.playing, false)
      assert.ok(Math.abs(now.time - target) < 1e-6)
      // the finished old line remains in the shared cache: returning to shot-a uses it without a new POST
      const shotA = await p.evaluate(() => {
        const e = window.__rtEngine
        const a = e.shots.find((x) => String(x.s.id) === 'shot-a')
        e.seek(a.t + 0.001)
        return a.t + 0.001
      })
      await until(async () => (await shapeHas(p, 'l1')) && (await shapeHas(p, 'l2')), 3000)
      await sleep(250)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l1', 'l5', 'l2'], 'l1 came from the shared cache on return; only l2 was requested')
      const back = await info(p)
      assert.equal(back.playing, false)
      assert.ok(Math.abs(back.time - shotA) < 1e-6, 'returning keeps playhead while using cached l1 shape')
      report.jump = { posts: state.voiceRequests.map((r) => r.line), staleShapes: now.shapes, time: now.time, cachedReturn: back.time }
    } finally {
      releaseHolds(state)
      await ctx.close()
    }
  }

  // ---------- 5. cancelled line with no new work does not loop; failure backs off while paused and in playback
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', voiceMode: 'hold' })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await until(() => state.voiceRequests.length === 1, 2500)
      await p.evaluate(() => { const e = window.__rtEngine; e.seek(e.total) })
      releaseHolds(state)
      await sleep(700)
      assert.equal(state.voiceRequests.length, 1, 'cancelling the only warm request pauses work instead of retrying forever')
      const now = await info(p)
      assert.equal(now.playing, false)
      report.cancel = { posts: state.voiceRequests.length, playing: now.playing }
    } finally {
      releaseHolds(state)
      await ctx.close()
    }
  }
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', voiceMode: 'fail', voiceDelay: 20 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await until(() => state.voiceRequests.length === 1, 2500)
      await sleep(900)
      assert.equal(state.voiceRequests.length, 1, 'a failed line does not loop while paused')
      const failed = await info(p)
      assert.equal(failed.playing, false)
      assert.match(failed.voiceNotice, /voice isn't answering/i)
      assert.match(failed.status, /voice isn't answering/i, 'failure feedback stays visible')
      await p.locator('.bbar .play').click()
      await sleep(450)
      assert.equal(state.voiceRequests.length, 1, 'playback keeps the existing 8s backoff after failure')
      await p.evaluate(() => window.__rtEngine.pause())
      report.fail = { posts: state.voiceRequests.length, notice: failed.voiceNotice }
    } finally { await ctx.close() }
  }

  // ---------- 6. no speculative POST for VI, read-only, film, voice disabled
  {
    const { ctx, p, state } = await makePage({ lang: 'vie', voiceDelay: 30 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await sleep(350)
      await p.locator('.bsrow[data-shot="shot-b"] .bsrow-h').click()
      await sleep(350)
      assert.equal(state.voiceRequests.length, 0, 'VI board warms nothing while paused or seeking')
      await p.locator('.bbar .play').click()
      await until(() => state.voiceRequests.length >= 1, 2500)
      await p.evaluate(() => window.__rtEngine.pause())
      assert.ok(state.voiceRequests.length >= 1, 'VI normal playback still fetches voice')
      assert.deepEqual(p.errors, [])
      report.vi = { beforePlay: 0, afterPlay: state.voiceRequests.map((r) => r.line) }
    } finally { await ctx.close() }
  }
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', readOnly: true, voiceDelay: 30 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      assert.equal(await p.evaluate(() => window.RETAKE?.readOnly), true)
      await sleep(350)
      await p.locator('.bsrow[data-shot="shot-b"] .bsrow-h').click()
      await sleep(350)
      assert.equal(state.voiceRequests.length, 0, 'read-only preview makes no speculative POST')
      await p.locator('.bbar .play').click()
      await until(() => state.voiceRequests.length >= 1, 2500)
      await p.evaluate(() => window.__rtEngine.pause())
      assert.ok(state.voiceRequests.length >= 1, 'read-only normal playback still fetches voice on demand')
      assert.deepEqual(p.errors, [])
      report.readOnly = { beforePlay: 0, afterPlay: state.voiceRequests.map((r) => r.line) }
    } finally { await ctx.close() }
  }
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', voiceDelay: 30 })
    try {
      await p.goto(BASE + '#/scene-s2/film')
      await waitEngine(p)
      await until(() => p.evaluate(() => window.__rtEngine.filmMode === true), 2000)
      await p.evaluate(() => window.__rtEngine.seek(1))
      await sleep(450)
      assert.equal(state.voiceRequests.length, 0, 'film uses its own track and never warms board voice')
      report.film = { posts: 0 }
    } finally { await ctx.close() }
  }
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', voice: false, voiceDelay: 30 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await sleep(350)
      await p.locator('.bsrow[data-shot="shot-b"] .bsrow-h').click()
      await sleep(350)
      await p.locator('.bbar .play').click()
      await sleep(250)
      assert.equal(state.voiceRequests.length, 0, 'voice disabled makes no request at all')
      assert.equal((await info(p)).playing, false)
      report.voiceDisabled = { posts: state.voiceRequests.length }
    } finally { await ctx.close() }
  }

  // ---------- 7. warming never moves a playhead sitting deep in a line; destroy keeps shared blob URLs alive
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', cachedPeaks: ['l1', 'l2', 'l3'], voiceDelay: 30 })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      const deep = await p.evaluate(() => {
        const e = window.__rtEngine
        const r = e.timed.find((x) => String(x.x.id) === 'l5')
        e.seek(r.start + 0.85)
        return r.start + 0.85
      })
      await until(() => state.voiceRequests.length === 1, 2500)
      await until(() => shapeHas(p, 'l5'), 2500)
      await sleep(250)
      const now = await info(p)
      assert.equal(now.playing, false)
      assert.ok(Math.abs(now.time - deep) < 1e-6, `timing recompute does not move a paused playhead (${deep} -> ${now.time})`)
      assert.deepEqual(state.voiceRequests.map((r) => r.line), ['l5'])
      const url = await p.evaluate(() => [...window.__rtEngine.shapes.values()].find((v) => v?.url)?.url || '')
      assert.ok(url.startsWith('blob:'), 'a cached voice URL exists')
      assert.equal(await p.evaluate(async (u) => (await fetch(u)).ok, url), true, 'blob URL works before destroy')
      await p.evaluate(() => window.__rtEngine.destroy())
      await sleep(250)
      assert.equal(await p.evaluate(async (u) => (await fetch(u)).ok, url), true, 'destroy does not revoke the shared cached blob URL')
      assert.ok(!(await p.evaluate((u) => window.__revoked.includes(u), url)), 'destroy never calls revokeObjectURL on shared voice URL')
      assert.equal(state.voiceRequests.length, 1, 'destroy stops the warm timer and makes no further requests')
      report.destroyCache = { deepSeek: deep, after: now.time, urlKept: true, revoked: await p.evaluate(() => window.__revoked.length) }
    } finally { await ctx.close() }
  }

  // ---------- 8. destroy while a request is in flight clears timer/abort without later work
  {
    const { ctx, p, state } = await makePage({ lang: 'eng', voiceMode: 'hold' })
    try {
      await p.goto(BASE + '#/scene-s2')
      await waitEngine(p)
      await until(() => state.voiceRequests.length === 1, 2500)
      await p.evaluate(() => window.__rtEngine.destroy())
      releaseHolds(state)
      await sleep(450)
      assert.equal(state.voiceRequests.length, 1, 'destroy cancels in-flight warm and queued next line')
      report.destroyInflight = { posts: state.voiceRequests.map((r) => r.line), failed: state.voiceFailed.length }
    } finally {
      releaseHolds(state)
      await ctx.close()
    }
  }

  assert.equal(strayPosts, 0, 'no POST reached the proxy/real server')
  report.noRealWrites = { strayPosts, interceptedOnly: true }
  console.log(JSON.stringify(report, null, 2))
  console.log('ok: English voice warming, debounce, cancellation, exclusions, playhead and cache lifecycle')
} finally {
  await browser.close()
}
