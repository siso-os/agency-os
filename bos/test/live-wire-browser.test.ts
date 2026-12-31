// The newly wired screens as a business gets them: the built pages, the built server as its own process, a real Chromium, a phone and a desk. Pictures
// of every step go to $LIVE_WIRE_SHOTS, or beside the test's own rubbish. No error on any page, and nothing sticks out of anything.
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Browser, Page } from 'playwright-core'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { chromePath, launch } from '../bin/look/run.mjs'
import { readPictureJob } from '../workspace/src/pos-hardware/index.ts'
import { buildShop, openShop, signIn, SIZES, sticksOut, watched } from './live-wire-kit.ts'

const SHOTS = process.env.LIVE_WIRE_SHOTS ?? mkdtempSync(join(tmpdir(), 'live-wire-shots-')), HAS = !!process.env.CI || existsSync(chromePath() ?? '')
let built = '', browser: Browser
// No 3D here: without a graphics card the living ground behind the door is painted by the processor, and one sign-in at a desk took 19 seconds instead of 7.
beforeAll(async () => { if (!HAS) return; mkdirSync(SHOTS, { recursive: true }); [built, browser] = await Promise.all([process.env.LIVE_WIRE_BUILT ?? buildShop(), launch(['--disable-3d-apis'])]) }, 240_000)
afterAll(async () => { await browser?.close(); if (built && !process.env.LIVE_WIRE_BUILT) rmSync(built, { recursive: true, force: true }); if (!process.env.LIVE_WIRE_SHOTS) rmSync(SHOTS, { recursive: true, force: true }) })
/** What a camera would read out of the picture on the glass: the dark squares, each looked at in its middle. */
const squares = (page: Page, at: string) => page.locator(at).first().evaluate((svg) => { const n = Number(svg.getAttribute('viewBox')!.split(' ')[2]), wide = svg.getBoundingClientRect().width; return { n, each: wide / n } })

