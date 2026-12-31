// With the showroom dev server running, node bos/test/workspace-docs-writing.mjs <workspace.html URL>
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox', '--disable-gpu'] })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const target = new URL(process.argv[2])
  target.searchParams.set('fresh', '')
  target.hash = '/docs'
  await page.goto(target.href, { waitUntil: 'commit' })
  await page.waitForSelector('.ws-doc-search input', { timeout: 60000 })
  await page.getByRole('button', { name: 'New page', exact: true }).last().click()
  const editor = page.locator('.bn-editor[contenteditable=true]').first()
  await editor.locator('.bn-inline-content').first().click()
  const url = 'https://harbourandsalt.example/'
  const paste = () => editor.evaluate((el, text) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', text)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  }, url)
  for (const key of ['Escape', 'Control+z', 'offline']) {
    if (key === 'offline') await page.context().setOffline(true)
    await paste()
    if (key !== 'offline') {
      await editor.locator('.ws-ln').waitFor()
      await page.keyboard.press(key)
    }
    assert.equal((await editor.innerText()).trim(), url, key)
    assert.equal(await page.evaluate(() => getSelection().anchorOffset), url.length)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Backspace')
  }
  await page.context().setOffline(false)
  await page.keyboard.press('/')
  const options = page.locator('.ws-slash [role=option]')
  await options.first().waitFor()
  for (const [index, title] of ['Meeting notes', 'One to one', 'Decision'].entries()) {
    assert.ok((await options.nth(index).innerText()).startsWith(title))
  }
  await page.keyboard.press('Enter')
  await editor.getByText('Who does what', { exact: true }).waitFor()
  await page.keyboard.press('Control+z')
  assert.equal((await editor.innerText()).trim(), '')
  console.log('Paste, Escape, Undo, offline, slash order and whole-page Undo passed')
} finally { await browser.close() }
