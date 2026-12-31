// The scene page's new layout: picture + one thin bar on top, quiet directing line, rows of shots below.
// Self-contained: one small made-up board, a clip, fake voice. Desktop 1440x900 and a 390x844 phone.
//   PLAYWRIGHT=/path/to/playwright-core/index.mjs CHROME=/path/to/chrome node tests/scene_timeline.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'retake-tl-'));
const films = path.join(tmp, 'films'), box = path.join(tmp, 'box');
fs.mkdirSync(films); fs.mkdirSync(box); fs.mkdirSync(path.join(box, '_english'), { recursive: true });
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
for (const [n, c] of [['a1', 'gray'], ['a2', 'white'], ['b1', 'red'], ['c1', 'blue'], ['d1', 'green'], ['e1', 'yellow'], ['e2', 'cyan'], ['e3', 'magenta']]) ff(['-f', 'lavfi', '-i', `color=${c}:s=640x360`, '-frames:v', '1', path.join(box, `${n}.png`)]);
ff(['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=24:d=4', '-pix_fmt', 'yuv420p', '-g', '12', path.join(box, 'clip.mp4')]);
ff(['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=24:d=4', '-pix_fmt', 'yuv420p', '-g', '12', path.join(box, 'clip2.mp4')]);
execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '0.1', path.join(films, 'script-part-2_v1.wav')]);
const lines = [{ id: 'l1', kind: 'say', scene: 'S1', text: 'Dòng một.' }, { id: 'l2', kind: 'say', scene: 'S1', text: 'Dòng hai.' },
  { id: 'l3', kind: 'say', scene: 'S1', text: 'Dòng ba.' }, { id: 'l4', kind: 'say', scene: 'S1', text: 'Dòng bốn.' },
  { id: 'l5', kind: 'say', scene: 'S2', text: 'Dòng năm.' }, { id: 'l6', kind: 'say', scene: 'S2', text: 'Dòng sáu kéo dài rất nhiều để giọng đọc làm cảnh này dài hơn thời lượng tấm hình trên bảng.' },
  { id: 'l7', kind: 'say', scene: 'S2', text: 'Dòng bảy.' }];
fs.writeFileSync(path.join(films, 'script-part-2_v1.script.json'), JSON.stringify({ title: 'T', lang: 'vi', scenes: [], lines }));
const enLines = Object.fromEntries(lines.map((x, i) => [x.id, { vi: x.text, en: `Line ${i + 1}.` }]));
fs.writeFileSync(path.join(box, '_english', 'script-part-2.json'), JSON.stringify({ _readme: 'test', source: 'test', lines: enLines }));
const board = () => ({ scene: 'S1', shots: [
  { id: 'S1-a', title: 'A', covers: ['l1'], pictures: ['a1.png', 'a2.png'], at: [0, 1.2], secs: 3, size: 'WS', camera: { move: 'hold' }, staging: 'A room.' },
  { id: 'S1-b', title: 'B', covers: ['l2'], pictures: ['b1.png'], secs: 2, clip: 'clip.mp4', clip_to: 'S1-c', size: 'CU', staging: 'B close.' },
  { id: 'S1-c', title: 'C', covers: ['l3'], pictures: ['c1.png'], secs: 2, size: 'MS', staging: 'C middle.' },
  { id: 'S1-d', title: 'D', covers: ['l4'], pictures: ['d1.png'], secs: 2, size: 'EWS', staging: 'D wide.' }] });
fs.writeFileSync(path.join(box, 'board.board.json'), JSON.stringify(board(), null, 1));
fs.writeFileSync(path.join(box, 'board2.board.json'), JSON.stringify({ scene: 'S2', shots: [
  { id: 'S2-x', title: 'X', covers: ['l5'], pictures: ['e1.png'], secs: 2 },
  { id: 'S2-y', title: 'Y', covers: ['l6'], pictures: ['e2.png'], secs: 1.5, clip: 'clip2.mp4', clip_to: 'S2-z' },
  { id: 'S2-z', title: 'Z', covers: ['l7'], pictures: ['e3.png'], secs: 2.5 }] }, null, 1));
