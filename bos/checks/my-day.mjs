// Run against a built showroom with node bos/checks/my-day.mjs <folder> [artifact folder] [plan]
import { strict as assert } from 'node:assert'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { launch, open } from '../bin/look/run.mjs'

const [site, out, phase] = process.argv.slice(2)
const server = await open(site), browser = await launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, timezoneId: 'UTC', serviceWorkers: 'block' })
const page = await context.newPage(), errors = []
page.on('pageerror', e => errors.push(e.message))
page.setDefaultTimeout(12000)
const shot = async name => { if (out) await page.screenshot({ path: join(out, name + '.png') }) }
const frames = []
const session = await context.newCDPSession(page)
async function record() {
  if (!out) return
  mkdirSync(out, { recursive: true })
  session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    frames.push([metadata.timestamp, data])
    void session.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await session.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 })
}
async function save() {
  if (!out) return
  await session.send('Page.stopScreencast')
  const folder = join(out, phase ?? 'tick')
  mkdirSync(folder, { recursive: true })
  const lines = frames.map(([time, data], i) => {
    writeFileSync(join(folder, i + '.jpg'), Buffer.from(data, 'base64'))
    return 'file ' + i + '.jpg\nduration ' + (frames[i+1] ? frames[i+1][0] - time : 1)
  })
  writeFileSync(join(folder, 'frames.txt'), lines.join('\n') + '\nfile ' + (frames.length-1) + '.jpg\n')
  execFileSync('ffmpeg', ['-loglevel','error','-y','-f','concat','-i',join(folder,'frames.txt'),'-threads','2','-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','veryfast','-movflags','+faststart',folder + '.mp4'])
}
try {
  await page.clock.install({ time: new Date('2026-12-30T08:30:00Z') })
  await page.goto(new URL('/workspace.html?fresh&as=agency&lang=en#/day', server.address).href)
  const today = page.locator('[data-heap=today]'), input = page.locator('.ws-my-day .ws-jot input').first()
  await today.waitFor({ timeout: 40000 })
  await page.waitForTimeout(1100)
  await shot('opening')
  assert.deepEqual(await page.locator('.ws-next-meeting time').allInnerTexts(), ['06:00', '10:00', '15:00'])
  assert.equal(await page.locator('.ws-next-meeting [data-next] time').innerText(), '10:00')
  assert.equal(await page.locator('.ws-mine-done .lv-end-copy').innerText(), '4 done today')
  assert.equal(await page.locator('.ws-needs details[open]').count(), 0)
  const add = async line => { await input.fill(line); await input.press('Enter'); await input.blur() }
  for (const name of ['Send the notes', 'Check the captions', 'Choose a cover', 'Read the brief']) await add(name + ' today')
  await add('Review the cut Friday')
  const row = page.locator('[data-key]').filter({ hasText: 'Review the cut' }), pick = row.locator('.ds-plan')
  await pick.waitFor()
  await page.waitForTimeout(350)
  const fourth = await today.locator('[data-key]').nth(3).boundingBox(), meeting = await page.locator('.ws-next-meeting').boundingBox()
  assert.ok(fourth && fourth.y + fourth.height < 765)
  assert.ok(meeting && meeting.y + meeting.height < 765)
  const placement = await today.locator('[data-key]').first().evaluate(node => {
    const tick = node.querySelector('button.ws-tick'), label = node.querySelector('.ws-task-name').getBoundingClientRect(), box = tick.getBoundingClientRect()
    return { gap: label.left - (box.left + box.width / 2 + parseFloat(getComputedStyle(tick,'::before').width) / 2), offset: label.top + label.height / 2 - box.top - box.height / 2, shadow: getComputedStyle(tick).boxShadow }
  })
  console.log('Tick placement', placement)
  await shot('today')
  assert.ok(Math.abs(placement.gap - 12) <= 1 && Math.abs(placement.offset) <= 2 && placement.shadow === 'none')
  assert.equal(await page.locator('.ws-mine-done details[open]').count(), 0)
  await page.locator('.ws-needs summary').tap()
  await page.locator('.ws-needs .ws-needrow').first().waitFor()
  await page.locator('.ws-needs summary').tap()
  await pick.scrollIntoViewIfNeeded()
  await record()
  await page.waitForTimeout(650)
  await pick.tap()
  const planned = today.locator('[data-key]').filter({ hasText: 'Review the cut' })
  await planned.waitFor()
  assert.match(await planned.innerText(), /Due Friday/i)
  assert.equal(await row.count(), 1)
  await page.locator('.ws-my-day').evaluate(node => node.scrollTo({ top: 0, behavior: 'smooth' }))
  await page.waitForTimeout(1100)
  await shot('planned')
  if (phase !== 'plan') {
    await planned.locator('button.ws-tick').tap()
    await planned.locator('.ws-task-back').tap()
    await planned.locator('button.ws-tick[aria-pressed=false]').waitFor()
    await planned.locator('button.ws-tick').tap()
    await planned.waitFor({ state: 'detached' })
    await page.waitForTimeout(500)
    assert.equal(await page.locator('.kit-toasts li').count(), 0)
    await page.locator('.ws-mine-done summary').tap()
    await page.locator('.ws-mine-done button').filter({ hasText: 'Undo' }).and(page.getByRole('button', { name: 'Undo: Review the cut' })).tap()
    await page.locator('.ws-mine-done summary').tap()
    await planned.waitFor()
    assert.match(await planned.innerText(), /Due Friday/i)
    await page.waitForTimeout(850)
  }
  await save()
  await planned.locator('a').focus()
  await page.keyboard.press('s')
  await planned.waitFor({ state: 'detached' })
  assert.equal(await pick.getAttribute('aria-pressed'), 'false')
  if (phase !== 'plan') {
    await input.fill('Play Sunday Friday')
    await input.evaluate(el => el.setSelectionRange(3, 3))
    await page.locator('.ws-jot mark[data-is=day]').filter({ hasText: 'Sunday' }).tap()
    assert.equal(await input.evaluate(el => el.selectionStart), 3)
    assert.equal(await input.inputValue(), 'Play Sunday Friday')
    assert.equal(await page.locator('.ws-jot mark[data-is=day]').innerText(), 'Friday')
    await input.press('Enter')
    await page.locator('[data-heap=week] .ws-task-name').filter({ hasText: 'Play Sunday' }).waitFor()
    await input.fill('Book Sunday')
    await page.getByRole('button', { name: /Keep as text.*Sunday/ }).press('Enter')
    assert.equal(await page.locator('.ws-jot mark[data-is=day]').count(), 0)
    await input.press('Enter')
    await page.locator('[data-heap=today] .ws-task-name').filter({ hasText: 'Book Sunday' }).waitFor()
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
    await page.goto(new URL('/workspace.html?fresh&as=agency&lang=vi&mode=dark#/day', server.address).href)
    await today.waitFor({ timeout: 40000 })
    await input.fill('Nghe Chủ nhật')
    await page.getByRole('button', { name: /Giữ nguyên văn bản.*Chủ nhật/ }).tap()
    assert.equal(await page.locator('.ws-jot mark[data-is=day]').count(), 0)
    await input.press('Enter')
    await page.locator('[data-heap=today] .ws-task-name').filter({ hasText: 'Nghe Chủ nhật' }).waitFor()
    await add('Kiểm tra ' + 'bảnthiếtkế'.repeat(24) + ' hôm nay')
    const long = today.locator('[data-key]').filter({ hasText: 'bảnthiếtkế' })
    await long.waitFor()
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      await page.waitForTimeout(300)
      assert.ok(await long.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
      await shot('vi-dark-' + width)
    }
    await long.locator('.ws-tick').press('Space')
    await long.locator('.ws-task-back').waitFor()
    assert.equal(await long.evaluate(el => getComputedStyle(el).animationName), 'none')
    await long.locator('.ws-task-back').press('Enter')
    await long.locator('.ws-tick[aria-pressed=false]').waitFor()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(new URL('/workspace.html?fresh&as=agency&lang=en#/day', server.address).href)
    await page.locator('.ws-mine-done .lv-end-copy').waitFor()
    await page.clock.fastForward(24 * 60 * 60 * 1000)
    await today.getByText('Nothing planned yet').waitFor()
    assert.equal(await page.locator('.ws-mine-done, .lv-end').count(), 0)
    const suggestions = today.locator('.ws-suggest .ds-plan')
    assert.ok(await suggestions.count() > 0 && await suggestions.count() <= 3)
    await shot('nothing-planned')
    await suggestions.first().tap()
    await today.locator('.ws-task-name').first().waitFor()
    assert.equal(await page.locator('.kit-toasts li').count(), 0)
    const face = today.locator('.bos-swipe-face').first()
    await face.scrollIntoViewIfNeeded()
    const area = await face.boundingBox(), y = area.y + area.height / 2
    const touch = (type, x) => session.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] })
    await touch('touchStart', area.x + area.width - 20)
    // A finger goes across the row and comes to rest. Sending all five moves at once simulates a fling.
    for (const dx of [55, 95, 165, 230, 265]) {
      await page.waitForTimeout(36)
      await touch('touchMove', area.x + area.width - dx)
    }
    await page.waitForTimeout(110)
    await touch('touchEnd')
    const menu = page.locator('.ws-mine-move')
    await menu.waitFor()
    await page.waitForTimeout(400)
    await shot('swipe')
    await menu.getByRole('button', { name: /Remove from plan/ }).tap()
    await today.getByText('Nothing planned yet').waitFor()
    assert.equal(await page.locator('.kit-toasts li').count(), 0)
  }
  // A round shows how far it is: a ring as wide as it is high, and its hour on the line of its name.
  await page.goto(new URL('/workspace.html?fresh&common&lang=en#/day', server.address).href)
  const round = page.locator('.ws-my-day .ws-task-line').filter({ has: page.locator('.ws-tick circle') }).first()
  await round.waitFor({ timeout: 40000 })
  await page.waitForTimeout(700)
  const shape = await round.evaluate(node => {
    const mid = box => box.top + box.height / 2, ring = node.querySelector('.ws-tick svg').getBoundingClientRect(), hour = node.querySelector(':scope > time')
    return { ring: [ring.width, ring.height], hour: hour ? Math.abs(mid(hour.getBoundingClientRect()) - mid(node.querySelector('.ws-task-name').getBoundingClientRect())) : 0 }
  })
  assert.deepEqual(shape.ring, [24, 24])
  assert.ok(shape.hour <= 1, `The hour is ${shape.hour}px off the name`)
  assert.deepEqual(errors, [])
  console.log('My Day passed', { frames: frames.length, fourth, meeting })
} catch (e) {
  await shot('failure')
  console.error(errors.slice(0, 3))
  throw e
} finally { await browser.close(); server.close() }
