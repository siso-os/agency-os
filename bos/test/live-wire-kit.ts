// A synthetic Vietnamese shop as a business gets it: scaffolded, built for production, started as its own process, and opened in a real Chromium at
// the two sizes that count. Nothing here is a stand-in for the app: what a style or a route does in the built server is what is looked at.
import { spawn, execFile, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { newOs } from '../bin/new-os.mjs'
import type { Held } from '../workspace/src/base/model.ts'
import { first } from './journeys/seed.ts'

export const SHOP = 'Cửa Hàng Mẫu Ánh Dương', TILL = 'Quầy 1'
export const SIZES = [{ label: 'phone-390x844', width: 390, height: 844 }, { label: 'desktop-1440x900', width: 1440, height: 900 }] as const
const PACKAGE = resolve(import.meta.dirname, '../..'), run = promisify(execFile)

export function shopRecords(): Held {
  const data = first(), house = data.house![0]!
  house.name = SHOP
  house.payto = { holder: 'SHOP MAU ANH DUONG', number: '0011001234567', bank: 'VCB' }
  house.till = { ...house.till, names: [TILL], foot: 'Cảm ơn quý khách, hẹn gặp lại!' }
  data.drawer = data.drawer!.map((one) => ({ ...one, till: TILL, by: 'linh' }))
  return data
}
/** Built once: the pages and the server beside each other. Outside the package: a scan of its files must not meet a made-up shop, or this machine's paths. */
export async function buildShop(): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), 'shop-live-wire-')), vite = join(PACKAGE, 'node_modules/vite/bin/vite.js'), how = { cwd: root, env: { ...process.env, NODE_ENV: 'production', RAYON_NUM_THREADS: '2' }, maxBuffer: 50_000_000 }
  newOs(root, { name: SHOP, frame: 'side', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', noLibrary: true })
  symlinkSync(join(PACKAGE, 'node_modules'), join(root, 'node_modules'), 'dir')
  writeFileSync(join(root, 'src/first.ts'), `import type { Held } from './base/model.ts'\nexport const first = (): Held => (${JSON.stringify(shopRecords())}) as unknown as Held\n`)
  await Promise.all([[], ['--ssr']].map((more) => run(process.execPath, [vite, 'build', '--minify', 'false', '--logLevel', 'error', ...more], how)))
  return root
}
const freePort = () => new Promise<number>((done, fail) => { const one = createServer().once('error', fail).listen(0, '127.0.0.1', () => { const { port } = one.address() as { port: number }; one.close(() => done(port)) }) })

export interface Shop { url: string; dir: string; link(who: string): Promise<string>; stop(): Promise<void>; start(): Promise<void>; close(): Promise<void>; said(): string }
export async function openShop(built: string): Promise<Shop> {
  const dir = mkdtempSync(join(tmpdir(), 'live-wire-')), port = await freePort(), url = `http://127.0.0.1:${port}`, env = { ...process.env, NODE_ENV: 'production', PORT: String(port), HOST: '127.0.0.1', DATA: join(dir, 'data'), SEAL: 'a'.repeat(64) }, at = [join(built, 'dist-server/start.js')]
  let one: ChildProcess | undefined, said = ''
  const start = async () => {
    one = spawn(process.execPath, at, { cwd: built, env, stdio: ['ignore', 'pipe', 'pipe'] })
    for (const from of [one.stdout!, one.stderr!]) from.on('data', (text) => { said += String(text) })
    for (let n = 0; ; n += 1) { if (await fetch(`${url}/api/alive`).then((back) => back.ok, () => false)) return; if (n > 300 || one.exitCode !== null) throw new Error(`The shop did not open: ${said.slice(-2000)}`); await new Promise((done) => setTimeout(done, 100)) }
  }
  const stop = async () => { const was = one; one = undefined; if (!was || was.exitCode !== null) return; await new Promise<void>((done) => { was.once('exit', () => done()); was.kill('SIGTERM'); setTimeout(() => was.kill('SIGKILL'), 5000).unref() }) }
  await start()
  return { url, dir, start, stop, said: () => said, async link(who) { const { stdout } = await run(process.execPath, [...at, 'link', who], { cwd: built, env }), found = /#\/door\/[\w.-]+/.exec(stdout)?.[0]; if (!found) throw new Error(`No way in: ${stdout}`); return found }, async close() { await stop(); if (existsSync(dir)) rmSync(dir, { recursive: true, force: true }) } }
}

/** A page that writes down whatever goes wrong on it. The machine's own network turning over is not the page's doing. */
export async function watched(browser: Browser, size: { width: number; height: number }, wrong: string[], who: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', reducedMotion: 'reduce', serviceWorkers: 'block' })
  context.setDefaultTimeout(20_000)
  context.on('page', (page) => {
    page.on('pageerror', (error) => wrong.push(`${who} pageerror ${error.message}`))
    page.on('console', (one) => { if (one.type() === 'error' && !one.text().includes('ERR_NETWORK_CHANGED')) wrong.push(`${who} console ${one.text()}`) })
    page.on('response', (one) => { if (one.status() >= 500) wrong.push(`${who} ${one.status()} ${new URL(one.url()).pathname}`) })
  })
  return { context, page: await context.newPage() }
}
/** Signs somebody in with a way in of their own. When that does not work it says where the page stood and what it asked the server, and what came back. */
export async function signIn(page: Page, shop: Shop, who: string) {
  const asked: string[] = [], start = Date.now(), after = () => `${((Date.now() - start) / 1000).toFixed(1)}s`
  const note = (what: string) => (one: { url(): string; method(): string }) => { const path = new URL(one.url()).pathname; if (path.startsWith('/api/')) asked.push(`${after()} ${what} ${one.method()} ${path}`) }
  const went = note('asks'), lost = note('LOST'), back = (one: { status(): number; request(): { url(): string; method(): string } }) => note(String(one.status()))(one.request())
  page.on('request', went); page.on('requestfailed', lost); page.on('response', back)
  try {
    await page.goto(`${shop.url}/${await shop.link(who)}`); asked.push(`${after()} page is there`)
    const open = page.getByRole('button', { name: 'Mở', exact: true })
    await open.waitFor({ timeout: 45_000 }); asked.push(`${after()} button is there`)
    await Promise.all([page.waitForResponse((one) => one.url().endsWith('/api/door') && one.request().method() === 'POST'), open.click().then(() => asked.push(`${after()} pressed`))])
    await page.waitForURL('**/#/home')
    await page.getByText('Hôm nay', { exact: true }).first().waitFor({ timeout: 30_000 })
  } catch (error) {
    const stands = await page.evaluate(() => `${location.hash.replace(/(#\/door\/).+/, '$1…')} ${document.body.innerText.replace(/\s+/g, ' ').slice(0, 200)}`).catch(() => 'no page')
    throw new Error(`${who} (${page.viewportSize()?.width} wide) did not get in: ${(error as Error).message.split('\n')[0]}\nstands at ${stands}\n${asked.join('\n')}`)
  } finally { page.off('request', went); page.off('requestfailed', lost); page.off('response', back) }
}
/** What sticks out: of the glass, or of whatever box around it has an edge or scrolls. Looking at the page alone misses what a sheet hides. */
export const sticksOut = (page: Page): Promise<string[]> => page.evaluate(() => {
  const wide = document.documentElement.clientWidth, out: string[] = []
  if (document.documentElement.scrollWidth > wide) out.push(`page +${document.documentElement.scrollWidth - wide}`)
  for (const one of document.querySelectorAll<HTMLElement>('dialog[open] *, [role=dialog] *, .ws-shown *, .ws-pos-form *, .ws-till-sold *, .ws-till-page *')) {
    const at = one.getBoundingClientRect(); if (!at.width || !at.height || one.matches('dialog, [role=dialog]') || one.closest('svg, .sr-only, [inert]')) continue
    for (let up = one.parentElement; up && up !== document.body; up = up.parentElement) {
      const how = getComputedStyle(up); if (/(auto|scroll|hidden|clip)/.test(how.overflowX) && up.scrollWidth <= up.clientWidth + 1) break
      const edge = up.getBoundingClientRect(); if ((parseFloat(how.borderRightWidth) > 0 || /(auto|scroll|hidden)/.test(how.overflowX)) && at.right > edge.right + 1) { out.push(`${one.tagName}.${String(one.className).slice(0, 40)} +${Math.round(at.right - edge.right)} of ${String(up.className).slice(0, 30)}`); break }
      if (up.matches('dialog, [role=dialog]')) break
    }
  }
  return [...new Set(out)].slice(0, 6)
})
