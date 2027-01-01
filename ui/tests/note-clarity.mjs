// Focused regression for note clarity on the isolated preview build (127.0.0.1:8794).
// Uses the usual private scene route and intercepts every API response and every write;
// nothing is sent to the preview or live server. Synthetic S2/36 fixture with the actual
// answered "almost" choice + attachment and a fixed note footer.
//
// Run: PLAYWRIGHT=/path/to/playwright-core/index.mjs CHROME=/path/to/chrome \
//      RETAKE_PREVIEW_URL=http://127.0.0.1:8794/p/<token>/new/ node tests/note-clarity.mjs
import assert from 'node:assert/strict'

const pw = await import(process.env.PLAYWRIGHT)
const BASE = (process.env.RETAKE_PREVIEW_URL || 'http://127.0.0.1:8794/p/lsYJwOe24ClWxonVj7_8Wp3L/new/').replace(/\/?$/, '/')
const CHROME = process.env.CHROME
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 15000, step = 100) => {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v } catch (e) { last = e }
    await sleep(step)
  }
  throw new Error('timed out: ' + (last?.stack || last || ''))
}

function replies36(pending = false) {
  const at = '2026-12-31T08:33:27+0000'
  const rs = [
    { author: 'Anya', text: 'Yes. No photo: on Có điều we cut straight to the jeep.', at, kind: 'agent' },
    {
      author: 'Anya', text: 'The jeep stays in the middle, 22 seconds, from Có điều to Hòa Bình, with the voice.', at, kind: 'agent',
      choices: ['good', 'almost', 'not yet'], chosen: 'almost',
      attach: [{ label: 'The night on the road', file: 'n36-test.mp4', kind: 'film' }],
    },
    { author: 'Minh', text: 'dont cut to front. do MCU from side of the car?', at, kind: 'person' },
    { author: 'Anya', text: 'Yes, closer, from the side. And no cut.', at, kind: 'agent' },
    { author: 'Anya', text: 'One drive. The jeep stays in the middle and the world goes by.', at: '2026-12-31T10:03:22+0000', kind: 'agent' },
  ]
  if (pending) rs[1] = { ...rs[1], __pending: true }
  return rs
}

function notesFixture({ pending = false } = {}) {
  const at = '2026-12-31T08:33:27+0000'
  return [
    {
      id: 36, num: 36, version: 1, t: 60.69, frame: 1820, text: 'cut to the uaz more quickly. keep the uaz centre',
      author: 'Minh', created: at, pin: null, drawing: [], status: 'fixed', fixed_in: 1,
      replies: replies36(pending), image: null, line_id: 'p2-020', line: 'Có điều...', mine: false, item: 'script-part-2',
      ...(pending ? { __pending: true } : {}),
    },
    {
      id: 35, num: 35, version: 1, t: 60.0, text: 'Open question on the board', author: 'Minh', created: at,
      pin: null, drawing: [], status: 'open', fixed_in: null, image: null, line_id: 'p2-020', mine: false,
      replies: [{ author: 'Anya', text: 'Which one?', at, kind: 'agent', choices: ['left', 'right'] }],
    },
    {
      id: 34, num: 34, version: 1, t: 59.0, text: 'Second fixed note', author: 'Minh', created: at,
      pin: null, drawing: [], status: 'fixed', fixed_in: 1, image: null, line_id: 'p2-020', mine: false,
      replies: [{ author: 'Anya', text: 'Second fix.', at, kind: 'agent' }],
    },
    {
      id: 33, num: 33, version: 1, t: 58.0, text: 'Question without a name', author: 'Minh', created: at,
      pin: null, drawing: [], status: 'open', fixed_in: null, image: null, line_id: 'p2-020', mine: false,
      replies: [{ text: 'Choose one', at, kind: 'agent', choices: ['yes', 'no'] }],
    },
  ]
}

