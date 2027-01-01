import assert from 'node:assert/strict'

// Run against a private Retake preview with a voiced board that has legends.
const { chromium } = await import(process.env.PLAYWRIGHT)
const browser = await chromium.launch({ executablePath: process.env.CHROME })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.route('**/*', (route) => {
    return ['GET', 'HEAD'].includes(route.request().method()) ? route.continue() : route.abort()
  })
  await page.goto(process.env.RETAKE_BOARD_URL)
  const legend = page.locator('.bdir')
  await legend.waitFor({ state: 'visible' })
  const play = page.locator('.bbar .play')
  await play.click()
  assert.equal(await play.getAttribute('aria-pressed'), 'true')
  await legend.waitFor({ state: 'visible', timeout: 3000 })

  const toggle = page.locator('.bstage').getByRole('button', { name: 'Legends', exact: true })
  await toggle.waitFor({ state: 'visible', timeout: 3000 })
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  await toggle.click()
  await legend.waitFor({ state: 'hidden' })
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  assert.equal(await play.getAttribute('aria-pressed'), 'true')
  await toggle.press('Space')
  await legend.waitFor({ state: 'visible' })
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  assert.equal(await play.getAttribute('aria-pressed'), 'true')
} finally {
  await browser.close()
}
