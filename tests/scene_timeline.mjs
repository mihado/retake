// A scene page's timeline, scrubbing, notes at their picture and time, clips, and settled notes.
// Self-contained: one small made-up board, a 4 s clip and fake voice. Both languages, 1440 wide and a 390x844 phone.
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
for (const [n, c] of [['a1', 'gray'], ['a2', 'white'], ['b1', 'red'], ['c1', 'blue'], ['d1', 'green']]) ff(['-f', 'lavfi', '-i', `color=${c}:s=640x360`, '-frames:v', '1', path.join(box, `${n}.png`)]);
ff(['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=24:d=4', '-pix_fmt', 'yuv420p', '-g', '12', path.join(box, 'clip.mp4')]);
execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '0.1', path.join(films, 'script-part-2_v1.wav')]);
const lines = [{ id: 'l1', kind: 'say', scene: 'S1', text: 'Dòng một.' }, { id: 'l2', kind: 'say', scene: 'S1', text: 'Dòng hai.' },
  { id: 'l3', kind: 'say', scene: 'S1', text: 'Dòng ba.' }, { id: 'l4', kind: 'say', scene: 'S1', text: 'Dòng bốn.' }];
fs.writeFileSync(path.join(films, 'script-part-2_v1.script.json'), JSON.stringify({ title: 'T', lang: 'vi', scenes: [], lines }));
const enLines = Object.fromEntries(lines.map((x, i) => [x.id, { vi: x.text, en: `Line ${i + 1}.` }]));
fs.writeFileSync(path.join(box, '_english', 'script-part-2.json'), JSON.stringify({ _readme: 'test', source: 'test', lines: enLines }));
const board = () => ({ scene: 'S1', shots: [
  { id: 'S1-a', title: 'A', covers: ['l1'], pictures: ['a1.png', 'a2.png'], at: [0, 1.2], secs: 3 },
  { id: 'S1-b', title: 'B', covers: ['l2'], pictures: ['b1.png'], secs: 2, clip: 'clip.mp4', clip_to: 'S1-c' },
  { id: 'S1-c', title: 'C', covers: ['l3'], pictures: ['c1.png'], secs: 2 },
  { id: 'S1-d', title: 'D', covers: ['l4'], pictures: ['d1.png'], secs: 2 }] });
fs.writeFileSync(path.join(box, 'board.board.json'), JSON.stringify(board(), null, 1));
fs.writeFileSync(path.join(box, 'film-map.json'), JSON.stringify({ title: 'T', parts: [{ id: '1', title: 'Part', scenes: [{ id: 'S1', title: 'One', script: 'script-part-2', from: 'l1', to: 'l4' }] }], boards: [], films: [] }));
const authorBase = { version: 0, t: 0, t2: null, frame: 0, frame2: null, author: 'T', created: '2026-01-01T00:00:00+0000', pin: null, drawing: [], status: 'open', fixed_in: null, replies: [], image: null };
const seedNotes = () => fs.writeFileSync(path.join(films, 'review', 'script-part-2.json'), JSON.stringify({ notes: [
  { ...authorBase, id: 1, version: 1, shot: 'board~S1-b', line: 'B', text: 'old note no time', status: 'open' },
  { ...authorBase, id: 2, version: 1, shot: 'board~S1-d', line: 'D', text: 'settled note here', status: 'approved' }] }));
fs.mkdirSync(path.join(films, 'review'), { recursive: true }); seedNotes();

const down = path.join(tmp, 'down'), asked = path.join(tmp, 'asked');
const env = { ...process.env, RETAKE_HOME: path.join(tmp, 'home'), RETAKE_INBOX: box, PYTHONPATH: repo,
  RETAKE_VOICE: `python3 ${path.join(repo, 'tests', 'fake_voice.py')}`, FAKE_VOICE_DOWN: down, FAKE_VOICE_LOG: asked };
