// The reading tools of an agent work in bites on the server (base/bites.ts). Their answers are held here against the same tools over all there is, in one go.
import { afterAll, describe, expect, it, vi } from 'vitest'
import { lets, letsFind } from '../workspace/src/base/bites.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import { KINDS, type Kind, type Kinds, type Order } from '../workspace/src/base/model.ts'
import { createBigOverview, openNow } from '../workspace/src/server/big-overview.ts'
import { TOOLS } from '../workspace/src/hands/tools.ts'
import { trial } from '../workspace/src/hands/trial.ts'
import { bigBoxBacking, isBigKind } from '../workspace/src/server/big-tables.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { bitesFor, findsIn, heldUp, most, patiently, theirDoor } from '../workspace/src/server/their-box.ts'
import { CHANGES, tidyWorlds, world, type Put, type World } from './big-world-kit.ts'

afterAll(() => { vi.useRealTimers(); tidyWorlds() })
const WHO = ['olga', 'p-manager', 'p-sales', 'plain', 'own', 'bot-owner', 'bot-manager', 'bot-seller', 'bot-plain'], settled = () => true
const boxOf = (w: World) => Object.assign(Object.create(null), { ...w.box, begins: (of: 'order' | 'bill') => bigBoxBacking(w.big).begins!(of), changed: () => new Map(), linked: (of: Kind, field: string, value: string) => (isBigKind(of) ? bigBoxBacking(w.big).linked!(of, field, value) : undefined), between: () => undefined, hasStaged: () => false, stillOpen: () => undefined, pages: () => undefined }) as Box
const heldBy = (w: World, who: string, kinds: readonly Kind[]) => Object.fromEntries(kinds.map((of) => [of, (w.box.all(of) as readonly Kinds[Kind][]).filter((one) => sees(w.box, who, of, one)).map((one) => asSeen(w.box, who, of, one))])) as never
const whole = (w: World, who: string) => { const box = new Box(memorySource(), heldBy(w, who, KINDS)); box.me = who; return box }
let booked = 0
const books = new WeakMap<World, ReturnType<typeof createBigOverview>>()
/** The book of the figures, as the server hands it to whoever sees all papers. */
const openIn = (w: World, who: string) => async () => { const book = books.get(w) ?? books.set(w, createBigOverview(w.big)).get(w)!, ids = await openNow(w.big, book, () => ({ box: boxOf(w), me: w.box.one('person', who)! }), settled); if (ids?.length) booked += 1; return ids }
function seat(w: World, who: string) {
  const real = boxOf(w), box = new Box(memorySource(), heldBy(w, who, KINDS.filter((of) => !isBigKind(of))))
  box.attachBacking(theirDoor({ box: real, big: w.big, who, settled, open: openIn(w, who) })); box.me = who; lets(box, bitesFor(real, who, settled)); letsFind(box, findsIn(w.big, settled))
  return box
}
const run = (box: Box, name: string, given: object) => { try { return TOOLS.find((one) => one.name === name)!.run(box, given as never) } catch (error) { if ((error as Error).name === 'Wrong' || error instanceof Error) return `wrong: ${(error as Error).message}`; throw error } }
const asked = (w: World): [string, object][] => { const one = w.big.allOf('order')[3] as Order; return [['look', {}], ['order', {}], ['open', { what: 'debts' }], ['bank', {}], ['market', {}], ...(['order', 'bill', 'payment', 'row'] as const).flatMap((of) => w.big.allOf(of).slice(-6).map((each): [string, object] => ['open', { what: `${of}/${each.id}` }])), ...w.box.all('person').map((each): [string, object] => ['open', { what: `person/${each.id}` }]), ...w.box.all('table').flatMap((one): [string, object][] => [['rows', { table: one.name }], ['rows', { table: one.name, words: 'a', most: 5 }]]), ...[one.number, one.who, 'an', one.lines[0]?.words.split(' ')[0] ?? 'x', 'zzzz'].map((words): [string, object] => ['find', { words: words || 'a' }]), ['find', { words: String(one.who || 'a'), most: 3 }]] }

