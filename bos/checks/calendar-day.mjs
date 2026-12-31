// origin: siso build. Run against a local showroom with node bos/checks/calendar-day.mjs http://localhost:5173
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const [, , root, out] = process.argv
const browser = await chromium.launch({executablePath:process.env.CHROME || '/usr/bin/google-chrome-stable',args:['--disable-gpu']})
try {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Europe/London'})
  const dev = await page.context().newCDPSession(page)
  page.setDefaultTimeout(12000)
  await page.clock.setFixedTime(new Date('2026-12-30T09:20:00Z'))
  await page.goto(root+'/workspace.html?as=agency#/calendar',{waitUntil:'domcontentloaded',timeout:90000})
  const day = page.locator('.ws-phone-day')
  await day.waitFor({timeout:60000})
  await page.waitForTimeout(1400)
  let frame = 0
  if (out) mkdirSync(out,{recursive:true})
  const shot = async name => {
    if (out) await page.screenshot({path:out+'/'+name+'.png'})
  }
  await shot('phone')
  const grid = day.locator('[data-col]')
  await day.locator('.ws-hour-rail').evaluate(el=>{el.scrollTop = 11 * 88})
  await page.waitForTimeout(250)
  const rect = await grid.boundingBox()
  const hour = rect.height / 24
  const rail = await day.locator('.ws-hour-rail').boundingBox()
  console.log('Hour grid begins at',rail.y)
  const y = rect.y + hour * 12.25
  assert.ok(y > rail.y && y < rail.y+rail.height)
  const gap = rect.x + rect.width * .5
  assert.ok(await grid.evaluate((el,[x,y])=>document.elementFromPoint(x,y)===el,[gap,y]),'empty hour under finger')
  await page.touchscreen.tap(gap,y)
  await page.waitForTimeout(450)
  await shot('draft')
  const title = page.locator('.ws-event-name')
  await title.fill('Lunch with Mai Thursday 1pm')
  await page.locator('.ws-event-preview output').filter({hasText:'13:00'}).waitFor()
  await shot('sentence')
  await title.fill('Studio check')
  await page.locator('.ws-event-form button[type=submit]').click()
  const card = day.locator('.ws-hour').filter({hasText:'Studio check'})
  await card.waitFor()
  await page.waitForTimeout(500)
  const before = await card.boundingBox()
  const old = await card.getAttribute('aria-label')
  const x = Math.round(before.x+before.width/3), top = Math.round(before.y+16)
  const touch = (type,y) => dev.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
  if (out) {
    dev.on('Page.screencastFrame',({data,sessionId,metadata})=>{
      void dev.send('Page.screencastFrameAck',{sessionId})
      writeFileSync(out+'/frame-'+String(frame++).padStart(4,'0')+'-'+metadata.timestamp+'.jpg',Buffer.from(data,'base64'))
    })
    await dev.send('Page.startScreencast',{format:'jpeg',quality:90})

    await page.waitForTimeout(450)
  }
  await touch('touchStart',top)
  await page.waitForTimeout(460)
  for (let n=1;n<=20;n++) {
    await touch('touchMove',top+Math.round(hour*n/20))
    await page.waitForTimeout(35)
  }
  await shot('moving')
  await touch('touchEnd')
  await page.waitForTimeout(420)
  await shot('moved')
  const shifted = await card.boundingBox()
  assert.ok(Math.abs(shifted.y-before.y-hour)<2, 'one touch moves exactly one hour')
  assert.notEqual(await card.getAttribute('aria-label'),old)
  await page.getByRole('button',{name:'Undo',exact:true}).last().tap()
  await page.waitForTimeout(500)
  assert.equal(await card.getAttribute('aria-label'),old)
  await shot('restored')
  if (out) await dev.send('Page.stopScreencast')
  await touch('touchStart',top)
  await dev.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-90,y:top}]})
  await touch('touchEnd')
  await day.locator('[aria-pressed=true] b').filter({hasText:'31'}).waitFor()
  await page.locator('.ws-day-tools button[aria-label]').first().click()
  await shot('menu')
  await page.getByRole('button',{name:'List',exact:true}).click()
  await page.locator('.ws-agenda-days').waitFor()
  await page.evaluate(()=>history.replaceState(null,'','#/calendar'))
  await page.reload({waitUntil:'domcontentloaded',timeout:60000})
  await page.locator('.ws-agenda-days').waitFor()
  console.log('Passed phone drag, undo, swipe and saved list')
} finally { await browser.close() }