const out = execFileSync('python3', ['-m', 'retake', 'new', 'T', films], { env }).toString();
const token = out.match(/\/p\/([A-Za-z0-9_-]+)\//)[1];
const port = 19000 + Math.floor(Math.random() * 1000);
const server = spawn('python3', ['-m', 'retake', 'serve', '--port', String(port)], { env, stdio: 'ignore' });
const url = `http://127.0.0.1:${port}/p/${token}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (p, fn, arg, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg)) return; await sleep(120); }
  throw new Error('timed out: ' + fn.toString().slice(0, 80));
};
const attach = (p) => {
  p.errors = []; p.on('pageerror', (e) => p.errors.push(e.stack || e.message));
  p.voices = []; p.on('request', (r) => { if (r.url().includes('/api/voice/')) p.voices.push(r.postDataJSON()); });
  p.clips = []; p.on('request', (r) => { if (r.url().includes('/clip/')) p.clips.push(r.url().split('/').pop()); });
  return p.addInitScript(() => {
    if (!localStorage.getItem('retake-author')) localStorage.setItem('retake-author', 'T');
    window.__plays = []; const orig = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__plays.push(this.src || ''); return orig.apply(this, arguments); };
  });
};
const clock = (s) => { const m = s.match(/(\d+):(\d+(?:\.\d)?)/); return m ? +m[1] * 60 + +m[2] : NaN; };
const totalOf = async (p) => { const t = await p.locator('#sTime').evaluate((e) => e.textContent); return clock(t.split('/').pop()); };
const xy = async (p, t) => { const b = await p.locator('#sWave').boundingBox(), tot = await totalOf(p); return [b.x + 8 + (t / tot) * (b.width - 16), b.y + b.height / 2, b, tot]; };
const seekClick = async (p, t) => { const [x, y] = await xy(p, t); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 1, y); await p.mouse.up(); await sleep(150); };
const picOf = async (p) => { const s = await p.locator('#bPic').getAttribute('src'); return s ? decodeURIComponent(s.split('~').pop()) : ''; };

try {
  for (let i = 0; i < 50; i++) { try { await fetch(url + 'api/project'); break; } catch { await sleep(100); } }

  // ------------------------------------------------ desktop 1440x900
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); await attach(page);
  await page.goto(url + '#/scene-s1');
  await page.locator('.bshot').first().waitFor({ timeout: 30000 });
  await until(page, () => !document.getElementById('sMade').textContent, null, 20000);
  // 1. the script timeline is on the scene page, whole scene in the width, shot pictures stay
  assert.equal(await page.locator('#sWave').isVisible(), true, 'scene page shows the script timeline');
  assert.equal(await page.locator('.bshot').count(), 4, 'shot pictures stay');
  const wb = await page.locator('#sWave').boundingBox();
  assert.ok(wb.width > 800 && wb.height >= 100, `timeline fills the page width: ${JSON.stringify(wb)}`);
  // both languages on the scene page keep the timeline
  if (await page.locator('.languages').count()) {
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.locator('.languages .on').getByText('English', { exact: true }).waitFor();
    await page.locator('.bwords', { hasText: 'Line 1.' }).waitFor({ timeout: 10000 });
    assert.equal(await page.locator('#sWave').isVisible(), true);
    await page.getByRole('button', { name: 'Tiếng Việt', exact: true }).click();
    await page.locator('.languages .on').getByText('Tiếng Việt', { exact: true }).waitFor();
    await page.locator('.bwords', { hasText: 'Dòng một.' }).waitFor({ timeout: 10000 });
  }
  // make the first lines' voice: bilingual scenes only make the next two while playing
  await page.locator('#sPlay').click(); await sleep(600); await page.locator('#sPlay').click();
  await until(page, () => !document.getElementById('sMade').textContent, null, 15000); await sleep(100);
  // 2. scrubbing: press or drag anywhere; picture inside a shot follows its `at`; short pieces of made voice; no voice asked
  await seekClick(page, 0.5);
  assert.equal(await picOf(page), 'a1.png', 'first picture inside the shot at 0.5 s');
  const vBefore = page.voices.length;
  await page.evaluate(() => { window.__plays = []; });
  const [x0, y0] = await xy(page, 0.5), [x1] = await xy(page, 1.6);
  await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y0, { steps: 6 }); await sleep(120);
  assert.equal(await picOf(page), 'a2.png', 'second picture inside the shot from `at`');
  const plays = await page.evaluate(() => window.__plays);
  assert.ok(plays.some((s) => s.startsWith('blob:')), 'a short piece of made voice is heard while dragging: ' + JSON.stringify(plays.slice(-3)));
  assert.equal(page.voices.length, vBefore, 'dragging never asks for a line voice');
  await page.mouse.up(); await sleep(120);
  await page.locator('body').press('ArrowLeft'); await sleep(120);
  assert.equal(await picOf(page), 'a1.png', 'left goes one picture back');
  await page.locator('body').press('ArrowRight'); await sleep(120);
  assert.equal(await picOf(page), 'a2.png', 'right goes one picture forward');
  const l0 = await page.locator('#sAt').innerText();
  await page.locator('body').press('Shift+ArrowRight'); await sleep(120);
  const l1 = await page.locator('#sAt').innerText();
  assert.ok(Math.abs(clock(l1.match(/(\d+:\d+\.\d)$/)[1]) - clock(l0.match(/(\d+:\d+\.\d)$/)[1]) - 1) < 0.15, `shift arrow moves one second: ${l0} -> ${l1}`);
  // release after scrubbing while playing keeps playing from there
  await seekClick(page, 2.0); await page.locator('#sPlay').click(); await sleep(350);
  assert.ok((await page.locator('#sPlay').getAttribute('class')).includes('playing'), 'playing');
  const tPlay = await totalOf(page);
  const [xa, ya] = await xy(page, 3.0), [xb] = await xy(page, 3.8);
  await page.mouse.move(xa, ya); await page.mouse.down(); await page.mouse.move(xb, ya, { steps: 4 }); await page.mouse.up(); await sleep(900);
  assert.ok((await page.locator('#sPlay').getAttribute('class')).includes('playing'), 'plays on after release');
  await page.locator('#sPlay').click(); await sleep(100);
  // lines with no voice yet: the picture still follows, and no request per pixel
  fs.writeFileSync(down, '1');
  const pg2 = await ctx.newPage(); await attach(pg2);
  await pg2.goto(url + '#/scene-s1'); await pg2.locator('.bshot').first().waitFor({ timeout: 30000 }); await sleep(500);
  const seen = pg2.voices.length;
  const [zx, zy] = await xy(pg2, 0.5), [zx2] = await xy(pg2, 2.2);
  await pg2.mouse.move(zx, zy); await pg2.mouse.down(); await pg2.mouse.move(zx2, zy, { steps: 8 }); await sleep(150);
  assert.ok((await picOf(pg2)) !== '', 'picture follows even when its voice is not made');
  assert.equal(pg2.voices.length, seen, 'no voice asked per pixel or because the finger passed');
  await pg2.mouse.up(); await pg2.close(); fs.unlinkSync(down);
  // 4. a clip: not fetched on opening; near its shot it loads, muted, its frame follows the clock and scrubbing
  const cp = await ctx.newPage(); await attach(cp);
  await cp.goto(url + '#/scene-s1'); await cp.locator('.bshot').first().waitFor({ timeout: 30000 }); await sleep(700);
  assert.equal(cp.clips.length, 0, 'clip is never fetched on opening the page');
  await seekClick(cp, 3.5); await until(cp, () => { const v = document.getElementById('bClip'); return v && v.readyState >= 2 && !v.hidden; }, null, 15000);
  assert.ok(cp.clips.length > 0, 'clip fetched when its shot comes near');
  assert.equal(await cp.locator('#bClip').evaluate((v) => v.muted), true, 'clip is muted');
  assert.equal(await cp.locator('.bshot img').count(), 4, 'stills stay as the small pictures');
  const ctime1 = await cp.locator('#bClip').evaluate((v) => v.currentTime);
  assert.ok(Math.abs(ctime1 - 0.5) < 0.5, `clip shows the clock's frame (${ctime1})`);
  await seekClick(cp, 5.5); await sleep(250);
  const ctime2 = await cp.locator('#bClip').evaluate((v) => v.currentTime);
  assert.ok(ctime2 > ctime1 + 1.5, `clip runs across its shots (${ctime1} -> ${ctime2})`);
  assert.equal(await cp.locator('#bClip').isVisible(), true);
  await cp.locator('#sPlay').click(); await sleep(600);
  const vstate = await cp.locator('#bClip').evaluate((v) => ({ paused: v.paused, muted: v.muted, t: v.currentTime }));
  assert.equal(vstate.paused, false, 'clip plays with the live voice over it'); assert.equal(vstate.muted, true);
  await cp.locator('#sPlay').click(); await cp.close();
  // 3. notes at a time: exact time and picture in the box, saved, dot opens it, drawing belongs to its picture
  await seekClick(page, 1.5);
  const label15 = await page.locator('#sAt').innerText();
  assert.match(label15, /^shot 1, picture 2, 0:01\.[456]$/, label15);
  const dr = await page.locator('#bDraw').boundingBox();
  await page.mouse.move(dr.x + 20, dr.y + 20); await page.mouse.down(); await page.mouse.move(dr.x + 90, dr.y + 50, { steps: 4 }); await page.mouse.up();
  await page.locator('#sTxt').click(); await sleep(100);
  assert.equal(await page.locator('#sAt').innerText(), label15, 'focusing the box keeps the stopped time and picture');
  await page.locator('#sTxt').fill('picture two note'); await page.locator('#sAskBtn').click();
  await page.locator('.note.picked', { hasText: 'picture two note' }).waitFor({ timeout: 10000 });
  const saved = JSON.parse(fs.readFileSync(path.join(films, 'review', 'script-part-2.json'), 'utf8')).notes.find((n) => n.text === 'picture two note');
  assert.equal(saved.pic, 'a2.png'); assert.equal(saved.of, 'S1-a'); assert.ok(saved.t > 1.4 && saved.t < 1.7 && saved.into > 1.4 && saved.into < 1.7, JSON.stringify(saved));
  assert.equal(saved.drawing.length, 1, 'the drawing is saved with that picture');
  assert.ok(saved.image, 'and its picture with the drawing');
  await page.locator('body').press('Escape'); await sleep(100);
  // scrubbing away then pressing the dot goes back to the exact picture and time
  await seekClick(page, 3.5); assert.equal(await picOf(page), 'b1.png');
  const [dx, dyb] = await xy(page, saved.t); const dh = (await page.locator('#sWave').boundingBox()).height;
  await page.mouse.click(dx, dyb - dh / 2 + (dh > 80 ? 48 : 8)); await sleep(300);
  assert.equal(await picOf(page), 'a2.png', 'the note dot goes back to its picture');
  assert.ok(await page.locator('.note', { hasText: 'picture two note' }).count(), 'and opens its note');
  // pressing the note card goes back there too
  await seekClick(page, 3.5);
  await page.locator('#filt [data-f=all]').click(); await sleep(100);
  await page.locator('.note', { hasText: 'picture two note' }).locator('.t').click(); await sleep(250);
  assert.equal(await picOf(page), 'a2.png');
  assert.match(await page.locator('#sAt').innerText(), /^shot 1, picture 2, 0:01\./);
  // an old note with no time stays with its shot
  await page.locator('#filt [data-f=all]').click();
  await page.locator('.note', { hasText: 'old note no time' }).locator('.t').click(); await sleep(250);
  assert.equal(await picOf(page), 'b1.png');
  assert.match(await page.locator('#sAt').innerText(), /^shot 2, picture 1, 0:03\.\d$/);
  // a timed note on shot c: after the board changes times it keeps its picture and place inside the shot
  await seekClick(page, 5.8);
  await page.locator('#sTxt').click(); await page.locator('#sTxt').fill('shot c timed note'); await page.locator('#sAskBtn').click();
  await page.locator('.note.picked', { hasText: 'shot c timed note' }).waitFor({ timeout: 10000 });
  await page.locator('body').press('Escape'); await sleep(100);
  const later = JSON.parse(fs.readFileSync(path.join(films, 'review', 'script-part-2.json'), 'utf8')).notes.find((n) => n.text === 'shot c timed note');
  const b1 = board(); b1.shots[0].secs = 6; fs.writeFileSync(path.join(box, 'board.board.json'), JSON.stringify(b1, null, 1));
  await page.reload(); await page.locator('.bshot').first().waitFor({ timeout: 30000 }); await until(page, () => !document.getElementById('sMade').textContent); await sleep(200);
  await page.locator('#filt [data-f=all]').click();
  await page.locator('.note', { hasText: 'shot c timed note' }).locator('.t').click(); await sleep(250);
  assert.equal(await picOf(page), 'c1.png');
  const movedLabel = await page.locator('#sAt').innerText();
  assert.match(movedLabel, /^shot 3, picture 1, 0:08\.[789]$/, 'note follows its shot time: ' + movedLabel);
  // its picture gone: the note says so
  const b2 = board(); b2.shots[0].secs = 6; b2.shots[0].pictures = ['a1.png']; b2.shots[0].at = [0];
  fs.writeFileSync(path.join(box, 'board.board.json'), JSON.stringify(b2, null, 1));
  await page.reload(); await page.locator('.bshot').first().waitFor({ timeout: 30000 }); await sleep(300);
  await page.locator('#filt [data-f=all]').click();
  const goneCard = await page.locator('.note', { hasText: 'picture two note' }).innerText();
  assert.match(goneCard, /that picture was replaced/);
  fs.writeFileSync(path.join(box, 'board.board.json'), JSON.stringify(board(), null, 1));
  // 5. settled notes never stand under To do, even on their selected shot; a small line opens it
  await page.reload(); await page.locator('.bshot').first().waitFor({ timeout: 30000 }); await until(page, () => !document.getElementById('sMade').textContent); await sleep(200);
  await page.locator('.bshot[data-shot$="~S1-d"]').click(); await sleep(300);
  assert.equal(await page.locator('#notes .note', { hasText: 'settled note here' }).count(), 0, 'settled note hidden under To do');
  assert.equal(await page.locator('.settledhere').innerText(), '1 settled note here');
  await page.locator('.settledhere').click(); await sleep(250);
  assert.ok(await page.locator('#notes .note', { hasText: 'settled note here' }).count() > 0, 'the small line opens it');
  if (process.env.RETAKE_TEST_SHOTS) await page.screenshot({ path: process.env.RETAKE_TEST_SHOTS + '/scene-timeline-1440.png' });
  assert.deepEqual(page.errors, []);
  await ctx.close();

  // ------------------------------------------------ phone 390x844, touch
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await pctx.newPage(); await attach(phone);
  await phone.goto(url + '#/scene-s1'); await phone.locator('.bshot').first().waitFor({ timeout: 30000 });
  await until(phone, () => !document.getElementById('sMade').textContent); await sleep(150);
  await phone.locator('#sWave').scrollIntoViewIfNeeded();
  const phb = await phone.locator('#sWave').boundingBox();
  assert.ok(phb.width > 300 && phb.height >= 44 && phb.height <= 120, `phone timeline fits narrow and is tall enough to touch: ${JSON.stringify(phb)}`);
  const totP = await totalOf(phone);
  const tx0 = Math.round(phb.x + 8 + (0.5 / totP) * (phb.width - 16)), tx1 = Math.round(phb.x + 8 + (1.6 / totP) * (phb.width - 16)), ty = Math.round(phb.y + phb.height / 2);
  const cdp = await pctx.newCDPSession(phone);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', tx0, ty); await touch('touchMove', Math.round((tx0 + tx1) / 2), ty); await touch('touchMove', tx1, ty); await sleep(120); await touch('touchEnd'); await sleep(150);
  assert.equal(await picOf(phone), 'a2.png', 'touch drag on the timeline scrubs to the second picture');
  const scrollY = await phone.evaluate(() => document.getElementById('sWave').getBoundingClientRect().top);
  assert.ok(scrollY >= 0 && scrollY < 844, 'the timeline stays in view while scrubbing with touch');
  if (process.env.RETAKE_TEST_SHOTS) await phone.screenshot({ path: process.env.RETAKE_TEST_SHOTS + '/scene-timeline-390.png' });
  assert.deepEqual(phone.errors, []);
  await pctx.close();
  console.log('ok: scene timeline, scrubbing, touch, clip, notes at a time and picture, settled notes');
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
