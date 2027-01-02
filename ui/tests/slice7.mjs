// Slice 7 on the COPY server (127.0.0.1:18793) only: note edit/delete, fixes loop, discard/bring back,
// replies with attachments/see/folding, earlier wordings and voice takes, clip version moment/compare B/loop,
// play all prefetch, phone pinch zoom.
import assert from 'node:assert/strict'
import { config } from './env.mjs'
import fs from 'node:fs'
import path from 'node:path'

const pw = await import(process.env.PLAYWRIGHT)
const TOKEN = process.env.RETAKE_TOKEN || config.token
const BASE = process.env.BASE || `http://127.0.0.1:18793/p/${TOKEN}/`
const NEW = BASE + 'new/'
const PROJECT = process.env.RETAKE_TEST || config.testProject
const OUT = (process.env.OUT || config.out).replace(/\/?$/, '/')
const tag = `${Date.now().toString(36)}`
const AUTHOR = 'SliceSeven'
const BROWSER = 'SliceSevenBrowser1234567890'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 20000, step = 120) => {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v } catch (e) { last = e }
    await sleep(step)
  }
  throw new Error('timed out: ' + (last?.stack || last || ''))
}
const apiGet = async (path) => {
  const r = await fetch(BASE + path, { headers: { 'X-Retake-Name': AUTHOR, 'X-Retake-Browser': BROWSER } })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.json()
}
const apiPost = async (path, body) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Retake-Name': AUTHOR, 'X-Retake-Browser': BROWSER }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.json()
}
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] })

async function makeCtx(opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || (opts.mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }),
    colorScheme: 'light',
    isMobile: !!opts.mobile, hasTouch: !!opts.mobile,
    deviceScaleFactor: opts.mobile ? 2 : 1,
    extraHTTPHeaders: { 'X-Forwarded-For': opts.ip || '10.7.0.10' },
  })
  const p = await ctx.newPage()
  p.errors = []
  p.requests = []
  p.on('pageerror', (e) => { if (!/Access is denied for this document/.test(e.message)) p.errors.push(e.stack || e.message) })
  p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) p.errors.push('console: ' + m.text()) })
  p.on('request', (r) => p.requests.push({ url: r.url(), method: r.method(), at: Date.now() }))
  await p.addInitScript(([a, b]) => {
    try { localStorage.setItem('retake-author', a); localStorage.setItem('retake-browser', b) } catch { /* ignore */ }
    try {
      HTMLAudioElement.prototype.play = function () { window.__audioPlayed = (window.__audioPlayed || 0) + 1; return Promise.resolve() }
      HTMLAudioElement.prototype.pause = function () { window.__audioPaused = (window.__audioPaused || 0) + 1 }
    } catch { /* ignore */ }
  }, [AUTHOR, BROWSER])
  return { ctx, p }
}
const close = async (ctx) => ctx.close().catch(() => {})
async function readyScene(p, sid = 'S2') {
  await until(() => p.evaluate((id) => window.__rtEngine?.data?.scene?.id === id, sid), 20000)
  await until(() => p.evaluate(() => {
    const e = window.__rtEngine; if (!e) return false
    if (e.filmMode) return [...document.querySelectorAll('.bstage video')].some((v) => !v.hidden && v.readyState >= 1 && v.duration > 5)
    const im = document.querySelector('.bstage .bpic:not([hidden])'); return !!im && im.naturalWidth > 0
  }), 20000)
  await sleep(300)
}
async function readyItem(p) {
  await until(() => p.evaluate(() => {
    const v = document.querySelector('.item-video'); const i = document.querySelector('.item-img')
    return (v && v.readyState >= 1 && isFinite(v.duration) && v.duration > 0) || (i && i.complete && i.naturalWidth > 0)
  }), 20000)
  await sleep(300)
}
const notesOf = async (vid) => (await apiGet(`api/notes/${vid}`)).notes