it.runIf(HAS).each(SIZES)('sells, shows the customer, prints and counts on a $label', async (size) => {
  const shop = await openShop(built), wrong: string[] = [], { page, context } = await watched(browser, size, wrong, size.label)
  const shot = async (name: string, of: Page = page) => { await of.waitForTimeout(300); await of.screenshot({ path: join(SHOTS, `${size.label}-${name}.png`) }); for (const one of await sticksOut(of)) wrong.push(`${name}: ${one}`) }
  const at = (hash: string) => page.goto(`${shop.url}/#/${hash}`)
  try {
    await signIn(page, shop, 'linh')
    // Something lies on the counter and the switch is off: the page gets its address, and nothing of the sale goes out for it.
    await at('till'); const tiles = page.locator('.ws-pos-tile'); await tiles.nth(0).click()
    const told = page.waitForResponse((one) => one.url().endsWith('/api/display') && one.ok()).then(async (one) => ({ sent: JSON.parse(one.request().postData() ?? '{}') as { said?: unknown }, ...((await one.json()) as { url: string }) }))
    await at('till/screen'); const { sent, url } = await told; expect(sent.said).toEqual({ stage: 'idle', basket: { lines: [] }, aside: true })
    const face = await context.newPage(); await face.goto(url); await face.locator('.ws-shown[data-stage=idle]').waitFor(); await shot('02-customer-idle', face)
    await page.getByRole('switch').first().click(); await page.locator('[data-till-screen]').waitFor(); await shot('01-screen-address'); await face.locator('.ws-shown[data-stage=cart]').waitFor()
    await at('till'); await tiles.nth(1).click(); await tiles.nth(1).click()
    await face.locator('.ws-shown[data-stage=cart] li').nth(1).waitFor(); await shot('03-customer-basket', face)
    await at('till/pay'); await page.locator('[data-tender=transfer]').click()
    await page.locator('[data-till-code="POS 1-0001"]').waitFor(); await shot('04-cashier-code')
    await face.locator('.ws-shown-qr svg').waitFor(); await shot('05-customer-code', face)
    // Whole pixels for each square, wherever it is drawn: a camera trips over the hair lines between broken ones.
    for (const [who, where] of [[page, '[data-till-code] .ws-till-qr svg'], [face, '.ws-shown-qr svg']] as const) { const { each } = await squares(who, where); expect(each).toBe(Math.round(each)); expect(each).toBeGreaterThanOrEqual(3) }
    // The total goes down after the code was drawn: the code asks for the new sum on both sides, and for the old one again once the cut is gone.
    const asks = async (who: Page, where: string) => Number((await who.locator(where).first().innerText()).replace(/\D/g, '')), both = async () => [await asks(page, '[data-till-code] strong').catch(() => 0), await asks(face, '.ws-shown-total strong')], [full] = await both(), was = await face.locator('.ws-shown-qr svg').innerHTML(), cut = page.locator('.ws-pos-cuts').getByRole('button', { name: '10%' })
    await page.locator('.ws-pos-gap > summary', { hasText: 'Giảm giá' }).first().click(); await cut.click(); await expect.poll(both, { timeout: 10_000 }).toEqual([full! * 0.9, full! * 0.9]); expect(await face.locator('.ws-shown-qr svg').innerHTML()).not.toBe(was); await shot('04b-code-for-the-new-sum')
    await cut.click(); await expect.poll(both, { timeout: 10_000 }).toEqual([full, full])
    await page.getByRole('button', { name: 'Đưa khách xem' }).click(); await page.locator('.ws-till-face').waitFor(); await shot('06-phone-turned-round')
    await page.locator('.ws-till-face-shut').click(); await page.locator('.ws-pos-main[type=submit]').click(); await page.waitForURL('**/till/done/**')
    await face.locator('.ws-shown[data-stage=paid]').waitFor(); await shot('07-customer-paid', face)
    // The number in the code is the number of the sale.
    expect(await page.locator('.ws-till-slip').first().innerText()).toContain('1-0001')
    await page.getByRole('button', { name: 'Máy in hoá đơn' }).click(); await page.locator('.ws-roll canvas').waitFor(); await shot('08-receipt-80mm')
    const saved = page.waitForEvent('download'); await page.locator('.ws-roll').getByRole('button', { name: 'Lưu tệp cho máy in' }).click()
    const bytes = new Uint8Array(await (await import('node:fs/promises')).readFile((await (await saved).path())!)), paper = readPictureJob(bytes); expect(paper.width).toBe(576); expect(paper.height).toBeGreaterThan(200); expect(paper.packed.reduce((n, one) => n + (one ? 1 : 0), 0)).toBeGreaterThan(1_000)
    await page.locator('.ws-roll').getByRole('button', { name: '58 mm' }).click(); await shot('09-receipt-58mm')
    // Every button stands on the glass: one that is cut off at the edge is not found.
    const low = (await page.locator('.ws-roll').getByRole('button', { name: 'Lưu tệp cho máy in' }).boundingBox())!; expect(low.y + low.height).toBeLessThanOrEqual(page.viewportSize()!.height)
    await page.locator('.ws-roll select').selectOption('tcvn3'); await page.locator('.ws-roll pre').waitFor(); await shot('10-receipt-letters'); await page.keyboard.press('Escape'); await page.locator('.ws-roll').waitFor({ state: 'detached' })
    await at('till/drawer/count'); await page.locator('.ws-till-back aside input').first().fill('2000000'); await page.locator('.ws-till-back .ws-do').click()
    await page.locator('[data-recount="0"]').waitFor(); await shot('11-drawer-counted')
    expect(wrong).toEqual([])
  } catch (error) { await page.screenshot({ path: join(SHOTS, `${size.label}-broke.png`) }).catch(() => {}); throw new Error(`${(error as Error).message}\n${wrong.join('\n')}`) } finally { await context.close(); await shop.close() }
}, 170_000)

it.runIf(HAS).each(SIZES)('keeps what was changed without a connection when the page is gone, on a $label', async (size) => {
  const shop = await openShop(built), wrong: string[] = [], mine = await watched(browser, size, wrong, 'mine'), other = await watched(browser, SIZES[1], wrong, 'other')
  const shot = async (name: string, of: Page) => { await of.waitForTimeout(300); await of.screenshot({ path: join(SHOTS, `${size.label}-${name}.png`) }); for (const one of await sticksOut(of)) wrong.push(`${name}: ${one}`) }
  const foot = async (page: Page, words: string) => { await page.goto(`${shop.url}/#/till/setup`); const box = page.locator('#ws-till-words'); await box.waitFor(); await box.fill(words); await box.blur() }, kept = async (page: Page) => { await page.goto(`${shop.url}/#/home`); await page.goto(`${shop.url}/#/till/setup`); return page.locator('#ws-till-words').inputValue() }
  // The mark says so once the change is written down on the device.
  const written = (page: Page) => page.locator('.ws-waiting', { hasText: 'Thay đổi được giữ lại' }).first().waitFor()
  // A page that is only closed has its connection back for a moment and now and then sends the change itself, so the next one finds it in and says nothing.
  const goesFlat = async (page: Page) => { const cdp = await page.context().newCDPSession(page), gone = page.waitForEvent('crash'); void cdp.send('Page.crash').catch(() => {}); await gone; await page.close() }
  try {
    await signIn(mine.page, shop, 'linh'); await signIn(other.page, shop, 'linh')
    // The connection goes, they go on, and the phone goes flat.
    await mine.page.goto(`${shop.url}/#/till/setup`); await mine.page.locator('#ws-till-words').waitFor(); await mine.context.setOffline(true); await foot(mine.page, 'Hẹn gặp lại lần sau')
    await written(mine.page); await shot('12-waits-without-connection', mine.page)
    await goesFlat(mine.page); await mine.context.setOffline(false); wrong.length = 0
    const back = await mine.context.newPage(); await back.goto(`${shop.url}/#/till/setup`); await back.getByText('Đã gửi những thay đổi bạn làm khi mất kết nối').first().waitFor(); await shot('13-sent-by-the-next-page', back)
    await expect.poll(() => kept(other.page), { timeout: 10_000 }).toBe('Hẹn gặp lại lần sau')
    // Once more, and this time somebody else changes the same meanwhile.
    await mine.context.setOffline(true); await foot(back, 'Bản của tôi'); await written(back); await goesFlat(back)
    await foot(other.page, 'Bản của người khác'); await other.page.waitForTimeout(400); await mine.context.setOffline(false); wrong.length = 0
    const third = await mine.context.newPage(); await third.goto(`${shop.url}/#/home`); await third.locator('[data-left="1"]').waitFor(); await shot('14-somebody-else-changed-it', third)
    expect(await kept(other.page)).toBe('Bản của người khác')
    await third.locator('.ws-left button').click(); await third.locator('.ws-left-pick').waitFor(); await shot('15-which-one-counts', third)
    await third.getByRole('button', { name: 'Giữ bản của tôi' }).click(); await third.locator('.ws-left').waitFor({ state: 'detached' }); await expect.poll(() => kept(other.page), { timeout: 10_000 }).toBe('Bản của tôi')
    expect(wrong).toEqual([])
  } catch (error) { await mine.context.pages().at(-1)?.screenshot({ path: join(SHOTS, `${size.label}-broke-outbox.png`) }).catch(() => {}); throw new Error(`${(error as Error).message}\n${wrong.join('\n')}`) } finally { await mine.context.close(); await other.context.close(); await shop.close() }
}, 170_000)

