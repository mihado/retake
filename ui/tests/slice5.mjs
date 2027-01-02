// Slice 5 + the four 1948 findings + quiet reload and new-version notice, on the COPY server only.
import assert from 'node:assert/strict'
import { config } from './env.mjs'

const pw = await import(process.env.PLAYWRIGHT)
const TOKEN = process.env.RETAKE_TOKEN || config.token
const BASE = process.env.BASE || `http://127.0.0.1:18793/p/${TOKEN}/`
const NEW = BASE + 'new/'
const OUT = (process.env.OUT || config.out).replace(/\/?$/, '/')
const tag = `${Date.now().toString(36)}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 20000, step = 120) => {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v } catch (e) { last = e }
    await sleep(step)
  }
  throw new Error('timed out: ' + (last?.stack || last || ''))
}
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] })

async function makeCtx(opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || (opts.mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }),
    colorScheme: opts.scheme || 'light',
    isMobile: !!opts.mobile, hasTouch: !!opts.mobile,
    deviceScaleFactor: opts.mobile ? 2 : 1,
    extraHTTPHeaders: { 'X-Forwarded-For': opts.ip || '10.5.0.10' },
  })
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => { if (!/Access is denied for this document/.test(e.message)) p.errors.push(e.stack || e.message) })
  p.on('console', (m) => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) p.errors.push('console: ' + m.text()) })
  await p.addInitScript(() => { try { localStorage.setItem('retake-author', 'SliceFive'); localStorage.setItem('retake-browser', 'SliceFiveBrowser1234567890') } catch {} })
  return { ctx, p }
}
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
    return (v && v.readyState >= 1 && isFinite(v.duration)) || (i && i.complete && i.naturalWidth > 0)
  }), 20000)
  await sleep(300)
}
const close = async (ctx) => ctx.close().catch(() => {})
const report = {}
const errors = []
try {
  // ---------- (1)-(4) the 1948 findings
  {
    const { ctx, p } = await makeCtx({ viewport: { width: 1948, height: 1125 }, ip: '10.5.0.21' })
    try {
      await p.goto(NEW + '#/walking'); await readyItem(p)
      report.itemTitle = await p.evaluate(() => ({
        head: document.querySelector('.scene-group .bgt')?.textContent,
        doc: document.title,
        tl: Math.round(document.querySelector('.item-tl')?.getBoundingClientRect().height || 0),
        cls: document.querySelector('.item-tl')?.className,
      }))
      assert.equal(report.itemTitle.head, 'Walking', 'clip header shows the item title')
      assert.equal(report.itemTitle.doc, 'Walking · Retake')
      assert.equal(report.itemTitle.tl, 44, 'soundless clip timeline is only as high as its marks')
      assert.ok(/nosound/.test(report.itemTitle.cls || ''), 'timeline is marked without sound')

      await p.goto(NEW + '#/'); await until(async () => (await p.locator('.scene-card').count()) === 23)
      report.front1948 = await p.evaluate(() => {
        const main = document.querySelector('.home-main')
        const s2 = document.querySelector('.scene-card[data-scene="S2"] .sc-name')
        const s3 = document.querySelector('.scene-card[data-scene="S3"] .sc-name')
        return {
          mainW: Math.round(main.getBoundingClientRect().width),
          mainMax: getComputedStyle(main).maxWidth,
          clamp: getComputedStyle(s2).webkitLineClamp,
          ws: getComputedStyle(s2).whiteSpace,
          h2: Math.round(s2.getBoundingClientRect().height),
          h3: Math.round(s3.getBoundingClientRect().height),
        }
      })
      assert.ok(report.front1948.mainW > 1500 && report.front1948.mainW <= 1560, `front page up to about 1560 px (${report.front1948.mainW})`)
      assert.equal(report.front1948.clamp, '2', 'scene names take two lines')
      assert.equal(report.front1948.ws, 'normal')
      assert.ok(report.front1948.h2 >= 28, `two-line room for scene names (${report.front1948.h2})`)
      await p.screenshot({ path: OUT + 'slice5-front-1948.png' })
    } finally { await close(ctx) }
  }

  // ---------- leftover: reload inside a line's silence keeps the shot and its draft
  {
    const { ctx, p } = await makeCtx({ ip: '10.5.0.22' })
    try {
      await p.goto(NEW + '#/scene-s2?t=39.16'); await readyScene(p)
      const st0 = await p.evaluate(() => ({ hash: location.hash, time: window.__rtEngine.time, shot: window.__rtEngine.activeShot }))
      assert.equal(st0.shot, 'S2-boat~S2-quiet', `reload at 39.16 keeps S2-quiet (got ${st0.shot})`)
      assert.ok(Math.abs(st0.time - 39.16) < 0.01)
      const draft = `quiet draft ${tag}`
      await p.locator('.side .compose textarea').fill(draft)
      await sleep(300)
      await p.reload(); await readyScene(p)
      const st1 = await p.evaluate(() => ({ time: window.__rtEngine.time, shot: window.__rtEngine.activeShot, val: document.querySelector('.side .compose textarea')?.value }))
      report.quietReload = { st0, st1 }
      assert.equal(st1.shot, 'S2-boat~S2-quiet', 'reload keeps the picture in the silence')
      assert.ok(Math.abs(st1.time - 39.16) < 0.01, 'no 0.35 s jump back')
      assert.equal(st1.val, draft, 'the picture draft is still there')
    } finally { await close(ctx) }
  }

  // ---------- new version: quiet line, never auto reload; half-written word survives clicking reload
  {
    const { ctx, p } = await makeCtx({ ip: '10.5.0.23' })
    try {
      await p.goto(NEW + '#/scene-s2'); await readyScene(p)
      const draft = `version draft ${tag}`
      await p.locator('.side .compose textarea').fill(draft)
      await sleep(200)
      await p.route('**/new/build.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ build: 'a-newer-build' }) }))
      await until(() => p.locator('.new-version').count(), 9000, 200)
      const txt = await p.locator('.new-version').innerText()
      assert.ok(/new version: reload/i.test(txt), `quiet new version line: ${txt}`)
      assert.equal(await p.locator('.side .compose textarea').inputValue(), draft, 'nothing reloaded and the draft stayed')
      assert.ok(await p.evaluate(() => !!window.__rtEngine), 'page still the same document')
      await p.unroute('**/new/build.json')
      await Promise.all([
        p.waitForNavigation({ waitUntil: 'domcontentloaded' }).catch(() => null),
        p.locator('.new-version button').click(),
      ])
      await readyScene(p)
      assert.equal(await p.locator('.side .compose textarea').inputValue(), draft, 'draft restored after choosing to reload')
      assert.equal(await p.locator('.new-version').count(), 0, 'notice goes after reload')
      report.newVersion = { txt: txt.trim(), draftKept: true }
    } finally { await close(ctx) }
  }

  // ---------- phone 390x844 with touch
  {
    const { ctx, p } = await makeCtx({ mobile: true, ip: '10.5.0.24' })
    try {
      const sizes = []
      await p.goto(NEW + '#/'); await until(async () => (await p.locator('.scene-card').count()) === 23); await sleep(300)
      sizes.push({ page: 'front', w: await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]) })
      assert.ok(await p.locator('.home-link').first().isVisible())
      await p.locator('.scene-card[data-scene="S2"]').tap()
      await readyScene(p)
      sizes.push({ page: 'scene', w: await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]) })
      // touch tap starts playback and stops it
      await p.locator('.bstage').tap({ position: { x: 150, y: 70 } }); await sleep(900)
      assert.equal(await p.evaluate(() => window.__rtEngine.playing), true, 'touch tap on picture plays')
      await p.locator('.bstage').tap({ position: { x: 150, y: 70 } }); await sleep(400)
      assert.equal(await p.evaluate(() => window.__rtEngine.playing), false, 'touch tap stops')
      // notes sheet opens as a bottom sheet and closes with its button and backdrop
      await p.locator('header.top button[title="Notes"]').tap()
      await until(() => p.evaluate(() => getComputedStyle(document.querySelector('.side')).display === 'flex'), 8000)
      const sheet = await p.evaluate(() => { const e = document.querySelector('.side'); const r = e.getBoundingClientRect(); return { display: getComputedStyle(e).display, h: Math.round(r.height), top: Math.round(r.top), w: Math.round(r.width) } })
      assert.equal(sheet.display, 'flex'); assert.ok(sheet.top > 100 && sheet.h > 400 && sheet.w === 390, `bottom sheet ${JSON.stringify(sheet)}`)
      await p.locator('.side .side-x').tap()
      await until(() => p.evaluate(() => getComputedStyle(document.querySelector('.side')).display === 'none'), 5000)
      await p.locator('header.top button[title="Notes"]').tap()
      await until(() => p.evaluate(() => getComputedStyle(document.querySelector('.side')).display === 'flex'), 5000)
      await p.locator('.side-backdrop').tap({ position: { x: 20, y: 60 } })
      await until(() => p.evaluate(() => getComputedStyle(document.querySelector('.side')).display === 'none'), 5000)
      await p.screenshot({ path: OUT + 'slice5-phone-scene.png' })

      // clip: title, 44 px timeline, play tap, sheet close
      await p.goto(NEW + '#/walking'); await readyItem(p); await sleep(300)
      sizes.push({ page: 'clip', w: await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]) })
      report.phoneClip = await p.evaluate(() => ({ head: document.querySelector('.scene-group .bgt')?.textContent, tl: Math.round(document.querySelector('.item-tl')?.getBoundingClientRect().height || 0) }))
      assert.equal(report.phoneClip.head, 'Walking')
      assert.equal(report.phoneClip.tl, 44)
      await p.locator('.itembar .play').tap(); await sleep(700)
      assert.equal(await p.evaluate(() => !document.querySelector('.item-video').paused), true, 'touch play on clip')
      await p.locator('.itembar .play').tap(); await sleep(200)
      await p.locator('header.top button[title="Notes"]').tap(); await sleep(300)
      await p.locator('.side .side-x').tap(); await sleep(200)
      await p.screenshot({ path: OUT + 'slice5-phone-clip.png' })

      // picture: zoom tap, notes sheet
      await p.goto(NEW + '#/one-light-ten'); await readyItem(p); await sleep(300)
      sizes.push({ page: 'picture', w: await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]) })
      const z0 = await p.locator('.item-img').evaluate((e) => e.style.transform)
      await p.locator('.zoombar button[title="Zoom in"]').tap(); await sleep(200)
      const z1 = await p.locator('.item-img').evaluate((e) => e.style.transform)
      assert.notEqual(z0, z1, 'touch zoom button works')
      await p.locator('header.top button[title="Notes"]').tap()
      await until(() => p.evaluate(() => getComputedStyle(document.querySelector('.side')).display === 'flex'), 5000)
      await p.screenshot({ path: OUT + 'slice5-phone-picture.png' })

      // sheets: no page overflow, rows scroll inside
      await p.goto(NEW + '#/sheets'); await sleep(1200)
      sizes.push({ page: 'sheets', w: await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]) })
      await p.screenshot({ path: OUT + 'slice5-phone-sheets.png' })
      for (const s of sizes) assert.ok(s.w[1] <= s.w[0] + 1, `no horizontal page overflow on ${s.page}: ${s.w}`)
      report.phone = sizes
      assert.deepEqual(p.errors, [], 'phone page errors')
    } finally { await close(ctx) }
  }

  // ---------- all three languages: PT interface, Vietnamese + English script, item tracks
  {
    const { ctx, p } = await makeCtx({ ip: '10.5.0.25' })
    try {
      await p.goto(NEW + '?lang=pt#/'); await until(async () => (await p.locator('.scene-card').count()) === 23)
      report.ptFront = await p.evaluate(() => ({
        lang: document.documentElement.lang,
        heads: [...document.querySelectorAll('.home-page h2')].map((e) => e.textContent),
        play: document.querySelector('.home-playall')?.textContent,
        lock: document.querySelector('.home-scenes .lockcount')?.textContent,
        links: [...document.querySelectorAll('.home-link')].map((e) => e.textContent),
      }))
      assert.equal(report.ptFront.lang, 'pt-BR')
      assert.ok(report.ptFront.heads.includes('Cenas') && report.ptFront.heads.includes('Precisa da sua resposta') && report.ptFront.heads.includes('Para ver'))
      assert.ok(/Reproduzir/.test(report.ptFront.play || ''))
      assert.ok(/de 23 travadas/.test(report.ptFront.lock || ''))
      assert.ok(report.ptFront.links.includes('Folhas de plano') && report.ptFront.links.includes('Página antiga'))

      await p.goto(NEW + '?lang=pt#/sheets'); await sleep(1000)
      assert.equal(await p.locator('.home-page h2').first().innerText(), 'Folhas de plano')

      await p.goto(NEW + '?lang=pt#/scene-s2'); await readyScene(p)
      const vi = await p.evaluate(() => ({ lang: document.documentElement.lang, menuTitle: document.querySelector('header.top button[aria-label]')?.getAttribute('aria-label'), words: [...document.querySelectorAll('.bsline .words')].slice(0, 3).map((e) => ({ t: e.textContent, l: e.lang })) }))
      assert.equal(vi.lang, 'pt-BR')
      assert.ok(vi.words.some((w) => /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(w.t || '')), 'Vietnamese script is there')
      assert.ok(vi.words.some((w) => w.l === 'vi'), 'Vietnamese script text is marked lang=vi')
      await p.locator('header.top button[title="Mais"], header.top button[aria-label="Mais"]').last().click(); await sleep(300)
      const menu = await p.locator('[data-slot="dropdown-menu-content"]').innerText()
      assert.ok(/Idioma/.test(menu) && /Português|Tiếng Việt/.test(menu))
      await p.locator('[data-slot="dropdown-menu-content"] .menu-row button', { hasText: 'English' }).click()
      await until(() => p.evaluate(() => window.__rtEngine?.data?.lang === 'en' && window.__rtEngine.data.translation === true && document.querySelectorAll('.bsline .words').length > 0), 12000)
      const en = await p.evaluate(() => ({ stored: localStorage.getItem('retake-lang'), lang: window.__rtEngine.data.lang, translation: !!window.__rtEngine.data.translation, words: [...document.querySelectorAll('.bsline .words')].slice(0, 3).map((e) => ({ t: e.textContent, l: e.lang })) }))
      report.languages = { vi: vi.words.map((w) => w.l), en: en.words.map((w) => w.l), stored: en.stored }
      assert.equal(en.stored, 'eng')
      assert.equal(en.translation, true, 'English script loaded')
      assert.equal(en.words[0].l, 'en', 'English script text is marked lang=en')
      assert.ok(en.words.some((w) => /[A-Za-z]/.test(w.t || '')), 'English words shown')
      await p.goto('about:blank'); await p.goto(NEW + '?lang=pt#/scene-s2'); await readyScene(p)
      assert.equal(await p.evaluate(() => window.__rtEngine.data.lang), 'en', 'script language choice survives reload')

      await p.goto('about:blank'); await p.goto(NEW + '?lang=pt#/walking'); await readyItem(p)
      const ptItem = await p.evaluate(() => ({
        lang: document.documentElement.lang,
        back: document.querySelector('header.top .iconbtn')?.getAttribute('aria-label'),
        vers: document.querySelector('.ver-group')?.getAttribute('aria-label'),
        cmp: [...document.querySelectorAll('.cmp-group button')].map((e) => e.textContent),
        speed: document.querySelector('.itembar .speed')?.getAttribute('aria-label'),
        help: document.querySelector('header.top button[title="Ajuda"], header.top button[aria-label="Ajuda"]')?.getAttribute('aria-label'),
        body: document.body.innerText,
      }))
      report.ptItem = { lang: ptItem.lang, back: ptItem.back, vers: ptItem.vers, cmp: ptItem.cmp, speed: ptItem.speed }
      assert.equal(ptItem.lang, 'pt-BR')
      assert.equal(ptItem.back, 'Todos os vídeos')
      assert.equal(ptItem.vers, 'Versões')
      assert.deepEqual(ptItem.cmp, ['Cortina', 'Lado a lado'])
      assert.equal(ptItem.speed, 'Velocidade')
      assert.ok(!/Wipe|Side by side|Versions/.test(ptItem.body), 'no untranslated item controls in Portuguese')

      // item language tracks: night1-v6 has vie + eng
      await p.evaluate(() => localStorage.removeItem('retake-lang'))
      await p.goto('about:blank'); await p.goto(NEW + '?lang=en#/night1-v6'); await readyItem(p)
      const src0 = await p.locator('.item-video').getAttribute('src')
      await p.locator('header.top button[title="More"], header.top button[aria-label="More"]').last().click(); await sleep(300)
      await p.locator('[data-slot="dropdown-menu-content"] .menu-row button', { hasText: 'English' }).click(); await sleep(900)
      await until(() => p.evaluate((s0) => document.querySelector('.item-video')?.getAttribute('src') !== s0, src0), 8000)
      const srcEn = await p.locator('.item-video').getAttribute('src')
      report.itemTrack = { src0, srcEn }
      assert.ok(/\?a=1/.test(srcEn || ''), `English sound track chosen: ${srcEn}`)
      assert.equal(await p.evaluate(() => localStorage.getItem('retake-lang')), 'eng')
      assert.deepEqual(p.errors, [], 'language page errors')
    } finally { await close(ctx) }
  }

  // ---------- keys: front cards, scene space/arrows/help, item keys/help/tools, dialogs close
  {
    const { ctx, p } = await makeCtx({ ip: '10.5.0.26' })
    try {
      await p.goto(NEW + '#/'); await until(async () => (await p.locator('.scene-card').count()) === 23)
      // keyboard opens a need card with Space / Enter
      const card = p.locator('.needcard').first(); await card.focus()
      const id = await card.getAttribute('data-id')
      await p.keyboard.press('Enter')
      await until(() => p.evaluate((i) => location.hash.includes(i), id), 10000)
      assert.ok(await p.evaluate((i) => location.hash.includes(i), id), 'Enter opens a need card')

      await p.goto(NEW + '#/scene-s2'); await readyScene(p)
      // space plays/stops
      await p.locator('.bstage').click({ position: { x: 120, y: 80 } }); await sleep(400) // click plays; stop
      if (await p.evaluate(() => window.__rtEngine.playing)) { await p.keyboard.press(' '); await sleep(200) }
      const t0 = await p.evaluate(() => window.__rtEngine.time)
      await p.keyboard.press(' '); await sleep(500)
      assert.equal(await p.evaluate(() => window.__rtEngine.playing), true, 'space plays')
      await p.keyboard.press(' '); await sleep(250)
      assert.equal(await p.evaluate(() => window.__rtEngine.playing), false, 'space stops')
      const shot0 = await p.evaluate(() => window.__rtEngine.activeShot)
      await p.keyboard.press('ArrowRight'); await sleep(250)
      const after = await p.evaluate(() => ({ shot: window.__rtEngine.activeShot, time: window.__rtEngine.time }))
      assert.ok(after.time !== t0 || after.shot !== shot0, 'arrow steps a picture')
      // menu opens with the keyboard and closes with Escape; Help opens from the menu, Escape closes it
      await p.locator('header.top button[title="More"]').click(); await sleep(250)
      assert.ok(await p.locator('[data-slot="dropdown-menu-content"]').count())
      await p.keyboard.press('Escape'); await until(async () => (await p.locator('[data-slot="dropdown-menu-content"]').count()) === 0, 4000)
      await p.locator('header.top button[title="More"]').click(); await sleep(250)
      await p.locator('[data-slot="dropdown-menu-content"] [role="menuitem"]', { hasText: 'Help' }).click(); await sleep(300)
      const help = await p.locator('[role="dialog"]').innerText()
      assert.ok(/space/i.test(help) && /letter/i.test(help) && !/P \/ N/.test(help), 'scene help has the new keys')
      await p.keyboard.press('Escape'); await until(async () => (await p.locator('[role="dialog"]').count()) === 0, 4000)

      await p.goto(NEW + '#/walking'); await readyItem(p)
      // tools have clean accessible names (no false letter shortcut)
      assert.equal(await p.locator('.toolcol button').first().getAttribute('aria-label'), 'Pencil')
      // space play, arrows frame, I/O range, Escape clears, ? help
      await p.evaluate(() => document.activeElement?.blur())
      const vid = p.locator('.item-video')
      await p.keyboard.press(' '); await sleep(500)
      assert.equal(await p.evaluate(() => !document.querySelector('.item-video').paused), true, 'space plays clip')
      await p.keyboard.press(' '); await sleep(250)
      await p.evaluate(() => document.activeElement?.blur())
      await p.keyboard.press('?'); await sleep(300)
      const ihelp = await p.locator('[role="dialog"]').innerText()
      assert.ok(/one frame back \/ forward/i.test(ihelp) && /I \/ O/.test(ihelp) && /send the note/i.test(ihelp), 'item help lists item keys')
      await p.keyboard.press('Escape'); await until(async () => (await p.locator('[role="dialog"]').count()) === 0, 4000)
      await p.evaluate(() => document.activeElement?.blur())
      const f0 = await vid.evaluate((v) => v.currentTime)
      await p.keyboard.press('ArrowRight'); await sleep(350)
      const f1 = await vid.evaluate((v) => v.currentTime)
      assert.ok(f1 !== f0, 'arrow steps a frame')
      await p.keyboard.press('i'); await sleep(200)
      await p.keyboard.press('o'); await sleep(200)
      assert.ok((await p.locator('.range-row').innerText()).includes('start'))
      await p.keyboard.press('Escape'); await sleep(200)
      assert.ok((await p.locator('.range-row').innerText()).includes('(I)'), 'Escape clears the range')
      // typing a letter starts a note on the picture
      await p.keyboard.press('x'); await sleep(250)
      assert.ok((await p.locator('.side .compose textarea').inputValue()).endsWith('x'), 'letter starts a note')
      // dialogue close label is translated in PT
      await p.goto('about:blank'); await p.goto(NEW + '?lang=pt#/walking'); await readyItem(p)
      await p.locator('header.top button[title="Mais"], header.top button[aria-label="Mais"]').last().click(); await sleep(300)
      await p.locator('[data-slot="dropdown-menu-content"] [role="menuitem"]', { hasText: 'Ajuda' }).click(); await sleep(300)
      assert.equal(await p.locator('[role="dialog"] [data-slot="dialog-close"] .sr-only').innerText(), 'Fechar')
      await p.keyboard.press('Escape')
      assert.deepEqual(p.errors, [], 'keys page errors')
      report.keys = { sceneHelp: true, itemHelp: true, dialogClosePt: true }
    } finally { await close(ctx) }
  }

  // ---------- screen reader labels and contrast (EN light + dark, key pages)
  {
    for (const scheme of ['light', 'dark']) {
      const { ctx, p } = await makeCtx({ scheme, ip: scheme === 'light' ? '10.5.0.27' : '10.5.0.28' })
      try {
        for (const r of ['#/', '#/scene-s2', '#/walking', '#/one-light-ten', '#/sheets']) {
          await p.goto(NEW + r); await sleep(r === '#/' ? 2200 : r.startsWith('#/scene') ? 2800 : 2200)
          const res = await p.evaluate(() => {
            const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
            const name = (e) => {
              const al = e.getAttribute('aria-label'); if (al && al.trim()) return al.trim()
              const lb = e.getAttribute('aria-labelledby'); if (lb) { const t = lb.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim(); if (t) return t }
              const ti = e.getAttribute('title'); if (ti && ti.trim()) return ti.trim()
              if (e.tagName === 'IMG') return e.getAttribute('alt') || ''
              const im = e.querySelector('img'); if (im && !((e.innerText || e.textContent || '').trim())) return im.getAttribute('alt') || ''
              return (e.innerText || e.textContent || '').trim()
            }
            const unnamed = []
            for (const e of document.querySelectorAll('button,a[href],input,select,textarea,[role="link"],[role="button"],[role="slider"]')) {
              if (!vis(e) || e.closest('[aria-hidden="true"]')) continue
              if (!name(e)) unnamed.push(e.tagName + '.' + String(e.className || '').slice(0, 30))
            }
            const noalt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length
            const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const a = m[1].split(',').map(Number); return { r: a[0], g: a[1], b: a[2], a: a[3] ?? 1 } }
            const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b) }
            const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 })
            const bgOf = (e) => { let el = e; let acc = null; while (el) { const c = parse(getComputedStyle(el).backgroundColor); if (c && c.a > 0) { acc = acc ? blend(acc, c) : c; if (acc.a >= 0.999) return acc } el = el.parentElement } return acc || { r: 255, g: 255, b: 255, a: 1 } }
            const bad = []
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
            const seen = new Set()
            while (walker.nextNode()) {
              const t = walker.currentNode; const tx = t.textContent.trim(); if (!tx) continue
              const e = t.parentElement; if (!e || seen.has(e)) continue; seen.add(e)
              if (!vis(e) || e.closest('[aria-hidden="true"]') || e.closest('script,style,.sr-only,.loading')) continue
              const s = getComputedStyle(e); if (parseFloat(s.opacity) < 0.5) continue
              if (e.closest('button:disabled, [aria-disabled="true"]')) continue
              const fg = parse(s.color); const bg = bgOf(e); if (!fg) continue
              const f = blend(fg, bg); const L1 = lum(f), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
              const size = parseFloat(s.fontSize), weight = parseInt(s.fontWeight) || 400
              const need = (size >= 24 || (size >= 18.66 && weight >= 700)) ? 3 : 4.5
              if (ratio < need - 0.02) bad.push({ tx: tx.slice(0, 30), ratio: +ratio.toFixed(2), need })
            }
            return { unnamed, noalt, contrast: bad.slice(0, 5), landmarks: { header: !!document.querySelector('header'), main: !!document.querySelector('main') } }
          })
          assert.deepEqual(res.unnamed, [], `${scheme} ${r}: unnamed controls`)
          assert.equal(res.noalt, 0, `${scheme} ${r}: images without alt`)
          assert.deepEqual(res.contrast, [], `${scheme} ${r}: contrast below AA`)
          assert.ok(res.landmarks.header && res.landmarks.main, `${scheme} ${r}: landmarks`)
        }
        assert.deepEqual(p.errors, [], 'audit page errors')
      } finally { await close(ctx) }
    }
  }

  console.log(JSON.stringify({ tag, report }, null, 1))
  console.log('OK: slice 5 checks passed')
} catch (e) {
  console.log(JSON.stringify({ tag, report, errors }, null, 1))
  console.error('FAILED', e.stack || e)
  process.exitCode = 1
} finally {
  await browser.close()
}