describe('what an agent reads', () => {
  for (const seed of [21, 22, 23]) it(`is the same in bites as in one go, over changes (${seed})`, async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
    const w = await world(seed, 70), before = heldUp.n
    if (seed > 21) { w.big.startBackground(); await w.big.ready() }
    let long = 0
    for (let round = 0; round < 4; round++) {
      for (const who of WHO) for (const [name, given] of asked(w)) {
        const old = run(whole(w, who), name, given), now = await patiently(() => run(trial(seat(w, who), who).on, name, given), true)
        expect(now === old, `${who} ${name} ${round}`).toBe(true)
        if (old.length > 100) long += 1
      }
      for (let n = 0; n < 6; n++) { const puts = w.pick(CHANGES.slice(0, 12))[1](w); if (puts.length) await w.save(...puts) }
    }
    expect(long).toBeGreaterThan(40)
    expect(booked).toBeGreaterThan(4)
    expect(heldUp.n).toBe(before)
    await w.keep.close?.()
  }, 120_000)

  it('only so much is done for one question, and it says so', async () => {
    const w = await world(25, 70), was = { ...most }, SAID = 'That is too much for one question. Ask for a shorter time, one customer or one table.'
    const ask = (who: string, name: string, given: object = {}) => patiently(() => TOOLS.find((one) => one.name === name)!.run(trial(seat(w, who), who).on, given as never), true).catch((error: Error) => error.message)
    try {
      const bank = await ask('olga', 'bank'); expect(bank).not.toBe(SAID)
      Object.assign(most, { held: 5 }); expect(await ask('olga', 'bank')).toBe(SAID); expect(await ask('olga', 'find', { words: 'a' })).not.toBe(SAID)
      Object.assign(most, was, { read: 5 }); expect(await ask('olga', 'find', { words: 'a' })).toBe(SAID)
      // A part of `look` that is too much is left out by name, and the rest is told.
      const look = await ask('olga', 'look'); expect(look).toContain('## Tables'); expect(look).toContain('very many rows'); expect(look).toContain('Invoices and bills: too many to count here')
      // One very large question at a time, and one that says no gives its place back.
      Object.assign(most, was, { large: 1 }); const all = await Promise.all(['olga', 'p-manager', 'olga'].map((who) => ask(who, 'bank'))); expect(all[0]).toBe(bank); expect(all[2]).toBe(bank)
      Object.assign(most, { held: 5 }); expect(await Promise.all([ask('olga', 'bank'), ask('olga', 'bank')])).toEqual([SAID, SAID])
      Object.assign(most, was); expect(await ask('olga', 'bank')).toBe(bank)
      // Somebody at the screen, and work of the server's own, has no such limit.
      Object.assign(most, { held: 1, read: 1 }); expect(await patiently(() => run(seat(w, 'olga'), 'bank', {}))).toBe(bank)
    } finally { Object.assign(most, was) }
    await w.keep.close?.()
  }, 60_000)

  it('writes the same as over all there is: numbers, names, and what is owed', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
    const w = await world(26, 70), at = heldUp.n; let done = 0, refused = 0
    const some = w.big.allOf('order'), due = w.big.allOf('bill').filter((one) => one.way === 'in' && one.order), now = Date.now(), paidOn = new Set(due.map((one) => one.order!)); expect(paidOn.size).toBeGreaterThan(2)
    await w.save(...some.map((one, n): Put => ['order', one.id, { ...one, number: n % 3 ? `${1500 + n}` : `W-${1400 - n}`, ...(n % 11 === 5 ? { drawer: 'd1', number: '9000' } : {}), at: now - 1000 * ((n * 7) % 60), currency: n % 2 ? 'VND' : 'USD', taxIn: n % 4 === 0 ? true : undefined, lines: one.lines.map((line) => ({ ...line, tax: `${n % 5}` })) } as never]),
      ...w.big.allOf('bill').map((one, n): Put => ['bill', one.id, { ...one, number: n % 2 ? `INV-0${100 + n}` : `B${700 - n}`, tax: `${n % 7}` } as never]), ...due.map((one, n): Put => ['payment', `onbill${n}`, { ...w.big.allOf('payment')[0]!, id: `onbill${n}`, order: undefined, bill: one.id, amount: 300 + n, at: now - n } as never]))
    w.big.startBackground(); await w.big.ready(); expect(bigBoxBacking(w.big).begins!('order')?.length).toBeGreaterThan(0); expect(bigBoxBacking(w.big).begins!('bill')?.length).toBeGreaterThan(0)
    // What is new has a name of its own each time: it is said by where it comes first.
    const plainly = (said: unknown) => { const names = new Map<string, string>(); return JSON.stringify(said).replace(/[0-9a-z]{8}-?[0-9a-z-]{4,}|(?<="id":")[^"]+/g, (id) => { if (w.box.all('row').some((one) => one.id === id) || (['order', 'bill', 'payment'] as const).some((of) => w.big.one(of, id))) return id; if (!names.has(id)) names.set(id, `new${names.size}`); return names.get(id)! }) }
    const work = (box: Box, who: string, name: string, given: object) => { const { on, step } = trial(box, who), text = run(on, name, given); return plainly([text, step().map(({ of, item, now }) => [of, item, now])]) }
    for (const who of ['olga', 'p-manager', 'p-sales', 'own']) for (let round = 0; round < 2; round++) {
      const orders = whole(w, who).all('order'), bills = whole(w, who).all('bill'), rows = whole(w, who).all('row').filter((one) => !one.bin), lines = [{ words: 'x', price: 1000 }], table = (id: string) => w.box.one('table', id)!.name
      const asks: [string, object][] = [
        ['order', { who: 'New one', lines }], ['order', { who: 'New one', lines, state: 'confirmed', pay: { way: 'cash' } }], ['bill', { way: 'we_send', who: 'New one', lines }], ['bill', { way: 'we_were_sent', who: 'New one', lines }],
        ...[...orders].sort((a, z) => Number(paidOn.has(z.id)) - Number(paidOn.has(a.id))).slice(0, 12).flatMap((one): [string, object][] => [['order', { order: one.number, state: 'cancelled', why: 'x' }], ['order', { order: `order/${one.id}`, pay: { way: 'card' } }], ['order', { order: `${one.who} ${one.number}` }], ['order', { order: one.who, note: 'n' }]]),
        ['order', { who: 'New one', lines, state: 'confirmed', pay: { way: 'cash', amount: 1 } }], ...bills.slice(0, 8).flatMap((one): [string, object][] => [['bill', { bill: one.number, note: 'n' }], ['bill', { bill: `bill/${one.id}`, state: 'sent' }]]), ['order', { order: 'nobody has this', note: 'n' }], ['bill', { bill: 'nobody has this', note: 'n' }], ['order', { order: '', note: 'n' }],
        ['put_rows', { table: table('goods'), rows: [{ values: { Name: 'Twin' } }, { values: { Name: 'Twin' } }, { row: 'Twin', values: { Name: 'Twin two' } }, { values: { Name: 'twin' } }] }],
        ...rows.slice(0, 6).map((one): [string, object] => ['put_rows', { table: table(one.table), rows: [{ values: { Name: `${one.values.name}` } }, { row: `${one.values.name}`, values: { Name: 'Other' } }, { values: { Name: `${one.values.name}` } }] }]),
      ]
      for (const [name, given] of asks) {
        const old = work(whole(w, who), who, name, given), now = await patiently(() => work(seat(w, who), who, name, given), true)
        expect(now, `${who} ${name} ${JSON.stringify(given).slice(0, 80)}`).toBe(old); if (old.includes('wrong: ')) refused += 1; else done += 1
      }
      for (let n = 0; n < 6; n++) { const puts = w.pick(CHANGES.slice(0, 12))[1](w); if (puts.length) await w.save(...puts) }
    }
    expect(done).toBeGreaterThan(40); expect(refused).toBeGreaterThan(5); expect(heldUp.n).toBe(at)
    await w.keep.close?.()
  }, 120_000)

  it('a planted leak is caught', async () => {
    const w = await world(24, 70), who = 'p-sales', box = seat(w, who), old = run(whole(w, who), 'order', {})
    const foreign = w.big.allOf('order').filter((one) => !sees(w.box, who, 'order', one)); expect(foreign.length).toBeGreaterThan(0)
    await patiently(() => { box.stillOpen()!.order.push(...foreign.map((one) => ({ ...one, state: 'confirmed' as const }))); expect(run(box, 'order', {}) === old).toBe(false) })
    await w.keep.close?.()
  }, 60_000)
})

