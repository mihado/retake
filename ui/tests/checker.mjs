// The checker's slice-2 list, each with its own check, on the COPY server (127.0.0.1:18793) only.
// NEVER run against 8772. Run: ONLY=1,2 node tests/checker.mjs (all when ONLY is unset).
import assert from 'node:assert/strict'
import { config } from './env.mjs'
import fs from 'node:fs'

const pw = await import(process.env.PLAYWRIGHT)
const TOKEN = process.env.RETAKE_TOKEN || config.token
const BASE = process.env.BASE || `http://127.0.0.1:18793/p/${TOKEN}/`
const NEW = BASE + 'new/'
const OUT = (process.env.OUT || config.out).replace(/\/?$/, '/')
const tag = process.env.TAG || `${Date.now().toString(36)}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 20000, step = 120) => {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v } catch (e) { last = e }
    await sleep(step)
  }
  throw new Error('timed out: ' + (last?.stack || last || ''))
}
let ipN = 20
const api = async (path, name = `Check${tag}`, browser = `CheckBrowser${tag}1234567890`) => {
  const r = await fetch(BASE + path, { headers: { 'X-Retake-Name': name, 'X-Retake-Browser': browser } })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.json()
}
const notesOf = async (vid, name, browser) => (await api(`api/notes/${vid}`, name, browser)).notes
const scriptOf = async (vid, name, browser) => api(`api/script/${vid}/1`, name, browser)
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] })

async function makePage(author, opts = {}) {
  const ip = `10.1.0.${ipN++}`
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1440, height: 900 }, extraHTTPHeaders: { 'X-Forwarded-For': ip } })
  const p = await ctx.newPage()
  p.errors = []
  p.posts = []
  p.on('pageerror', (e) => { if (!/Access is denied for this document/.test(e.message)) p.errors.push(e.stack || e.message) })
  p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) p.errors.push('console: ' + m.text()) })
  p.on('request', (r) => { if (r.method() === 'POST') p.posts.push({ path: r.url().replace(/^http:\/\/[^/]+/, ''), body: r.postDataJSON?.() || r.postData() }) })
  p.author = author
  p.browserId = `CheckBrowser${tag}${ip.replace(/\./g, '')}`
  await p.addInitScript(([a, b]) => { try { localStorage.setItem('retake-author', a); localStorage.setItem('retake-browser', b) } catch {} }, [author, p.browserId])
  return p
}
async function gotoScene(p, hash, sid = 'S2') {
  await p.goto('about:blank')
  await p.goto(NEW + hash)
  await until(() => p.evaluate((id) => window.__rtEngine?.data?.scene?.id === id, sid), 20000)
  await until(() => p.evaluate(() => {
    const e = window.__rtEngine
    if (!e) return false
    if (e.filmMode) { const v = [...document.querySelectorAll('.bstage video')].find((x) => !x.hidden && x.readyState >= 1 && x.duration > 5); return !!v }
    const im = document.querySelector('.bstage .bpic:not([hidden])'); return !!im && im.naturalWidth > 0
  }), 20000)
  await sleep(350)
}
const closePage = async (p) => p.context().close().catch(() => {})
const noteTexts = async (vid, text) => (await notesOf(vid, `Check${tag}`, `CheckBrowser${tag}1234567890`)).filter((n) => n.text === text)

const checks = {}
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const want = (n) => !only || only.has(String(n))
async function check(n, name, fn) {
  if (!want(n)) return
  const t0 = Date.now()
  try {
    await fn()
    checks[n] = { name, ok: true, ms: Date.now() - t0 }
    console.log(`PASS ${n}. ${name} (${Date.now() - t0} ms)`)
  } catch (e) {
    checks[n] = { name, ok: false, ms: Date.now() - t0, error: e.message }
    console.log(`FAIL ${n}. ${name}: ${e.message}`)
  }
}

try {
  // 1. note.pic is the raw picture name (not .clean.png)
  await check(1, 'note.pic is the raw picture file', async () => {
    const p = await makePage(`ChkOne${tag}`)
    try {
      const s = await scriptOf('scene-s2', `ChkOne${tag}`, `CheckBrowser${tag}1234567890`)
      const rawNames = s.script.shots.flatMap((sh) => (sh.images || []).map((x) => String(x).split('~').pop()))
      await gotoScene(p, '#/scene-s2')
      const text = `raw pic note ${tag}`
      await p.locator('.side .compose textarea').fill(text)
      await p.locator('.side .compose textarea').press('Control+Enter')
      const n = await until(async () => (await noteTexts('scene-s2', text))[0], 15000)
      assert.ok(n.pic, 'note has a pic')
      assert.ok(!/\.clean\.png$/i.test(n.pic), `pic is raw, got ${n.pic}`)
      assert.ok(rawNames.includes(n.pic), `pic is one of the shot pictures: ${n.pic}`)
      await p.screenshot({ path: OUT + 'checker-1-raw-pic.png' })
    } finally { await closePage(p) }
  })

  // 2. selected note's saved drawing on the picture + small picture in the row
  await check(2, 'selected note shows its drawing and its small picture', async () => {
    const p = await makePage(`ChkTwo${tag}`)
    try {
      await gotoScene(p, '#/scene-s2')
      await p.locator('.toolcol button[title^="Pencil"]').click()
      const st = await p.locator('.bstage').boundingBox()
      await p.mouse.move(st.x + st.width * 0.25, st.y + st.height * 0.35)
      await p.mouse.down()
      for (let i = 1; i <= 8; i++) await p.mouse.move(st.x + st.width * (0.25 + 0.045 * i), st.y + st.height * (0.35 + 0.03 * i))
      await p.mouse.up()
      await sleep(200)
      const text = `saved drawing shown ${tag}`
      await p.locator('.side .compose textarea').fill(text)
      await p.locator('.side .compose textarea').press('Control+Enter')
      const n = await until(async () => (await noteTexts('scene-s2', text))[0], 15000)
      assert.ok((n.drawing || []).length >= 1, 'note saved with drawing')
      await until(() => p.evaluate(([t, id]) => [...document.querySelectorAll('.side .note')].some((e) => e.innerText.includes(t) && e.querySelector(`img.nimg[src*="/img/scene-s2/${id}.jpg"]`)), [text, n.id]), 15000)
      const card = p.locator('.side .note', { hasText: text }).first()
      assert.equal(await card.locator('img.nimg').count(), 1, 'note row has its small picture')
      const src = await card.locator('img.nimg').getAttribute('src')
      assert.ok(src && src.includes(`/img/scene-s2/${n.id}.jpg`), `row picture points to note image: ${src}`)
      await card.click()
      await sleep(500)
      const inked = await p.evaluate(() => {
        const c = document.querySelector('.bstage .bdraw') || document.querySelector('.bdraw')
        if (!c) return 0
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++
        return n
      })
      assert.ok(inked > 20, `selected note drawing is painted on the picture (${inked} pixels)`)
      await p.screenshot({ path: OUT + 'checker-2-selected-drawing.png' })
    } finally { await closePage(p) }
  })

  // 3. Vietnamese IME: composing Enter / Ctrl+Enter does nothing
  await check(3, 'IME composing Enter in LineEditor and NotesPanel is ignored', async () => {
    const p = await makePage(`ChkThree${tag}`)
    try {
      const s = await scriptOf('scene-s2', `ChkThree${tag}`, `CheckBrowser${tag}1234567890`)
      const line = s.script.lines.find((l) => l.kind === 'say' && l.text)
      await gotoScene(p, '#/scene-s2')
      await p.locator(`.bsline[data-id="${line.id}"]`).click()
      await until(() => p.locator('.lineedit textarea').count())
      await sleep(200)
      const typed = `ime line ${tag}`
      await p.locator('.lineedit textarea').fill(typed)
      await p.evaluate(() => {
        const el = document.querySelector('.lineedit textarea')
        const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true })
        Object.defineProperty(ev, 'keyCode', { get: () => 229 })
        el.dispatchEvent(ev)
      })
      await sleep(700)
      let cur = await scriptOf('scene-s2', `ChkThree${tag}`, `CheckBrowser${tag}1234567890`)
      assert.notEqual(cur.wording?.[line.id]?.own || '', typed, 'composing Enter must not save the line')
      // keyCode 229 alone, without isComposing
      await p.evaluate(() => {
        const el = document.querySelector('.lineedit textarea')
        const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
        Object.defineProperty(ev, 'keyCode', { get: () => 229 })
        el.dispatchEvent(ev)
      })
      await sleep(500)
      cur = await scriptOf('scene-s2', `ChkThree${tag}`, `CheckBrowser${tag}1234567890`)
      assert.notEqual(cur.wording?.[line.id]?.own || '', typed, 'keyCode 229 Enter must not save the line')
      // a real Enter saves
      await p.locator('.lineedit textarea').press('Enter')
      await until(async () => (await scriptOf('scene-s2', `ChkThree${tag}`, `CheckBrowser${tag}1234567890`)).wording?.[line.id]?.own === typed, 10000)
      await p.locator('.lineedit .le-back').click().catch(() => {})
      await p.keyboard.press('Escape')
      await sleep(200)
      const noteText = `ime note ${tag}`
      await p.locator('.side .compose textarea').fill(noteText)
      await p.evaluate(() => {
        const el = document.querySelector('.side .compose textarea')
        const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ctrlKey: true, isComposing: true })
        Object.defineProperty(ev, 'keyCode', { get: () => 229 })
        el.dispatchEvent(ev)
      })
      await sleep(700)
      assert.equal((await noteTexts('scene-s2', noteText)).length, 0, 'composing Ctrl+Enter must not send a note')
      await p.locator('.side .compose textarea').press('Control+Enter')
      await until(async () => (await noteTexts('scene-s2', noteText)).length === 1, 10000)
    } finally { await closePage(p) }
  })

  // 4. ANY stopped letter starts a note: no single-letter shortcuts; keys in help and menu
  await check(4, 'any letter starts a note; shortcuts gone and help shows new keys', async () => {
    const p = await makePage(`ChkFour${tag}`)
    try {
      await gotoScene(p, '#/scene-s2')
      const state0 = await p.evaluate(() => ({ dir: window.__rtEngine.dirOn, playing: window.__rtEngine.playing, changed: window.__rtEngine.changedIndex }))
      const typed = ''
      const keys = ['n', 'k', 'p', '?']
      let got = ''
      for (const k of keys) {
        await p.keyboard.press(k)
        await sleep(180)
        const st = await p.evaluate(() => ({
          val: document.querySelector('.side .compose textarea')?.value || '',
          playing: window.__rtEngine.playing,
          dir: window.__rtEngine.dirOn,
          dialog: !!document.querySelector('[role="dialog"]'),
          changed: window.__rtEngine.changedIndex,
        }))
        got = st.val
        assert.equal(st.playing, false, `letter ${k} did not start playback`)
        assert.equal(st.dir, state0.dir, `letter ${k} did not toggle signs`)
        assert.equal(st.dialog, false, `letter ${k} did not open help`)
        assert.ok(st.val.endsWith(k), `letter ${k} went into the note box (value ${JSON.stringify(st.val)})`)
      }
      const draft = await p.locator('.side .compose textarea').inputValue()
      assert.ok(draft.length >= 4, `all letters typed: ${JSON.stringify(draft)}`)
      void typed; void got
      // space still plays/stops
      await p.locator('.side .compose textarea').blur()
      await p.evaluate(() => document.activeElement?.blur())
      await p.keyboard.press(' ')
      await until(() => p.evaluate(() => window.__rtEngine.playing), 4000)
      await p.keyboard.press(' ')
      await until(() => p.evaluate(() => !window.__rtEngine.playing), 4000)
      // help lists the new keys, menu has no (N)
      await p.locator('header.top button[title="More"]').click(); await sleep(250)
      const menuText = await p.locator('[data-slot="dropdown-menu-content"]').innerText()
      assert.ok(!/\(N\)/.test(menuText), 'menu shows no single-letter N shortcut')
      await p.locator('[data-slot="dropdown-menu-content"] [role="menuitem"]', { hasText: 'Help' }).click(); await sleep(300)
      const help = await p.locator('[role="dialog"]').innerText()
      assert.ok(/space/i.test(help) && /play/i.test(help), 'help shows space play/stop')
      assert.ok(/letter/i.test(help) && /note/i.test(help), 'help says any letter starts a note')
      assert.ok(!/P \/ N|space \/ K/i.test(help), 'old single-letter shortcuts gone from help')
    } finally { await closePage(p) }
  })

  // 5. scene, shot/time and selected line in the address; drafts reopen after reload
  await check(5, 'address keeps scene, shot/time and selected line; drafts reopen', async () => {
    const p = await makePage(`ChkFive${tag}`)
    try {
      const s = await scriptOf('scene-s2', `ChkFive${tag}`, `CheckBrowser${tag}1234567890`)
      const line = s.script.lines.find((l) => l.kind === 'say' && l.text)
      await gotoScene(p, '#/scene-s2')
      await p.locator(`.bsline[data-id="${line.id}"]`).click()
      await sleep(400)
      const hash1 = await p.evaluate(() => location.hash)
      assert.ok(/[?&]line=/.test(hash1), `address has the line: ${hash1}`)
      assert.ok(/[?&]shot=/.test(hash1), `address has the shot: ${hash1}`)
      assert.ok(/[?&]t=/.test(hash1), `address has the time: ${hash1}`)
      const tBefore = await p.evaluate(() => window.__rtEngine.time)
      const shotBefore = await p.evaluate(() => window.__rtEngine.activeShot)
      const draftLine = `half line draft ${tag}`
      await p.locator('.lineedit textarea').fill(draftLine)
      await sleep(300)
      await p.reload()
      await until(() => p.evaluate(() => window.__rtEngine?.data?.scene?.id === 'S2'), 20000)
      await until(() => p.locator('.lineedit textarea').count(), 15000)
      await sleep(400)
      assert.equal(await p.locator('.lineedit textarea').inputValue(), draftLine, 'half-written line opened again')
      assert.equal(await p.evaluate(() => window.__rtEngine.openLineId), line.id, 'selected line restored')
      assert.equal(await p.evaluate(() => window.__rtEngine.activeShot), shotBefore, 'shot restored')
      assert.ok(Math.abs((await p.evaluate(() => window.__rtEngine.time)) - tBefore) < 0.3, 'time restored')
      await p.locator('.lineedit .le-back').click()
      await p.keyboard.press('Escape')
      // a half-written note on a picture
      await p.locator('.bsrow[data-shot] .bspic').nth(2).click()
      await sleep(400)
      const hash2 = await p.evaluate(() => location.hash)
      assert.ok(/[?&]shot=/.test(hash2) && /[?&]t=/.test(hash2), `picture address has shot and time: ${hash2}`)
      const draftNote = `half note draft ${tag}`
      await p.locator('.side .compose textarea').fill(draftNote)
      await sleep(300)
      await p.reload()
      await until(() => p.evaluate(() => window.__rtEngine?.data?.scene?.id === 'S2'), 20000)
      await until(() => p.locator('.side .compose textarea').count(), 15000)
      await sleep(500)
      assert.equal(await p.locator('.side .compose textarea').inputValue(), draftNote, 'half-written note opened again on its picture')
      assert.ok(hash2.includes(await p.evaluate(() => location.hash.split('?')[1] || '')), 'address still has the picture')
    } finally { await closePage(p) }
  })

  // 6. S4's film: notes and drawings on the film's picture at its time
  await check(6, 'S4 film view writes notes and drawings at the film time', async () => {
    const p = await makePage(`ChkSix${tag}`)
    try {
      await gotoScene(p, '#/scene-s4/film', 'S4')
      assert.ok(await p.locator('.side .compose textarea').count(), 'film view has a note box')
      await p.evaluate(() => window.__rtEngine.seek(25))
      await sleep(500)
      const ft = await p.evaluate(() => window.__rtEngine.filmTime())
      assert.ok(ft > 20, `film seeked (${ft})`)
      await p.locator('.toolcol button[title^="Pencil"]').click()
      const st = await p.locator('.bstage').boundingBox()
      await p.mouse.move(st.x + st.width * 0.3, st.y + st.height * 0.35)
      await p.mouse.down()
      for (let i = 1; i <= 7; i++) await p.mouse.move(st.x + st.width * (0.3 + 0.04 * i), st.y + st.height * (0.35 + 0.025 * i))
      await p.mouse.up(); await sleep(250)
      const text = `film note ${tag}`
      await p.locator('.side .compose textarea').fill(text)
      await p.locator('.side .compose textarea').press('Control+Enter')
      const n = await until(async () => (await noteTexts('scene-s4', text))[0], 15000)
      assert.ok(Math.abs(+n.t - ft) < 1.2, `note time is film time (${n.t} vs ${ft})`)
      assert.equal(n.pic, 'film:night1', `film note pic: ${n.pic}`)
      assert.ok(String(n.shot || '').startsWith('S4-first-night~'), `film note shot: ${n.shot}`)
      assert.ok((n.drawing || []).length >= 1, 'film note has drawing shapes')
      assert.ok(n.image && /note_\d+\.jpg/.test(n.image), `film drawing has its picture: ${n.image}`)
      await until(() => p.evaluate((t) => [...document.querySelectorAll('.side .note')].some((e) => e.innerText.includes(t)), text), 12000)
      await until(() => p.evaluate(([t, id]) => [...document.querySelectorAll('.side .note')].some((e) => e.innerText.includes(t) && e.querySelector(`img.nimg[src*="/img/scene-s4/${id}.jpg"]`)), [text, n.id]), 12000)
      const card = p.locator('.side .note', { hasText: text }).first()
      assert.equal(await card.locator('img.nimg').count(), 1, 'film note row has its small picture')
      await card.click(); await sleep(500)
      const inked = await p.evaluate(() => {
        const c = document.querySelector('.bstage .bdraw') || document.querySelector('.bdraw')
        if (!c) return 0
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) k++
        return k
      })
      assert.ok(inked > 20, `film note drawing painted on the film picture (${inked} pixels)`)
      await p.screenshot({ path: OUT + 'checker-6-s4-film-note.png' })
    } finally { await closePage(p) }
  })

  // 7. two people on one line: no silent overwrite; both shown, person chooses; base sent
  await check(7, 'two people on one line: conflict shown with both, choose; base sent', async () => {
    const a = await makePage(`ChkSevenA${tag}`)
    const b = await makePage(`ChkSevenB${tag}`)
    try {
      const s = await scriptOf('scene-s2', `ChkSevenA${tag}`, a.browserId)
      const lines = s.script.lines.filter((l) => l.kind === 'say' && l.text).slice(0, 4)
      const [l1, l2] = [lines[2], lines[3]]
      await gotoScene(a, '#/scene-s2'); await gotoScene(b, '#/scene-s2')
      // open line 1 on both
      await a.locator(`.bsline[data-id="${l1.id}"]`).click(); await b.locator(`.bsline[data-id="${l1.id}"]`).click()
      await until(() => a.locator('.lineedit textarea').count()); await until(() => b.locator('.lineedit textarea').count())
      await sleep(300)
      const baseText = await b.locator('.lineedit textarea').inputValue()
      const textA = `A writes ${tag}`
      const textB = `B writes ${tag}`
      await a.locator('.lineedit textarea').fill(textA)
      await a.locator('.lineedit textarea').press('Enter')
      await until(async () => (await scriptOf('scene-s2', `ChkSevenA${tag}`, a.browserId)).wording?.[l1.id]?.own === textA, 12000)
      const postA = a.posts.filter((x) => x.path.includes('/api/wording/')).at(-1)
      assert.ok(postA && 'base' in postA.body, 'the save sends the text it was based on')
      assert.equal(postA.body.base, baseText, 'base is the text the person saw')
      // B (opened before A's save) types and presses Enter
      await b.locator('.lineedit textarea').fill(textB)
      await b.locator('.lineedit textarea').press('Enter')
      await until(() => b.locator('.le-conflict').count(), 8000)
      let cur = await scriptOf('scene-s2', `ChkSevenA${tag}`, a.browserId)
      assert.equal(cur.wording?.[l1.id]?.own, textA, 'server still has A\'s words, not overwritten')
      const conflictText = await b.locator('.le-conflict').innerText()
      assert.ok(conflictText.includes(textA) && conflictText.includes(textB), 'both texts are shown to choose from')
      await b.locator('.le-conflict button', { hasText: 'Use mine' }).click()
      await until(async () => (await scriptOf('scene-s2', `ChkSevenA${tag}`, a.browserId)).wording?.[l1.id]?.own === textB, 12000)
      // line 2: choose theirs keeps A's text
      await a.locator('.bsline[data-id="' + l2.id + '"]').click(); await b.locator('.bsline[data-id="' + l2.id + '"]').click()
      await until(() => a.locator('.lineedit textarea').count()); await until(() => b.locator('.lineedit textarea').count())
      await sleep(300)
      const textA2 = `A second ${tag}`
      const textB2 = `B second ${tag}`
      await a.locator('.lineedit textarea').fill(textA2)
      await a.locator('.lineedit textarea').press('Enter')
      await until(async () => (await scriptOf('scene-s2', `ChkSevenA${tag}`, a.browserId)).wording?.[l2.id]?.own === textA2, 12000)
      await b.locator('.lineedit textarea').fill(textB2)
      await b.locator('.lineedit textarea').press('Enter')
      await until(() => b.locator('.le-conflict').count(), 8000)
      await b.locator('.le-conflict button', { hasText: 'Use theirs' }).click()
      await sleep(600)
      cur = await scriptOf('scene-s2', `ChkSevenA${tag}`, a.browserId)
      assert.equal(cur.wording?.[l2.id]?.own, textA2, 'choosing theirs keeps A\'s words')
      assert.equal(await b.locator('.lineedit textarea').inputValue(), textA2, 'the editor now has their words')
      await b.screenshot({ path: OUT + 'checker-7-conflict.png' })
    } finally { await closePage(a); await closePage(b) }
  })

  // 8. over 20 s without the server: page stays, quiet line, words kept; never a full page error
  await check(8, 'offline over 20 s keeps the page and shows the quiet line', async () => {
    const p = await makePage(`ChkEight${tag}`)
    try {
      await gotoScene(p, '#/scene-s2')
      const draft = `offline draft ${tag}`
      await p.locator('.side .compose textarea').fill(draft)
      await p.context().setOffline(true)
      await sleep(21000)
      const stillImg = await p.evaluate(() => !!document.querySelector('.bstage .bpic:not([hidden])')?.naturalWidth)
      assert.ok(stillImg, 'the picture stays on screen')
      assert.ok(await p.locator('.side .notes').count(), 'the notes list stays')
      const bodyText = await p.locator('body').innerText()
      assert.ok(!/Could not load this scene/i.test(bodyText), 'no full-page error')
      const line = p.locator('.offline-line')
      assert.equal(await line.count(), 1, 'quiet not-connected line is shown')
      assert.ok(/not connected, your words are kept/i.test(await line.innerText()), 'quiet line wording')
      assert.equal(await p.locator('.side .compose textarea').inputValue(), draft, 'the draft is kept')
      // words written offline are kept and go when the server is back
      const offText = `offline note ${tag}`
      await p.locator('.side .compose textarea').fill(offText)
      await p.locator('.side .compose textarea').press('Control+Enter')
      await sleep(1200)
      assert.ok(await p.locator('.outbox').count(), 'offline save waits in the outbox')
      await p.context().setOffline(false)
      const n = await until(async () => (await noteTexts('scene-s2', offText))[0], 25000, 300)
      assert.ok(n && n.text === offText, 'offline note saved once the server is back')
      await until(() => p.evaluate(() => !document.querySelector('.offline-line')), 10000)
      await p.screenshot({ path: OUT + 'checker-8-online-again.png' })
    } finally { await closePage(p) }
  })

  // 9. send guard: two clicks in the same moment give one note
  await check(9, 'double send gives one note (and sends a client id)', async () => {
    const p = await makePage(`ChkNine${tag}`)
    try {
      await gotoScene(p, '#/scene-s2')
      const text = `double click note ${tag}`
      await p.locator('.side .compose textarea').fill(text)
      await p.evaluate(() => { const b = document.querySelector('.sendbtn'); b.click(); b.click() })
      await sleep(1500)
      const got = await noteTexts('scene-s2', text)
      assert.equal(got.length, 1, `two clicks gave one note (got ${got.length})`)
      const posts = p.posts.filter((x) => x.path === `/p/${TOKEN}/api/notes/scene-s2`)
      assert.ok(posts.length >= 1 && posts.every((x) => typeof x.body === 'object' && x.body.client), 'the note carries a client id')
      // two Ctrl+Enter in the same tick
      const text2 = `double enter note ${tag}`
      await p.locator('.side .compose textarea').fill(text2)
      await p.evaluate(() => {
        const el = document.querySelector('.side .compose textarea')
        for (let i = 0; i < 2; i++) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }))
      })
      await sleep(1500)
      const got2 = await noteTexts('scene-s2', text2)
      assert.equal(got2.length, 1, `two Ctrl+Enter gave one note (got ${got2.length})`)
    } finally { await closePage(p) }
  })

  // 10. preview dist built with rec-worklet.js
  await check(10, 'preview dist and worktree dist include rec-worklet.js', async () => {
    const prev = process.env.RETAKE_PREVIEW_DIST || `${config.previewDist}/assets/rec-worklet.js`
    const dist = process.env.RETAKE_UI_DIST || `${config.uiDist}/assets/rec-worklet.js`
    assert.ok(fs.existsSync(prev), 'preview-dist has assets/rec-worklet.js')
    assert.ok(fs.existsSync(dist), 'ui/dist has assets/rec-worklet.js')
    assert.ok(fs.readFileSync(prev, 'utf8').includes("registerProcessor('retake-capture'"), 'preview worklet is the capture worklet')
    const r = await fetch(`http://localhost:8791/p/${TOKEN}/new/assets/rec-worklet.js`)
    assert.equal(r.status, 200, 'preview serves the worklet')
    assert.ok((await r.text()).includes("registerProcessor('retake-capture'"), 'served worklet is the capture worklet')
  })
} finally {
  await browser.close()
}
const failed = Object.entries(checks).filter(([, v]) => !v.ok)
console.log(JSON.stringify({ tag, checked: Object.keys(checks).length, failed: failed.map(([n]) => n), checks }, null, 1))
if (failed.length) process.exitCode = 1
