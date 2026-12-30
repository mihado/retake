// In a real Chrome: the frame number is the picture on screen, the first picture isn't black, and a note added
// while the film is still loading never saves a black picture.
//   PLAYWRIGHT=/path/to/playwright-core/index.mjs node tests/browser_test.mjs
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'retake-test-'));
const films = path.join(tmp, 'films');
fs.mkdirSync(films);
// one second of black, then a gray picture
execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=320x180:r=30:d=1', '-f', 'lavfi', '-i',
  'color=gray:s=320x180:r=30:d=3', '-filter_complex', '[0][1]concat', '-pix_fmt', 'yuv420p', path.join(films, 'f_v1.mp4')]);
const down = path.join(tmp, 'down'), asked = path.join(tmp, 'asked');
const env = { ...process.env, RETAKE_HOME: path.join(tmp, 'home'), PYTHONPATH: repo,
  RETAKE_VOICE: `python3 ${path.join(repo, 'tests', 'fake_voice.py')}`, FAKE_VOICE_DOWN: down, FAKE_VOICE_LOG: asked };
const out = execFileSync('python3', ['-m', 'retake', 'new', 'T', films], { env }).toString();
const token = out.match(/\/p\/([A-Za-z0-9_-]+)\//)[1];
const port = 18000 + Math.floor(Math.random() * 1000);
const server = spawn('python3', ['-m', 'retake', 'serve', '--port', String(port)], { env, stdio: 'ignore' });
const browser = await chromium.launch({ channel: 'chrome' });
const url = `http://127.0.0.1:${port}/p/${token}/`;
try {
  for (let i = 0; i < 50; i++) { try { await fetch(url + 'api/project'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  await new Promise((r) => setTimeout(r, 2500));      // the poster is made in the background
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('retake-author', 'T'));
  let slow = false;
  await page.route('**/media/**', async (route) => { if (slow) await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(url + '#/f');
  await page.locator('#poster:not([hidden])').waitFor();

  // the drawing colours show their colours
  assert.deepEqual(await page.locator('#tools .sw').evaluateAll((x) => x.map((e) => getComputedStyle(e).backgroundColor)), ['rgb(255, 77, 58)', 'rgb(255, 210, 63)', 'rgb(58, 209, 255)']);

  // late in frame 40 the label says 40
  await page.evaluate(() => { document.getElementById('v').currentTime = 40.8 / 30; });
  await page.waitForTimeout(500);
  assert.match(await page.locator('#tc').innerText(), /frame 40$/);

  // reload with the film held back, and add a note at once
  slow = true;
  await page.reload();
  await page.locator('#txt').fill('added while loading');
  await page.locator('#add').click();
  await page.locator('.note').waitFor({ timeout: 20000 });
  const light = await page.locator('.note img').evaluate(async (img) => {
    img.loading = 'eager'; await img.decode();
    const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 32, 18);
    const d = g.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i];
    return s / (d.length / 4);
  });
  assert.ok(light > 60, `the saved picture is black (${light.toFixed(1)})`);
  // a tall sheet: an arrow drawn while zoomed in is stored where the hand pointed
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=gray:s=2000x2400', '-frames:v', '1', path.join(films, 'sheet_v1.png')]);
  slow = false;
  await page.goto(url);
  await page.reload();
  await page.goto(url + '#/sheet');
  await page.locator('.review.kind-picture').waitFor();
  await page.waitForTimeout(1500);
  const box = await page.locator('#stage').boundingBox();
  const fitted = await page.locator('#pic').boundingBox();
  assert.ok(Math.abs(fitted.width - box.width) < 2, 'fits the width at first');
  await page.mouse.move(box.x + 200, box.y + 150);
  const pinch = async (dy) => { await page.keyboard.down('Control'); await page.mouse.wheel(0, dy); await page.keyboard.up('Control'); await page.waitForTimeout(200); };
  for (let i = 0; i < 3; i++) await pinch(-40);
  const z = await page.locator('#pic').boundingBox();
  assert.ok(z.width > fitted.width * 1.5, 'a pinch zooms');

  // zoomed, with the arrow chosen: a plain scroll moves the sheet both ways and changes no size
  assert.equal(await page.locator('[data-tool=arrow]').getAttribute('aria-pressed'), 'true');
  await page.mouse.wheel(90, 140);
  await page.waitForTimeout(200);
  const moved = await page.locator('#pic').boundingBox();
  assert.ok(Math.abs(moved.x - (z.x - 90)) < 2 && Math.abs(moved.y - (z.y - 140)) < 2, `scroll moves it: ${JSON.stringify([z, moved])}`);
  assert.ok(Math.abs(moved.width - z.width) < 1, 'and does not zoom');
  for (let i = 0; i < 30; i++) await page.mouse.wheel(400, 800);
  await page.waitForTimeout(300);
  const end = await page.locator('#pic').boundingBox();
  assert.ok(Math.abs(end.x + end.width - (box.x + box.width)) < 2 && Math.abs(end.y + end.height - (box.y + box.height)) < 2, 'stops at the edges');
  assert.equal(await page.locator('#drawChip').isVisible(), false, 'scrolling draws nothing');
  await page.mouse.wheel(-30000, -30000);
  await page.waitForTimeout(200);
  await page.mouse.wheel(90, 140);
  await page.waitForTimeout(200);
  const here = await page.locator('#pic').boundingBox();
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + 220, { steps: 5 });
  await page.mouse.up();
  await page.locator('#txt').fill('here');
  await page.locator('#add').click();
  await page.locator('.note', { hasText: 'here' }).waitFor();
  const got = (await (await fetch(url + 'api/notes/sheet')).json()).notes[0].drawing[0];
  assert.ok(Math.abs(got.a[0] - (box.x + 100 - here.x) / here.width) < 0.003 && Math.abs(got.b[1] - (box.y + 220 - here.y) / here.height) < 0.003, JSON.stringify(got));
  // a film zooms and scrolls the same way, and a mark still lands where the hand pointed
  await page.goto(url + '#/f');
  await page.locator('.review.kind-film').waitFor();
  await page.waitForTimeout(1500);
  const st = await page.locator('#stage').boundingBox();
  await page.mouse.move(st.x + st.width / 2, st.y + st.height / 2);
  for (let i = 0; i < 2; i++) await pinch(-40);
  const big = await page.locator('#v').boundingBox();
  await page.mouse.wheel(60, 40);
  await page.waitForTimeout(200);
  const after = await page.locator('#v').boundingBox();
  assert.ok(big.width > st.width * 1.5 && Math.abs(after.x - (big.x - 60)) < 2 && Math.abs(after.width - big.width) < 1, 'the zoomed film scrolls');
  await page.mouse.move(st.x + st.width / 2, st.y + st.height / 2);
  await page.mouse.down();
  await page.mouse.move(st.x + st.width / 2 + 100, st.y + st.height / 2 + 60, { steps: 4 });
  await page.mouse.up();
  await page.locator('#txt').fill('on the film');
  await page.locator('#add').click();
  await page.locator('.note', { hasText: 'on the film' }).waitFor();
  const mark = (await (await fetch(url + 'api/notes/f')).json()).notes.find((n) => n.text === 'on the film').drawing[0];
  const s = Math.min(st.width / 320, st.height / 180), k = after.width / st.width;
  const px = (mark.a[0] * 320 * s + (st.width - 320 * s) / 2) * k + after.x;
  assert.ok(Math.abs(px - (st.x + st.width / 2)) < 3, `the mark is where the hand was: ${px}`);
  // before and after: two versions of different colours and frame rates, sampled from what is on the screen
  const film = (name, colour, rate) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=${colour}:s=320x180:r=${rate}:d=6`, '-pix_fmt', 'yuv420p', path.join(films, name)]);
  film('c_v1.mp4', 'red', 30);
  film('c_v2.mp4', 'blue', 60);
  const eye = await browser.newPage();
  const sides = async () => {
    const shot = (await page.locator('#stage').screenshot()).toString('base64');
    return eye.evaluate(async (data) => {
      const i = new Image(); i.src = `data:image/png;base64,${data}`; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
      return [0.25, 0.75].map((x) => { const [r, , b] = g.getImageData(Math.round(i.width * x), Math.round(i.height * 0.4), 1, 1).data; return r > 150 && b < 100 ? 'red' : b > 150 && r < 100 ? 'blue' : 'other'; });
    }, shot);
  };
  let held = true, broken = false;
  await page.route('**/media/c/1', async (route) => {
    if (broken) return route.abort();
    while (held) await new Promise((r) => setTimeout(r, 100));
    await route.continue();
  });
  await page.goto(url);
  await page.reload();
  await page.goto(url + '#/c/v2');
  await page.locator('.cmp').waitFor();
  await page.waitForTimeout(1500);
  await page.locator('.cmp').click();
  await page.waitForTimeout(500);
  assert.match(await page.locator('#other').innerText(), /Loading v1/);
  assert.notEqual((await sides())[1], 'blue', 'never the newer picture on the older side');
  held = false;
  await page.locator('#other').waitFor({ state: 'hidden', timeout: 20000 });
  await page.waitForTimeout(500);
  assert.deepEqual(await sides(), ['blue', 'red'], 'paused');
  await page.locator('#play').click();
  await page.waitForTimeout(1500);
  assert.deepEqual(await sides(), ['blue', 'red'], 'playing');
  await page.locator('#play').click();
  await page.waitForTimeout(500);
  assert.deepEqual(await sides(), ['blue', 'red'], 'paused after playing');
  await page.locator('body').press('b');
  await page.waitForTimeout(300);
  assert.deepEqual(await sides(), ['red', 'red'], 'B shows the older one alone');
  broken = true;
  await page.reload();
  await page.locator('.cmp').waitFor();
  await page.waitForTimeout(1000);
  await page.locator('.cmp').click();
  await page.locator('#other', { hasText: "Can't load v1" }).waitFor({ timeout: 10000 });

  // a sound with a script and no recording: read aloud live, decided beside the text
  await page.unroute('**/media/c/1');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '0.1', path.join(films, 'r_v1.wav')]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=500:d=2', path.join(films, 'knock.wav')]);
  const said = (i) => `Spoken line number ${i} of the made-up reading.`;
  const script = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, kind: 'say', scene: 'a', text: said(i) }));
  Object.assign(script[2], { text: 'Meet A-ya today.', say_as: 'Meet Ah-ya today.', why: 'A name is warmer.', parts: [['=', 'Meet'], ['-', 'Bo'], ['+', 'A-ya'], ['=', 'today.']] });
  script[3] = { id: 'r3', kind: 'cut', scene: 'a', text: 'This one was taken out.' };
  script[4] = { id: 'r4', kind: 'pause', scene: 'a', secs: 2, text: 'quiet' };
  Object.assign(script[9], { text: 'The boat is green.', parts: [['=', 'The boat is'], ['-', 'red.'], ['+', 'green.']] });
  script.push({ id: 'ra', kind: 'sound', scene: 'a', text: 'A voice from outside.', audio: 'knock.wav' });
  fs.writeFileSync(path.join(films, 'r_v1.script.json'), JSON.stringify({ title: 'Read', lang: 'en', scenes: [{ id: 'a', name: 'One' }], lines: script }));
  for (const n of ['t-1', 't-2']) {
    fs.copyFileSync(path.join(films, 'r_v1.wav'), path.join(films, `${n}_v1.wav`));
    fs.writeFileSync(path.join(films, `${n}_v1.script.json`), JSON.stringify({ lang: 'en', lines: [{ id: 'x', kind: 'say', text: `This is ${n}.` }] }));
  }
  const log = () => fs.readFileSync(asked, 'utf8').trim().split('\n').map(JSON.parse);
  const run = (...a) => execFileSync('python3', ['-m', 'retake', ...a], { env }).toString();
  const made = () => page.waitForFunction(() => !document.getElementById('sMade').textContent, null, { timeout: 60000 });
  const line = (i) => page.locator(`.sl[data-id=r${i}]`);
  const opened = () => page.locator('.sl.opened').getAttribute('data-id');
  const ver = (name) => page.locator('.ver', { has: page.locator('small', { hasText: new RegExp(`^${name}$`) }) });
  const count = () => page.locator('#sCount').innerText();
  const wording = () => JSON.parse(fs.readFileSync(path.join(films, 'wording.json'), 'utf8')).items.r;
  const settle = () => page.waitForTimeout(700);
  await page.goto(url);
  await page.reload();
  await page.goto(url + '#/r');
  await page.locator('.sl').first().waitFor();
  await made();
  assert.equal(await page.locator('.sl').count(), 31);
  assert.deepEqual(log().map((x) => x.text).slice(0, 3), [said(0), said(1), 'Meet Ah-ya today.'], 'in order, said the way the script says to');
  assert.equal(await page.locator('.sl button:visible').count(), 0, 'at rest the script is only text');
  assert.equal(await count(), '0 of 3');
  await page.locator('#sPlay').click();
  await page.waitForFunction(() => document.querySelector('.sl.on')?.dataset.id === 'r1', null, { timeout: 8000 });
  await page.locator('#sPlay').click();
  // next change: it opens and speaks by itself; Enter keeps it and goes to the one after
  await page.locator('body').press('n');
  assert.equal(await opened(), 'r2');
  await page.locator('.ver .pl.playing').waitFor();
  assert.deepEqual(await page.locator('.ver small').allInnerTexts(), ['Old', 'New']);
  assert.equal(await page.locator('.ver .isnt').first().innerText(), 'use');
  assert.match(await page.locator('.vcard .why').innerText(), /A name is warmer/);
  await page.locator('body').press('Enter');
  await page.waitForFunction(() => document.querySelector('.sl.opened')?.dataset.id === 'r3');
  assert.equal(await count(), '1 of 3');
  assert.equal(await line(2).locator('ins, del').count(), 0, 'a decided line loses its marks');
  assert.deepEqual(await page.locator('.ver small').allInnerTexts(), ['Cut', 'Keep it']);
  await page.locator('#toast button', { hasText: 'undo' }).click();
  assert.equal(await opened(), 'r2');
  await page.locator('body').press('Escape');
  assert.equal(await page.locator('.vcard:visible').count(), 0);
  // words are changed where they stand; a version only once heard; Esc takes it back
  await line(5).click();
  const words = page.locator('.ver .say').first();
  await words.fill('Changed and thought better of.');
  await words.press('Escape');
  assert.equal(await words.innerText(), said(5));
  await words.fill(`${said(5)} Truly.`);
  assert.equal(await page.locator('.ver').count(), 1);
  await page.reload();
  await page.locator('.sl').first().waitFor();
  await made();
  await line(5).click();
  assert.equal(await page.locator('.ver .say').first().innerText(), `${said(5)} Truly.`, 'typing survives a reload');
  await page.locator('.ver .pl').first().click();
  await ver('You').waitFor();
  await settle();
  assert.deepEqual(wording().r5.earlier, [`${said(5)} Truly.`]);
  assert.equal(wording().r5.own, '', 'heard is not chosen');
  assert.ok(log().some((x) => x.text === `${said(5)} Truly.`));
  await ver('You').locator('.isnt').click();
  await settle();
  assert.equal(wording().r5.own, `${said(5)} Truly.`);
  assert.match(run('answers', 'T'), /line r5\s+own wording[\s\S]*now: Spoken line number 5 of the made-up reading\. Truly\./);
  assert.equal(await line(5).innerText(), `${said(5)} Truly.`);
  // ask: a talk in the side; the answer arrives by itself with words to hear and use; choosing settles it
  await line(9).click();
  await page.locator('#sTxt').fill('why green?');
  await page.locator('#sAskBtn').click();
  await page.locator('.note.picked').waitFor();
  assert.equal(await count(), '1 of 3', 'talking decides nothing');
  await page.locator('#sTxt').fill('half typed');
  const nid = run('notes', 'T').match(/#(\d+)[^\n]*\n(?:.*\n)*?.*on line r9/)[1];
  run('reply', 'T', 'r', nid, 'The pond is green.', '--wording', 'The boat is moss green.', '--as', 'Writer');
  await ver('Writer').waitFor({ timeout: 9000 });
  assert.equal(await page.locator('#sTxt').inputValue(), 'half typed');
  await page.locator('#sTxt').fill('');
  assert.equal(await page.locator('.note.picked .label.approved').count(), 0, 'not settled');
  assert.match(await page.locator('.note.picked .earlier').innerText(), /1 earlier/);
  await ver('Writer').locator('.isnt').click();
  await page.waitForTimeout(1200);
  assert.equal(wording().r9.own, 'The boat is moss green.');
  assert.match(run('notes', 'T', '--status', 'approved'), /why green\?/);
  // "use this" on a proposal that repeats the reviewer's own words is theirs
  await line(11).click();
  await page.locator('#sTxt').fill('Spoken line number 11 of our made-up reading.');
  await page.locator('#sAskBtn').click();
  await page.locator('.note.picked').waitFor();
  const n2 = run('notes', 'T').match(/#(\d+)[^\n]*\n(?:.*\n)*?.*on line r11/)[1];
  run('reply', 'T', 'r', n2, 'Yes.', '--wording', 'Spoken line number 11 of our made-up reading!', '--as', 'Writer');
  await page.waitForFunction(() => [...document.querySelectorAll('.ver small')].some((e) => e.textContent === 'Writer'), null, { timeout: 9000 });
  await ver('Writer').locator('.isnt').click();
  await page.waitForTimeout(1200);
  await line(11).click();
  assert.equal(await page.locator('.ver.on small').innerText(), 'You');
  await page.locator('body').press('Escape');
  // the rest, a pause, and what a reload keeps
  await page.locator('#sRest').click();
  await page.waitForFunction(() => document.getElementById('sCount').textContent === '3 of 3');
  await line(7).hover();
  await line(7).locator('.gapat').click();
  await line(7).locator('.pausepick button', { hasText: /^2$/ }).click();
  await settle();
  assert.equal(wording().r7.pause_before, 2);
  await page.locator('.sl[data-id=r4]').click();
  await page.locator('.sl[data-id=r4] .pausepick button', { hasText: /^0\.5$/ }).click();
  await settle();
  assert.equal(wording().r4.secs, 0.5);
  const before = log().length;
  await page.reload();
  await page.locator('.sl').first().waitFor();
  await made();
  assert.equal(log().length, before, 'what was made is kept');
  assert.match(await line(7).locator('.gapat').innerText(), /pause 2 s/);
  const own = await page.evaluate(async () => { const r = await fetch('api/voice/r', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, line: 'ra', which: 'new' }) }); return [r.status, (await r.arrayBuffer()).byteLength]; });
  assert.ok(own[0] === 200 && own[1] > 80000, `a line's own recording is played (${own})`);
  // the side hidden is the clean page to read
  await page.locator('body').press('s');
  assert.equal(await page.locator('.side:visible').count(), 0);
  assert.equal(await page.locator('.sl del, .sl ins, .sl .sign').count(), 0);
  await page.locator('body').press('s');
  // the voice goes away: say so; the text and the choices go on working
  fs.writeFileSync(down, '');
  await line(13).click();
  await page.locator('.ver .say').first().fill('Typed while the voice is away.');
  await page.locator('.ver .isnt, .ver .is').first().click();
  await page.locator('#sVoice', { hasText: "isn't answering" }).waitFor({ timeout: 20000 });
  await settle();
  assert.equal(wording().r13.own, 'Typed while the voice is away.');
  fs.rmSync(down);
  await page.locator('#sVoice').waitFor({ state: 'hidden', timeout: 30000 });
  // a proposal put on a line nobody talked about: a dot, it is now to decide, change › stops there, nothing is chosen
  run('propose', 'T', 'r', 'r15', '--wording', 'A better line fifteen.', '--why', 'It is shorter.', '--as', 'Writer');
  run('propose', 'T', 'r', 'r17', '--pause-before', '1.5', '--why', 'Let it land.', '--as', 'Writer');
  await page.reload();
  await page.locator('.sl').first().waitFor();
  await made();
  assert.equal(await page.locator('.sl[data-id=r15] .sign.answered').count(), 1);
  assert.equal(await count(), '3 of 5');
  await line(13).click();
  await page.locator('body').press('n');
  assert.equal(await opened(), 'r15');
  assert.equal(await page.locator('.ver.on').count(), 0, 'nothing is chosen for the reviewer');
  assert.match(await page.locator('.vcard .why').first().innerText(), /It is shorter/);
  await ver('Writer').locator('.isnt').click();
  await page.waitForFunction(() => document.querySelector('.sl.opened')?.dataset.id === 'r17');
  assert.equal(wording().r15.own, 'A better line fifteen.');
  await page.locator('.ver', { hasText: 'pause 1.5 s' }).locator('.isnt').click();
  await page.waitForFunction(() => document.getElementById('sCount').textContent === '5 of 5');
  assert.equal(wording().r17.pause_before, 1.5);
  // a reply carries the thing itself: sounds and pictures, choices, a link with a way back, how to say a line
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=green:s=320x180', '-frames:v', '1', path.join(films, 'pic.png')]);
  await line(19).click();
  await page.locator('#sTxt').fill('how do you say it?');
  await page.locator('#sAskBtn').click();
  await page.locator('.note.picked').waitFor();
  const n3 = run('notes', 'T').match(/#(\d+)[^\n]*\n(?:.*\n)*?.*on line r19/)[1];
  run('reply', 'T', 'r', n3, 'Listen to both.', '--attach', `one=${path.join(films, 'knock.wav')}`, '--attach', `two=${path.join(films, 'knock.wav')}`,
    '--attach', path.join(films, 'pic.png'), '--choices', 'one | two | neither', '--see', 't-1', '--say-as', 'Spoh-ken line nineteen.', '--as', 'Writer');
  await page.locator('.att.sound').nth(1).waitFor({ timeout: 9000 });
  await page.locator('.att.sound .pick', { hasText: 'two' }).click();
  await page.locator('.pick.on', { hasText: 'two' }).waitFor();
  assert.match(run('answers', 'T'), /r#\d+\.0\s+two/);
  await page.locator('.att.picture img').click();
  await page.locator('.lightbox img').click();
  assert.equal(await page.locator('.lightbox').count(), 0);
  await page.locator('.att.sayas .pick').click();
  await page.locator('.att.sayas .pick.on').waitFor();
  assert.equal(wording().r19.say_as, 'Spoh-ken line nineteen.');
  assert.equal(wording().r19.own, '', 'how to say it is not other words');
  await page.waitForTimeout(1000);
  assert.ok(log().some((x) => x.text === 'Spoh-ken line nineteen.' && x.exact));
  assert.equal(await line(19).locator('p.words').innerText(), said(19));
  await line(19).click();
  await page.locator('.see-item').click();
  await page.locator('.sl', { hasText: 'This is t-1.' }).waitFor();
  await page.locator('#backTo').click();
  await page.locator('.sl.opened[data-id=r19]').waitFor();
  // chosen means settled; the talks stand in the script's order; the name and a title are the project's
  await page.locator('#filt [data-f=pend]').click();
  const cards = () => page.locator('.note .ntext').allInnerTexts();
  await line(19).click();
  assert.equal(await page.locator('.note.picked .label.approved').count(), 1, 'a line with a choice is settled');
  await page.locator('body').press('Escape');
  await page.locator('#sVers').waitFor({ state: 'hidden' });
  assert.ok(!(await cards()).some((t) => /Listen to both|how do you say/.test(t)), `not under To do: ${await cards()}`);
  await line(21).click();
  await page.locator('#sTxt').fill('is this right?');
  await page.locator('#sAskBtn').click();
  await page.locator('.note.picked', { hasText: 'is this right?' }).waitFor();
  await page.locator('.ver .isnt, .ver .is').first().click();
  await settle();
  run('agent', 'T', 'Robin');
  run('name', 'T', 't-2', 'The second part');
  await page.reload();
  await page.locator('.sl').first().waitFor();
  assert.ok((await cards()).includes('is this right?'), 'an unanswered question stays to do');
  assert.match(await page.locator('#sTxt').getAttribute('placeholder'), /Robin/);
  await line(1).click();
  await page.locator('#sTxt').fill('asked last, on an early line?');
  await page.locator('#sAskBtn').click();
  await page.locator('.note.picked').waitFor();
  await page.locator('body').press('Escape');
  await page.locator('#sVers').waitFor({ state: 'hidden' });
  const order = await cards();
  assert.ok(order.indexOf('asked last, on an early line?') < order.indexOf('is this right?'), `in the order of the script: ${order}`);
  await page.goto(url + '#/t-2');
  await page.locator('h1', { hasText: 'The second part' }).waitFor();
  // parts lead to each other
  await page.goto(url + '#/t-1');
  await page.locator('.sl', { hasText: 'This is t-1.' }).waitFor();
  await page.locator('#sNextPart').click();
  await page.locator('.sl', { hasText: 'This is t-2.' }).waitFor();
  await page.locator('#sPrevPart').click();
  await page.locator('.sl', { hasText: 'This is t-1.' }).waitFor();
  // a film's note does the same, and a long talk there opens at its last word
  for (const word of ['first', 'second']) run('reply', 'T', 'f', '1', `The ${word} word.`);
  run('reply', 'T', 'f', '1', 'The last word, with a picture.', '--attach', path.join(films, 'pic.png'), '--choices', 'yes | no');
  await page.goto(url + '#/f');
  await page.locator('.note .ntext').first().click();
  await page.locator('.note.picked .earlier', { hasText: '2 earlier' }).waitFor({ timeout: 9000 });
  assert.equal(await page.locator('.note.picked .reply').count(), 1);
  await page.locator('.note.picked .pick', { hasText: 'yes' }).click();
  await page.locator('.note.picked .pick.on').waitFor();
  assert.match(run('answers', 'T'), /f#1\.2\s+yes/);
  assert.equal(await page.locator('.note.picked .att.picture img').evaluate(async (i) => { await i.decode(); return i.naturalWidth; }), 320);
  await page.locator('.note.picked .earlier').click();
  assert.equal(await page.locator('.note.picked .reply').count(), 3);
  // an offer in a note is not lost: the folded card shows it, the list asks, a link opens it
  run('take', 'T', 'f', '1', 'Writer');
  run('reply', 'T', 'f', '1', 'Which one?', '--attach', `one=${path.join(films, 'knock.wav')}`, '--choices', 'one | two', '--as', 'Writer');
  const ask = page.locator('.ask-i', { hasText: 'Which one?' });
  await page.goto(url);
  await page.reload();
  await ask.waitFor();
  assert.deepEqual(await ask.locator('.choices button').allInnerTexts(), ['one', 'two']);
  assert.match(await ask.locator('.me').innerText(), /^at \d+:\d\d$/);
  assert.match(await ask.locator('.th').getAttribute('style'), /thumb/);
  const link = run('reply', 'T', 'f', '1', 'Something else, later.', '--as', 'Writer').match(/http\S+#\/f\/note\/1/);
  assert.ok(link, 'reply prints a link to the note');
  await page.reload();
  await page.locator('#inbox').waitFor({ state: 'attached' });
  await page.waitForTimeout(1500);
  assert.equal(await ask.count(), 0, 'a newer reply without choices settles it');
  await page.goto(url + '#/f');
  const card = page.locator('.note[data-id="1"]');
  await card.locator('.peek .att.sound .pl').waitFor();
  assert.match(await card.innerText(), /new answer/);
  assert.doesNotMatch(await card.innerText(), /is on it/);
  assert.equal(await card.locator('.peek .pick').count(), 2);
  assert.equal(await card.evaluate((e) => e.classList.contains('picked')), false, 'shown without being opened');
  await page.goto(url);
  await page.goto(url + '#/f/note/1');
  await page.locator('.note[data-id="1"].picked').waitFor();
  assert.equal(await card.locator('.reply').count(), 2, 'folded to the last word and the waiting offer');
  assert.doesNotMatch(await card.innerText(), /new answer/);
  await card.locator('.pick', { hasText: 'two' }).click();
  await card.locator('.pick.on').waitFor();
  await page.goto(url);
  await page.reload();
  await page.locator('#olderList, #inbox, #hero').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(1500);
  assert.equal(await ask.count(), 0, 'answered: no longer asked');
  // answered on the list itself; and a note fixed or approved asks nothing
  run('reply', 'T', 'f', '1', 'And now?', '--choices', 'left | right', '--as', 'Writer');
  const now = page.locator('.ask-i', { hasText: 'And now?' });
  await page.reload();
  await now.locator('button', { hasText: 'left' }).click();
  await now.waitFor({ state: 'detached' });
  assert.match(run('answers', 'T'), /f#1\.\d\s+left/);
  run('reply', 'T', 'f', '1', 'One more?', '--choices', 'up | down', '--as', 'Writer');
  const more = page.locator('.ask-i', { hasText: 'One more?' });
  await page.reload();
  await more.waitFor();
  run('status', 'T', 'f', '1', 'approved');
  await page.reload();
  await page.locator('#inbox').waitFor({ state: 'attached' });
  await page.waitForTimeout(1500);
  assert.equal(await more.count(), 0);
  // a storyboard read along: a band a shot, lit both ways, a silent shot as a gap, the shot of the moment, a note on a picture
  for (const [n, c] of [['a', 'red'], ['b', 'blue'], ['c', 'green'], ['d', 'gray']]) execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=${c}:s=640x290`, '-frames:v', '1', path.join(films, `${n}.png`)]);
  fs.copyFileSync(path.join(films, 'r_v1.wav'), path.join(films, 'b_v1.wav'));
  fs.writeFileSync(path.join(films, 'b_v1.script.json'), JSON.stringify({ lang: 'en',
    shots: [{ id: '1', title: 'Red', images: ['a.png'], secs: 1 }, { id: '2', title: 'Blue', images: ['b.png', 'c.png'], secs: 30 }, { id: '3', title: 'Silent', images: ['d.png'], secs: 2.1 }],
    lines: [{ id: 'b1', kind: 'say', text: 'A sentence that goes on for quite a long while over the red picture.', shots: ['1'] }, { id: 'b2', kind: 'say', text: 'This one runs from red into blue.', shots: ['1', '2'] }, { id: 'b3', kind: 'say', text: 'Blue now.', shots: ['2'] }] }));
  await page.goto(url + '#/b');
  await page.reload();
  await page.locator('.shotband').nth(2).waitFor();
  await made();
  const board = (n) => page.locator(`.board[data-shot="${n}"]`);
  assert.equal(await page.locator('.shotband').count(), 3);
  assert.equal(await board(2).locator('img').count(), 2);
  assert.match(await page.locator('.shotband').nth(2).innerText(), /no words, 2\.1 s/);
  assert.match(await board(1).locator('.over').innerText(), /longer than the picture/);
  assert.equal(await board(2).locator('.over').innerText(), '');
  assert.equal(await page.locator('#sScreen:visible').count(), 0, 'nothing more at rest');
  await page.locator('.sl[data-id=b2]').hover();
  assert.equal(await page.locator('.board.lit').count(), 2);
  await board(2).hover();
  assert.deepEqual(await page.locator('.sl.lit').evaluateAll((x) => x.map((e) => e.dataset.id)), ['b2', 'b3']);
  await page.locator('#sPlay').click();
  await page.locator('#sScreen img').waitFor();
  assert.match(await page.locator('#sScreen img').getAttribute('src'), /a\.png/);
  assert.equal(await page.locator('.board.now').getAttribute('data-shot'), '1');
  await page.locator('#sPlay').click();
  await board(2).click();
  assert.equal(await page.locator('#sAt').innerText(), 'shot 2');
  const c = await page.locator('#sScreen canvas').boundingBox();
  await page.mouse.move(c.x + 20, c.y + 20); await page.mouse.down(); await page.mouse.move(c.x + 120, c.y + 60, { steps: 4 }); await page.mouse.up();
  await page.locator('#sTxt').fill('the river should be wider');
  await page.locator('#sAskBtn').click();
  await page.locator('.note.picked .nimg').waitFor();
  assert.match(await page.locator('.note.picked').innerText(), /shot 2/);
  assert.match(run('notes', 'T'), /the river should be wider[\s\S]*on shot 2: Blue/);
  // the page changed on the server: it says so
  await page.route('**/api/project', async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, json: { ...(await r.json()), app: 'changed' } }); });
  await page.locator('#newApp', { hasText: 'new version of this page' }).waitFor({ timeout: 20000 });
  assert.deepEqual(errors, []);
  console.log('ok: frame number, poster, picture while loading, zoomed sheet and film, before and after, script');
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
