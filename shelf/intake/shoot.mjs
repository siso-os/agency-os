#!/usr/bin/env node
// Draws every part on the shelf in the kit's colours in a real browser, takes its picture and says what is wrong with it.
//   node shelf/intake/shoot.mjs --out /tmp/shots [--only id,id] [--mode dark] [--look moss] [--tabs 12] [--phone] [--keep]
// Writes <out>/<library>__<part>.jpg and <out>/grades.jsonl: drawn, empty, broken, unloadable or slow, with its errors and size.
// --keep notes how tall each came out in intake/heights.json, so the showroom can hold its place before it is drawn.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'
import { rows } from '../vite.mjs'

const args = process.argv.slice(2), opt = (name, or) => { const i = args.indexOf(`--${name}`); return i < 0 ? or : args[i + 1] }, phone = args.includes('--phone')
const { default: config } = await import('./gallery/vite.config.mjs')
const out = resolve(opt('out', 'shots')), only = opt('only')?.split(',').filter(Boolean), list = rows().map((row) => row.id).filter((id) => !only?.length || only.includes(id)), log = join(out, 'grades.jsonl')
mkdirSync(out, { recursive: true }); writeFileSync(log, '')
await build({ ...config, configFile: false })
const server = await preview({ ...config, configFile: false, preview: { port: 0, host: '127.0.0.1' } }), home = `http://127.0.0.1:${server.httpServer.address().port}`
const executablePath = [process.env.CHROMIUM_EXECUTABLE_PATH, '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((path) => path && existsSync(path))
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const size = phone ? { width: 390, height: 520 } : { width: 800, height: 480 }, count = {}, began = Date.now()
async function tab() {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, reducedMotion: 'reduce' })
  // Nothing on the shelf may need a server of its own to draw.
  await context.route((url) => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), (route) => route.abort())
  for (let id = list.shift(); id; id = list.shift()) {
    const page = await context.newPage(), wrong = [], row = { id }
    page.on('pageerror', (error) => wrong.push(String(error).slice(0, 200))); page.on('console', (line) => { if (line.type() === 'error') wrong.push(line.text().slice(0, 200)) }); page.on('requestfailed', (request) => wrong.push(`asked for ${request.url().slice(0, 120)}`))
    try {
      await page.goto(`${home}/?p=${encodeURIComponent(id)}&mode=${opt('mode', 'light')}&look=${opt('look', 'harbour')}`, { waitUntil: 'commit', timeout: 20_000 })
      await page.waitForFunction(() => document.body?.dataset.state, undefined, { timeout: 20_000 }); await page.waitForTimeout(1000)
      Object.assign(row, await page.evaluate(() => {
        const stage = document.getElementById('stage'), all = stage ? [...stage.querySelectorAll('*')].map((one) => one.getBoundingClientRect()).filter((box) => box.width > 2 && box.height > 2) : []
        return { state: document.body.dataset.state, why: document.body.dataset.why, marks: stage?.querySelectorAll('svg *, canvas, img').length ?? 0, words: stage?.innerText.trim().length ?? 0, w: Math.round(Math.max(0, ...all.map((box) => box.right))), h: Math.round(Math.max(0, ...all.map((box) => box.bottom))), wide: document.documentElement.scrollWidth - innerWidth }
      }))
      if (row.state === 'drawn' && (row.h < 30 || (!row.marks && row.words < 3))) row.state = 'empty'
      if (row.state === 'drawn') await page.screenshot({ path: join(out, `${id.replace(':', '__')}.jpg`), type: 'jpeg', quality: 72, clip: { x: 0, y: 0, ...size } })
    } catch (error) { row.state = 'slow'; row.why = String(error).slice(0, 200) }
    if (wrong.length) row.errors = [...new Set(wrong)].slice(0, 3)
    count[row.state] = (count[row.state] ?? 0) + 1; appendFileSync(log, JSON.stringify(row) + '\n'); await page.close()
  }
  await context.close()
}
await Promise.all(Array.from({ length: Number(opt('tabs', 12)) }, tab))
if (args.includes('--keep')) {
  const file = join(import.meta.dirname, 'heights.json'), tall = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  for (const row of readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line))) if (row.h) (tall[row.id] ??= [0, 0])[phone ? 0 : 1] = row.h
  writeFileSync(file, `{\n${Object.keys(tall).sort().map((id) => `${JSON.stringify(id)}: ${JSON.stringify(tall[id])}`).join(',\n')}\n}\n`)
}
console.log(JSON.stringify(count), `${Math.round((Date.now() - began) / 1000)} s`)
await browser.close(); await server.close(); process.exit(0)