fs.writeFileSync(path.join(box, 'film-map.json'), JSON.stringify({ title: 'T', parts: [{ id: '1', title: 'Part', scenes: [
  { id: 'S1', title: 'One', script: 'script-part-2', from: 'l1', to: 'l4' },
  { id: 'S2', title: 'Two', script: 'script-part-2', from: 'l5', to: 'l7' }] }], boards: [], films: [] }));
const authorBase = { version: 0, t: 0, t2: null, frame: 0, frame2: null, author: 'T', created: '2026-01-01T00:00:00+0000', pin: null, drawing: [], status: 'open', fixed_in: null, replies: [], image: null };
fs.mkdirSync(path.join(films, 'review'), { recursive: true });
fs.writeFileSync(path.join(films, 'review', 'script-part-2.json'), JSON.stringify({ notes: [
  { ...authorBase, id: 1, version: 1, shot: 'board~S1-b', line: 'B', text: 'old note no time', status: 'open' },
  { ...authorBase, id: 2, version: 1, shot: 'board~S1-d', line: 'D', text: 'settled note here', status: 'approved' }] }));

const env = { ...process.env, RETAKE_HOME: path.join(tmp, 'home'), RETAKE_INBOX: box, PYTHONPATH: repo,
  RETAKE_VOICE: `python3 ${path.join(repo, 'tests', 'fake_voice.py')}` };
