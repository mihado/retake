// Run against the private test copy, with a logged fake voice and its own project token.
// RETAKE_ENGLISH_VOICE=1 on the server exercises English voice; unset checks the two-word notice.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const url = process.env.RETAKE_TEST_URL;
const line = 'p2-002';
const vi = 'Chữ thử để kiểm tra.';
const en = 'A separate English edit.';
const note = 'A note that stays open.';
const englishVoice = process.env.RETAKE_ENGLISH_VOICE === '1';
const page = await browser.newPage();
const errors = [];
const calls = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => {
  if (r.url().includes('/api/voice/')) calls.push(r.postDataJSON());
});
await page.addInitScript(() => { if (!localStorage.getItem('retake-author')) localStorage.setItem('retake-author', 'Language test'); });
const draft = (key, id) => `retake-draft-${key}-${id}`;
const button = (label) => page.getByRole('button', { name: label, exact: true });
const waitLang = async (label) => page.locator('.languages .on').getByText(label, { exact: true }).waitFor();
try {
  await page.goto(url + '#/script-part-2');
  // An old, single-language draft belongs to Vietnamese and is moved there, never to English.
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [draft('script-part-2', line), 'old vi draft']);
  await page.reload();
  await page.locator(`.sl[data-id="${line}"]`).waitFor();
  assert.equal(await page.locator('#sPlay').isDisabled(), false);
  // Every script part 1 to 9 has the same header switcher.
  for (let p = 1; p <= 9; p++) {
    await page.goto(`${url}#/script-part-${p}`);
    await page.locator('.languages').waitFor();
    await waitLang('Tiếng Việt');
    assert.equal(await button('English').count(), 1, `script part ${p} has the English tab`);
  }
  await page.goto(`${url}#/script-part-2`);
  const row = page.locator(`.sl[data-id="${line}"]`);
  await row.waitFor();
  assert.equal(calls.length, 0, 'no voice is preloaded');
  await row.click();
  await page.locator('#sTxt').waitFor();
  assert.equal(await page.locator('#sTxt').inputValue(), 'old vi draft');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2', line)), 'old vi draft');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2-en', line)), null);
  await page.locator('#sTxt').fill('Vietnamese note draft');
  const save = async (words, lang) => {
    await page.locator('#sVers .say[contenteditable]').last().fill(words);
    const ownKey = `retake-edits-script-part-2${lang === 'en' ? '-en' : ''}`, otherKey = `retake-edits-script-part-2${lang === 'en' ? '' : '-en'}`;
    assert.ok(await page.evaluate((k) => localStorage.getItem(k), ownKey), 'line edit is a draft in this language');
    assert.ok(!String(await page.evaluate((k) => localStorage.getItem(k), otherKey) || '').includes(words), 'and never in the other language');
    const response = page.waitForResponse((r) => r.url().includes('/api/wording/') && r.request().postDataJSON().own === words);
    await page.locator('#sVers .say[contenteditable]').last().press('Enter');
    assert.ok((await response).ok());
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), `retake-edits-script-part-2${lang === 'en' ? '-en' : ''}`), null);
    await row.filter({ hasText: words }).waitFor();
    await row.click();
  };
  await save(vi, 'vi');
  await page.locator('#sTxt').fill(note);
  await page.locator('#sAskBtn').click();
  await page.locator('#notes').getByText(note, { exact: true }).waitFor();
  await page.locator('#sTxt').fill('Vietnamese note draft');
  const count = calls.length;
  await button('English').click();
  await waitLang('English');
  await row.and(page.locator('.opened')).waitFor();
  await page.locator('#notes .carried-note').getByText(note, { exact: true }).waitFor();
  assert.equal(await page.locator('#sTxt').inputValue(), '');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2', line)), 'Vietnamese note draft');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2-en', line)), null);
  assert.equal(calls.length, count, 'switching paused text must not make a voice');
  if (!englishVoice) {
    assert.ok(await page.locator('#sPlay').isDisabled());
    assert.equal((await page.locator('#sPlay').innerText()).replace(/\s+/g, ' ').trim(), 'Voice unavailable');
    assert.ok(await page.locator('#sVers .pl').first().isDisabled());
  }
  const englishNote = 'A separate English note.';
  await page.locator('#sTxt').fill(englishNote);
  await page.locator('#sAskBtn').click();
  await page.locator('#notes').getByText(englishNote, { exact: true }).waitFor();
  await page.locator('#sTxt').fill('English note draft');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2', line)), 'Vietnamese note draft');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2-en', line)), 'English note draft');
  const englishHeard = englishVoice ? page.waitForResponse((r) => r.url().includes('/api/voice/') && r.request().postDataJSON().text === en) : null;
  await save(en, 'en');
  if (englishVoice) {
    assert.ok((await englishHeard).ok());
    assert.equal(calls.at(-1).text, en);
    assert.equal(calls.at(-1).script_lang, 'en');
  }
  await button('Tiếng Việt').click();
  await waitLang('Tiếng Việt');
  await row.and(page.locator('.opened')).filter({ hasText: vi }).waitFor();
  assert.equal(await page.locator('#sTxt').inputValue(), 'Vietnamese note draft');
  if (englishVoice) {
    const heard = page.waitForResponse((r) => r.url().includes('/api/voice/') && r.request().postDataJSON().text === vi);
    await page.locator('#sVers .pl').last().click();
    assert.ok((await heard).ok());
    assert.equal(calls.at(-1).text, vi);
    assert.equal(calls.at(-1).script_lang, undefined);
  }
  await button('English').click();
  await waitLang('English');
  await row.and(page.locator('.opened')).filter({ hasText: en }).waitFor();
  assert.equal(await page.locator('#sTxt').inputValue(), 'English note draft');
  await page.reload();
  await row.filter({ hasText: en }).waitFor();
  await page.goto(url + '#/scene-s2');
  await waitLang('English');
  await page.locator(`#bText [data-id="${line}"]`).click();
  await button('Tiếng Việt').click();
  await waitLang('Tiếng Việt');
  await page.locator(`#bText [data-id="${line}"].opened`).filter({ hasText: vi }).waitFor();
  await page.locator('#notes').getByText(note, { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => location.hash), '#/scene-s2');
  // scene-s5: switcher, same shot/line, note in both languages, drafts apart
  const beforeScene5 = calls.length;
  await page.goto(url + '#/scene-s5');
  await page.locator('.languages').waitFor();
  await waitLang('Tiếng Việt');
  assert.equal(calls.length, beforeScene5, 'opening a scene preloads no voice');
  await page.locator('.bshot[data-shot$="~S5-comes-in"]').click();
  const s5 = page.locator('#bText [data-id="p2-220"]');
  await s5.waitFor();
  await s5.click();
  const s5vi = 'S5 Vietnamese note.', s5note = 'S5 English note.';
  await page.locator('#sTxt').fill(s5vi);
  await page.locator('#sAskBtn').click();
  await page.locator('#notes').getByText(s5vi, { exact: true }).waitFor();
  await page.locator('#sTxt').fill('S5 note draft');
  await button('English').click();
  await waitLang('English');
  await page.locator('#bText [data-id="p2-220"].opened').waitFor();
  await page.locator('#notes .carried-note').getByText(s5vi, { exact: true }).waitFor();
  assert.equal(calls.length, beforeScene5, 'switching a scene makes no voice in either language');
  assert.equal(await page.evaluate(() => location.hash), '#/scene-s5');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2', 'p2-220')), 'S5 note draft');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2-en', 'p2-220')), null);
  await page.locator('#sTxt').fill(s5note);
  await page.locator('#sAskBtn').click();
  await page.locator('#notes').getByText(s5note, { exact: true }).waitFor();
  await page.locator('#sTxt').fill('S5 English draft');
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), draft('script-part-2-en', 'p2-220')), 'S5 English draft');
  await button('Tiếng Việt').click();
  await waitLang('Tiếng Việt');
  await page.locator('#bText [data-id="p2-220"].opened').waitFor();
  await page.locator('#notes .carried-note').getByText(s5note, { exact: true }).waitFor();
  await page.locator('#notes').getByText(s5vi, { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => location.hash), '#/scene-s5');
  assert.equal(await page.locator('#sTxt').inputValue(), 'S5 note draft');
  const saved = JSON.parse(fs.readFileSync(process.env.RETAKE_TEST_WORDING)).items;
  assert.equal(saved['script-part-2'][line].own, vi);
  assert.equal(saved['en:script-part-2'][line].own, en);
  const getNotes = async (lang, item = 'script-part-2') => (await (await fetch(url + `api/notes/${item}?script_lang=${lang}`)).json()).notes;
  const englishNotes = await getNotes('en'), vietnameseNotes = await getNotes('vi');
  assert.ok(englishNotes.some((n) => n.line_id === line && n.text === englishNote));
  assert.ok(!vietnameseNotes.some((n) => n.text === englishNote));
  assert.ok(vietnameseNotes.some((n) => n.line_id === line && n.text === note));
  assert.ok(!englishNotes.some((n) => n.text === note));
  assert.ok((await getNotes('en', 'scene-s5')).some((n) => n.line_id === 'p2-220' && n.text === s5note));
  assert.ok(!(await getNotes('vi', 'scene-s5')).some((n) => n.text === s5note));
  assert.ok((await getNotes('vi', 'scene-s5')).some((n) => n.line_id === 'p2-220' && n.text === s5vi));
  assert.ok(!(await getNotes('en', 'scene-s5')).some((n) => n.text === s5vi));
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
  console.log(`ok: language, line, note, scene-s5, separate drafts and wordings, voice=${englishVoice ? 'English fake voice' : 'unavailable notice'}`);
} finally {
  await browser.close();
}