it('helpers share the space for whole lists and release it even when a question fails', async () => {
  const w = await world(27, 70), was = most.held
  const one = seat(w, 'olga'), other = seat(w, 'p-manager')
  most.held = w.ids.row.length
  try {
    const message = 'That is too much for one question. Ask for a shorter time, one customer or one table.'
    await expect(patiently(async () => {
      expect(one.all('row')).toHaveLength(most.held)
      await expect(patiently(() => other.all('row'), true)).rejects.toThrow(message)
      throw new Error('finished early')
    }, true)).rejects.toThrow('finished early')
    expect(await patiently(() => other.all('row'), true)).toHaveLength(most.held)
  } finally { most.held = was; await w.keep.close?.() }
})

it('counts all search hits and keeps the first results in the best rank even when they come last', async () => {
  const w = await world(28, 0)
  try {
    const sale = (id: string, who: string): Put => ['order', id, { ...w.makes.order(id), who, lines: [{ id: 'l', words: 'needleword', count: 1, price: 1 }] }]
    await w.save(...Array.from({ length: 120 }, (_, n) => sale('early' + n, 'Buyer')), sale('late1', 'needleword'), sale('late2', 'needleword'), sale('late3', 'needleword'))
    const answer = await patiently(() => run(seat(w, 'olga'), 'find', { words: 'needleword', most: 2 }), true)
    expect(answer.split('\n').map(line => line.split(' ')[0])).toEqual(['123', 'order/late1', 'order/late2'])
    expect(answer).toContain('123 found, the best 2')
  } finally { await w.keep.close?.() }
})

