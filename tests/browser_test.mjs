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

  // a sound with its script: the line being spoken is lit, taps are kept, a hand on the text stops the following
  await page.unroute('**/media/c/1');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:d=80', path.join(films, 's_v1.mp3')]);
  const lines = Array.from({ length: 40 }, (_, i) => ({ id: `l${i}`, t0: i * 2, t1: i * 2 + 1.8, kind: 'say', scene: i < 20 ? 'a' : 'b', speaker: i === 7 || i === 8 ? 'Frog' : 'Teller', text: `Made-up sentence number ${i} about a paper boat.` }));
  lines[2].text = 'Những chiếc thuyền giấy đã trôi về đâu? Ở lại nhé, đừng vội.';
  Object.assign(lines[6], { text: 'Ếch ngồi đợi ở bờ suối.', parts: [['=', 'Ếch ngồi đợi ở'], ['-', 'gốc cây.'], ['+', 'bờ suối.']] });
  Object.assign(lines[5], { text: 'The boat is green.', parts: [['=', 'The boat is'], ['-', 'red.'], ['+', 'green.']], why: 'Green reads better.' });
  lines[9] = { id: 'l9', t0: 18, kind: 'cut', scene: 'a', parts: [['-', 'A line that went away.']], why: 'Said twice.' };
  Object.assign(lines[30], { text: 'It sails on.', parts: [['=', 'It'], ['-', 'floats'], ['+', 'sails'], ['=', 'on.']] });
  fs.writeFileSync(path.join(films, 's_v1.script.json'), JSON.stringify({ title: 'Boat', lang: 'en', scenes: [{ id: 'a', name: 'The pond', t: 0 }, { id: 'b', name: 'The river', t: 40 }], lines }));
  await page.goto(url);
  await page.reload();
  await page.goto(url + '#/s');
  await page.locator('.sl').first().waitFor();
  assert.deepEqual(await page.locator('.swho').allInnerTexts(), ['Frog'], 'a name only where the voice changes, never the narrator');
  assert.equal(await page.locator('.sl[data-id=l9] [data-v=old]').innerText(), 'bring it back');
  const lit = () => page.locator('.sl.on').getAttribute('data-id');
  const at = () => page.evaluate(() => +document.getElementById('sTime').textContent.split(/[:/ ]+/)[1]);
  await page.locator('#sPlay').click();
  await page.waitForTimeout(2600);
  assert.equal(await lit(), 'l1', 'the line being spoken is lit');
  await page.locator('.sl[data-id=l12] .words').click();
  await page.waitForTimeout(1200);
  assert.equal(await lit(), 'l12', 'a click on a line plays from there');
  const third = () => page.evaluate(() => { const b = document.getElementById('sScroll').getBoundingClientRect(), r = document.querySelector('.sl.on').getBoundingClientRect(); return (r.top - b.top) / b.height; });
  assert.ok(Math.abs((await third()) - 1 / 3) < 0.08, 'the spoken line stays a third down');
  await page.locator('#sPlay').click();
  await page.locator('#sNext').click();
  await page.waitForTimeout(800);
  assert.equal(await page.locator('.sl.at').getAttribute('data-id'), 'l30', 'next change');
  await page.locator('body').press('p');
  await page.waitForTimeout(800);
  assert.equal(await page.locator('.sl.at').getAttribute('data-id'), 'l9', 'previous change, by key');
  await page.locator('.sl[data-id=l5] [data-v=old]').click();
  await page.locator('.sl[data-id=l5] [data-v=old].on').waitFor();
  await page.locator('.sl[data-id=l9] [data-v=discuss]').click();
  await page.locator('.talk textarea').fill('bring it back');
  await page.locator('.talk .send').click();
  await page.locator('.sl[data-id=l9] .msg').waitFor();
  assert.equal(await page.locator('#sCount').innerText(), '1 of 4 looked at', 'talking about a line decides nothing');
  await page.locator('#sRest').click();
  await page.locator('#sCount', { hasText: '3 of 4' }).waitFor();
  await page.reload();
  await page.locator('.sl[data-id=l5] [data-v=old].on').waitFor();
  assert.equal(await page.locator('.sl[data-id=l9] [data-v=good].on').count(), 0, 'a noted line is not marked good with the rest');
  const run = (...a) => execFileSync('python3', ['-m', 'retake', ...a], { env }).toString();
  assert.match(run('answers', 'T'), /line l5\s+keep the old/);
  assert.match(run('notes', 'T'), /bring it back[\s\S]*on line l9: A line that went away\./);
  // the answer arrives by itself, marked new, with words to hear and use; typing is not disturbed meanwhile
  await page.locator('.sl[data-id=l9] .bubble').click();
  await page.locator('.talk textarea').fill('half typed');
  const nid = run('notes', 'T').match(/#(\d+)[^\n]*\n(?:.*\n)*?.*on line l9/)[1];
  run('reply', 'T', 's', nid, 'It was said twice.', '--wording', 'A line that came back.', '--as', 'Writer');
  await page.locator('.talk .msg.them').waitFor({ timeout: 8000 });
  assert.equal(await page.locator('.talk textarea').inputValue(), 'half typed');
  assert.equal(await page.locator('.sl[data-id=l9] .bubble.new').innerText(), '2');
  assert.match(run('notes', 'T'), /proposed: A line that came back\./);
  await page.locator('.talk textarea').fill('yes, thank you');
  await page.locator('.talk .send').click();
  await page.locator('.talk .msg').nth(2).waitFor();
  assert.match(run('notes', 'T'), /yes, thank you/);
  await page.locator('.talk .settle').click();
  await page.locator('.talk .settled').waitFor();
  await page.locator('.sl[data-id=l9] .bubble').click();
  await page.locator('.sl[data-id=l2] .words').hover();
  assert.ok(await page.locator('.sl[data-id=l2] [data-v=discuss]').isVisible(), 'every line can be talked about');
  await page.locator('#sClean').click();
  assert.equal(await page.locator('.sl del, .sl.cut, [data-v=good]').count(), 0, 'clean shows only the new words');
  await page.locator('#sChanges').click();
  await page.locator('.sl[data-id=l20] .words').click();
  await page.waitForTimeout(900);
  await page.locator('#sScroll').hover();
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(400);
  const top = await page.evaluate(() => document.getElementById('sScroll').scrollTop);
  await page.waitForTimeout(3000);
  assert.equal(await page.evaluate(() => document.getElementById('sScroll').scrollTop), top, 'a hand on the text stops the following');
  await page.locator('#sFollow').click();
  await page.waitForTimeout(900);
  assert.ok(Math.abs((await third()) - 1 / 3) < 0.08, 'Follow brings it back');
  // the same kind of script with no recording: read aloud live
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=8000:cl=mono', '-t', '0.1', path.join(films, 'r_v1.wav')]);
  const said = (i) => `Spoken line number ${i} of the made-up reading.`;
  const script = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, kind: 'say', scene: 'a', text: said(i) }));
  Object.assign(script[2], { text: 'Meet A-ya today.', say_as: 'Meet Ah-ya today.', parts: [['=', 'Meet'], ['-', 'Bo'], ['+', 'A-ya'], ['=', 'today.']] });
  script[3] = { id: 'r3', kind: 'cut', scene: 'a', text: 'This one was taken out.' };
  script[4] = { id: 'r4', kind: 'pause', scene: 'a', secs: 2, text: '' };
  script.push({ id: 'ra', kind: 'sound', scene: 'a', text: 'A voice from outside.', audio: 'knock.wav' }, { id: 'rq', kind: 'sound', scene: 'a', text: 'Quiet.', secs: 3 });
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=500:d=2', path.join(films, 'knock.wav')]);
  for (const n of ['t-1', 't-2']) {
    fs.copyFileSync(path.join(films, 'r_v1.wav'), path.join(films, `${n}_v1.wav`));
    fs.writeFileSync(path.join(films, `${n}_v1.script.json`), JSON.stringify({ lang: 'en', lines: [{ id: 'x', kind: 'say', text: `This is ${n}.` }] }));
  }
  fs.writeFileSync(path.join(films, 'r_v1.script.json'), JSON.stringify({ title: 'Read', lang: 'en', scenes: [{ id: 'a', name: 'One' }], lines: script }));
  const hearingLine = async (id) => {
    const r = await page.evaluate(async (id) => {
      const x = await fetch('api/voice/r', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, line: id, which: 'new' }) });
      return [x.status, (await x.arrayBuffer()).byteLength];
    }, id);
    assert.ok(r[0] === 200 && r[1] > 80000, `the line's own recording is played (${r})`);
  };
  const log = () => fs.readFileSync(asked, 'utf8').trim().split('\n').map(JSON.parse);
  const made = () => page.waitForFunction(() => !document.getElementById('sMade').textContent, null, { timeout: 60000 });
  await page.goto(url);
  await page.reload();
  await page.goto(url + '#/r');
  await page.locator('.sl').first().waitFor();
  await made();
  assert.equal(await page.locator('.sl').count(), 14);
  assert.equal(await page.locator('#sPrevPart:not([hidden]), #sNextPart:not([hidden])').count(), 0);
  assert.deepEqual(log().map((x) => x.text).slice(0, 3), [said(0), said(1), 'Meet Ah-ya today.'], 'in order, said the way the script says to');
  await page.locator('#sPlay').click();
  await page.waitForTimeout(700);
  assert.equal(await lit(), 'r0');
  await page.waitForFunction(() => document.querySelector('.sl.on')?.dataset.id === 'r1', null, { timeout: 8000 });
  await page.locator('.sl[data-id=r8] .words').click();
  await page.waitForTimeout(500);
  assert.equal(await lit(), 'r8');
  await page.locator('#sPlay').click();
  const hearing = (sel) => Promise.all([page.waitForResponse((r) => r.url().includes('/api/voice/') && r.ok()), page.locator(sel).click()]);
  await hearing('.sl[data-id=r2] [data-w=old]');
  assert.equal(log().at(-1).text, 'Meet Bo today.');
  await hearing('.sl[data-id=r3] .hear');
  assert.equal(log().at(-1).text, 'This one was taken out.');
  await page.locator('.sl[data-id=r5] .words').click();
  await page.locator('.sl[data-id=r5] [data-v=edit]').click();
  await page.locator('.sl > .write textarea').fill('My own words for this one.');
  await hearing('.sl > .write [data-v=hear]');
  assert.equal(log().at(-1).text.length > 0, true);
  assert.ok(log().some((x) => x.text === 'My own words for this one.'), 'the new wording is spoken before it is saved');
  await page.locator('.sl > .write .ok').click();
  await page.locator('.sl[data-id=r5] .words.yours').waitFor();
  await page.locator('.sl[data-id=r7] .words').click();
  await page.locator('.sl[data-id=r7] [data-v=edit]').click();
  await page.locator('.sl > .write textarea').fill(`${said(7)} [why this?]`);
  await page.locator('.sl > .write .askit').click();
  await page.locator('.sl[data-id=r7] .msg').waitFor();
  assert.equal(await page.locator('.sl[data-id=r7] .msg span').innerText(), 'why this?');
  assert.equal(await page.locator('.sl[data-id=r7] .write textarea, .sl[data-id=r7] .words.yours').count(), 1, 'only the discussion box stays: nothing was reworded');
  assert.match(run('answers', 'T'), /line r5\s+own wording[\s\S]*now: My own words for this one\./);
  await page.locator('.sl[data-id=r5] .words').click();
  await page.locator('.sl[data-id=r5] [data-v=again]').click();
  await page.locator('.sl[data-id=r5] [data-v=prev]').waitFor();
  await page.waitForTimeout(1500);
  assert.equal(log().at(-1).seed, 2, 'another take');
  const before = log().length;
  await page.reload();
  await page.locator('.sl').first().waitFor();
  await made();
  assert.equal(log().length, before, 'what was made is kept');
  fs.writeFileSync(down, '');
  await page.locator('.sl[data-id=r6] .words').click();
  await page.locator('.sl[data-id=r6] [data-v=edit]').click();
  await page.locator('.sl > .write textarea').fill('Typed while the voice is away.');
  await page.locator('.sl > .write .ok').click();
  await page.locator('#sVoice', { hasText: "isn't answering" }).waitFor({ timeout: 15000 });
  await page.locator('.sl[data-id=r6] .words.yours').waitFor();
  fs.rmSync(down);
  await page.locator('#sVoice').waitFor({ state: 'hidden', timeout: 30000 });
  await page.locator('.sl[data-id=rq]').click();      // a quiet of its own length, after the recording's two seconds
  const starts = () => page.evaluate(() => document.getElementById('sTime').textContent.split(' / '));
  const secs = (s) => s.split(':').reduce((a, b) => a * 60 + +b, 0);
  const [from, whole] = await starts();
  assert.equal(secs(whole) - secs(from), 3, 'a sound line keeps its seconds of quiet');
  await page.locator('#sPlay').click();
  await hearingLine('ra');
  await page.goto(url + '#/t-1');
  await page.locator('.sl', { hasText: 'This is t-1.' }).waitFor();
  await page.locator('#sNextPart').click();
  await page.locator('.sl', { hasText: 'This is t-2.' }).waitFor();
  await page.locator('#sPrevPart').click();
  await page.locator('.sl', { hasText: 'This is t-1.' }).waitFor();
  assert.deepEqual(errors, []);
  console.log('ok: frame number, poster, picture while loading, zoomed sheet and film, before and after, script');
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
