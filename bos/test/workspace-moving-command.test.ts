/// <reference path="../bin/scripts.d.ts" />
// @vitest-environment node
// Bringing a business in the way an owner does: the server as it is built, asked from the command line. Everything in it is made up.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newOs } from '../bin/new-os.mjs'
import { writer, type Line } from '../workspace/src/moving/format.ts'
import type { MovingNow } from '../workspace/src/moving/names.ts'

const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url))), root = join(KIT, 'node_modules/.cache', `moving-command-${process.pid}`), data = join(root, 'data')
const LINES: Line[] = [
  { area: 'supplier', id: 'v', name: 'Invented Supply' }, { area: 'product', id: 'p1', name: 'Pan', code: 'PAN-1', price: 500_000, cost: 300_000, supplier: 'v' },
  { area: 'customer', id: 'c1', name: 'Invented Buyer', phone: '0000000001' },
  { area: 'order', id: '1', number: 'DH1', customer: 'c1', who: 'Invented Buyer', at: Date.UTC(2026, 11, 14), state: 'done', taxIn: true, lines: [{ id: 'a', words: 'Pan', count: 2, price: 500_000, product: 'p1' }], total: 1_000_000 },
  { area: 'payment', id: '1', order: '1', at: Date.UTC(2026, 11, 15), dir: 'in', way: 'cash', amount: 400_000 },
]
const env = { PATH: process.env.PATH, DATA: data, PORT: '0', HOST: '127.0.0.1' }
const ask = (args: string[], more: Record<string, string> = {}) => { const { status, stdout, stderr } = spawnSync(process.execPath, ['--no-warnings', 'dist-server/start.js', ...args], { cwd: root, env: { ...env, ...more }, encoding: 'utf8' }); return { status, out: stdout, wrong: stderr } }
/** Everything kept, and how many of each kind. */
function kept() {
  const base = new DatabaseSync(join(data, 'business.db'), { readOnly: true })
  try {
    const all = base.prepare('SELECT kind, id, value FROM items ORDER BY kind, id').all() as { kind: string; id: string; value: string }[]
    const orders = all.filter(({ kind }) => kind === 'order').map(({ value }) => (JSON.parse(value) as { number: string }).number)
    return { orders, payments: all.filter(({ kind }) => kind === 'payment').length, seal: createHash('sha256').update(JSON.stringify(all)).digest('hex') }
  } finally { base.close() }
}
async function running<T>(work: () => T): Promise<T> {
  const child = spawn(process.execPath, ['--no-warnings', 'dist-server/start.js'], { cwd: root, env }), gone = new Promise((done) => { child.on('exit', done) })
  let said = ''
  try { for await (const part of child.stdout) { said += String(part); if (said.includes('/#/door/')) break } expect(said).toContain('Open at '); return work() } finally { child.kill('SIGTERM'); await gone }
}