it('declines a second large scan when the queue is full and admits it after the first finishes', async () => {
  const w = await world(29, 70), was = { ...most }
  try {
    const page = () => Array.from(seat(w, 'olga').pages('row', {})!).flat()
    Object.assign(most, { large: 1, read: w.ids.row.length })
    await patiently(async () => {
      expect(page()).toHaveLength(w.ids.row.length)
      await expect(patiently(page, true)).rejects.toThrow('That is too much for one question.')
    }, true)
    expect(await patiently(page, true)).toHaveLength(w.ids.row.length)
  } finally { Object.assign(most, was); await w.keep.close?.() }
})

it('shares a cold book between startup and a helper asking for open orders', async () => {
  const w = await world(30, 70), box = boxOf(w), book = createBigOverview(w.big)
  let ready = false
  const building = book.build(box, () => ready)
  const reading = openNow(w.big, book, () => ({ box, me: w.box.one('person', 'olga')! }), settled)
  const read = vi.spyOn(w.big, 'readMeta')
  try {
    await new Promise<void>(done => setImmediate(done))
    const startedEarly = read.mock.calls.some(([key]) => key === 'open_papers')
    ready = true
    const [, orders] = await Promise.all([building, reading])
    expect(startedEarly).toBe(false)
    expect(orders?.length).toBeGreaterThan(0)
    expect(read.mock.calls.filter(([key]) => key === 'open_papers')).toHaveLength(1)
  } finally { ready = true; read.mockRestore(); await w.keep.close?.() }
})
