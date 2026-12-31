#!/usr/bin/env node
// A picture of every part or page for the hub, out of the built showroom or workspace: the sample shop, by day, in English. Six tabs of one browser.
//   npx vite build showroom     draws index.html (the parts) and workspace.html (the pages) into one folder; then
//   node bos/bin/shoot.mjs parts <the built showroom> <folder> [ids…]     then packages/ui/bin/bos-pictures add <folder>
//   node bos/bin/shoot.mjs pages <the built workspace> <folder> [ids…]
import { createServer } from 'node:http'
import { routeOf, sampleOf } from './sample.mjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { at, json } from './doors.mjs'
import { svgs } from './drawn.mjs'

const [kind, built, out, ...only] = process.argv.slice(2), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.wasm': 'application/wasm' }
if (!['parts', 'pages'].includes(kind) || !out) { console.error('node bos/bin/shoot.mjs parts|pages <built folder> <out> [ids…]'); process.exit(64) }
const server = createServer(async (asked, answer) => {
  const path = decodeURIComponent(new URL(asked.url, 'http://x').pathname)
  try { const body = await readFile(join(resolve(built), path === '/' ? 'index.html' : path)); answer.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/html' }); answer.end(body) } catch { answer.writeHead(404); answer.end() }
})
await new Promise((ready) => server.listen(0, '127.0.0.1', ready))
const here = `http://127.0.0.1:${server.address().port}`, bank = json(at('bos/docs/bank.json')), wrong = []; await mkdir(out, { recursive: true })
/** All the icons, or all the marks, on one sheet. */
const sheet = (what, size) => `data:text/html,${encodeURIComponent(`<body style="margin:0;padding:24px;background:#fff;color:#1f2937;display:flex;flex-wrap:wrap;gap:${size / 2}px;width:852px">${Object.values(svgs(what)).slice(0, 200).map((one) => one.replace('<svg', `<svg style="width:${size}px;height:${size}px"`)).join('')}`)}`
const sample = kind === 'pages' && sampleOf(at('bos/workspace/src'))
const jobs = (kind === 'parts' ? [...bank.parts.filter((one) => one.page).map((one) => ({ id: one.id, art: one.page.includes('#/art/'), url: one.page.includes('#/art/') ? `${here}/#/art/${one.id}` : `${here}/?part=${one.id}&look=harbour&mode=light&lang=en&case=ready` })), { id: 'icons', url: sheet('icons', 28), sheet: true }, { id: 'marks', url: sheet('marks', 64), sheet: true }]
  : bank.pages.map((one) => ({ id: one.id, url: `${here}/workspace.html?fresh&${sample(one)}&mode=light#/${routeOf(one.place)}`, page: true }))).filter((one) => !only.length || only.includes(one.id))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] })
async function work() {
  for (let job; (job = jobs.shift());) {
    const context = await browser.newContext({ viewport: job.page ? { width: 1280, height: 800 } : { width: 900, height: 600 }, reducedMotion: job.id === 'light-moves' ? 'no-preference' : 'reduce', locale: 'en-GB' }), page = await context.newPage()
    page.on('pageerror', (error) => wrong.push(`${job.id}: ${String(error).slice(0, 160)}`))
    try {
      await page.goto(job.url, { waitUntil: 'load' })
      if (job.page) { await page.waitForSelector('h1:visible, main h2:visible', { timeout: 25000 }).catch(() => wrong.push(`${job.id}: the page did not come`)); await page.waitForTimeout(2500); for (let n = 0; n < 12 && await page.locator('[class*=skeleton]:visible').count(); n++) await page.waitForTimeout(700) } else if (!job.sheet) { await page.waitForSelector(job.art ? '[data-part] svg, [data-part] img' : '[data-ready], [data-part], svg', { timeout: 12000 }); if (job.art) await page.evaluate(() => { document.documentElement.dataset.look = 'harbour' }); await page.waitForTimeout(job.art ? 2200 : 700); if (job.id === 'light-moves') { for (const one of await page.locator('.sh-art button').all()) await one.click(); await page.waitForTimeout(420) } }
      if (!job.sheet) await page.waitForFunction(() => [...document.images].every((one) => one.complete || one.getBoundingClientRect().top > innerHeight), null, { timeout: 15000 }).catch(() => wrong.push(`${job.id}: a picture did not come`))
      const box = job.page || job.sheet ? null : await page.locator('[data-part]').first().boundingBox()
      if (box && box.height < 20) wrong.push(`${job.id}: ${Math.round(box.height)} px high`)
      await writeFile(join(out, `${job.id}.png`), await page.screenshot(box ? { clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.min(box.width, 900), height: Math.max(40, Math.min(box.height, 600 - Math.max(0, box.y))) } } : {}))
    } catch (error) { wrong.push(`${job.id}: ${String(error.message).split('\n')[0]}`) }
    await context.close()
  }
}
await Promise.all(Array.from({ length: 6 }, work)); await browser.close(); server.close()
if (wrong.length) { console.error(wrong.join('\n')); process.exitCode = 1 }