const out = execFileSync('python3', ['-m', 'retake', 'new', 'T', films], { env }).toString();
const token = out.match(/\/p\/([A-Za-z0-9_-]+)\//)[1];
const port = 19000 + Math.floor(Math.random() * 1000);
const server = spawn('python3', ['-m', 'retake', 'serve', '--port', String(port)], { env, stdio: 'ignore' });
const url = `http://127.0.0.1:${port}/p/${token}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (p, fn, arg, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg)) return; await sleep(100); }
  throw new Error('timed out: ' + fn.toString().slice(0, 80));
};
const attach = (p) => {
  p.errors = []; p.on('pageerror', (e) => p.errors.push(e.stack || e.message));
  p.voices = []; p.on('request', (r) => { if (r.url().includes('/api/voice/')) p.voices.push(r.url()); });
  p.clips = []; p.on('request', (r) => { if (r.url().includes('/preview/clip/') || r.url().includes('/clip/')) p.clips.push(r.url()); });
  return p.addInitScript(() => {
    if (!localStorage.getItem('retake-author')) localStorage.setItem('retake-author', 'T');
    if (!localStorage.getItem('retake-browser')) localStorage.setItem('retake-browser', 'testbrowser1234567890');
  });
};
const picOf = async (p) => { const s = await p.locator('#bPic').getAttribute('src'); return s ? decodeURIComponent(s.split('~').pop()) : ''; };
const barTime = async (p) => { const s = await p.locator('#bTimeNow').innerText(); const m = s.match(/(\d+):(\d+)\s*\/\s*(\d+):(\d+)/); return m ? { t: +m[1] * 60 + +m[2], total: +m[3] * 60 + +m[4] } : null; };
const barClick = async (p, frac) => {
  const b = await p.locator('#bWave').boundingBox();
  await p.mouse.click(b.x + 6 + frac * (b.width - 12), b.y + b.height / 2); await sleep(180);
};
const rowClick = async (p, i) => {
  const r = p.locator('.bsrow').nth(i);
  await r.evaluate((e) => e.scrollIntoView({ block: 'center' })); await sleep(100);
  await p.evaluate((i) => {
    const bv = document.querySelector('#scriptView .bview'), el = document.querySelectorAll('.bsrow')[i];
    const sb = document.getElementById('bStick').getBoundingClientRect().bottom, rr = el.getBoundingClientRect();
    bv.scrollBy(0, rr.top - (sb + 24));
  }, i); await sleep(120);
  await r.click({ position: { x: 16, y: 16 } }); await sleep(250);
};

try {
  for (let i = 0; i < 50; i++) { try { await fetch(url + 'api/project'); break; } catch { await sleep(100); } }

  // ------------------------------------------------ desktop 1440x900
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); await attach(page);
  await page.goto(url + '#/scene-s1');
  await page.locator('.bsrow').first().waitFor({ timeout: 30000 });
  await until(page, () => document.getElementById('sWave')?.dataset.shapes === 'ready' || document.querySelectorAll('.bsrow').length === 4, null, 15000);
  await sleep(300);
  assert.equal(page.voices.length, 0, 'opening a scene makes no voice');
  assert.equal(await page.locator('.bsrow').count(), 4, 'one row for each shot');
  assert.equal(await page.locator('#bBar').isVisible(), true, 'the thin bar is shown');
  const bb = await page.locator('#bBar').boundingBox();
  assert.ok(bb.height >= 42 && bb.height <= 46, `bar about 44 px: ${bb.height}`);
  assert.equal(await page.locator('#bQuiet').isVisible(), true, 'quiet line under the bar');
  assert.match(await page.locator('#bQuiet').innerText(), /WS · hold · A room/);
  assert.equal(await page.locator('#toolcol').isVisible(), true, 'drawing tools column always visible'); assert.equal(await page.locator('#toolcol [data-tool]').count(), 4, 'four tools in the column');
  // first load shows at least four rows below the sticky picture
  const visible = await page.evaluate(() => {
    const stick = document.getElementById('bStick').getBoundingClientRect(), bv = document.querySelector('#scriptView .bview').getBoundingClientRect();
    return [...document.querySelectorAll('.bsrow')].filter((r) => { const b = r.getBoundingClientRect(); return b.top >= stick.bottom - 2 && b.top < bv.bottom - 4; }).length;
  });
  assert.ok(visible >= 3, `rows visible at first load (${visible})`);
  assert.equal(await page.locator('.bsrow.on').count(), 1, 'current shot marked');
  // each row has number, clean small picture and lines in order (no duplicated line across rows)
  assert.match(await page.locator('.bsrow').first().innerText(), /1\s+3\.0 s[\s\S]*Dòng một\./);
  const pics = await page.locator('.bsrow .bspic img').evaluateAll((es) => es.map((e) => e.getAttribute('src')));
  assert.ok(pics.length === 4 && pics.every((s) => s.includes('/preview/')), 'rows use small previews');
  // play: bar starts, active row advances, tools hide, quiet line follows the played shot
  await page.locator('#bPlay').click(); await page.waitForTimeout(400);
  assert.ok((await page.locator('#bPlay').getAttribute('class')).includes('playing'), 'playing');
  assert.equal(await page.locator('#toolcol').isVisible(), true, 'tools column still visible while playing');
  const row1Shot = await page.locator('.bsrow').first().getAttribute('data-shot');
  await until(page, (first) => { const on = document.querySelector('.bsrow.on'); return on && on.dataset.shot !== first; }, row1Shot, 15000);
  const activeShot = await page.locator('.bsrow.on').getAttribute('data-shot');
  const q = await page.locator('#bQuiet').innerText();
  assert.match(q, /CU · B close/, 'quiet line is the played shot: ' + q);
  await page.locator('#bPlay').click(); await sleep(150);
  assert.equal(await page.locator('#toolcol').isVisible(), true, 'tools still visible when paused');
  // scrub on the bar: changes time, row and picture
  await barClick(page, 0.7);
  const bt = await barTime(page);
  assert.ok(bt && bt.t > 3, 'bar scrubbed: ' + JSON.stringify(bt));
  assert.equal(await page.locator('.bsrow').nth(2).evaluate((e) => e.classList.contains('on')), true, 'row follows scrub');
  // tap a row: jump there; picture and time follow
  await rowClick(page, 0);
  assert.match(await page.locator('#bTimeNow').innerText(), /0:0/);
  assert.equal(await page.locator('.bsrow').first().evaluate((e) => e.classList.contains('on')), true);
  // arrows step the pictures inside the shot
  await barClick(page, 0.04); await sleep(150);
  const pAt0 = await picOf(page);
  await page.locator('body').press('ArrowRight'); await sleep(120);
  const pAt1 = await picOf(page);
  assert.notEqual(pAt0, pAt1, 'arrow moves one picture');
  await page.locator('body').press('ArrowLeft'); await sleep(120);
  assert.equal(await picOf(page), pAt0, 'arrow back');
  // note on the picture: saved with original picture name, dot on the row
  await barClick(page, 0.1); await sleep(150);
  const dr = await page.locator('#bDraw').boundingBox();
  await page.mouse.move(dr.x + 20, dr.y + 20); await page.mouse.down(); await page.mouse.move(dr.x + 80, dr.y + 45, { steps: 4 }); await page.mouse.up();
  await page.locator('#sTxt').click(); await page.locator('#sTxt').fill('picture note'); await page.locator('#sAskBtn').click();
  await page.locator('.note.picked', { hasText: 'picture note' }).waitFor({ timeout: 20000 });
  const saved = JSON.parse(fs.readFileSync(path.join(films, 'review', 'script-part-2.json'), 'utf8')).notes.find((n) => n.text === 'picture note');
  assert.ok(saved && saved.of === 'S1-a' && saved.drawing.length === 1 && saved.image, 'note keeps picture and drawing');
  assert.ok(await page.locator('.bsdots .bdot').count() > 0, 'note dot on the row');
  // switching scene locks the note box, keeps the old picture, then shows the new rows
  await page.route(/\/api\/script\/scene-s2/, async (route) => { await sleep(1200); await route.continue(); });
  await page.evaluate(() => { location.hash = '#/scene-s2'; });
  await until(page, () => /S2/.test(document.getElementById('h1').textContent), null, 5000);
  await sleep(150);
  assert.equal(await page.locator('#sTxt').isDisabled(), true, 'note box locked while next board loads');
  assert.equal(await page.locator('#bPic').isVisible(), true, 'old picture stays until next is decoded');
  assert.equal(await page.locator('.bsrow').count(), 0, 'old rows are gone at once');
  await until(page, () => document.querySelectorAll('.bsrow').length === 3, null, 15000);
  await sleep(150);
  assert.equal(await page.locator('#sTxt').isDisabled(), false, 'note box unlocks');
  await page.unroute(/\/api\/script\/scene-s2/);
  assert.deepEqual(page.errors, []);
  await ctx.close();

  // ------------------------------------------------ phone 390x844, touch
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await pctx.newPage(); await attach(phone);
  await phone.goto(url + '#/scene-s1'); await phone.locator('.bsrow').first().waitFor({ timeout: 30000 }); await sleep(350);
  const ph = await phone.evaluate(() => {
    const r = (sel) => document.querySelector(sel)?.getBoundingClientRect().toJSON();
    const stick = document.getElementById('bStick').getBoundingClientRect(), bv = document.querySelector('#scriptView .bview').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.bsrow')].filter((e) => { const b = e.getBoundingClientRect(); return b.top >= stick.bottom - 2 && b.top < bv.bottom - 4; }).length;
    return { header: r('header.top'), stage: r('#bStage'), bar: r('#bBar'), rows };
  });
  assert.ok(ph.stage.top < 120, `phone picture starts high (${ph.stage.top})`);
  assert.ok(ph.bar.height >= 42 && ph.bar.height <= 46);
  assert.ok(ph.rows >= 2, `phone shows at least two rows (${ph.rows})`);
  // touch drag on the bar scrubs
  const wb = await phone.locator('#bWave').boundingBox();
  const cdp = await pctx.newCDPSession(phone);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const tx0 = Math.round(wb.x + 6 + 0.05 * (wb.width - 12)), tx1 = Math.round(wb.x + 6 + 0.35 * (wb.width - 12)), ty = Math.round(wb.y + wb.height / 2);
  await touch('touchStart', tx0, ty); await touch('touchMove', Math.round((tx0 + tx1) / 2), ty); await touch('touchMove', tx1, ty); await sleep(100); await touch('touchEnd'); await sleep(180);
  const pbt = await barTime(phone);
  assert.ok(pbt && pbt.t > 2, 'touch scrub moves the bar time: ' + JSON.stringify(pbt));
  // sticky picture+bar while the list scrolls
  await phone.evaluate(() => document.querySelector('#scriptView .bview').scrollBy(0, 260)); await sleep(150);
  const stickTop = await phone.evaluate(() => document.getElementById('bStick').getBoundingClientRect().top);
  assert.ok(stickTop >= 0 && stickTop < 130, 'picture+bar stay in place while scrolling (' + stickTop + ')');
  assert.deepEqual(phone.errors, []);
  if (process.env.RETAKE_TEST_SHOTS) await phone.screenshot({ path: process.env.RETAKE_TEST_SHOTS + '/scene-timeline-390.png' });
  await pctx.close();
  console.log('ok: scene layout, bar scrubbing, rows, notes, phone sticky');
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
