// Slice 4 on the COPY server (127.0.0.1:18793): front page, play all, older items, To look at, shot sheets.
// Never writes to 8772.
import assert from 'node:assert/strict'
import { config } from './env.mjs'
import fs from 'node:fs'
import path from 'node:path'

const pw = await import(process.env.PLAYWRIGHT)
const TOKEN = process.env.RETAKE_TOKEN || config.token
const BASE = process.env.BASE || `http://127.0.0.1:18793/p/${TOKEN}/`
const NEW = BASE + 'new/'
const PROJECT = process.env.RETAKE_TEST || config.testProject
const HOME = process.env.RETAKE_TEST_HOME || config.testHome
const OUT = (process.env.OUT || config.out).replace(/\/?$/, '/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 20000, step = 120) => {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v } catch (e) { last = e }
    await sleep(step)
  }
  throw new Error('timed out: ' + (last?.stack || last || ''))
}
const post = async (p, body) => {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Retake-Name': 'SliceFour', 'X-Retake-Browser': 'SliceFourBrowser1234567890' }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`${p}: ${r.status} ${await r.text()}`)
  return r.json()
}
const get = async (p) => {
  const r = await fetch(BASE + p, { headers: { 'X-Retake-Name': 'SliceFour', 'X-Retake-Browser': 'SliceFourBrowser1234567890' } })
  if (!r.ok) throw new Error(`${p}: ${r.status}`)
  return r.json()
}

const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'X-Forwarded-For': '10.2.0.20' } })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => { if (!/Access is denied for this document/.test(e.message)) errs.push(e.stack || e.message) })
p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()) })
await p.addInitScript(() => { try { localStorage.setItem('retake-author', 'SliceFour'); localStorage.setItem('retake-browser', 'SliceFourBrowser1234567890') } catch {} })

