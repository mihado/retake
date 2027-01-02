// When the script changes under an open page: the line changes in place, the old line is "before" and never
// wears the tick; an old page's write is refused and its typed words stay a draft. Run on a fresh COPY:
//   RETAKE_TEST_URL=... RETAKE_TEST_PROJECT=COPY/films RETAKE_TEST_BOX=COPY/box RETAKE_TEST_SCRIPT=COPY/ep01-script.md
//   RETAKE_TEST_APPLY=path/ours/apply.py RETAKE_TEST_TOOLS=path/script.py node tests/undo_update.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { config } from '../ui/tests/env.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const U = process.env.RETAKE_TEST_URL, Project = process.env.RETAKE_TEST_PROJECT, Box = process.env.RETAKE_TEST_BOX;
const Script = process.env.RETAKE_TEST_SCRIPT, Apply = process.env.RETAKE_TEST_APPLY;
const Tools = process.env.RETAKE_TEST_TOOLS || `${config.repo}/tools/script.py`;
const errors = [];
const until = async (p, fn, arg, ms = 25000) => {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await p.evaluate(fn, arg)) return; await p.waitForTimeout(300); }
  throw new Error('timed out waiting for the page to take the new script');
};
const hasScript = (words) => [...document.querySelectorAll('#sVers .ver')].some((v) => v.querySelector('small')?.textContent === 'Script' && v.querySelector('.say')?.textContent.includes(words));
const apply = () => execFileSync('python3', [Apply, '--project', Project, '--script', Script, '--tools', Tools, '--out', Box], {
  env: { ...process.env, ...(process.env.RETAKE_TEST_REPO ? { PYTHONPATH: process.env.RETAKE_TEST_REPO } : {}), PYTHONDONTWRITEBYTECODE: '1' },
}).toString();
const author = (p) => p.addInitScript(() => { if (!localStorage.getItem('retake-author')) localStorage.setItem('retake-author', 'Minh'); });