const browser = await pw.chromium.launch({ executablePath: CHROME })
const report = {}
try {
  async function makePage({ readOnly = false, fixture = notesFixture(), viewport = { width: 1440, height: 900 } } = {}) {
    const ctx = await browser.newContext({ viewport, colorScheme: 'light' })
    const p = await ctx.newPage()
    p.writes = []
    p.errors = []
    p.on('pageerror', (e) => { if (!/Access is denied for this document/.test(e.message)) p.errors.push(e.stack || e.message) })
    p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) p.errors.push('console: ' + m.text()) })
    await p.addInitScript(() => {
      try { localStorage.setItem('retake-author', 'Reviewer'); localStorage.setItem('retake-browser', 'NoteClarityBrowser1234567890') } catch { /* ignore */ }
    })
    await p.route('**/*', async (route) => {
      const req = route.request()
      const url = new URL(req.url())
      const pathname = url.pathname
      const path = pathname.replace(/^\/p\/[A-Za-z0-9_-]+/, '')
      if (req.method() !== 'GET' && req.method() !== 'HEAD') {
        if (pathname.includes('/api/')) {
          let body = {}
          try { body = req.postDataJSON() || {} } catch { /* ignore */ }
          p.writes.push({ path: pathname, method: req.method(), body })
          if (pathname.includes('/api/choose/')) {
            const n = fixture.find((x) => x.id === body.note)
            if (n && n.replies?.[body.reply]) n.replies[body.reply].chosen = body.choice
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: { note: body.note, reply: body.reply, choice: body.choice } }) })
          }
          if (pathname.includes('/api/notes/')) {
            const id = Number(pathname.split('/').pop())
            const n = fixture.find((x) => x.id === id)
            if (n && body.action === 'status') {
              n.status = body.status
              if (body.comment) n.replies.push({ author: body.author || 'Reviewer', text: body.comment, at: new Date().toISOString(), kind: 'person' })
            }
            if (n && body.action === 'reply') n.replies.push({ author: body.author || 'Reviewer', text: body.text, at: new Date().toISOString(), kind: 'person' })
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ note: n || null, mtime: Date.now() }) })
          }
          return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
        }
        p.writes.push({ path: pathname, method: req.method() })
        return route.abort()
      }
      if (pathname.includes('/api/notes/')) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ notes: fixture, mtime: Date.now() }) })
      }
      if (pathname.includes('/attach/')) {
        return route.fulfill({ status: 200, contentType: 'video/mp4', body: '' })
      }
      if (req.resourceType() === 'document' && /\/new\/?$/.test(pathname)) {
        const res = await route.fetch()
        const html = (await res.text()).replace(/"readOnly":\s*(true|false)/, `"readOnly": ${readOnly}`)
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })
      }
      return route.continue()
    })
    p.fixture = fixture
    p.baseUrl = BASE + '?lang=en#/scene-s2/note/36'
    return { ctx, p }
  }

  // ---------- interactive: answered reply is quiet; fix review is separate; reason only after Reopen
  {
    const { ctx, p } = await makePage()
    try {
      await p.goto(p.baseUrl)
      const card = p.locator('.side .note.picked', { hasText: 'cut to the uaz' })
      await card.waitFor({ state: 'visible', timeout: 20000 })
      assert.ok((await card.innerText()).includes('36'), 'S2/36 picked')

      // fixed-note footer is a separate, labelled review group; reason is not shown yet
      const review = card.locator('.fix-review')
      assert.equal(await review.count(), 1, 'review group exists')
      assert.equal(await review.locator('.fix-review-label').innerText(), 'Review this fix')
      assert.ok(parseFloat(await review.evaluate((el) => getComputedStyle(el).borderTopWidth)) > 0, 'review group is visually separated')
      assert.equal(await review.locator('button').allInnerTexts().then((a) => a.join('|')), 'Approve fix|Reopen note')
      assert.equal(await card.locator('.reopen-form').count(), 0, 'optional reason is hidden until Reopen is initiated')
      assert.equal(await card.locator('.still-words').count(), 0, 'no ambiguous still-wrong input in ordinary footer')
      assert.equal(await card.locator('.note-acts button', { hasText: /^(good|still there)$/i }).count(), 0, 'old status labels are gone')

      // selected-note Reply stays an ordinary reply input, even for a fixed note
      const replyInput = card.locator('.note-reply input')
      assert.equal(await replyInput.getAttribute('placeholder'), 'Reply…')
      assert.equal(await card.locator('.note-reply button').innerText(), 'Reply')

      // answered reply inside the thread: quiet line, attachment still there, choices tucked away
      const answeredReply = card.locator('.reply', { hasText: '22 seconds' })
      await answeredReply.waitFor({ state: 'visible' })
      assert.equal(await answeredReply.locator('.answered-choice').innerText(), 'Answered: almost')
      assert.equal(await answeredReply.locator('.att.film').count(), 1, 'attachment is preserved')
      assert.ok((await answeredReply.innerText()).includes('The night on the road'), 'attachment label is preserved')
      assert.equal(await answeredReply.locator('.choice').count(), 0, 'answered choices are tucked away')
      const change = answeredReply.locator('.answer-change')
      assert.equal(await change.innerText(), 'Change answer')
      assert.equal(await change.getAttribute('aria-expanded'), 'false')

      // earlier replies still reachable
      const earlier = card.locator('.replies .earlier')
      assert.equal(await earlier.innerText(), '3 earlier')
      await earlier.click()
      await until(() => card.locator('.reply').count().then((n) => n > 2), 4000)
      assert.ok(await card.locator('.reply', { hasText: 'dont cut to front' }).count(), 'earlier reply is readable')
      await card.locator('.replies .earlier', { hasText: 'fewer' }).click()

      // change answer is an explicit secondary disclosure; selected option remains readable on hover
      await change.click()
      assert.equal(await change.getAttribute('aria-expanded'), 'true')
      const choices = answeredReply.locator('.choices .choice')
      await until(() => choices.count().then((n) => n === 3), 3000)
      const chosenBtn = answeredReply.locator('.choice.chosen')
      assert.equal(await chosenBtn.innerText(), '✓ almost')
      assert.equal(await chosenBtn.getAttribute('aria-pressed'), 'true')
      const beforeHover = await chosenBtn.evaluate((el) => {
        const s = getComputedStyle(el); return { bg: s.backgroundColor, fg: s.color }
      })
      const contrast = await chosenBtn.evaluate((el) => {
        const parse = (v) => (v.match(/[\d.]+/g) || []).slice(0, 3).map(Number)
        const lum = ([r, g, b]) => {
          const c = [r, g, b].map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 })
          return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
        }
        const s = getComputedStyle(el); const a = lum(parse(s.color)); const b = lum(parse(s.backgroundColor))
        return (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
      })
      await chosenBtn.hover(); await sleep(350)
      const hovered = await chosenBtn.evaluate((el) => {
        const parse = (v) => (v.match(/[\d.]+/g) || []).slice(0, 3).map(Number)
        const lum = ([r, g, b]) => {
          const c = [r, g, b].map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 })
          return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
        }
        const s = getComputedStyle(el); const a = lum(parse(s.color)); const b = lum(parse(s.background || s.backgroundColor))
        return { bg: s.backgroundColor, fg: s.color, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) }
      })
      assert.equal(beforeHover.bg, 'rgb(29, 29, 31)')
      assert.equal(hovered.bg, 'rgb(29, 29, 31)', `selected choice hover keeps solid ink: ${JSON.stringify(hovered)}`)
      assert.ok(hovered.ratio >= 4.5, `selected choice contrast on hover: ${hovered.ratio} ${JSON.stringify(hovered)}`)
      assert.ok(contrast >= 4.5, `selected choice contrast: ${contrast}`)
      await answeredReply.locator('.choice', { hasText: /^not yet$/ }).click()
      await until(() => p.writes.some((w) => w.path.endsWith('/api/choose/scene-s2') && w.body.choice === 'not yet'), 8000)
      const chooseWrite = p.writes.find((w) => w.path.endsWith('/api/choose/scene-s2'))
      assert.deepEqual(chooseWrite.body, { note: 36, reply: 1, choice: 'not yet', author: 'Reviewer' })
      await until(async () => (await answeredReply.locator('.answered-choice').innerText()) === 'Answered: not yet', 5000)
      assert.equal(await answeredReply.locator('.choice').count(), 0, 'disclosure closes after choosing')

      // ordinary Reply uses Reply payload, not still_there
      await replyInput.fill('ordinary reply to the note')
      await card.locator('.note-reply button').click()
      await until(() => p.writes.some((w) => w.path.endsWith('/api/notes/scene-s2/36') && w.body.action === 'reply'), 8000)
      const replyWrite = p.writes.find((w) => w.body.action === 'reply')
      assert.equal(replyWrite.body.text, 'ordinary reply to the note')

      // Reopen note reveals reason only after initiation, with explicit Confirm/Cancel
      const beforeStatus = p.writes.filter((w) => w.body?.action === 'status').length
      await review.locator('button', { hasText: /^Reopen note$/ }).click()
      const form = review.locator('.reopen-form')
      await form.waitFor({ state: 'visible' })
      const focused = (loc) => until(() => loc.evaluate((el) => document.activeElement === el), 3000)
      await focused(form.locator('input'))
      assert.equal(await form.locator('input').getAttribute('placeholder'), 'What is still wrong? (optional)')
      assert.equal(await form.locator('button').allInnerTexts().then((a) => a.join('|')), 'Confirm reopen|Cancel')
      assert.equal(p.writes.filter((w) => w.body?.action === 'status').length, beforeStatus, 'initiating Reopen sends nothing')

      // IME composition Enter must not confirm or close the reopen reason form
      await form.locator('input').evaluate((el) => {
        const ev = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 229, bubbles: true, cancelable: true })
        Object.defineProperty(ev, 'isComposing', { value: true })
        el.dispatchEvent(ev)
      })
      await sleep(150)
      assert.equal(p.writes.filter((w) => w.body?.action === 'status').length, beforeStatus, 'composing Enter sends nothing')
      assert.equal(await review.locator('.reopen-form').count(), 1, 'composing Enter keeps reopen form open')

      await form.locator('input').fill('still jumps at the end')
      await form.locator('button', { hasText: /^Cancel$/ }).click()
      assert.equal(await review.locator('.reopen-form').count(), 0, 'Cancel closes reopen form')
      assert.equal(p.writes.filter((w) => w.body?.action === 'status').length, beforeStatus, 'Cancel sends nothing')
      const reopenBtn = review.locator('.fix-review-row button', { hasText: /^Reopen note$/ })
      await focused(reopenBtn)
      await reopenBtn.click()
      await focused(review.locator('.reopen-form input'))
      await review.locator('.reopen-form input').press('Escape')
      assert.equal(await review.locator('.reopen-form').count(), 0, 'Escape closes reopen form')
      assert.equal(p.writes.filter((w) => w.body?.action === 'status').length, beforeStatus, 'Escape sends nothing')
      await focused(reopenBtn)
      await reopenBtn.click()
      await review.locator('.reopen-form input').fill('still jumps at the end')
      await review.locator('.reopen-form button', { hasText: /^Confirm reopen$/ }).click()
      await until(() => p.writes.some((w) => w.path.endsWith('/api/notes/scene-s2/36') && w.body.action === 'status'), 8000)
      const reopenWrite = p.writes.find((w) => w.path.endsWith('/api/notes/scene-s2/36') && w.body.action === 'status')
      assert.equal(reopenWrite.body.status, 'still_there')
      assert.equal(reopenWrite.body.comment, 'still jumps at the end')
      assert.equal(reopenWrite.body.author, 'Reviewer')

      // second fixed note: Approve fix sends existing approved payload
      await p.locator('.notes-head .bgbtn', { hasText: /^All$/ }).click()
      const card34 = p.locator('.side .note', { hasText: 'Second fixed note' })
      await card34.locator('.ntext').first().click()
      await sleep(250)
      await card34.locator('.fix-review button', { hasText: /^Approve fix$/ }).click()
      await until(() => p.writes.some((w) => w.path.endsWith('/api/notes/scene-s2/34') && w.body.action === 'status'), 8000)
      const approveWrite = p.writes.find((w) => w.path.endsWith('/api/notes/scene-s2/34') && w.body.action === 'status')
      assert.equal(approveWrite.body.status, 'approved')
      assert.equal(approveWrite.body.comment, undefined, 'approve sends no comment')
      assert.equal(approveWrite.body.author, 'Reviewer')

      // unanswered choices are clearly labelled and immediately visible
      const openCard = p.locator('.side .note', { hasText: 'Open question on the board' })
      assert.equal(await openCard.locator('.choice-label').innerText(), 'Reply to Anya')
      assert.equal(await openCard.locator('.choices .choice').count(), 2)
      const noName = p.locator('.side .note', { hasText: 'Question without a name' })
      assert.equal(await noName.locator('.choice-label').innerText(), 'Answer this question')

      // mobile/compact: review actions stay inside the card and compact
      await p.setViewportSize({ width: 390, height: 844 })
      await sleep(200)
      const box = await p.locator('.side .note', { hasText: 'cut to the uaz' }).evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }))
      assert.ok(box.sw <= box.cw + 1, `compact card does not overflow (${box.sw} > ${box.cw})`)
      assert.deepEqual(p.errors, [], 'no page errors in interactive pass')
      report.interactive = { writes: p.writes.map((w) => `${w.method} ${w.path} ${w.body?.action || w.body?.choice || ''}`), contrast: hovered.ratio }
    } finally { await ctx.close() }
  }

  // ---------- read-only: no change-answer disclosure, no review/reply controls, quiet answer remains
  {
    const { ctx, p } = await makePage({ readOnly: true })
    try {
      await p.goto(p.baseUrl)
      const card = p.locator('.side .note.picked', { hasText: 'cut to the uaz' })
      await card.waitFor({ state: 'visible', timeout: 20000 })
      assert.equal(await card.locator('.answered-choice').innerText(), 'Answered: almost')
      assert.equal(await card.locator('.att.film').count(), 1, 'attachment remains in read-only')
      assert.equal(await card.locator('.answer-change').count(), 0, 'no change-answer disclosure in read-only')
      assert.equal(await card.locator('.fix-review').count(), 0, 'no review actions in read-only')
      assert.equal(await card.locator('.note-reply').count(), 0, 'no ordinary reply input in read-only')
      const openCard = p.locator('.side .note', { hasText: 'Open question on the board' })
      assert.equal(await openCard.locator('.choice-label').innerText(), 'Reply to Anya')
      const buttons = openCard.locator('.choices .choice')
      assert.equal(await buttons.count(), 2)
      for (const b of await buttons.all()) assert.equal(await b.isDisabled(), true, 'unanswered choices disabled in read-only')
      await sleep(300)
      assert.equal(p.writes.length, 0, 'read-only made no writes')
      assert.deepEqual(p.errors, [], 'no page errors in read-only pass')
      report.readOnly = { writes: 0 }
    } finally { await ctx.close() }
  }

  // ---------- pending: review actions disabled and answered options stay tucked while pending
  {
    const { ctx, p } = await makePage({ fixture: notesFixture({ pending: true }) })
    try {
      await p.goto(p.baseUrl)
      const card = p.locator('.side .note.picked', { hasText: 'cut to the uaz' })
      await card.waitFor({ state: 'visible', timeout: 20000 })
      assert.ok(await card.evaluate((el) => el.classList.contains('pending')), 'pending note class kept')
      assert.equal(await card.locator('.answered-choice').innerText(), 'Answered: almost')
      assert.equal(await card.locator('.answer-change').count(), 0, 'no change-answer while pending')
      const reviewButtons = card.locator('.fix-review button')
      assert.equal(await reviewButtons.count(), 2)
      for (const b of await reviewButtons.all()) assert.equal(await b.isDisabled(), true, 'pending review buttons disabled')
      assert.equal(await card.locator('.reopen-form').count(), 0)
      assert.deepEqual(p.errors, [], 'no page errors in pending pass')
      report.pending = { disabled: 2 }
    } finally { await ctx.close() }
  }

  console.log(JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
