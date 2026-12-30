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
const env = { ...process.env, RETAKE_HOME: path.join(tmp, 'home'), PYTHONPATH: repo };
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
  await page.addInitScript(() => localStorage.setItem('retake-author', 'T'));
  let slow = false;
  await page.route('**/media/**', async (route) => { if (slow) await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.goto(url + '#/f');
  await page.locator('#poster:not([hidden])').waitFor();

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
  console.log('ok: frame number, poster, picture while loading, zoomed sheet and film, before and after');
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
