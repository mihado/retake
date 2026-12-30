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
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(300);
  const z = await page.locator('#pic').boundingBox();
  assert.ok(z.width > fitted.width * 1.5, 'the wheel zooms');
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + 220, { steps: 5 });
  await page.mouse.up();
  await page.locator('#txt').fill('here');
  await page.locator('#add').click();
  await page.locator('.note', { hasText: 'here' }).waitFor();
  const got = (await (await fetch(url + 'api/notes/sheet')).json()).notes[0].drawing[0];
  assert.ok(Math.abs(got.a[0] - (box.x + 100 - z.x) / z.width) < 0.003 && Math.abs(got.b[1] - (box.y + 220 - z.y) / z.height) < 0.003, JSON.stringify(got));
  console.log('ok: frame number, poster, picture while loading, drawing on a zoomed sheet');
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
