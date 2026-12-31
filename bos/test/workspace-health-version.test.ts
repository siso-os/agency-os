// "Which one is running?" has one answer, asked of the address itself: the app's own commit and the kit it is on, stamped in when it was built.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import blocks, { builtFrom } from '../vite.mjs'
import { bare } from '../workspace/src/bare.ts'
import { front, runsHere } from '../workspace/src/server/front.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

const git = (root: string, ...args: string[]) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
let root = ''
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'built-')); writeFileSync(join(root, '.os-kit.json'), JSON.stringify({ name: 'Quay', kit: 'abcdef0123456789' })) })
afterEach(() => { vi.unstubAllGlobals(); rmSync(root, { recursive: true, force: true }) })
const ask = async (path: string) => (await front(new Request(`https://quay.example${path}`), {}, { others: async () => new Response('others'), shown: async () => new Response('shown') })).said

describe('what a build is made of', () => {
  it('is the commit of the app and its kit, and says when files had changed since', () => {
    git(root, 'init', '-q'); git(root, 'add', '.'); git(root, 'commit', '-qm', 'one')
    const commit = git(root, 'rev-parse', 'HEAD')
    expect(builtFrom(root, {})).toEqual({ commit, changed: false, kit: 'abcdef0123456789' })
    writeFileSync(join(root, 'more.ts'), 'export {}')
    expect(builtFrom(root, {})).toEqual({ commit, changed: true, kit: 'abcdef0123456789' })
  })
  it('takes the commit it is told where there is no Git, as in a container, and says nothing it does not know', () => {
    expect(builtFrom(root, { APP_COMMIT: '0123abc' })).toEqual({ commit: '0123abc', changed: false, kit: 'abcdef0123456789' })
    expect(builtFrom(root, {})).toEqual({ commit: null, changed: false, kit: 'abcdef0123456789' })
  })
  it('never calls an unfinished update the kit it was going to', () => {
    writeFileSync(join(root, '.os-kit.json'), JSON.stringify({ name: 'Quay', kit: 'old', pending: 'new', open: { 'src/os.tsx': {} } }))
    expect(builtFrom(root, {}).kit).toBe('partial')
  })
  it('goes into the server only, never into the pages', () => {
    const plugin = blocks() as { config(config: object, env: object): { define?: Record<string, string> } }
    expect(plugin.config({ root, build: { ssr: true } }, {}).define).toHaveProperty('__APP_BUILD__')
    expect(plugin.config({ root }, {}).define).toBeUndefined()
  })
})

describe('/health', () => {
  it('stays the one word a monitor looks for', async () => { expect(await (await ask('/health')).text()).toBe('ok') })
  it('names what is running when the version is asked for', async () => {
    vi.stubGlobal('__APP_BUILD__', { commit: '0123abc', changed: false, kit: 'abcdef0123456789' })
    const said = await ask('/health?version=1')
    expect(said.headers.get('cache-control')).toBe('no-store')
    expect(await said.json()).toEqual({ version: 'abcdef0123456789', kit: 'abcdef0123456789', commit: '0123abc', changed: false })
  })
  it('says it does not know when it runs from source', async () => { expect(await (await ask('/health?version=1')).json()).toEqual({ version: null, kit: null, commit: null, changed: false }) })
})

describe('what the owner reads in the settings', () => {
  it('is short, and an unfinished update is no kit', () => {
    vi.stubGlobal('__APP_BUILD__', { commit: '0123456789abcdef0123', changed: true, kit: 'abcdef0123456789' })
    expect(runsHere()).toEqual({ commit: '0123456789ab', kit: 'abcdef0123456789', changed: true, partial: false })
    vi.stubGlobal('__APP_BUILD__', { commit: null, changed: false, kit: 'partial' })
    expect(runsHere()).toEqual({ commit: null, kit: null, changed: false, partial: true })
    vi.stubGlobal('__APP_BUILD__', undefined)
    expect(runsHere()).toBeNull()
  })
  it('comes from /ground, to the owner only', async () => {
    vi.stubGlobal('__APP_BUILD__', { commit: '0123456789abcdef0123', changed: false, kit: 'abcdef0123456789' })
    const os = await serve({ keep: sqliteKeep(join(root, 'data')), first: () => bare() })
    try {
      const nobody = await os.fetch(new Request('https://quay.example/api/ground'))
      expect(nobody.status).toBe(401); expect(await nobody.text()).not.toContain('abcdef0123456789')
      const door = await os.fetch(new Request('https://quay.example/api/door', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://quay.example' }, body: JSON.stringify({ link: (await os.link('me')).split('/').at(-1) }) }))
      const cookie = door.headers.get('set-cookie')!.split(';')[0]!
      const said = await (await os.fetch(new Request('https://quay.example/api/ground', { headers: { cookie } }))).json() as { build: object }
      expect(said.build).toEqual({ commit: '0123456789ab', kit: 'abcdef0123456789', changed: false, partial: false })
    } finally { await os.close() }
  })
})