// Staff keep the link they first came in with, in a chat or on the desktop, and press it each morning.
it.runIf(HAS).each(SIZES)('goes on by a used link where somebody is signed in, and says where to go where nobody is, on a $label', async (size) => {
  const shop = await openShop(built), wrong: string[] = [], mine = await watched(browser, size, wrong, 'mine'), strange = await watched(browser, size, wrong, 'strange')
  const door = async (page: Page, link: string) => { await page.goto('about:blank'); await page.goto(`${shop.url}/${link}`) }, inside = (page: Page) => page.getByText('Hôm nay', { exact: true }).first().waitFor({ timeout: 30_000 })
  const who = (page: Page) => page.evaluate(async () => ((await (await fetch('/api/hello')).json()) as { who?: string }).who)
  const shot = async (name: string, page: Page) => { await page.waitForTimeout(300); await page.screenshot({ path: join(SHOTS, `${size.label}-${name}.png`) }); for (const one of await sticksOut(page)) wrong.push(`${name}: ${one}`) }
  try {
    const used = await shop.link('linh'); await door(mine.page, used); await mine.page.getByRole('button', { name: 'Mở', exact: true }).click(); await mine.page.waitForURL('**/#/home'); await inside(mine.page)
    // Pressed again, the used one opens the app, and the way back does not lead to a closed door.
    await door(mine.page, used); await mine.page.waitForURL('**/#/home'); await inside(mine.page); await shot('16-used-link-signed-in', mine.page)
    expect(await mine.page.getByText('Liên kết này không còn dùng được').count()).toBe(0)
    await mine.page.goBack(); expect(mine.page.url()).toBe('about:blank')
    // Where nobody is signed in it opens nothing, and says the address to take to the browser they used.
    await door(strange.page, used); await strange.page.getByText('Liên kết này không còn dùng được').waitFor(); await strange.page.getByText(shop.url.replace('http://', ''), { exact: true }).waitFor(); await shot('17-used-link-stranger', strange.page)
    expect(new URL(strange.page.url()).hash).toBe(used)
    // One that still opens somebody else's seat asks, whoever is signed in, and leaves them who they are until they say yes.
    const theirs = await shop.link('khoa'); await door(mine.page, theirs); await mine.page.getByRole('button', { name: 'Mở', exact: true }).waitFor(); await mine.page.waitForTimeout(500); await shot('18-somebody-elses-link', mine.page)
    expect(new URL(mine.page.url()).hash).toBe(theirs)
    expect(await who(mine.page)).toBe('linh'); expect(await who(strange.page)).toBeFalsy()
    expect(wrong.filter((one) => !/ 410 /.test(one))).toEqual([])
  } catch (error) { for (const [name, { page }] of Object.entries({ mine, strange })) await page.screenshot({ path: join(SHOTS, `${size.label}-broke-link-${name}.png`) }).catch(() => {}); throw new Error(`${(error as Error).message}\n${wrong.join('\n')}`) } finally { await mine.context.close(); await strange.context.close(); await shop.close() }
}, 170_000)