const report = {}
const errors = []
const fixtureFile = path.join(PROJECT, 'review', 'script-part-2.json')
const fixtureIds = []
const addFixedNote = (text, reply) => {
  const d = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'))
  const max = Math.max(0, ...(d.notes || []).map((n) => n.id || 0), d.last_id || 0)
  const id = max + 1
  const now = new Date().toISOString().replace(/\.\d+Z$/, '+0000')
  d.notes.push({
    id, version: 1, t: 0, t2: null, frame: 0, frame2: null, text, author: 'Agent', created: now,
    pin: null, drawing: [], status: 'fixed', fixed_in: 1, replies: [{ author: 'Anya', text: reply, at: now, kind: 'agent' }],
    image: null, line_id: 'p2-005', line: 'test line',
  })
  d.last_id = id
  fs.writeFileSync(fixtureFile, JSON.stringify(d, null, 1) + '\n')
  fixtureIds.push(id)
  return id
}
const removeFixtures = () => {
  try {
    const d = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'))
    const ids = new Set(fixtureIds)
    d.notes = (d.notes || []).filter((n) => !ids.has(n.id))
    fs.writeFileSync(fixtureFile, JSON.stringify(d, null, 1) + '\n')
  } catch { /* ignore */ }
}

try {
  // ---------- 1. change own note (words and drawing), delete it
  {
    const { ctx, p } = await makeCtx({ ip: '10.7.0.21' })
    try {
      await p.goto(NEW + '#/scene-s2'); await readyScene(p)
      await p.locator('.toolcol button[title^="Pencil"]').click()
      const st = await p.locator('.bstage').boundingBox()
      await p.mouse.move(st.x + st.width * 0.2, st.y + st.height * 0.3)
      await p.mouse.down()
      for (let i = 1; i <= 6; i++) await p.mouse.move(st.x + st.width * (0.2 + 0.03 * i), st.y + st.height * (0.3 + 0.02 * i))
      await p.mouse.up(); await sleep(150)
      const text1 = `edit own note ${tag}`
      await p.locator('.side .compose textarea').fill(text1)
      await p.locator('.side .compose textarea').press('Control+Enter')
      const n = await until(async () => (await notesOf('scene-s2')).find((x) => x.text === text1), 15000)
      assert.ok((n.drawing || []).length >= 1, 'note starts with a drawing')
      const card = p.locator('.side .note', { hasText: text1 }).first()
      await until(() => card.count(), 10000)
      await card.locator('.ntext').first().click(); await sleep(250)
      await card.locator('.note-acts button', { hasText: 'Edit' }).click(); await sleep(250)
      assert.equal(await p.locator('.side .compose textarea').inputValue(), text1, 'edit brings the words back into the box')
      const text2 = text1 + ' changed'
      await p.locator('.side .compose textarea').fill(text2)
      await p.mouse.move(st.x + st.width * 0.5, st.y + st.height * 0.5)
      await p.mouse.down()
      for (let i = 1; i <= 5; i++) await p.mouse.move(st.x + st.width * (0.5 + 0.03 * i), st.y + st.height * (0.5 + 0.025 * i))
      await p.mouse.up(); await sleep(200)
      await p.locator('.side .compose .sendbtn').click()
      const edited = await until(async () => (await notesOf('scene-s2')).find((x) => x.text === text2), 15000)
      assert.equal(edited.id, n.id, 'same note changed, not a new one')
      assert.ok((edited.drawing || []).length >= 2, `drawing added while editing (${(edited.drawing || []).length})`)
      assert.equal((await notesOf('scene-s2')).filter((x) => x.text === text1).length, 0, 'old words replaced')
      report.edit = { id: edited.id, shapes: edited.drawing.length }
      await p.screenshot({ path: OUT + 'slice7-edit-note.png' })
      // delete own note
      const card2 = p.locator('.side .note', { hasText: text2 }).first()
      await card2.locator('.nx').click()
      await until(async () => !(await notesOf('scene-s2')).some((x) => x.id === n.id), 12000)
      report.delete = { gone: n.id }
    } finally { await close(ctx) }
  }

  // ---------- 2. fixes loop: good | still there (with words -> To do); new answer quiet; fixes ‹ ›
  {
    const textA = `fix check ${tag} good`
    const textB = `fix check ${tag} still`
    addFixedNote(textA, `first fix ${tag}`)
    addFixedNote(textB, `second fix ${tag}`)
    const { ctx, p } = await makeCtx({ ip: '10.7.0.22' })
    try {
      await p.goto(NEW + '#/scene-s2'); await readyScene(p)
      const fixedTab = p.locator('.notes-head .bgbtn', { hasText: 'Fixed' })
      await fixedTab.click(); await sleep(500)
      const cardA = p.locator('.side .note', { hasText: textA }).first()
      await until(() => cardA.count(), 10000)
      assert.ok(await cardA.locator('.new-answer').count() > 0, 'new answer is marked quietly on an unopened fix')
      await cardA.locator('.ntext').first().click(); await sleep(500)
      assert.equal(await cardA.locator('.new-answer').count(), 0, 'new answer mark goes when opened')
      await cardA.locator('.fix-review button', { hasText: /^Approve fix$/i }).click()
      const goodN = await until(async () => (await notesOf('scene-s2')).find((x) => x.text === textA && x.status === 'approved'), 15000)
      assert.ok(goodN, 'Approve fix approves the fixed note')
      const cardB = p.locator('.side .note', { hasText: textB }).first()
      await until(() => cardB.count(), 10000)
      if (!(await cardB.evaluate((e) => e.classList.contains('picked')))) { await cardB.locator('.ntext').first().click(); await sleep(300) }
      await cardB.locator('.fix-review button', { hasText: /^Reopen note$/i }).click()
      const words = `still wrong ${tag}`
      await cardB.locator('.reopen-form input').fill(words)
      await cardB.locator('.reopen-form button', { hasText: /^Confirm reopen$/i }).click()
      const back = await until(async () => {
        const x = (await notesOf('scene-s2')).find((n) => n.text === textB && n.status === 'still_there')
        return x && (x.replies || []).some((r) => r.text === words) ? x : null
      }, 15000)
      assert.ok(back, 'Reopen note with words saves status and reply words')
      await until(() => p.evaluate(() => document.querySelector('.notes-head .bgbtn.on')?.textContent?.startsWith('To do')), 8000)
      await until(() => p.locator('.side .note', { hasText: textB }).count(), 8000)
      assert.ok((await p.locator('.notes-head .bgbtn.on').innerText()).startsWith('To do'), 'still there goes back to To do')
      // fixes navigation in the scene header, like changed lines
      const fixGroup = p.locator('.fix-group')
      await until(() => fixGroup.count(), 8000)
      await fixGroup.locator('.bgbtn').nth(2).click(); await sleep(500)
      const fix1 = await p.evaluate(() => ({
        text: document.querySelector('.fix-group .bgbtn.wide')?.textContent || '',
        picked: document.querySelector('.side .note.picked')?.innerText.slice(0, 80) || '',
        notes: [...document.querySelectorAll('.fix-group .bgbtn')].map((e) => e.getAttribute('aria-label')),
      }))
      assert.ok(/\d+\/\d+/.test(fix1.text), `fixes show n/m: ${fix1.text}`)
      assert.ok(fix1.picked.length > 0, 'next fix selects a fixed note')
      await fixGroup.locator('.bgbtn').nth(2).click(); await sleep(400)
      const picked2 = await p.evaluate(() => document.querySelector('.side .note.picked')?.innerText.slice(0, 80) || '')
      assert.notEqual(picked2, fix1.picked, '‹ › walks through fixes one after another')
      report.fixes = { fix1, picked2, good: goodN.status, back: back.status }
      await p.screenshot({ path: OUT + 'slice7-fixes.png' })
    } finally { await close(ctx) }
  }

  // ---------- 3. discard with bring back (item and note)
  {
    const { ctx, p } = await makeCtx({ ip: '10.7.0.23' })
    try {
      await p.goto(NEW + '#/one-light-ten'); await readyItem(p)
      const why = `not this one ${tag}`
      await p.locator('.item-gone-bar button', { hasText: /^Discard$/ }).click()
      await p.locator('.item-gone-bar input').fill(why)
      await p.locator('.item-gone-bar button.primary', { hasText: /^Discard$/ }).click()
      await until(async () => (await apiGet('api/list')).discarded.some((r) => r.id === 'one-light-ten'), 12000)
      await until(() => p.locator('.item-gone-bar.discarded').count(), 10000)
      assert.ok((await p.locator('.item-gone-bar.discarded').innerText()).includes(why), 'discard shows its reason')
      assert.ok(await p.locator('.item-gone-bar.discarded button', { hasText: /Bring back/i }).count(), 'item shows Bring back')
      await p.goto(NEW + '#/'); await until(async () => (await p.locator('.home-discarded .discardedrow').count()) > 0, 15000)
      const row = p.locator('.home-discarded .discardedrow[data-id="one-light-ten"]')
      assert.ok(await row.count(), 'front page lists the discarded item')
      assert.ok((await row.innerText()).includes(why), 'front shows the reason')
      await p.screenshot({ path: OUT + 'slice7-front-discarded.png' })
      await row.locator('button', { hasText: /Bring back/i }).click()
      await until(async () => !(await apiGet('api/list')).discarded.some((r) => r.id === 'one-light-ten'), 12000)
      await until(async () => (await notesOf('one-light-ten')).every((n) => n.status !== 'discarded'), 10000)
      report.discardItem = { why, broughtBack: true }
      // discard a note and bring it back
      await p.goto(NEW + '#/scene-s2'); await readyScene(p)
      const text = `discard note ${tag}`
      await p.locator('.side .compose textarea').fill(text)
      await p.locator('.side .compose textarea').press('Control+Enter')
      const n = await until(async () => (await notesOf('scene-s2')).find((x) => x.text === text), 15000)
      const card = p.locator('.side .note', { hasText: text }).first()
      await until(() => card.count(), 10000)
      await card.locator('.ntext').first().click(); await sleep(250)
      await card.locator('.note-acts button', { hasText: /^Discard$/ }).click()
      await card.locator('.discard-form input').fill(`drop ${tag}`)
      await card.locator('.discard-form .btn.primary').click()
      await until(async () => (await notesOf('scene-s2')).some((x) => x.id === n.id && x.status === 'discarded'), 15000)
      await p.locator('.notes-head .bgbtn', { hasText: /^All/ }).click(); await sleep(500)
      const cardD = p.locator('.side .note', { hasText: text }).first()
      await until(() => cardD.locator('.gone-line').count(), 10000)
      assert.ok((await cardD.locator('.gone-line').innerText()).includes(`drop ${tag}`), 'discarded note shows its reason')
      await cardD.locator('.gone-line button', { hasText: /Bring back/i }).click()
      await until(async () => {
        const x = (await notesOf('scene-s2')).find((m) => m.id === n.id)
        return x && x.status === 'open'
      }, 15000)
      report.discardNote = { id: n.id, back: 'open' }
      // clean up our note (owner browser own delete)
      await apiPost(`api/notes/scene-s2/${n.id}`, { action: 'delete', author: AUTHOR, browser: BROWSER })
    } finally { await close(ctx) }
  }

  // ---------- 4. replies with everything: pictures, films, sound, links, earlier replies folded
  {
    const { ctx, p } = await makeCtx({ ip: '10.7.0.24' })
    try {
      // picture attachment + choices + folded earlier replies
      await p.goto(NEW + '#/boatman'); await readyItem(p)
      await p.locator('.notes-head .bgbtn', { hasText: /^All/ }).click(); await sleep(500)
      const bcard = p.locator('.side .note', { hasText: 'I like C best' }).first()
      await until(() => bcard.count(), 10000)
      assert.ok(await bcard.locator('.att.picture img').count() > 0, 'picture attachment is shown in the reply')
      const bsrc = await bcard.locator('.att.picture img').first().getAttribute('src')
      assert.ok(/\/attach\/boatman\//.test(bsrc || ''), `picture attachment URL: ${bsrc}`)
      assert.ok(await bcard.locator('.choice').count() >= 2, 'reply choices are shown')
      const beforeReplies = await bcard.locator('.reply').count()
      const earlierBtn = bcard.locator('.earlier').first()
      assert.ok(await earlierBtn.count(), 'earlier replies are folded')
      assert.ok(/earlier/i.test(await earlierBtn.innerText()), `fold label: ${await earlierBtn.innerText()}`)
      await earlierBtn.click(); await sleep(250)
      const afterReplies = await bcard.locator('.reply').count()
      assert.ok(afterReplies > beforeReplies, `unfolding shows earlier replies (${beforeReplies} -> ${afterReplies})`)
      await bcard.locator('.att.picture img').first().click(); await sleep(250)
      assert.ok(await p.locator('.lightbox img').count(), 'picture attachment opens large')
      await p.keyboard.press('Escape'); await sleep(200)
      assert.equal(await p.locator('.lightbox').count(), 0, 'Escape closes the large picture')

      // film attachment (ending note 2)
      await p.goto(NEW + '#/ending'); await readyItem(p)
      await p.locator('.notes-head .bgbtn', { hasText: /^All/ }).click(); await sleep(500)
      const ecard = p.locator('.side .note', { hasText: 'screen transition down' }).first()
      await until(() => ecard.count(), 10000)
      assert.ok(await ecard.locator('.att.film video').count() > 0, 'small clip attachment is shown in the reply')
      await ecard.locator('.att.film video').first().click(); await sleep(250)
      assert.ok(await p.locator('.lightbox video').count(), 'film attachment opens large')
      await p.keyboard.press('Escape'); await sleep(200)

      // sound attachments (uncle-memory)
      await p.goto(NEW + '#/uncle-memory'); await readyItem(p)
      await p.locator('.notes-head .bgbtn', { hasText: /^All/ }).click(); await sleep(500)
      const ucard = p.locator('.side .note', { hasText: /do we have enough screen time|flashback|New order/i }).first()
      await until(async () => (await p.locator('.att.sound').count()) > 0, 10000)
      const sound = p.locator('.att.sound').first()
      assert.ok(await sound.count(), 'sound attachments are shown in the reply')
      assert.ok(/New order|Old order|A|B/.test(await sound.innerText()), `sound label: ${await sound.innerText()}`)
      const ap0 = await p.evaluate(() => window.__audioPlayed || 0)
      await sound.locator('.att-play').click(); await sleep(250)
      assert.ok((await p.evaluate(() => window.__audioPlayed || 0)) > ap0, 'sound attachment plays')
      report.replies = { beforeReplies, afterReplies, sound: await sound.innerText() }

      // link to another item and the way back (yard-morning note 2 -> hush)
      await p.goto(NEW + '#/yard-morning'); await readyItem(p)
      await p.locator('.notes-head .bgbtn', { hasText: /^All/ }).click(); await sleep(500)
      const ycard = p.locator('.side .note', { hasText: 'duck should be somewhere' }).first()
      await until(() => ycard.count(), 10000)
      for (let i = 0; i < 3 && (await ycard.locator('.see-item').count()) === 0; i++) {
        const eb = ycard.locator('.earlier').first()
        if (await eb.count()) { await eb.click(); await sleep(200) }
      }
      const see = ycard.locator('.see-item').first()
      assert.ok(await see.count(), 'link to another item is shown in the reply')
      const yhash = await p.evaluate(() => location.hash)
      await see.click()
      await until(() => p.evaluate(() => location.hash.includes('#/hush')), 12000)
      await until(() => p.locator('#backTo').count(), 10000)
      assert.ok(/back to the line/i.test(await p.locator('#backTo').innerText()), 'way back is offered after a link')
      await p.locator('#backTo').click()
      await until(() => p.evaluate((h) => location.hash === h, yhash), 10000)
      report.see = { to: 'hush', back: true }
      await p.screenshot({ path: OUT + 'slice7-replies.png' })
    } finally { await close(ctx) }
  }

  // ---------- 5. earlier wordings of a line: see and take one back; voice takes
  {
    const { ctx, p } = await makeCtx({ ip: '10.7.0.25' })
    try {
      await p.goto(NEW + '#/scene-s2'); await readyScene(p)
      const scriptBefore = await apiGet('api/script/scene-s2/1')
      const earlierWords = (scriptBefore.wording?.['p2-004']?.earlier || [])[0]
      assert.ok(earlierWords, 'fixture has an earlier wording on p2-004')
      await p.locator('.bsline[data-id="p2-004"]').click(); await sleep(450)
      await p.locator('.le-history summary').click()
      await until(async () => (await p.locator('.lineedit .le-versions .le-ver').count()) > 0, 8000)
      const vers = await p.locator('.le-ver').evaluateAll((els) => els.map((e) => ({ key: e.dataset.version, text: e.innerText })))
      assert.ok(vers.some((v) => v.key === 'script'), 'wordings list shows the script wording')
      assert.ok(vers.some((v) => v.key.includes('own')), 'wordings list shows earlier own wordings')
      assert.ok(vers.some((v) => v.text.includes(earlierWords)), 'earlier wording is visible')
      const earlierRow = p.locator('.le-ver', { hasText: earlierWords }).first()
      await earlierRow.locator('button', { hasText: /use/i }).click()
      await until(async () => (await apiGet('api/script/scene-s2/1')).wording?.['p2-004']?.own === earlierWords, 12000)
      assert.equal(await p.locator('.lineedit .le-input').inputValue(), earlierWords, 'taking an earlier wording puts it on the line')
      // voice take + hear request
      let voicePosts = 0
      p.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/api/voice/scene-s2')) voicePosts++ })
      await p.route('**/api/voice/scene-s2', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"no voice"}' }))
      await p.locator('.lineedit .le-back').click()
      await p.locator('.bsline[data-id="p2-041"]').click(); await sleep(400)
      await p.locator('.le-history summary').click()
      const takeBefore = (await apiGet('api/script/scene-s2/1')).wording?.['p2-041']?.take ?? 0
      assert.ok((await p.locator('.le-take').innerText()).includes(`voice take ${takeBefore}`), 'current voice take is shown')
      await p.locator('.le-ver-hear').first().click(); await sleep(400)
      assert.ok(voicePosts >= 1, 'hear asks for the line voice')
      await p.locator('.le-versions-head button', { hasText: /another take/i }).click()
      await until(async () => ((await apiGet('api/script/scene-s2/1')).wording?.['p2-041']?.take ?? 0) === takeBefore + 1, 12000)
      await until(async () => (await p.locator('.le-take').innerText()).includes(`voice take ${takeBefore + 1}`), 6000)
      report.wordings = { earlier: earlierWords, take: takeBefore + 1, voicePosts }
      await p.screenshot({ path: OUT + 'slice7-wordings.png' })
    } finally { await close(ctx) }
  }

  // ---------- 6. clips: version keeps the moment; B/button compare flip; repeat a range
  {
    const { ctx, p } = await makeCtx({ ip: '10.7.0.26' })
    try {
      await p.goto(NEW + '#/ending'); await readyItem(p)
      await p.evaluate(() => { const v = document.querySelector('.item-video'); v.pause(); v.currentTime = 1.5 })
      await sleep(450)
      const before = await p.evaluate(() => document.querySelector('.item-video').currentTime)
      const verBtns = p.locator('.ver-group .bgbtn')
      const curOn = await p.locator('.ver-group .bgbtn.on').innerText()
      const other = verBtns.filter({ hasNotText: curOn }).first()
      const otherLabel = await other.innerText()
      await other.click()
      await readyItem(p); await sleep(400)
      const afterSwitch = await p.evaluate(() => ({ t: document.querySelector('.item-video').currentTime, hash: location.hash }))
      assert.ok(Math.abs(afterSwitch.t - before) < 0.45, `version switch keeps the moment (${before} -> ${afterSwitch.t}, ${afterSwitch.hash})`)
      report.versionMoment = { before, after: afterSwitch.t, label: otherLabel, hash: afterSwitch.hash }

      // compare solo: hold B and the button
      await p.goto(NEW + '#/ending'); await readyItem(p)
      await p.locator('.cmp-group .bgbtn', { hasText: /^Wipe$/ }).click(); await sleep(500)
      assert.ok(await p.locator('.cmp-wrap').count(), 'compare wipe is shown')
      await p.evaluate(() => document.activeElement?.blur())
      await p.keyboard.down('b'); await sleep(250)
      const held = await p.evaluate(() => ({
        solo: !!document.querySelector('.cmp-wrap.solo'),
        mainVis: getComputedStyle(document.querySelector('.cmp-layer.main')).visibility,
        tags: [...document.querySelectorAll('.cmp-tag')].map((e) => e.textContent),
      }))
      assert.ok(held.solo && held.mainVis === 'hidden', `holding B shows only the other version: ${JSON.stringify(held)}`)
      assert.ok(held.tags.some((t) => /before/i.test(t || '')) && !held.tags.some((t) => /now/i.test(t || '')), `solo label says before: ${held.tags}`)
      await p.keyboard.up('b'); await sleep(250)
      assert.equal(await p.locator('.cmp-wrap.solo').count(), 0, 'letting B go brings both versions back')
      const ab = p.locator('.cmp-ab')
      await ab.click(); await sleep(250)
      assert.ok(await p.locator('.cmp-wrap.solo').count() === 1, 'compare button flips to before')
      await ab.click(); await sleep(250)
      assert.ok(await p.locator('.cmp-wrap.solo').count() === 0, 'compare button flips back to now')
      const tags = await p.locator('.cmp-tag').allInnerTexts()
      assert.ok(tags.some((t) => /before/i.test(t)) && tags.some((t) => /now/i.test(t)), `both labels before/now: ${tags}`)
      report.compare = { held, tags }
      await p.screenshot({ path: OUT + 'slice7-compare.png' })

      // repeat a range on a clip
      await p.goto(NEW + '#/walking'); await readyItem(p)
      await p.evaluate(() => { const v = document.querySelector('.item-video'); v.pause(); v.currentTime = 1.0 })
      await sleep(400)
      await p.evaluate(() => document.activeElement?.blur())
      await p.keyboard.press('i'); await sleep(250)
      await p.evaluate(() => { const v = document.querySelector('.item-video'); v.currentTime = 2.0 })
      await sleep(400)
      await p.keyboard.press('o'); await sleep(300)
      const loopBtn = p.locator('.range-row .bgbtn', { hasText: /Repeat range/i })
      assert.ok(await loopBtn.count(), 'repeat range button exists')
      await loopBtn.click(); await sleep(200)
      await p.locator('.itembar .play').click()
      const samples = []
      for (let i = 0; i < 25; i++) { await sleep(100); samples.push(await p.evaluate(() => document.querySelector('.item-video')?.currentTime || 0)) }
      const minT = Math.min(...samples), maxT = Math.max(...samples)
      assert.ok(maxT < 3.2, `playback stayed inside the repeated range (max ${maxT.toFixed(2)})`)
      assert.ok(minT < 1.4, `playback looped back to the start of the range (min ${minT.toFixed(2)})`)
      report.loop = { minT, maxT }
    } finally { await close(ctx) }
  }

  // ---------- 7. play all: next scene's first lines loaded ahead, no gap
  {
    const { ctx, p } = await makeCtx({ ip: '10.7.0.27' })
    try {
      await p.goto(NEW + '#/'); await until(async () => (await p.locator('.scene-card').count()) === 23, 15000)
      await p.locator('.home-playall').click()
      await until(() => p.evaluate(() => window.__rtEngine?.data?.scene?.id === 'S1' && window.__rtEngine.playing), 20000)
      await sleep(300)
      const s2script = () => p.requests.find((r) => /\/api\/script\/scene-s2\/1/.test(r.url))
      const s2voice = () => p.requests.find((r) => r.method === 'POST' && /\/api\/voice\/scene-s2/.test(r.url))
      await p.evaluate(() => {
        const e = window.__rtEngine
        e.seek(Math.max(0, e.total - 2))
      })
      await until(() => !!s2script(), 8000, 100)
      assert.ok(await p.evaluate(() => location.hash.includes('scene-s1')), 'next scene script is fetched while the first scene still plays')
      await until(() => !!s2voice(), 8000, 100)
      assert.ok(await p.evaluate(() => location.hash.includes('scene-s1')), 'next scene first voice is fetched ahead')
      const t0 = Date.now()
      await p.evaluate(() => { const e = window.__rtEngine; e.seek(Math.max(0, e.total - 0.08)) })
      await until(() => p.evaluate(() => location.hash.includes('scene-s2') && window.__rtEngine?.data?.scene?.id === 'S2' && window.__rtEngine.playing), 12000, 60)
      const elapsed = Date.now() - t0
      assert.ok(elapsed < 2500, `next scene started promptly (${elapsed} ms)`)
      report.playall = { prefetchedScript: !!s2script(), prefetchedVoice: !!s2voice(), elapsed }
    } finally { await close(ctx) }
  }

  // ---------- 8. phone pinch zoom on a picture (390x844 touch)
  {
    const { ctx, p } = await makeCtx({ mobile: true, ip: '10.7.0.28' })
    try {
      await p.goto(NEW + '#/one-light-ten'); await readyItem(p)
      const before = await p.locator('.zoombar span').innerText()
      await p.evaluate(() => {
        const stage = document.querySelector('.item-stage')
        const r = stage.getBoundingClientRect()
        const ev = (type, id, x, y) => stage.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 11,
          clientX: r.left + x, clientY: r.top + y, button: 0, buttons: 1,
        }))
        ev('pointerdown', 11, 120, 180)
        ev('pointerdown', 12, 220, 180)
        ev('pointermove', 11, 70, 180)
        ev('pointermove', 12, 270, 180)
        ev('pointerup', 11, 70, 180)
        ev('pointerup', 12, 270, 180)
      })
      await sleep(300)
      const after = await p.locator('.zoombar span').innerText()
      const tf = await p.locator('.item-img').evaluate((e) => e.style.transform)
      const z2 = parseInt(after, 10), z1 = parseInt(before, 10)
      assert.ok(z2 >= z1 * 1.5, `pinch zoom grows the picture (${before} -> ${after}, ${tf})`)
      report.pinch = { before, after, tf }
      await p.screenshot({ path: OUT + 'slice7-pinch.png' })
    } finally { await close(ctx) }
  }

  assert.deepEqual(errors, [], 'no page errors')
  console.log(JSON.stringify({ report, errors }, null, 1))
  console.log('OK: slice 7 checks passed')
} catch (e) {
  console.log(JSON.stringify({ report, errors }, null, 1))
  console.error('FAILED', e.stack || e)
  process.exitCode = 1
} finally {
  removeFixtures()
  await browser.close()
}