const report = {}
try {
  // state tags: lock S2 and mark S3 not yet; count of locked = 1
  await post('api/answer/scene-s2', { choice: 'locked', author: 'SliceFour' })
  await post('api/answer/scene-s3', { choice: 'not yet', author: 'SliceFour' })
  await p.goto(NEW + '#/')
  await until(async () => (await p.locator('.scene-card').count()) === 23, 20000)
  await sleep(500)
  report.scenes = await p.evaluate(() => ({
    count: document.querySelectorAll('.scene-card').length,
    lockcount: document.querySelector('.home-scenes .lockcount')?.textContent,
    s2: [...document.querySelectorAll('.scene-card[data-scene="S2"] .sc-tag')].map((e) => e.textContent),
    s3: [...document.querySelectorAll('.scene-card[data-scene="S3"] .sc-tag')].map((e) => e.textContent),
    s4b: [...document.querySelectorAll('.scene-card[data-scene="S4b"] .sc-tag')].map((e) => e.textContent),
    buttons: document.querySelectorAll('.scene-card button, .needcard button, .lookrow button').length,
  }))
  assert.equal(report.scenes.count, 23, 'all 23 scenes on the front page')
  assert.equal(report.scenes.lockcount, '1 of 23 locked', 'count of locked scenes')
  assert.ok(report.scenes.s2.includes('locked'), 'S2 has locked tag')
  assert.ok(report.scenes.s3.includes('not yet'), 'S3 has not yet tag')
  assert.ok(report.scenes.s4b.includes('new'), 'unseen scene has new tag')
  assert.equal(report.scenes.buttons, 0, 'no lock or answer buttons on cards')
  await p.screenshot({ path: OUT + 'slice4-front.png' })

  // Needs your answer cards equally high, no answer buttons
  const need = await p.evaluate(() => ({
    head: document.querySelector('.home-needs h2')?.textContent,
    titles: [...document.querySelectorAll('.needcard .needtitle')].map((e) => e.textContent),
    heights: [...document.querySelectorAll('.needcard')].map((e) => Math.round(e.getBoundingClientRect().height)),
    text: document.querySelector('.home-needs')?.innerText || '',
    buttons: document.querySelectorAll('.needcard button').length,
  }))
  report.needs = need
  assert.equal(need.head, 'Needs your answer')
  assert.ok(need.titles.length >= 2, 'waiting choices and asks are cards')
  assert.equal(need.buttons, 0, 'no answer buttons on Needs your answer cards')
  assert.ok(need.heights.length >= 2, 'several need cards')
  assert.ok(Math.max(...need.heights) - Math.min(...need.heights) <= 1, `need cards equally high (${need.heights})`)
  assert.ok(!need.text.includes('Where the plants went'), 'To look at rows are not under Needs your answer')

  // To look at: quiet group for rows saying "a picture to look at, no answer needed"
  const look = await p.evaluate(() => ({
    head: document.querySelector('.home-look h2')?.textContent,
    titles: [...document.querySelectorAll('.lookrow b')].map((e) => e.textContent),
    buttons: document.querySelectorAll('.lookrow button').length,
  }))
  report.look = look
  assert.equal(look.head, 'To look at')
  for (const t of ['Where the plants went', 'The first night, old and new beside each other', 'The same shader, its textures', 'Our own anime shader, a test from the Mac']) {
    assert.ok(look.titles.includes(t), `To look at has ${t}`)
  }
  assert.equal(look.buttons, 0, 'quiet To look at rows have no buttons')

  // Older items
  const older = await p.evaluate(() => {
    const d = document.querySelector('.home-older')
    const sum = d?.querySelector('summary')?.textContent || ''
    d?.setAttribute('open', '')
    return { sum, rows: d?.querySelectorAll('.oldrow').length || 0, hasOld: !!d?.querySelector('.oldrow[data-id="s2-v7-works2"]'), buttons: d?.querySelectorAll('button').length || 0 }
  })
  report.older = older
  assert.ok(/^Older \(\d+\)$/.test(older.sum), `Older count: ${older.sum}`)
  assert.ok(older.rows > 100, 'older items listed')
  assert.ok(older.hasOld, 'an older item is there')
  assert.equal(older.buttons, 0, 'no buttons in older rows')

  // Play all: from scene 1, advances to scene 2 when the scene ends
  await p.locator('.home-playall').click()
  await until(() => p.evaluate(() => window.__rtEngine?.data?.scene?.id === 'S1' && window.__rtEngine.playing), 20000)
  report.playall = { first: await p.evaluate(() => location.hash) }
  await p.evaluate(() => { const e = window.__rtEngine; e.seek(Math.max(0, e.total - 0.15)) })
  await until(() => p.evaluate(() => location.hash.includes('scene-s2') && window.__rtEngine?.data?.scene?.id === 'S2' && window.__rtEngine.playing), 20000, 150)
  report.playall.next = await p.evaluate(() => ({ hash: location.hash, sid: window.__rtEngine.data.scene.id, playing: window.__rtEngine.playing }))
  // back goes to the new front page
  await p.locator('header.top .iconbtn').first().click()
  await until(() => p.locator('.home-page').count(), 10000)
  report.backToFront = await p.evaluate(() => location.hash)

  // Shot sheets: files named sheet-*.jpg in review (copy project review), one row per scene, newest first
  const rev = path.join(PROJECT, 'review')
  const srcJpg = path.join(rev, 'boatman', 'note_1.jpg')
  assert.ok(fs.existsSync(srcJpg), 'copy has a jpg to copy')
  const sheets = [
    ['sheet-S2-01.jpg', '2027-01-01T01:00:00Z'],
    ['sheet-S2-02.jpg', '2027-01-01T01:03:00Z'],
    ['sheet-S3-01.jpg', '2027-01-01T01:05:00Z'],
  ]
  for (const [name, iso] of sheets) {
    const dest = path.join(rev, name)
    fs.copyFileSync(srcJpg, dest)
    const t = new Date(iso)
    fs.utimesSync(dest, t, t)
  }
  const apiSheets = await get('api/sheets')
  report.sheets = { api: apiSheets.sheets.map((s) => s.name).slice(0, 8) }
  const mine = apiSheets.sheets.map((s) => s.name).filter((n) => ['sheet-S3-01.jpg', 'sheet-S2-02.jpg', 'sheet-S2-01.jpg'].includes(n))
  assert.deepEqual(mine, ['sheet-S3-01.jpg', 'sheet-S2-02.jpg', 'sheet-S2-01.jpg'], 'api sheets newest first')
  assert.ok(apiSheets.sheets.every((s, i, a) => i === 0 || a[i - 1].mtime >= s.mtime), 'api sheets sorted newest first')
  const list = await get('api/list')
  assert.ok(![...list.items, ...list.older].some((r) => /^sheet-/.test(r.id)), 'sheet files are not in the waiting list')
  await p.goto(NEW + '#/sheets')
  await until(async () => (await p.locator('.sheet-row').count()) >= 2, 15000)
  await sleep(800)
  const sh = await p.evaluate(() => ({
    head: document.querySelector('.home-page h2')?.textContent,
    rows: [...document.querySelectorAll('.sheet-row')].map((r) => ({
      scene: r.dataset.scene,
      names: [...r.querySelectorAll('.sheet-fig figcaption')].map((x) => x.textContent),
      imgs: [...r.querySelectorAll('img')].map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })),
    })),
  }))
  report.sheets.page = sh
  assert.equal(sh.head, 'Shot sheets')
  assert.ok(sh.rows.some((r) => r.scene === 'S3') && sh.rows.some((r) => r.scene === 'S2'), 'one row per scene')
  assert.ok(sh.rows.findIndex((r) => r.scene === 'S3') < sh.rows.findIndex((r) => r.scene === 'S2'), 'newer scene row first')
  assert.deepEqual(sh.rows.find((r) => r.scene === 'S2').names, ['sheet-S2-02.jpg', 'sheet-S2-01.jpg'], 'sheets in a scene newest first')
  assert.ok(sh.rows.every((r) => r.imgs.length > 0 && r.imgs.every((i) => i.ok)), 'sheet pictures load')
  await p.screenshot({ path: OUT + 'slice4-sheets.png', fullPage: true })

  // the sheet page kind can be cut over by itself from the old page gate
  fs.writeFileSync(path.join(HOME, 'pages.json'), JSON.stringify({ sheets: 'new' }))
  await p.goto(BASE + '#/sheets')
  await until(() => p.evaluate(() => location.pathname.endsWith('/new/') && location.hash === '#/sheets'), 15000)
  await until(async () => (await p.locator('.sheet-row').count()) >= 2, 15000)
  report.sheets.cutover = await p.evaluate(() => ({ path: location.pathname, hash: location.hash }))
  fs.writeFileSync(path.join(HOME, 'pages.json'), JSON.stringify({}))

  assert.deepEqual(errs, [], 'no page errors')
  console.log(JSON.stringify({ report, errors: errs }, null, 1))
  console.log('OK: slice 4 checks passed')
} catch (e) {
  console.log(JSON.stringify({ report, errors: errs }, null, 1))
  console.error('page state:', await p.evaluate(() => ({ url: location.href, text: document.body.innerText.slice(0, 160), cards: document.querySelectorAll('.scene-card').length })).catch((x) => String(x)))
  console.error('FAILED', e.stack || e)
  process.exitCode = 1
} finally {
  try { fs.writeFileSync(path.join(HOME, 'pages.json'), JSON.stringify({})) } catch { /* ignore */ }
  await browser.close()
}
