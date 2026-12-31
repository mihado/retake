// Run against the private test copy, with a logged fake voice and its own project token.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const url = process.env.RETAKE_TEST_URL;
const line = 'p2-002';
const vi = 'Chữ thử để kiểm tra.';
const en = 'A separate English edit.';
const note = 'A note that stays open.';
const page = await browser.newPage();
const errors = [];
const calls = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => {
  if (r.url().includes('/api/voice/')) calls.push(r.postDataJSON());
});
await page.addInitScript(() => localStorage.setItem('retake-author', 'Language test'));
try {
  await page.goto(url + '#/script-part-2');
  const row = page.locator(`.sl[data-id="${line}"]`);
  await row.waitFor();
  assert.equal(calls.length, 0, 'no voice is preloaded');
  await row.click();
  await page.locator('#sTxt').fill('Vietnamese note draft');
  const save = async (words) => {
    await page.locator('#sVers .say[contenteditable]').last().fill(words);
    const response = page.waitForResponse((r) => r.url().includes('/api/wording/') && r.request().postDataJSON().own === words);
    await page.locator('#sVers .say[contenteditable]').last().press('Enter');
    assert.ok((await response).ok());
    await row.filter({ hasText: words }).waitFor();
    await row.click();
  };
  await save(vi);
  await page.locator('#sTxt').fill(note);
  await page.locator('#sAskBtn').click();
  await page.locator('#notes').getByText(note, { exact: true }).waitFor();
  await page.locator('#sTxt').fill('Vietnamese note draft');
  const count = calls.length;
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.locator('.languages .on').getByText('English', { exact: true }).waitFor();
  await row.and(page.locator('.opened')).waitFor();
  await page.locator('#notes .carried-note').getByText(note, { exact: true }).waitFor();
  assert.equal(await page.locator('#sTxt').inputValue(), '');
  assert.equal(calls.length, count, 'switching paused text must not make a voice');
  const englishNote = 'A separate English note.';
  await page.locator('#sTxt').fill(englishNote);
  await page.locator('#sAskBtn').click();
  await page.locator('#notes').getByText(englishNote, { exact: true }).waitFor();
  await page.locator('#sTxt').fill('English note draft');
  await save(en);
  const heard = page.waitForResponse((r) => r.url().includes('/api/voice/') && r.request().postDataJSON().text === en);
  await page.locator('#sVers .pl').last().click();
  assert.ok((await heard).ok());
  assert.equal(calls.at(-1).script_lang, 'en');
  await page.getByRole('button', { name: 'Tiếng Việt', exact: true }).click();
  await row.and(page.locator('.opened')).filter({ hasText: vi }).waitFor();
  assert.equal(await page.locator('#sTxt').inputValue(), 'Vietnamese note draft');
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await row.and(page.locator('.opened')).filter({ hasText: en }).waitFor();
  assert.equal(await page.locator('#sTxt').inputValue(), 'English note draft');
  await page.reload();
  await row.filter({ hasText: en }).waitFor();
  await page.goto(url + '#/scene-s2');
  await page.locator('.languages .on').getByText('English', { exact: true }).waitFor();
  await page.locator(`#bText [data-id="${line}"]`).click();
  await page.getByRole('button', { name: 'Tiếng Việt', exact: true }).click();
  await page.locator(`#bText [data-id="${line}"].opened`).filter({ hasText: vi }).waitFor();
  await page.locator('#notes').getByText(note, { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => location.hash), '#/scene-s2');
  const saved = JSON.parse(fs.readFileSync(process.env.RETAKE_TEST_WORDING)).items;
  assert.equal(saved['script-part-2'][line].own, vi);
  assert.equal(saved['en:script-part-2'][line].own, en);
  const getNotes = async (lang) => (await (await fetch(url + `api/notes/script-part-2?script_lang=${lang}`)).json()).notes;
  const englishNotes = await getNotes('en'), vietnameseNotes = await getNotes('vi');
  assert.ok(englishNotes.some((n) => n.line_id === line && n.text === englishNote));
  assert.ok(!vietnameseNotes.some((n) => n.text === englishNote));
  assert.ok(vietnameseNotes.some((n) => n.line_id === line && n.text === note));
  assert.ok(!englishNotes.some((n) => n.text === note));
  const author = 'Queue language test';
  for (const [lang, words] of [['vi', 'Vietnamese queue'], ['en', 'English queue']]) {
    const response = await fetch(url + 'api/wording/script-part-2', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ line, own: words, author, queue: true, script_lang: lang }),
    });
    assert.ok(response.ok);
    assert.equal((await response.json()).wording[line].own, words);
  }
  for (const [lang, words] of [['vi', 'Vietnamese queue'], ['en', 'English queue']]) {
    const response = await fetch(url + `api/script/script-part-2/1?script_lang=${lang}`, { headers: { 'X-Retake-Name': encodeURIComponent(author) } });
    assert.equal((await response.json()).wording[line].own, words);
  }
  assert.deepEqual(errors, []);
  console.log('ok: language, line, note, separate drafts and wordings, English voice');
} finally {
  await browser.close();
}
