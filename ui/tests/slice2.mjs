// Slice 2 on the COPY server (127.0.0.1:18793 -> tanstack-test-home + tanstack-test-project).
// Two pages, old and new, on the same copy; never the live server.
import assert from 'node:assert/strict'
import { config } from './env.mjs'

const pw = await import(process.env.PLAYWRIGHT)
const BASE = process.env.BASE || `http://127.0.0.1:18793/p/${config.token}/`
const NEW = BASE + 'new/'
const OUT = (process.env.OUT || config.out).replace(/\/?$/, '/')
const tag = process.env.TAG || `t${Date.now()}`
const AN = `TNew${tag}`
const BN = `NewBrowser${tag}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const api = async (path, opts = {}) => {
  const r = await fetch(BASE + path, { headers: { 'X-Retake-Name': opts.name || AN, 'X-Retake-Browser': opts.browser || BN, ...(opts.headers || {}) } })
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
  return r.json()
}
const notesOf = async (vid, name, browser) => (await api(`api/notes/${vid}?script_lang=vi`, { name, browser })).notes
const scriptOf = async (vid, name, browser) => api(`api/script/${vid}/1`, { name, browser })
const until = async (fn, ms = 20000, step = 150) => { const t0 = Date.now(); let last; while (Date.now() - t0 < ms) { try { last = await fn(); if (last) return last } catch (e) { last = e } await sleep(step) } throw new Error('timed out: ' + (last?.stack || last || '')) }

const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] })

async function makePage(kind, author, browserId, ip, w = 1440, h = 900) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, extraHTTPHeaders: { 'X-Forwarded-For': ip } })
  const p = await ctx.newPage()
  p.errors = []
  p.posts = []
  p.on('pageerror', (e) => { if (/Access is denied for this document/.test(e.message)) return; p.errors.push(e.stack || e.message) })
  p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) p.errors.push('console: ' + m.text()) })
  p.on('request', (r) => { if (r.method() !== 'GET') p.posts.push(r.url().replace(/^http:\/\/[^/]+/, '')) })
  await p.addInitScript(([a, bid]) => { try { localStorage.setItem('retake-author', a); localStorage.setItem('retake-browser', bid) } catch {} }, [author, browserId])
  p.kind = kind
  p.author = author
  p.browserId = browserId
  p.base = kind === 'new' ? NEW : BASE
  return p
}

async function ready(p) {
  await until(() => p.evaluate(() => !!window.__rtEngine && !!document.querySelector('.bstage .bpic:not([hidden])')?.naturalWidth), 20000, 100)
  await sleep(400)
}
async function gotoNew(p, hash) {
  await p.goto('about:blank')
  await p.goto(NEW + hash)
  const sid = (hash.match(/scene-([a-z0-9]+)/) || [])[1]?.toUpperCase()
  if (sid) await until(() => p.evaluate((id) => window.__rtEngine?.data?.scene?.id === id, sid), 15000, 120)
  await ready(p)
}
async function gotoOld(p, hash) {
  await p.goto(BASE + hash)
  await until(() => p.evaluate(() => {
    const sv = document.getElementById('scriptView')
    return !!sv && !sv.hidden && [...document.querySelectorAll('.bsrow')].length > 0
  }), 20000, 200)
  await sleep(600)
}
const outboxCount = (p) => p.evaluate(() => {
  try { return Object.keys(JSON.parse(localStorage.getItem('retake-outbox-v1') || '{}')).length } catch { return -1 }
})

const report = {}
try {
  const newP = await makePage('new', AN, BN, '10.0.0.2')
  const oldP = await makePage('old', AN, 'OldBrowser1234567890', '10.0.0.3')

  // ---------- new -> old: note with drawing
  await gotoNew(newP, '#/scene-s2')
  await newP.locator('.toolcol button[title^="Pencil"]').click()
  const st = await newP.locator('.bstage').boundingBox()
  await newP.mouse.move(st.x + st.width * 0.25, st.y + st.height * 0.35)
  await newP.mouse.down()
  for (let i = 1; i <= 8; i++) await newP.mouse.move(st.x + st.width * (0.25 + 0.04 * i), st.y + st.height * (0.35 + 0.03 * i))
  await newP.mouse.up()
  await newP.waitForTimeout(200)
  assert.equal(await newP.locator('.field-draws .drawthumb').count(), 1, 'drawing thumbnail in the note box')
  const drawText = `new drawing note ${tag}`
  await newP.locator('.side .compose textarea').fill(drawText)
  await newP.locator('.side .compose textarea').press('Control+Enter')
  const drew = await until(async () => (await notesOf('scene-s2', AN, BN)).find((n) => n.text === drawText), 15000)
  assert.ok(drew.drawing?.length >= 1, 'note has drawing shapes')
  assert.ok(drew.image && drew.image.includes(`note_${drew.id}.jpg`), 'note has the drawn picture')
  assert.ok(drew.shot && drew.pic, 'note is on this picture')
  await until(async () => (await outboxCount(newP)) === 0, 10000)
  report.note_drawing = { id: drew.id, drawing: drew.drawing.length, image: drew.image, shot: drew.shot, pic: drew.pic }

  // old page shows it (All tab) with its picture
  await gotoOld(oldP, '#/scene-s2')
  await oldP.locator('#filt button', { hasText: 'All' }).click()
  await until(async () => (await oldP.locator('.side').innerText()).includes(drawText), 8000)
  const oldImg = await oldP.evaluate((t) => {
    const cards = [...document.querySelectorAll('.side .note')].filter((e) => e.innerText.includes(t))
    return cards.map((c) => [...c.querySelectorAll('img')].map((i) => i.getAttribute('src')))
  }, drawText)
  report.old_sees_note = { text: true, images: oldImg }
  await oldP.screenshot({ path: OUT + 'slice2-old-sees-new-note.png' })

  // ---------- new -> old: changed line (wording)
  const lineId = 'p2-003'
  const scriptBefore = await scriptOf('scene-s2', AN, BN)
  const origLine = scriptBefore.script.lines.find((l) => l.id === lineId).text
  const baselineOwn = scriptBefore.wording?.[lineId]?.own || ''
  const newWords = origLine + ` ${tag}`
  await newP.locator(`.bsline[data-id="${lineId}"]`).click()
  await newP.waitForTimeout(250)
  assert.equal(await newP.locator('.lineedit textarea').inputValue(), baselineOwn || origLine, 'line editor has the current words')
  await newP.locator('.lineedit textarea').fill(newWords)
  await newP.locator('.lineedit textarea').press('Enter')
  await until(async () => (await scriptOf('scene-s2', AN, BN)).wording?.[lineId]?.own === newWords, 12000)
  const afterEnter = await newP.evaluate(() => ({ playing: window.__rtEngine.playing, time: window.__rtEngine.time }))
  assert.equal(afterEnter.playing, true, 'after saving a line it plays from its start')
  await newP.screenshot({ path: OUT + 'slice2-line-edited.png' })
  // old page (same person name) shows the changed words in the line
  await oldP.goto('about:blank'); await gotoOld(oldP, '#/scene-s2')
  await sleep(800)
  const oldLineText = await oldP.locator(`.bsline[data-id="${lineId}"]`).innerText()
  assert.ok(oldLineText.includes(tag), 'old page shows the changed words')
  report.changed_line = { lineId, oldSees: oldLineText.includes(tag) }
  // undo in new page restores
  await newP.keyboard.press('Escape')
  await newP.waitForTimeout(150)
  await newP.locator(`.bsline[data-id="${lineId}"]`).click(); await newP.waitForTimeout(200)
  await newP.locator('.lineedit button', { hasText: 'Undo' }).click()
  await until(async () => { const w = (await scriptOf('scene-s2', AN, BN)).wording?.[lineId]?.own || ''; return w === baselineOwn }, 12000)
  await newP.locator('.lineedit .le-back').click(); await newP.waitForTimeout(150)
  report.changed_line.undoWorks = true

  // ---------- lock new -> old, then old -> new
  // make sure it starts from not yet, then lock it in the new page
  const lockItBtn = newP.locator('.lock-group button').nth(0)
  if ((await lockItBtn.getAttribute('aria-pressed')) === 'true') {
    await newP.locator('.lock-group button').nth(1).click()
    await until(async () => (await api('api/map')).parts.flatMap((x) => x.scenes).find((s) => s.id === 'S2').lock === 'not yet', 10000)
  }
  await newP.locator('.lock-group button').nth(0).click()
  await until(async () => (await api('api/map')).parts.flatMap((x) => x.scenes).find((s) => s.id === 'S2').lock === 'locked', 10000)
  await oldP.goto('about:blank'); await gotoOld(oldP, '#/scene-s2')
  const oldLockTxt = await oldP.locator('.slock').first().innerText()
  assert.ok(/locked/.test(oldLockTxt), 'old page shows the scene locked')
  // old page sets not yet; new page hears it
  await oldP.locator('.slock').first().locator('button', { hasText: 'not yet' }).click()
  await until(async () => (await api('api/map')).parts.flatMap((x) => x.scenes).find((s) => s.id === 'S2').lock === 'not yet', 10000)
  await until(() => newP.evaluate(() => document.querySelectorAll('.lock-group button')[1]?.getAttribute('aria-pressed') === 'true'), 12000)
  report.lock = { newToOld: true, oldToNew: true }

  // ---------- answer: new -> old and old -> new on S17's question
  await gotoNew(newP, '#/scene-s17')
  await newP.waitForTimeout(600)
  const note17 = (await notesOf('scene-s17', AN, BN)).find((n) => n.replies?.some((r) => r.choices?.length))
  const targetChoice = note17.replies.find((r) => r.choices?.length).choices.find((c) => c !== 'all black') // watch by green lights
  const otherChoice = 'all black'
  const preChosen = note17.replies.find((r) => r.choices?.length).chosen
  // choose the one not already chosen
  const wantNew = preChosen === otherChoice ? targetChoice : otherChoice
  if (preChosen) {
    const answerCard = newP.locator('.side .note', { has: newP.locator('.answer-change') }).first()
    await until(() => answerCard.count(), 10000)
    await answerCard.locator('.answer-change').click()
  }
  await newP.locator('.side .note .choice', { hasText: wantNew }).click()
  await until(async () => {
    const n = (await notesOf('scene-s17', AN, BN)).find((x) => x.id === note17.id)
    return n.replies.find((r) => r.choices?.length).chosen === wantNew
  }, 10000)
  await oldP.goto('about:blank'); await gotoOld(oldP, '#/scene-s17')
  await sleep(1200)
  if (await oldP.locator('.onit').count()) await oldP.locator('.onit').first().click()
  await sleep(400)
  if (await oldP.locator('.side .note').count()) await oldP.locator('.side .note').first().click()
  await sleep(500)
  const oldChosen = await oldP.evaluate(() => [...document.querySelectorAll('.pick.on')].map((e) => e.textContent.trim()))
  assert.ok(oldChosen.some((t) => t.includes(wantNew)), 'old page shows the chosen answer: ' + JSON.stringify(oldChosen))
  // old page answers the other one; new page shows it
  const oldPick = preChosen === otherChoice ? otherChoice : targetChoice
  const oldBtn = oldP.locator('.pick', { hasText: oldPick }).first()
  if (await oldBtn.count()) {
    await oldBtn.click()
    await until(async () => {
      const n = (await notesOf('scene-s17', AN, BN)).find((x) => x.id === note17.id)
      const c = n.replies.find((r) => r.choices?.length).chosen
      return c && c !== wantNew
    }, 10000)
    await until(() => newP.evaluate((c) => [...document.querySelectorAll('.side .note .answered-choice')].some((e) => e.textContent.includes(c)), oldPick), 10000)
    report.answer = { newToOld: true, oldToNew: true }
  } else {
    report.answer = { newToOld: true, oldToNew: 'old page button not found', oldButtons: await oldP.locator('.side .note button').allInnerTexts() }
  }
  await oldP.screenshot({ path: OUT + 'slice2-old-answer.png' })

  // ---------- old -> new: a note made in the old page shows in the new page
  await oldP.goto('about:blank'); await gotoOld(oldP, '#/scene-s2')
  const s3shots = (await scriptOf('scene-s2', AN, BN)).script.shots
  const existing = await notesOf('scene-s2', 'TOld', 'OldBrowser1234567890')
  const cleanShot = s3shots.find((sh) => !existing.some((n) => n.shot === sh.id && n.status !== 'approved' && n.status !== 'discarded'))
  assert.ok(cleanShot, 'a clean shot for the old page note')
  await oldP.locator(`.bsrow[data-shot="${cleanShot.id}"]`).scrollIntoViewIfNeeded()
  await oldP.locator(`.bsrow[data-shot="${cleanShot.id}"] .bspic`).click()
  await oldP.waitForTimeout(300)
  const oldNoteText = `old page note ${tag}`
  await oldP.locator('#sTxt').fill(oldNoteText)
  await oldP.locator('#sAskBtn').click()
  const madeOld = await until(async () => (await notesOf('scene-s2', 'TOld', 'OldBrowser1234567890')).find((n) => n.text === oldNoteText), 12000)
  // new page (different author) sees it in All after its notes refetch
  await newP.goto('about:blank'); await newP.goto(NEW + '#/scene-s2'); await ready(newP)
  await newP.locator('.side .btngroup.attached button', { hasText: 'All' }).click()
  await until(async () => (await newP.locator('.side').innerText()).includes(oldNoteText), 12000)
  report.old_to_new_note = { id: madeOld.id, seen: true }
  await newP.screenshot({ path: OUT + 'slice2-new-sees-old-note.png' })

  // ---------- failure and drafts: draft survives reload; failed save stays visible and is tried again
  await newP.locator('.side .compose textarea').fill(`draft survives ${tag}`)
  await newP.waitForTimeout(300)
  await newP.reload(); await ready(newP)
  assert.equal(await newP.locator('.side .compose textarea').inputValue(), `draft survives ${tag}`, 'note draft survives a reload')
  // now make the first two POSTs fail with 503, the third goes through
  let failed = 0
  await newP.route('**/api/notes/scene-s2', (route) => {
    if (route.request().method() === 'POST' && failed < 2) { failed++; return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"down for a moment"}' }) }
    return route.continue()
  })
  const retryText = `retry note ${tag}`
  await newP.locator('.side .compose textarea').fill(retryText)
  await newP.locator('.side .compose textarea').press('Control+Enter')
  await newP.waitForTimeout(500)
  assert.ok((await newP.locator('.outbox').count()) === 1, 'failed save stays visible in the outbox banner')
  assert.ok((await newP.locator('.side .notes').innerText()).includes(retryText), 'failed save stays visible as a note')
  await newP.screenshot({ path: OUT + 'slice2-retrying.png' })
  const saved = await until(async () => {
    const n = (await notesOf('scene-s2', AN, BN)).filter((x) => x.text === retryText)
    return n.length === 1 ? n[0] : null
  }, 25000)
  await until(async () => (await outboxCount(newP)) === 0, 10000)
  await newP.unroute('**/api/notes/scene-s2')
  assert.equal(failed, 2, 'the failed attempts were tried again')
  report.retry = { id: saved.id, failedAttempts: failed }

  assert.deepEqual(newP.errors, [], 'no errors in the new page')
  assert.deepEqual(oldP.errors, [], 'no errors in the old page')
  await newP.context().close(); await oldP.context().close()

  // ---------- 50 notes each at the same time, old page and new page on the copy
  if (!process.env.SKIP_CONC) {
    const before = await notesOf('scene-s3', 'ConcCheck', 'ConcBrowser1234567890')
    const script3 = (await scriptOf('scene-s3', 'ConcCheck', 'ConcBrowser1234567890')).script
    const cleanShots = script3.shots.filter((sh) => !before.some((n) => n.shot === sh.id && n.status !== 'approved' && n.status !== 'discarded')).slice(0, 50)
    assert.equal(cleanShots.length, 50, '50 shots without an open note')
    const lines3 = script3.lines.filter((l) => l.kind !== 'cut').slice(0, 50)
    assert.equal(lines3.length, 50, '50 lines')
    const oldC = await makePage('old', 'TOldConcurrency', 'OldConcBrowser1234567890', '10.0.0.4')
    const newC = await makePage('new', 'TNewConcurrency', 'NewConcBrowser1234567890', '10.0.0.5')
    await gotoOld(oldC, '#/scene-s3'); await sleep(1800)
    await gotoNew(newC, '#/scene-s3')
    const oldTexts = cleanShots.map((_, i) => `conc old ${tag} #${i}`)
    const newTexts = lines3.map((_, i) => `conc new ${tag} #${i}`)
    const writeOld = async () => {
      for (let i = 0; i < 50; i++) {
        const picSel = `.bsrow[data-shot="${cleanShots[i].id}"] .bspic`
        for (let k = 0; k < 40; k++) {
          try { await oldC.locator(picSel).scrollIntoViewIfNeeded(); await oldC.locator(picSel).click({ timeout: 1500 }); break } catch { await sleep(100) }
        }
        await oldC.waitForTimeout(120)
        await oldC.locator('#sTxt').fill(oldTexts[i])
        const resp = oldC.waitForResponse((r) => r.url().includes('/api/notes/scene-s3') && r.request().method() === 'POST', { timeout: 15000 })
        await oldC.locator('#sAskBtn').click()
        const r = await resp
        assert.equal(r.status(), 200, `old note ${i} saved`)
        await until(() => oldC.evaluate(() => { const t = document.getElementById('sTxt'); return !t || !t.value }), 6000, 60).catch(() => {})
      }
    }
    const writeNew = async () => {
      for (let i = 0; i < 50; i++) {
        const id = lines3[i].id
        await newC.locator(`.bsline[data-id="${id}"]`).click()
        await newC.waitForTimeout(25)
        await newC.locator('.side .compose textarea').fill(newTexts[i])
        await newC.locator('.side .compose textarea').press('Control+Enter')
        await newC.waitForTimeout(25)
      }
    }
    const t0 = Date.now()
    await Promise.all([writeOld(), writeNew()])
    // wait until all 100 are on the server, then count each once
    const allTexts = [...oldTexts, ...newTexts]
    const got = await until(async () => {
      const list = await notesOf('scene-s3', 'ConcCheck', 'ConcBrowser1234567890')
      const hits = allTexts.map((t) => list.filter((n) => n.text === t).length)
      return hits.every((h) => h >= 1) ? { list, hits } : null
    }, 120000, 500)
    const double = got.hits.filter((h) => h !== 1)
    assert.deepEqual(double, [], 'every note exactly once')
    const newOnServer = got.list.length - before.length
    report.concurrency = { old: 50, new: 50, ms: Date.now() - t0, eachOnce: true, added: newOnServer, outboxes: [await outboxCount(oldC), await outboxCount(newC)], newErrors: newC.errors, oldErrors: oldC.errors }
    assert.deepEqual(newC.errors, [], 'no errors in new concurrent page')
    assert.deepEqual(oldC.errors, [], 'no errors in old concurrent page')
    await oldC.context().close(); await newC.context().close()
  }

  console.log(JSON.stringify({ tag, report }, null, 1))
  console.log('OK: slice 2 checks passed')
} catch (e) {
  console.log(JSON.stringify({ tag, report }, null, 1))
  console.error('FAILED', e.stack || e)
  process.exitCode = 1
} finally {
  await browser.close()
}
