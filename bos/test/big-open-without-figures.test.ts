// origin: siso build. The first person in after a start does not wait for the figures of a large business: the page opens, says that they are being worked
// out, and asks for them by itself. It never gets a wrong or an old one. Everything here is made up.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held } from '../workspace/src/base/model.ts'
import type { Opening } from '../workspace/src/base/opening.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import type { Overview } from '../workspace/src/today/board.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { overview } from '../workspace/src/server/overview.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Written } from '../workspace/src/server/sql.ts'

type Os = Awaited<ReturnType<typeof serve>>
const folders: string[] = [], open: Os[] = [], at = Date.now()
const many = <T,>(n: number, make: (n: number) => T) => Array.from({ length: n }, (_, one) => make(one))
async function filled(orders: number) {
  const folder = mkdtempSync(join(tmpdir(), 'open-first-')); folders.push(folder)
  const start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' })
  const held = { ...start,
    role: [{ id: 'packer', name: 'Packer', by: 'olga', at: 1, opens: ['orders'], parts: { orders: { sees: 'own', add: true } }, tables: {} }],
    person: [...start.person!, { ...start.person![0]!, id: 'pat', name: 'Pat', access: 'member', roles: ['packer'] }],
    order: many(orders, (n) => ({ id: `o${n}`, number: `DH${n}`, who: `Buyer ${n % 50}`, by: 'olga', state: n % 7 ? 'done' : 'confirmed', at: at - n * 60_000, steps: [], currency: 'VND', lines: [{ id: 'l', words: 'Fan', count: 1, price: 1000 }] })),
    payment: many(orders, (n) => ({ id: `p${n}`, order: `o${n}`, dir: 'in', way: 'cash', for: 'part', amount: n % 5 ? 1000 : 400, currency: 'VND', by: 'olga', at: at - n * 60_000 })) } as unknown as Record<string, { id: string }[]>
  const keep = sqliteKeep(folder); let n = 0
  await keep.write(Object.entries(held).flatMap(([of, all]) => all.map((now) => ({ n: ++n, id: `c${n}`, of, item: now.id, by: 'olga', at: 1, was: null, now, whole: now }))) as unknown as Written[])
  await keep.big!.ready(); await keep.close?.()
  return folder
}
/** A start on that file, with everything that reads the book held back until `go`. */
async function started(folder: string) {
  const keep = sqliteKeep(folder), big = keep.big!, page = big.page.bind(big), dates = big.datesReady.bind(big); let held = true
  const go = () => { held = false }
  // As in a file whose days are not sorted yet.
  Object.assign(big, { datesReady: () => !held && dates() })
  big.page = ((...given: Parameters<typeof page>) => { if (held) throw new Error('read while the figures were held back'); return page(...given) }) as typeof page
  const os = await serve({ keep, first: () => ({}) as Held, who: (request) => request.headers.get('x-user') ?? '' }); open.push(os)
  await big.ready()
  const ask = async <T,>(path: string, who = 'olga') => { const answer = await os.fetch(new Request(`http://first.test/api${path}`, { headers: { 'x-user': who, 'x-opening': 'preview' } })); expect(answer.status, path).toBe(200); return (await answer.json()) as T }
  return { os, ask, go, sure: () => overview(Object.fromEntries((['house', 'person', 'role', 'table', 'order', 'bill', 'payment', 'row', 'drawer', 'snag'] as const).map((of) => [of, os.box.all(of)])) as Held, Date.now()) }
}
const plain = (one: Overview | undefined) => JSON.parse(JSON.stringify({ ...one, now: 0 })) as unknown
let large = '', little = ''
beforeAll(async () => { large = await filled(3_000); little = await filled(20) }, 60_000)
afterAll(async () => { for (const os of open) await os.close?.(); for (const one of folders) rmSync(one, { recursive: true, force: true }) })

