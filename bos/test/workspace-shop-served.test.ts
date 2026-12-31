// origin: siso build. The web shop as a visitor of a made business gets it: built twice, once for the browser and once for the server, and opened from the server.
// npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-shop-served.test.ts
import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newOs } from '../bin/new-os.mjs'

const KIT = fileURLToPath(new URL('../..', import.meta.url)), DIR = mkdtempSync(join(tmpdir(), 'shop-served-')), root = join(DIR, 'shop'), run = promisify(execFile)
let business: ReturnType<typeof spawn> | undefined, at = ''

beforeAll(async () => {
  newOs(root, { name: 'Pear and Pine', shop: true, frame: 'side', lang: 'en', currency: 'USD', pictures: 'https://pictures.example/shop', noLibrary: true })
  symlinkSync(join(KIT, 'node_modules'), join(root, 'node_modules'), 'dir')
  const build = (...more: string[]) => run(process.execPath, [join(KIT, 'node_modules/vite/bin/vite.js'), 'build', ...more, '--minify', 'false', '--logLevel', 'error'], { cwd: root, env: { ...process.env, NODE_ENV: 'production', RAYON_NUM_THREADS: '1' } })
  await build(); await build('--ssr')
  business = spawn(process.execPath, ['dist-server/start.js'], { cwd: root, env: { PATH: process.env.PATH, PORT: '0', HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'inherit'] })
  // Listened to, not read until found: leaving the loop shuts what it writes to, and the next line it says would end it.
  let said = ''; at = await new Promise<string>((found, gone) => { business!.on('exit', () => gone(new Error(`it stopped: ${said}`))); business!.stdout!.on('data', (part) => { said += String(part); const here = /http:\/\/[\d.:]+/.exec(said); if (here) found(here[0]) }) })
}, 180_000)
afterAll(() => { business?.kill('SIGTERM'); rmSync(DIR, { recursive: true, force: true }) })

/** Every address a page asks for by itself, but the photos of the goods, which lie somewhere else. */
const asked = (html: string) => [...new Set([...html.matchAll(/<(?:img|source|image)\b[^>]*>/g)].flatMap(([tag]) => [...tag.matchAll(/\b(?:src|href|srcset)="([^"]+)"/gi)].flatMap(([, one]) => one!.split(/,\s+/).map((part) => part.trim().split(/\s+/)[0]!))))]
  .filter((one) => !/^(?:data:|https:\/\/pictures\.example\/|#)/.test(one))

describe('the web shop a visitor opens', () => {
  it('has every picture of the house: rooms, stages, icons and what is promised', async () => {
    const page = await fetch(`${at}/s/`), html = await page.text(), pictures = asked(html)
    expect(page.status).toBe(200)
    for (const name of ['living-day-', 'stage-', 'why-', 'truck-', 'cart-', 'band-silk-', 'footer-silk-']) expect(pictures.some((one) => one.includes(name)), name).toBe(true)
    // An address on the server's own disk is one no visitor has.
    expect(pictures.filter((one) => !one.startsWith('/'))).toEqual([])
    const answers = await Promise.all(pictures.map(async (one) => { const got = await fetch(at + one.replaceAll('&amp;', '&')); await got.arrayBuffer(); return `${got.status} ${got.headers.get('content-type')} ${one}` }))
    expect(answers.filter((one) => !/^200 image\//.test(one))).toEqual([])
    expect(pictures.length).toBeGreaterThan(30)
  })
  it('wears its own stylesheet', async () => {
    const html = await (await fetch(`${at}/s/`)).text(), sheet = /<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/.exec(html)![1]!, css = await (await fetch(new URL(sheet, `${at}/s/`))).text()
    expect(css).toContain('.rm-scene'); expect(css.length).toBeGreaterThan(50_000)
  })
})
