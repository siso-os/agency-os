// ADR-0032. Set ADR0032_FULL=1 and TMPDIR to a disk with room for the import, WAL and backup
// to run at the original size. The ordinary regression uses the same importer and HTTP paths.
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as wait } from 'node:timers/promises'
import { Worker } from 'node:worker_threads'
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Order } from '../workspace/src/base/model.ts'
import type { Opening } from '../workspace/src/base/opening.ts'
import { defaultRules } from '../workspace/src/calendar/sources.ts'
import { madeUp } from '../workspace/src/moving/made-up.ts'
import { markOf, newIdOf } from '../workspace/src/moving/move.ts'
import { moveIn } from '../workspace/src/moving/run.ts'
import { checkCopy, sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

const full = process.env.ADR0032_FULL === '1'
const products = full ? 50_000 : 1_000, customers = products * 2, orders = products * 6
const mark = markOf('made-up/shop'), pad = (n: number) => String(n).padStart(7, '0')
const staff = [1, 5, 6, 10, 11, 15, 16, 20, 21, 25].map(n => newIdOf(mark, 'staff', 's' + n))

async function seed(dir: string) {
  const at = Date.now(), due = new Date(at + 86400000).toISOString().slice(0, 10)
  const shop = bare({ currency: 'VND', zone: 'UTC' })
  shop.agenda = [{ ...defaultRules, phone: true }]
  shop.person!.push({ ...shop.person![0]!, id: 'bot', access: 'member', agent: true, boss: 'me' })
  shop.message = Array.from({ length: 10_000 }, (_, n) => ({
    id: 'm' + n, room: 'everyone', by: 'me', at, words: 'Dispatch ' + n, marks: {},
  }))
  shop.row = Array.from({ length: 1200 }, (_, n) => ({
    id: 'task' + n, table: 'tasks', order: n, by: 'me', at, made: at, values: { name: 'Dispatch ' + n, due },
  }))
  const initial = await serve({ keep: sqliteKeep(dir), first: () => shop })
  await initial.close()
  const file = join(dir, 'shop.ndjson')
  const { tail } = madeUp(file, { products, customers, orders, staff: 40 })
  const imported = await moveIn(dir, file)
  expect(imported.stops).toEqual([])
  expect(imported.outs).toBe(0)
  rmSync(file)
  return tail.sums.order!
}

function latency(samples: number[]) {
  samples.sort((a, b) => a - b)
  const at = (p: number) => samples[Math.ceil(p * samples.length) - 1]!
  return { n: samples.length, p50: at(.5), p95: at(.95), max: at(1) }
}

it('saves from ten sessions during a paged report, live backup, PDF, calendar and first MCP seat', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'adr0032-')), copy = join(dir, 'copy.db'), file = join(dir, 'business.db')
  // Under node_modules: the build finds its packages from there, and whoever makes an app of what lies in bos/ passes it by. update-os.test.ts, beside this one, once took the build along.
  const cache = join(import.meta.dirname, '../node_modules/.cache'); mkdirSync(cache, { recursive: true })
  const built = mkdtempSync(join(cache, 'adr0032-'))
  let server: Worker | undefined, origin = ''
  const command = async (action: 'figures' | 'backup' | { link: string }) => {
    server!.postMessage(action)
    return (await once(server!, 'message'))[0]
  }
  const close = async () => {
    if (!server) return
    const current = server
    server = undefined
    current.postMessage('close')
    const [code] = await once(current, 'exit')
    expect(code).toBe(0)
  }
  const start = async (initial = false) => {
    await close()
    // Session cookies are scoped to the port. Rebind the original address on restart.
    const listen = origin ? Number(new URL(origin).port) : 0
    server = new Worker(join(built, 'adr0032-serve.js'), { workerData: { dir, initial, copy, listen } })
    ;[origin] = await once(server, 'message')
  }
  try {
    // As in the deployed app, HTTP clients, report and server each have their own event loop.
    const { build } = await import('vite')
    const input = ['adr0032-serve.ts', 'adr0032-report.ts'].map(name => join(import.meta.dirname, name))
    const { workspaces } = JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as { workspaces: string[] }
    const local = workspaces.map(folder => JSON.parse(readFileSync(join(import.meta.dirname, '../..', folder, 'package.json'), 'utf8')).name as string)
    await build({ configFile: false, logLevel: 'error', ssr: { noExternal: local },
      build: { ssr: true, outDir: built, emptyOutDir: false, rolldownOptions: { input } } })
    const client = join(built, 'adr0032-report.js')
    const expected = await seed(dir)
    if (full) console.info('Imported', orders, 'orders')
    await start(true)
    const request = (path: string, cookie: string, body?: object, headers = {}) => fetch(origin + path, {
      headers: { origin, cookie, 'content-type': 'application/json', ...headers },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    })
    const login = async (id: string) => {
      const link = (await command({ link: id }) as string).split('/').at(-1)
      const reply = await request('/api/door', '', { link })
      expect(reply.status).toBe(200)
      await reply.arrayBuffer()
      return reply.headers.getSetCookie().map(s => s.split(';')[0]).join('; ')
    }
    const owner = await login('me'), writers: { id: string; cookie: string }[] = []
    for (const id of staff) writers.push({ id, cookie: await login(id) })
    const keys = await request('/api/keys', owner, { agent: 'bot', name: 'Dispatch' })
    expect(keys.status).toBe(200)
    const { key } = await keys.json() as { key: string }
    const checked = async (reply: Promise<Response>) => {
      const response = await reply
      expect(response.status).toBe(200)
      return response
    }
    // Match Home's read-only page followed by the complete snapshot.
    const page = async (id: string, cookie: string, samples: number[]) => {
      const start = performance.now()
      const first = await (await checked(request('/api/newest?first=1', cookie))).json() as { who: string; orders: Order[] }
      const pageMs = performance.now() - start
      samples.push(pageMs)
      expect(first.who).toBe(id)
      expect(first.orders.length).toBeGreaterThan(0)
      return { start, pageMs }
    }
    const open = async (id: string, cookie: string, samples: number[]) => {
      const { start, pageMs } = await page(id, cookie, samples)
      const { boot, snapshotMs } = await checked(request('/api/boot?parts=1', cookie, undefined, { 'x-opening': 'preview' }))
        .then(async response => {
          const boot = await response.json() as Opening
          expect(boot.counts!.order).toBeGreaterThan(0)
          return { boot, snapshotMs: performance.now() - start }
        })
      let figures = boot
      while (figures.soon) figures = await (await checked(request('/api/figures', cookie))).json() as Opening
      return { pageMs, snapshotMs, figuresMs: figures.overview ? performance.now() - start : null }
    }
    const cold: number[] = [], wave: number[] = []
    const readers = [{ id: 'me', cookie: owner }, writers[1]!, writers[0]!]
    if (full) {
      for (const [i, role] of ['owner', 'manager', 'seller'].entries()) {
        await start()
        const { id, cookie } = readers[i]!, result = await open(id, cookie, cold)
        console.info('Cold opening', role, JSON.stringify(result))
        expect(result.figuresMs === null).toBe(role === 'seller')
        await command('figures')
      }
      await start()
    }
    const reads = { orders: [] as number[], rows: [] as number[], products: [] as number[], search: [] as number[],
      owner: [] as number[], manager: [] as number[], seller: [] as number[] }
    const read = async (name: 'orders' | 'rows' | 'products' | 'search', cookie: string, path: string) => {
      const start = performance.now()
      const result = await (await checked(request('/api' + path, cookie))).json() as { rows: { id: string }[]; hits: unknown[] }
      reads[name].push(performance.now() - start)
      if (name === 'search') expect(Array.isArray(result.hits)).toBe(true)
      else {
        expect(result.rows).toHaveLength(100)
        if (name === 'products') expect(result.rows.every(one => one.id.startsWith(mark + '-p-'))).toBe(true)
      }
    }
    let productsPage = ''
    const report = () => new Promise<{ n: number; total: number }>((resolve, reject) => {
      const worker = new Worker(client, { workerData: { origin, cookie: owner, customers, mark } })
      let sales: { n: number; total: number } | undefined
      worker.on('message', result => {
        if (result.products) productsPage = '/k/row?limit=100&cursor=' + encodeURIComponent(result.products)
        else sales = result
      })
      worker.on('error', reject)
      worker.on('exit', code => code === 0 && sales ? resolve(sales) : reject(Error('Report exited without totals')))
    })
    const saved = new Map<string, string>(), refused: number[] = [], times = { order: [] as number[], payment: [] as number[] }
    const overlaps: Record<string, number> = {}, durations: Record<string, number> = {}
    const during = async <T,>(name: string, work: Promise<T>) => {
      const before = saved.size, start = performance.now()
      try { return await work } finally { overlaps[name] = saved.size - before; durations[name] = performance.now() - start }
    }
    let busy = true
    const writer = async ({ id: by, cookie }: typeof writers[number], worker: number) => {
      const save = async (of: keyof typeof times, now: { id: string; at: number } & Record<string, unknown>) => {
        const start = performance.now()
        const response = await request('/api/changes', cookie, { changes: [{ id: 'c-' + now.id, item: now.id, by, at: now.at, of, was: null, now }] })
        await response.arrayBuffer()
        times[of].push(performance.now() - start)
        if (response.status === 200) saved.set(now.id, of)
        else refused.push(response.status)
      }
      // Stagger sessions as in the ten-person benchmark. Every third order is paid immediately.
      await wait(worker * 97)
      for (let i = 0; i < 10 || (busy && i < 600); i++) {
        const n = i * 10 + worker + 1, id = 'load-' + n, at = Date.now(), price = (40_000 + n % 900) * 1000
        const pick = (size: number) => pad(1 + (n * 7919) % size)
        const row = newIdOf(mark, 'customer', 'c' + pick(customers)), stock = newIdOf(mark, 'product', 'p' + pick(products))
        const browse = async () => {
          await read('orders', cookie, '/k/order?limit=100')
          await wait(100 + n % 7 * 30)
          const query = n % 3 === 0 ? 'DH' + pick(orders) : n % 3 === 1 ? '0000' + pick(customers) : 'MU-' + Number(pick(products))
          await read('search', cookie, '/find?q=' + query)
          await wait(100)
        }
        if (full && i > 0) await browse()
        await save('order', { id, number: 'T-' + n, who: 'Made-up buyer', by, at, row, currency: 'VND', taxIn: true,
          lines: [{ id: id + '-1', words: 'Dispatch', count: 1 + n % 3, price, tax: '10', stock }],
          state: 'confirmed', steps: [{ id: id + '-s', to: 'confirmed', by, at }] })
        if (n % 3 === 0 && saved.has(id)) await save('payment', { id: id + '-paid', by, at: Date.now(), order: id,
          dir: 'in', way: 'cash', for: 'part', amount: price, currency: 'VND' })
        if (full) {
          if (i === 0) await browse()
          await wait(100)
          await read('rows', cookie, '/k/row?limit=100')
          if (productsPage) await read('products', owner, productsPage)
        }
        await wait((full ? 300 : 600) + n % 5 * 100)
      }
    }
    if (full) console.info('Ten sessions ready')
    // Drain every outstanding request before closing SQLite, even when one operation fails.
    const openings = async () => {
      if (!full) return
      const first = await Promise.all(writers.map(({ id, cookie }) => open(id, cookie, wave)))
      console.info('Ten cold openings', JSON.stringify({ page: latency(wave),
        managers: latency(first.filter((_, i) => i % 2 === 1).map(one => one.pageMs)),
        sellers: latency(first.filter((_, i) => i % 2 === 0).map(one => one.pageMs)), snapshot: latency(first.map(one => one.snapshotMs)) }))
    }
    // Sample throughout the report and backup. Waiting for the slowest complete
    // snapshot before issuing the next opening would omit the busiest interval.
    const repeats = async () => {
      if (!full) return
      // One complete opening per session at a time. Keep probing the first page
      // while it is in flight, without piling up unused snapshot cursors.
      const pending = new Map<string, Promise<void>>(), errors: unknown[] = []
      while (busy) {
        await wait(2000)
        if (!busy) break
        await Promise.all(readers.map(async ({ id, cookie }, i) => {
          const times = [reads.owner, reads.manager, reads.seller][i]!
          if (pending.has(id)) await page(id, cookie, times)
          else pending.set(id, open(id, cookie, times).then(() => {}, error => { errors.push(error) }).finally(() => { pending.delete(id) }))
        }))
      }
      await Promise.all(pending.values())
      if (errors.length) throw errors[0]
    }
    const opened = openings(), repeated = repeats()
    const work = Promise.allSettled([
      during('report', report()), during('backup', command('backup')),
      during('paper', checked(request('/api/paper?of=table&id=tasks', owner)).then(r => r.arrayBuffer())),
      during('calendar', checked(request('/api/cal/ics', owner)).then(r => r.text())),
      during('seat', checked(request('/mcp', '', { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        { authorization: 'Bearer ' + key })).then(r => r.json())),
    ]).finally(() => { busy = false })
    const [results, written] = await Promise.all([work, Promise.allSettled([...writers.map(writer), opened, repeated])])
    const value = <T,>(one: PromiseSettledResult<T>) => {
      if (one.status === 'rejected') throw one.reason
      return one.value
    }
    for (const one of written) value(one)
    value(results[1])
    const sales = value(results[0]), paper = value(results[2]), calendar = value(results[3]), seat = value(results[4])
    await close()
    const db = new DatabaseSync(file, { readOnly: true })
    let lost = 0
    try {
      const found = db.prepare('SELECT 1 FROM items WHERE kind=? AND id=?')
      for (const [id, kind] of saved) if (!found.get(kind, id)) lost++
    } finally { db.close() }
    const stats = { order: latency(times.order), payment: latency(times.payment), all: latency([...times.order, ...times.payment]) }
    const screens = full ? { cold: latency(cold), wave: latency(wave), ...Object.fromEntries(Object.entries(reads).map(([key, times]) => [key, latency(times)])) } : {}
    console.info('ADR-0032', JSON.stringify({ ...stats, ...screens, peakKiB: process.resourceUsage().maxRSS, refused: refused.length, lost, sales, overlaps, durations, bytes: statSync(file).size }))
    expect(refused).toEqual([])
    expect(lost).toBe(0)
    expect(sales).toEqual({ n: orders, total: expected.total })
    expect(Buffer.from(paper, 0, 5).toString()).toBe('%PDF-')
    expect(calendar).toContain('BEGIN:VEVENT')
    expect(seat).toMatchObject({ result: { tools: expect.arrayContaining([expect.objectContaining({ name: 'look' })]) } })
    const verified = checkCopy(copy)
    console.info('Backup integrity OK', verified)
    expect(verified.rows).toBeGreaterThanOrEqual(products + customers)
    expect(times.order.length).toBeGreaterThanOrEqual(100)
    for (const [name, count] of Object.entries(overlaps)) expect(count, name).toBeGreaterThan(0)
    for (const [name, sample] of Object.entries({ ...stats, ...screens })) {
      expect.soft(sample.n, name).toBeGreaterThan(0)
      expect.soft(sample.p95, name).toBeLessThan(300)
    }
  } finally {
    await server?.terminate()
    rmSync(built, { recursive: true, force: true })
    rmSync(dir, { recursive: true, force: true })
  }
}, full ? 3_600_000 : 180_000)