try {
  // ---- one open page: type words, apply on the copy, the page updates in place
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); await author(page); page.on('pageerror', (e) => errors.push(e.stack || e.message));
  const line = 'p2-064b', old = 'Nó giòn giòn mà lại ngọt dịu. Ăn rất ngon miệng.', fresh = 'Câu mới của Minh cho thử.';
  await page.goto(U + '#/script-part-2');
  await page.locator(`.sl[data-id="${line}"]`).waitFor();
  await page.locator(`.sl[data-id="${line}"]`).click();
  const said = page.locator('#sVers .say[contenteditable]').last();
  await said.click(); await said.fill(fresh); await said.press('Enter');
  await page.locator(`.sl[data-id="${line}"]`).filter({ hasText: fresh }).waitFor();
  await page.waitForTimeout(500);
  await page.locator(`.sl[data-id="${line}"]`).click();
  await page.locator('#sTxt').fill('note stays open');
  await page.locator('#sAskBtn').click();
  await page.locator('#notes .note.picked').waitFor();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#sTxt').inputValue(), '');
  await page.locator('#sTxt').fill('half typed stays');
  const scrollBefore = await page.locator('#sScroll').evaluate((e) => e.scrollTop);
  apply();
  await until(page, hasScript, fresh);
  const rows = await page.locator('#sVers .ver').evaluateAll((list) => list.map((v) => ({
    small: v.querySelector('small')?.innerText, words: v.querySelector('.say')?.innerText,
    on: v.classList.contains('on'), pressed: v.querySelector('.mark2 button')?.getAttribute('aria-pressed'),
  })));
  assert.ok(rows.some((r) => r.small === 'Script' && r.words === fresh && r.on && r.pressed === 'true'), 'script words have the tick');
  assert.ok(rows.some((r) => r.small === 'before' && r.words === old && !r.on && r.pressed === 'false'), 'old line is before and not ticked');
  assert.ok(!rows.some((r) => r.words === old && (r.on || r.pressed === 'true')), 'no old line wears the tick');
  assert.equal(await page.locator('#sTxt').inputValue(), 'half typed stays');
  await page.locator('#notes .note.picked').waitFor();
  assert.ok(await page.locator(`.sl[data-id="${line}"].opened`).count(), 'line stays open');
  assert.equal(await page.locator('#sScroll').evaluate((e) => e.scrollTop), scrollBefore, 'place stays');
  const oldRow = page.locator('#sVers .ver', { hasText: old });
  await oldRow.locator('.mark2 button').click();
  await page.waitForTimeout(900);
  const w = JSON.parse(fs.readFileSync(Project + '/wording.json')).items['script-part-2'][line];
  assert.equal(w.own, old, 'choosing the old line saves its words themselves');
  assert.equal(await page.locator(`.sl[data-id="${line}"] .words`).innerText(), old);
  await page.locator(`.sl[data-id="${line}"]`).click();
  assert.equal(await page.locator('#sTxt').inputValue(), 'half typed stays', 'the half typed note stayed a draft');
  await ctx.close();

  // ---- two pages, one old
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const A = await ctxA.newPage(), B = await ctxB.newPage();
  for (const p of [A, B]) { await author(p); p.on('pageerror', (e) => errors.push(e.stack || e.message)); }
  const line2 = 'p2-064c', old2 = 'Bà nói măng này là bà mới đào được ở sau nhà trưa nay.', fresh2 = 'Câu mới nữa của Minh.', draft = 'nháp cũ của Minh';
  let hold = false, saw409 = null;
  await A.route('**/api/script/**', async (route) => { if (hold) return route.abort(); await route.continue(); });
  A.on('response', (r) => { if (r.url().includes('/api/wording/') && r.status() === 409) { saw409 = r.status(); hold = false; } });
  await A.goto(U + '#/script-part-2');
  await A.locator(`.sl[data-id="${line2}"]`).waitFor();
  await A.locator(`.sl[data-id="${line2}"]`).click();
  await A.locator('#sVers .say[contenteditable]').last().click();
  hold = true;
  await B.goto(U + '#/script-part-2');
  await B.locator(`.sl[data-id="${line2}"]`).waitFor();
  await B.locator(`.sl[data-id="${line2}"]`).click();
  const saidB = B.locator('#sVers .say[contenteditable]').last();
  await saidB.click(); await saidB.fill(fresh2); await saidB.press('Enter');
  await B.locator(`.sl[data-id="${line2}"]`).filter({ hasText: fresh2 }).waitFor();
  await B.waitForTimeout(500);
  await B.locator(`.sl[data-id="${line2}"]`).click();
  apply();
  await until(B, hasScript, fresh2);
  await A.locator(`.sl[data-id="${line2}"]`).click();
  const aSay = A.locator('#sVers .say[contenteditable]').last();
  await aSay.click(); await aSay.fill(draft);
  assert.ok(await A.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('retake-edits-'))), 'old page draft typed');
  await A.locator('#sVers .ver').filter({ hasText: draft }).locator('.mark2 button').click();
  await A.waitForTimeout(1200);
  assert.equal(saw409, 409, 'server refused the old page');
  await until(A, hasScript, fresh2);
  await A.locator('#sVers').getByText(draft).waitFor();
  const rowsA = await A.locator('#sVers .ver').evaluateAll((list) => list.map((v) => ({
    small: v.querySelector('small')?.innerText, words: v.querySelector('.say')?.innerText,
    on: v.classList.contains('on'), pressed: v.querySelector('.mark2 button')?.getAttribute('aria-pressed'),
  })));
  assert.ok(rowsA.some((r) => r.small === 'Script' && r.words === fresh2 && r.on && r.pressed === 'true'), 'newest script words ticked');
  assert.ok(rowsA.every((r) => !(r.words === old2 && (r.on || r.pressed === 'true'))), 'old line never ticked');
  assert.ok(rowsA.some((r) => r.words === draft && !r.on && r.pressed === 'false'), 'typed draft kept unticked');
  const saved = JSON.parse(fs.readFileSync(Project + '/wording.json')).items['script-part-2'][line2];
  assert.equal(saved.own, fresh2, 'old page did not overwrite the newer record');
  await ctxA.close(); await ctxB.close();
  assert.deepEqual(errors, []);
  console.log('ok: script updates in place, old line is before without tick, old page refused and draft kept');
} finally { await browser.close(); }
