// A business made by bin/new-os.mjs, as it is proved and as it runs: its own logo is there when it is proved, and the pictures its
// real server names are ones a browser can open.
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { newOs } from '../bin/new-os.mjs'
import { buildFreshApp, serveStaticLoopback } from '../bin/prove-screens.mjs'

vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 })
const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url))), DIR = join(KIT, 'node_modules/.cache', `new-os-served-${process.pid}`), APP = join(DIR, 'app')
const VITE = join(KIT, 'node_modules/vite/bin/vite.js')
let server: ChildProcess | undefined

beforeAll(() => {
  mkdirSync(DIR, { recursive: true })
  writeFileSync(join(DIR, 'mark.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#e4572e"/></svg>')
  newOs(APP, { name: 'Quay', shape: 'agency-ops', filled: true, logo: join(DIR, 'mark.svg') })
})
afterAll(() => { server?.kill(); rmSync(DIR, { recursive: true, force: true }) })

describe('a new Agency OS with its own logo', () => {
  it('has the logo where it is proved', async () => {
    // As the check runs it: without this, the build is a development one.
    vi.stubEnv('NODE_ENV', 'production')
    const built = await buildFreshApp({ root: APP, made: true })
    const served = await serveStaticLoopback(built.distDir)
    try {
      const got = await fetch(new URL('/logo.svg', served.baseUrl))
      expect([got.status, got.headers.get('content-type')]).toEqual([200, 'image/svg+xml'])
      // A changed logo is looked at again: it is part of what every page's receipt is made of.
      const { pages } = JSON.parse(readFileSync(join(built.distDir, 'page-closures.json'), 'utf8')) as { pages: Record<string, string[]> }
      for (const files of Object.values(pages)) expect(files).toContain('logo.svg')
    } finally { await served.close(); built.cleanup(); vi.unstubAllEnvs() }
  })

  it('names Client drive’s pictures so that a browser opens them', async () => {
    const how = { cwd: APP, env: { ...process.env, NODE_ENV: 'production' }, maxBuffer: 64 << 20 }
    for (const more of [[], ['--ssr']]) await promisify(execFile)(process.execPath, [VITE, 'build', '--logLevel', 'error', ...more], how)
    server = spawn(process.execPath, ['dist-server/start.js', 'demo'], { ...how, env: { ...how.env, PORT: '0', DATA: join(DIR, 'data') } })
    const address = await new Promise<string>((done, fail) => {
      let said = ''
      const hear = (more: Buffer) => { said += more; const found = /http:\/\/127\.0\.0\.1:\d+/.exec(said); if (found) done(found[0]) }
      server!.stdout!.on('data', hear); server!.stderr!.on('data', hear)
      server!.once('exit', () => fail(new Error(said)))
    })
    const { held } = await (await fetch(`${address}/api/all`)).json() as { held: { driveitem: { id: string }[]; file: { id: string; type: string; url?: string }[] } }
    const drive = new Set(held.driveitem.map((one) => one.id)), files = held.file.filter((one) => drive.has(one.id))
    expect(files.filter((one) => one.type.startsWith('image/')).length).toBeGreaterThan(5)
    for (const file of files) {
      expect(file.url, file.id).toMatch(/^\/assets\//)
      const got = await fetch(new URL(file.url!, address))
      expect([file.id, got.status, got.headers.get('content-type')]).toEqual([file.id, 200, file.type])
    }
  })
})