it('opens at once, says the figures are on their way, and gives the right ones as soon as they stand', async () => {
  const { os, ask, go, sure } = await started(large)
  const first = await ask<Opening>('/boot?parts=1')
  expect(first.overview).toBeUndefined()
  expect(first.soon).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
  expect(first.counts?.order).toBe(3_000)
  let said: { overview?: Overview; soon?: string } | undefined
  const asked = ask<{ overview?: Overview; soon?: string }>('/figures').then((one) => { said = one })
  // Something is saved while they are worked out: it is in them.
  os.box.patch('order', 'o1', { state: 'cancelled' }); await os.box.settled()
  expect(said).toBeUndefined()
  go(); await asked
  expect(said!.soon).toBeUndefined()
  expect(plain(said!.overview)).toEqual(plain(sure()))
  const again = await ask<Opening>('/boot?parts=1')
  expect(again.soon).toBeUndefined()
  expect(plain(again.overview)).toEqual(plain(sure()))
}, 60_000)

it('says nothing about figures to somebody who may not see them', async () => {
  const { ask, go } = await started(large)
  const first = await ask<Opening>('/boot?parts=1', 'pat')
  expect(first).not.toHaveProperty('soon'); expect(first).not.toHaveProperty('overview')
  expect(await ask('/figures', 'pat')).toEqual({})
  go()
}, 60_000)

it('gives a small business its figures with the first answer, as before', async () => {
  const { ask, go, sure } = await started(little); go()
  const first = await ask<Opening>('/boot?parts=1')
  expect(first.soon).toBeUndefined()
  expect(plain(first.overview)).toEqual(plain(sure()))
}, 60_000)

it('the page shows itself first, then the figures, and nothing more once its records are there', async () => {
  const { os, go } = await started(large), real = globalThis.fetch, seen: (string | undefined)[] = []
  let figures = 0
  globalThis.fetch = (async (path: string, how?: RequestInit) => {
    if (String(path).endsWith('/figures')) figures += 1
    // The records come only after the figures, as on a slow line.
    if (String(path).includes('/parts')) { go(); for (let n = 0; n < 400 && seen.length < 2; n += 1) await new Promise((done) => setTimeout(done, 20)) }
    return os.fetch(new Request(`http://first.test${path}`, { ...how, headers: { ...(how?.headers as Record<string, string>), 'x-user': 'olga' } }))
  }) as typeof fetch
  try {
    const source = serverSource('/api', { who: 'olga' } as never, (_held, summary) => { seen.push(typeof summary === 'object' ? 'figures' : summary) }, true)
    const held = await source.read()
    expect(held!.order?.length).toBe(3_000)
    expect(seen).toEqual(['soon', 'figures']); expect(figures).toBe(1)
  } finally { globalThis.fetch = real }
}, 60_000)

it('sorts the days on a new file even when somebody saves all the time', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'open-first-')); folders.push(folder)
  const keep = sqliteKeep(folder), big = keep.big!, start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' }), order = { id: 'o1', number: 'DH1', who: 'Buyer', by: 'olga', state: 'confirmed', at, steps: [], currency: 'VND', lines: [] }
  let n = 0
  await keep.write([...Object.entries(start).flatMap(([of, all]) => all.map((now) => ({ n: ++n, id: `c${n}`, of, item: now.id, by: 'olga', at: 1, was: null, now, whole: now }))), { n: ++n, id: `c${n}`, of: 'order', item: 'o1', by: 'olga', at: 1, was: null, now: order, whole: order }] as unknown as Written[])
  const until = performance.now() + 10_000
  // Every save asks what is made beside it to step aside for most of a second. These come much closer together than that.
  while (!big.datesReady() && performance.now() < until) { n += 1; await keep.write([{ n, id: `c${n}`, of: 'order', item: 'o1', by: 'olga', at: 1, was: order, now: order, whole: order }] as unknown as Written[]); await new Promise((done) => setTimeout(done, 20)) }
  expect(big.datesReady()).toBe(true)
  await keep.close?.()
}, 30_000)