describe('a business comes in from the command line', () => {
  const file = join(root, 'whole.ndjson'), bad = join(root, 'bad.ndjson'), /** Its order says one đồng less than its lines. */ odd = join(root, 'odd.ndjson')
  beforeAll(async () => {
    newOs(root, { name: 'Made-up shop', currency: 'VND', noLibrary: true })
    const [{ build }, { default: blocks }, { default: server }] = await Promise.all([import('vite'), import(/* @vite-ignore */ pathToFileURL(join(root, 'blocks/bos/vite.mjs')).href), import(/* @vite-ignore */ pathToFileURL(join(root, 'src/server/dev.mjs')).href)])
    await build({ root, configFile: false, logLevel: 'silent', plugins: [blocks({ icons: 'first' }), server()], build: { ssr: true } })
    for (const [path, lines] of [[file, LINES], [odd, LINES.map((one) => (one.area === 'order' ? { ...one, total: 999_999 } : one))]] as const) {
      const out = writer(path, { format: 'business-records', version: 1, source: 'made-up/shop', made: Date.UTC(2026, 11, 20), kind: 'whole', name: 'Made-up shop', currency: 'VND', digits: 0 })
      for (const one of lines) out.line(one)
      out.end({ theirs: 600_000, ours: 0 })
    }
    // Somebody changed a figure in it by hand.
    writeFileSync(bad, readFileSync(file, 'utf8').replace('400000', '400001'))
  })
  afterAll(() => { rmSync(root, { recursive: true, force: true }) })

  it('says that nothing is kept yet, and makes nothing', () => {
    const did = ask(['move-in', file]); expect(did.status).toBe(1); expect(did.wrong).toContain('Nothing is kept in'); expect(existsSync(data)).toBe(false)
  })
  it('refuses to write while the app runs, and still looks', async () => {
    await running(() => {
      const before = kept(), did = ask(['move-in', file]); expect(did.status).toBe(1); expect(did.wrong).toContain('The app is running. Stop it first'); expect(ask(['move-in', file, '--dry']).status).toBe(0); expect(kept()).toEqual(before)
    })
  })
  it('looks first, brings it in, looks at taking it back, and takes it back', () => {
    const before = kept(), look = ask(['move-in', file, '--dry'])
    expect(look).toMatchObject({ status: 0, wrong: '' }); expect(look.out).toContain('nothing was written'); expect(kept()).toEqual(before)
    const did = ask(['move-in', file]); expect(did).toMatchObject({ status: 0, wrong: '' }); expect(did.out).toContain('All of it is in')
    const after = kept(); expect(after).toMatchObject({ orders: ['DH1'], payments: 1 })
    const back = ask(['move-undo', '--dry']); expect(back.status).toBe(0); expect(back.out).toContain('It would take back'); expect(kept()).toEqual(after)
    const undone = ask(['move-undo']); expect(undone).toMatchObject({ status: 0, wrong: '' }); expect(undone.out).toContain('Taken back:'); expect(kept()).toMatchObject({ orders: before.orders, payments: before.payments })
  })
  it('names what cannot come, and leaves it out only when told to', () => {
    const no = ask(['move-in', odd]); expect(no.status).toBe(1); expect(no.wrong).toContain('Nothing was written.'); expect(no.wrong).toContain('order/1:')
    const did = ask(['move-in', '--leave', 'order/1,payment/1', odd, '--dry']); expect(did).toMatchObject({ status: 0, wrong: '' }); expect(did.out).toContain('order: 1 left out')
    expect(ask(['move-in', file, '--dyr'])).toMatchObject({ status: 1, wrong: 'No such choice: --dyr.\n' })
  })
  it('writes nothing when npm kept --dry for itself', () => {
    const before = kept(), did = ask(['move-in', file], { npm_config_dry_run: 'true' }); expect(did.status).toBe(1); expect(did.wrong).toContain('npm start -- move-in'); expect(kept()).toEqual(before)
  })
  it('refuses a file that does not add up, one that is not there and none at all, in plain words', () => {
    const before = kept()
    for (const [args, says] of [[['move-in', bad], 'This file is not as it was written'], [['move-in', join(root, 'none.ndjson')], 'none.ndjson'], [['move-in'], 'Which file?']] as const) {
      const did = ask([...args]); expect(did.status).toBe(1); expect(did.wrong).toContain(says); expect(did.wrong).not.toMatch(/^\s+at /m)
    }
    expect(kept()).toEqual(before)
  })
  it('writes out what goes back, once', () => {
    expect(ask(['move-in', file]).status).toBe(0)
    const to = join(root, 'back.ndjson'), did = ask(['move-back', to]); expect(did).toMatchObject({ status: 0, wrong: '' }); expect(existsSync(to)).toBe(true); expect(ask(['move-back', to]).wrong).toContain('is there already')
  })
  it('still knows what it does not know', () => {
    const did = ask(['move-out']); expect(did.status).toBe(1); expect(did.wrong).toContain('No such thing: move-out.'); expect(did.wrong).toContain('move-in, move-undo and move-back')
  })
  it('does all of it from the page as well, beside a server that steps aside and opens again', async () => {
    expect(ask(['move-undo']).status).toBe(0)
    const child = spawn(process.execPath, ['--no-warnings', 'dist-server/start.js'], { cwd: root, env }), gone = new Promise((done) => { child.on('exit', done) })
    let said = '', wrong = ''; child.stdout.setEncoding('utf8').on('data', (part: string) => { said += part }); child.stderr.setEncoding('utf8').on('data', (part: string) => { wrong += part })
    try {
      while (!said.includes('Open at ')) { if (child.exitCode !== null) throw new Error(wrong); await new Promise((done) => setTimeout(done, 100)) }
      const at = /Open at (\S+?),/.exec(said)![1]!, before = kept(), link = spawnSync(process.execPath, ['--no-warnings', 'dist-server/start.js', 'link'], { cwd: root, env, encoding: 'utf8' }).stdout.trim().split('/').at(-1)
      const jar = new Map<string, string>()
      const say = async (method: string, path: string, body?: unknown) => { const answer = await fetch(`${at}/api${path}`, { method, headers: { origin: at, ...(jar.size ? { cookie: [...jar].map((one) => one.join('=')).join('; ') } : {}), ...(body && !(body instanceof Uint8Array) ? { 'content-type': 'application/json' } : {}) }, body: body instanceof Uint8Array ? new Uint8Array(body) : body ? JSON.stringify(body) : undefined }); for (const one of answer.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) jar.set(name!, value); else jar.delete(name!) } return { status: answer.status, ...((await answer.json().catch(() => ({}))) as Partial<MovingNow> & { why?: string }) } }
      /** Until nothing runs any more; how often it was shut meanwhile is counted. */
      let shut = 0
      const still = async () => { for (let n = 0; n < 600; n++) { const now = await say('GET', '/moving'); if (now.status === 503) shut++; else if (!now.doing) return now; await new Promise((done) => setTimeout(done, 25)) } throw new Error('It never ended.') }
      expect((await say('POST', '/door', { link })).status).toBe(200); expect((await say('POST', '/way/word', { name: 'owner', word: 'three warm loaves' })).status).toBe(200); expect((await say('POST', '/sure', { word: 'three warm loaves' })).status).toBe(200)
      const bytes = readFileSync(file); expect(await say('PUT', `/moving/file?name=whole.jsonl&mark=1&size=${bytes.length}&at=0`, bytes)).toMatchObject({ status: 200, file: { bytes: bytes.length } })
      expect((await say('POST', '/moving/look', { what: 'in' })).status).toBe(200); expect((await still()).look).toMatchObject({ what: 'in', ok: true }); expect(kept().orders).toEqual(before.orders)
      expect((await say('POST', '/moving/does', { what: 'in' })).status).toBe(200); expect(await still()).toMatchObject({ status: 200, last: { what: 'in', ok: true }, came: { source: 'made-up/shop' } }); expect(kept().orders).toEqual([...before.orders, 'DH1']); expect(shut).toBeGreaterThan(0)
      // The same process, the same address, and the one who is signed in still is.
      expect(child.exitCode).toBeNull(); expect((await say('GET', '/boot')).status).toBe(200); expect(existsSync(join(data, 'moving/pid'))).toBe(false)
      await say('POST', '/sure', { word: 'three warm loaves' }); await say('POST', '/moving/look', { what: 'undo' }); expect((await still()).look).toMatchObject({ what: 'undo', ok: true })
      await say('POST', '/moving/does', { what: 'undo' }); expect(await still()).toMatchObject({ last: { what: 'undo', ok: true }, came: null }); expect(kept().orders).toEqual(before.orders)
    } finally { child.kill('SIGTERM'); await gone }
    expect(child.exitCode).toBe(0)
  })
})
