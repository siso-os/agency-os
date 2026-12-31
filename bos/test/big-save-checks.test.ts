// origin: siso build. Before money or an order is saved, the server asks: is this number taken, was this written down a moment ago, may this be done.
// Kept on the disk, those answers come from small indexes instead of a look at everything. Here each is held against the look at everything, on
// made-up steps: new papers, edits, deletes, undo, a number used again after a delete, several edits in one step.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { back, Box, type BoxBacking } from '../workspace/src/base/box.ts'
import { isOwner, type World } from '../workspace/src/base/line.ts'
import { same, slim } from '../workspace/src/base/merge.ts'
import type { Change, Held, Kind, Kinds, Order, Source } from '../workspace/src/base/model.ts'
import { applyPromo, buyerOf, isFresh, normCode, promoWhyText, wrongPromo } from '../workspace/src/goods-prices/promos.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { wrongStep } from '../workspace/src/order-rules/say.ts'
import { again, refused } from '../workspace/src/people/refused.ts'
import { wrongProof } from '../workspace/src/proof/gate.ts'
import { takenIn } from '../workspace/src/proof/numbers.ts'
import { likeOne, oneMore } from '../workspace/src/proof/twice.ts'
import { bigBoxBacking } from '../workspace/src/server/big-tables.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Written } from '../workspace/src/server/sql.ts'

const folders: string[] = []
afterAll(() => { for (const one of folders) rmSync(one, { recursive: true, force: true }) })
const folderOf = () => { const one = mkdtempSync(join(tmpdir(), 'big-saves-')); folders.push(one); return one }
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
type Any = Record<string, unknown> & { id: string }

/** Every answer the server asks for before it writes. */
const asked = (world: World, step: Change[]) => {
  const twice = again(world, step)
  return { stop: wrongStep(world, step), proof: wrongProof(world, step), taken: takenIn(world, step), like: likeOne(world, step), sure: likeOne(world, step, true), more: oneMore(world, step), again: twice && { name: twice.constructor.name, words: twice.message }, refused: refused(world, step) }
}

async function play(seed: number, steps: number, spoil: (backing: BoxBacking) => BoxBacking = (one) => one) {
  const roll = dice(seed), pick = <T,>(from: readonly T[]): T => from[Math.floor(roll() * from.length)]!, chance = (p: number) => roll() < p
  const keep = sqliteKeep(folderOf()), big = keep.big!, start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' })
  let n = 0, clock = Date.UTC(2026, 0, 5, 9)
  await keep.write(Object.entries(start).flatMap(([of, all]) => (all as unknown as Any[]).map((one) => { n += 1; return { n, id: `s${n}`, of, item: one.id, by: 'olga', at: clock, was: null, now: one, whole: one } })) as unknown as Written[])
  await big.allSmall(); big.startBackground(); await big.ready()
  const box = new Box({} as Source, start as Held)
  box.whole = true; box.attachBacking(spoil(bigBoxBacking(big)))
  const plain: World = { all: (of) => box.all(of), one: (of, id) => box.one(of, id) }
  const write = async (step: Change[]) => {
    const whole = step.map((one) => ({ ...one, was: box.one(one.of, one.item) ?? null }))
    await keep.write(whole.map(({ was, now, ...one }) => ({ ...one, n: ++n, ...slim(was, now), whole: now })) as unknown as Written[])
    box.hear(whole)
  }
  const NUMBERS = ['DH-1', 'DH-2', ' DH-2 ', 'DH-0003', 'DH-9', 'DH-10', '7', '8', '123456789012345', 'plain', 'DH-1x', '', '\u2003DH-9\u00a0', 'ĐH-1', 'DH-', 'dh-2'], WHO = ['An', ' an', 'Bình', 'Chi', ''], SUMS = [1000, 1000, 2500, 100_000]
  let made = 0
  const at = () => clock - Math.floor(roll() * 14 * 60_000) * (chance(0.1) ? 40 : 1)
  const any = (of: Kind): Any | undefined => { const all = box.all(of) as unknown as Any[]; return all.length ? pick(all) : undefined }
  // The id does not follow the time, like the real ones.
  const id = () => `${Math.floor(roll() * 1e6).toString(36)}-${++made}`
  const line = () => ({ id: `l${++made}`, words: 'Fan', price: pick(SUMS), count: pick([1, 1, 2]), tax: '0' })
  const maker: Partial<Record<Kind, () => Any>> = {
    order: () => { const state = pick(['draft', 'confirmed', 'confirmed', 'over', 'cancelled']); return { id: id(), number: pick(NUMBERS), who: pick(WHO), state, by: 'olga', at: at(), steps: state === 'draft' ? [] : [{ id: `t${++made}`, to: state, by: 'olga', at: clock }], currency: chance(0.9) ? 'VND' : 'USD', lines: [line()] } },
    bill: () => ({ id: id(), way: pick(['in', 'in', 'out']), number: pick(NUMBERS), who: pick(WHO), lines: [line()], tax: '0', currency: 'VND', sent: '2026-01-05', due: '2026-02-05', state: pick(['draft', 'sent', 'sent', 'paid', 'void']), by: 'olga', at: at(), ...(chance(0.7) && any('order') ? { order: (box.all('order').find((one) => one.state === 'draft' && chance(0.3)) ?? any('order')!).id } : {}), ...(chance(0.15) && any('bill') ? { turns: any('bill')!.id } : {}) }),
    payment: () => {
      const turned = chance(0.25) ? any('payment') : undefined
      if (turned) return { ...turned, id: id(), at: at(), dir: turned.dir === 'in' ? 'back' : 'in', turns: turned.id, why: 'wrong one' }
      const order = chance(0.7) ? any('order') : undefined, bill = !order || chance(0.2) ? any('bill') : undefined
      return { id: id(), ...(order ? { order: order.id } : {}), ...(bill ? { bill: bill.id } : {}), by: 'olga', at: at(), currency: chance(0.95) ? 'VND' : 'USD', amount: pick(SUMS), dir: chance(0.8) ? 'in' : 'back', for: 'part', way: pick(['cash', 'transfer']), ...(chance(0.2) ? { over: true } : {}), ...(chance(0.1) ? { again: 'x' } : {}), ...(chance(0.3) && any('drawer') ? { drawer: any('drawer')!.id } : {}) }
    },
    drawer: () => ({ id: id(), till: pick(['Till 1', 'Till 2']), currency: 'VND', by: 'olga', at: at(), float: 0, moves: [] }),
    transfer: () => ({ id: id(), from: 'cash', to: 'bank', cents: pick(SUMS), currency: 'VND', day: '2026-01-05', by: 'olga', at: at() }),
  }
  const recent: { of: 'payment' | 'bill' | 'transfer'; id: string }[] = []
  const KINDS = ['order', 'order', 'bill', 'bill', 'payment', 'payment', 'payment', 'drawer', 'transfer'] as const
  const one = (): Change => {
    // Somebody takes away, or prices anew, a draft that has an invoice already.
    const billed = chance(0.08) ? box.all('order').find((each) => each.state === 'draft' && box.all('bill').some((bill) => bill.order === each.id) && chance(0.4)) : undefined
    if (billed) return { id: `c${++made}`, of: 'order', item: billed.id, by: 'olga', at: clock, was: billed, now: chance(0.5) ? null : { ...billed, lines: [line()] } as unknown as Kinds[Kind] }
    // Somebody taps twice, or writes a payment down again after it was turned back.
    const lately = chance(0.25) ? recent[Math.floor(roll() * recent.length)] : undefined, once = lately && box.one(lately.of, lately.id) as unknown as Any | undefined
    if (lately && once) {
      const now = { ...once, id: id(), at: clock, ...(lately.of === 'payment' && !once.turns && chance(0.4) ? { dir: once.dir === 'in' ? 'back' : 'in', turns: once.id, why: 'wrong one' } : {}) }
      return { id: `c${++made}`, of: lately.of, item: now.id, by: 'olga', at: clock, was: null, now: now as unknown as Kinds[Kind] }
    }
    const of = pick(KINDS), had = chance(0.35) ? any(of) : undefined, make = maker[of]!
    let now: Any | null = make()
    if (had && chance(0.2)) now = null
    else if (had) {
      const other = make(); now = { ...had }
      for (const key of ['number', 'who', 'state', 'order', 'bill', 'turns', 'amount', 'way', 'at', 'lines'] as const) if (chance(0.25) && (key in had || key in other)) { if (other[key] === undefined) delete now[key]; else now[key] = other[key] }
      if (of === 'drawer') { now = { ...had, moves: [...(had.moves as object[]), { id: `m${++made}`, dir: 'out', amount: pick(SUMS), why: 'change', by: 'olga', at: clock }], ...(chance(0.3) ? { closed: { count: 1000, expected: 1000, by: 'olga', at: clock } } : {}) } }
    }
    return { id: `c${++made}`, of, item: had?.id ?? now!.id, by: 'olga', at: clock, was: (had ?? null) as Kinds[Kind] | null, now: now as Kinds[Kind] | null }
  }
  const seen = { stop: 0, taken: 0, like: 0, refused: 0, keyed: 0 }, wrong: string[] = []
  let last: Change[] = []
  for (let round = 0; round < steps; round += 1) {
    clock += Math.floor(roll() * 4 * 60_000)
    const step: Change[] = []
    if (last.length && chance(0.1)) step.push(...back(last).map((each) => ({ ...each, id: `u${++made}`, at: clock, was: box.one(each.of, each.item) ?? null })).filter((each) => each.was || each.now))
    else for (let many = pick([1, 1, 2, 4]); many > 0; many -= 1) {
      const next = one(), kept = step.find((each) => each.item === next.item)
      if (kept) continue
      // A payment for the order beside it, the way the till saves a sale.
      const order = step.find((each) => each.of === 'order' && each.now)
      if (next.of !== 'order' && next.now && !next.was && order && chance(0.6) && next.of !== 'drawer' && next.of !== 'transfer') next.now = { ...next.now, order: order.item } as Change['now']
      step.push(next)
    }
    if (!step.length) continue
    // Some of what comes in names the line of the bank it is, out of few: often one that was written down before.
    for (const each of step) if (each.now && !each.was && ['payment', 'bill', 'transfer'].includes(each.of) && chance(0.15)) each.now = { ...each.now, key: `bank-${pick([1, 2, 3, 4, 5, 6])}` } as Change['now']
    const now = asked(box, step), then = asked(plain, step)
    if (!same(now, then)) wrong.push(`${seed}/${round}: ${JSON.stringify({ step: step.map(({ of, item }) => `${of}/${item}`), now: { ...now, more: undefined }, then: { ...then, more: undefined } }).slice(0, 700)}`)
    for (const key of ['stop', 'taken', 'like', 'refused'] as const) if (key === 'taken' ? then.taken.length : then[key]) seen[key] += 1
    if (then.proof === 'keyed') seen.keyed += 1
    // Most is written whether it may be or not: old papers were not all made by these rules.
    // The store itself holds back a payment that is turned back twice.
    if (!then.refused || chance(0.7)) { try { await write(step); last = step; for (const { of, item, now } of step) if (now && (of === 'payment' || of === 'bill' || of === 'transfer')) recent.push({ of, id: item }); recent.splice(0, recent.length - 4) } catch { last = [] } }
  }
  box.dispose(); await keep.close?.()
  return { seen, wrong }
}

describe('what is asked before a save', () => {
  it('says the same from the indexes as from a look at everything', async () => {
    const seen = { stop: 0, taken: 0, like: 0, refused: 0, keyed: 0 }
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const one = await play(seed, 220)
      expect(one.wrong).toEqual([])
      for (const key of Object.keys(seen) as (keyof typeof seen)[]) seen[key] += one.seen[key]
    }
    // The made-up steps do run into every one of the rules, often.
    expect(Math.min(...Object.values(seen)), JSON.stringify(seen)).toBeGreaterThan(80)
  }, 120_000)

  it.each<[string, (one: BoxBacking) => BoxBacking]>([
    ['a number that is taken', (one) => ({ ...one, numbers: (kind) => { const had = one.numbers!(kind); return had && { ...had, has: (number) => had.has(number).slice(1) } } })],
    ['the highest number', (one) => ({ ...one, numbers: (kind) => { const had = one.numbers!(kind); return had && { ...had, highest: () => undefined } } })],
    ['the same money a moment ago', (one) => ({ ...one, between: (kind, from, until) => one.between!(kind, from, until)?.slice(1) })],
    ['a payment that was turned back', (one) => ({ ...one, linked: (kind, field, value) => (field === 'turns' ? [] : one.linked!(kind, field, value)) })],
    ['a line of the bank that is written down already', (one) => ({ ...one, linked: (kind, field, value) => (field === 'key' ? [] : one.linked!(kind, field, value)) })],
    ['a payment of the order', (one) => ({ ...one, linked: (kind, field, value) => (kind === 'payment' && field === 'order' ? one.linked!(kind, field, value)?.slice(1) : one.linked!(kind, field, value)) })],
    ['a bill of the order', (one) => ({ ...one, linked: (kind, field, value) => (kind === 'bill' && field === 'order' ? one.linked!(kind, field, value)?.slice(1) : one.linked!(kind, field, value)) })],
  ])('notices when the index misses %s', async (_what, spoil) => {
    let wrong = 0
    for (const seed of [1, 2, 3]) wrong += (await play(seed, 220, spoil)).wrong.length
    expect(wrong).toBeGreaterThan(0)
  }, 60_000)

  it('gives a number to one of two people who save it at once, and it is free again once that order is gone', async () => {
    const start = bare({ name: 'Made up', currency: 'VND' }, { id: 'ann', name: 'Ann' })
    const os = await serve({ keep: sqliteKeep(folderOf()), first: () => ({ ...start, person: [...start.person!, { ...start.person![0]!, id: 'ben', name: 'Ben' }] }) as Held, who: (request) => request.headers.get('x-user') ?? 'ann' })
    try {
      const order = (id: string, by: string) => ({ id, number: 'DH-1', who: '', state: 'draft', by, at: Date.now(), steps: [], currency: 'VND', lines: [] })
      const send = async (by: string, was: object | null, now: object | null, item: string) => { const answer = await os.fetch(new Request('http://saves.test/api/changes', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://saves.test', 'x-user': by }, body: JSON.stringify({ changes: [{ id: `${item}-${now ? 'put' : 'drop'}`, of: 'order', item, by, at: Date.now(), was, now }] }) })); return { status: answer.status, body: await answer.text() } }
      const both = await Promise.all([send('ann', null, order('o1', 'ann'), 'o1'), send('ben', null, order('o2', 'ben'), 'o2')])
      expect(both.map((one) => one.status).sort(), JSON.stringify(both)).toEqual([200, 409])
      expect(both.find((one) => one.status === 409)!.body).toContain('DH-2')
      const first = both[0]!.status === 200 ? 'o1' : 'o2', by = first === 'o1' ? 'ann' : 'ben', kept = (await (await os.fetch(new Request('http://saves.test/api/k/order'))).json() as { rows: Any[] }).rows
      expect(kept.map((one) => one.id)).toEqual([first])
      expect((await send(by, kept[0]!, null, first)).status).toBe(200)
      expect((await send('ann', null, order('o3', 'ann'), 'o3')).status).toBe(200)
    } finally { await (os as { close?: () => Promise<void> | void }).close?.() }
  })

  it('reads no whole list for an order, a payment, a line of the bank, an invoice or a product', async () => {
    const start = bare({ name: 'Made up', currency: 'VND' }, { id: 'ann', name: 'Ann' }), keep = sqliteKeep(folderOf()), big = keep.big!, read: string[] = []
    const goods = { id: 'goods', name: 'Goods', fields: [{ id: 'name', name: 'Name', type: 'text' }] }
    const os = await serve({ keep, first: () => ({ ...start, table: [...(start.table ?? []), goods] }) as unknown as Held, who: () => 'ann' })
    try {
      await big.ready()
      const all = big.allOf.bind(big); let now = ''
      big.allOf = ((kind: 'order') => { read.push(`${now}: ${kind}`); return all(kind) }) as typeof big.allOf
      const at = Date.now(), send = async (what: string, ...puts: [Kind, Record<string, unknown>, Record<string, unknown>?][]) => {
        now = what
        const answer = await os.fetch(new Request('http://saves.test/api/changes', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://saves.test' }, body: JSON.stringify({ changes: puts.map(([of, one, was]) => ({ id: `${what}-${String(one.id)}`, of, item: one.id, by: 'ann', at, was: was ?? null, now: one })) }) }))
        expect(answer.status, `${what}: ${await answer.text()}`).toBe(200)
      }
      const order = (id: string) => ({ id, number: id, who: 'A buyer', state: 'confirmed', by: 'ann', at, steps: [{ id: `${id}-s`, to: 'confirmed', by: 'ann', at }], currency: 'VND', lines: [{ id: `${id}-l`, words: 'Fan', count: 1, price: 900_000, tax: '0' }] })
      const pay = (id: string, amount: number, more: object = {}) => ({ id, order: 'o1', dir: 'in', way: 'cash', for: 'part', amount, currency: 'VND', by: 'ann', at, ...more })
      const thing = { id: 'fan', table: 'goods', values: { name: 'Fan' }, by: 'ann', at }
      await send('product', ['row', thing]); await send('product again', ['row', { ...thing, values: { name: 'Big fan' } }, thing])
      await send('order', ['order', order('o1')]); await send('order again', ['order', { ...order('o1'), who: 'Another' }, order('o1')])
      await send('payment', ['payment', pay('p1', 1_000)]); await send('bank', ['payment', pay('p2', 2_000, { way: 'transfer', key: 'bank-1' })])
      await send('invoice', ['bill', { id: 'b1', way: 'in', number: 'HD-1', who: 'A buyer', lines: order('o1').lines, tax: '0', currency: 'VND', sent: '2026-01-05', due: '2026-02-05', state: 'draft', by: 'ann', at }])
      await send('sale at the till', ['order', order('o2')], ['payment', pay('p3', 3_000, { order: 'o2' })])
      expect(read).toEqual([])
      big.allOf('order'); expect(read.length, 'the count counts').toBe(1)
    } finally { await (os as { close?: () => Promise<void> | void }).close?.() }
  })
})

/** The rule for codes word for word as it was, when it went through all orders. */
function wrongPromoAsItWas(held: World, changes: readonly Change[]): string | undefined {
  if (!changes.some((one) => one.of === 'order')) return undefined
  const lang = held.one('house', 'house')?.lang ?? 'en', orders = new Map<string, Order>(held.all('order').map((one) => [one.id, one]))
  const world: World = { all: ((of: Kind) => (of === 'order' ? [...orders.values()] : held.all(of))) as World['all'], one: ((of: Kind, id: string | null | undefined) => (of === 'order' ? (id ? orders.get(id) : undefined) : held.one(of, id))) as World['one'] }
  for (const { of, item, was, now } of changes) {
    if (of !== 'order') continue
    const prev = was as Order | null, next = now as Order | null
    if (next && next.promo && next.state !== 'cancelled') {
      const fresh = !prev || prev.state === 'cancelled' || !prev.promo || normCode(prev.promo.code) !== normCode(next.promo.code) || next.promo.cents > prev.promo.cents
      if (fresh) {
        const approver = next.promo.belowCostYes ? held.one('person', next.promo.belowCostYes.by) : undefined, belowCostYes = approver && isOwner(approver) ? next.promo.belowCostYes : undefined
        const res = applyPromo(world, next.promo.code, { lines: next.lines, customer: buyerOf(next), today: dayKey(next.at || Date.now()), taxIn: next.taxIn, excludeOrderId: next.id, ...(belowCostYes ? { belowCostYes } : {}) })
        if (!res.ok) return promoWhyText(res.why, lang)
        if (next.promo.cents > res.cents) return lang === 'vi' ? 'Mức giảm vượt quá quy định của mã này.' : 'That discount is more than this code allows.'
      }
    }
    if (next) orders.set(item, next); else orders.delete(item)
  }
  return undefined
}

async function shop(spoil: (backing: BoxBacking) => BoxBacking = (one) => one) {
  const keep = sqliteKeep(folderOf()), big = keep.big!, start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' }), at = Date.UTC(2026, 0, 5, 9)
  start.house![0] = { ...start.house![0]!, promos: [
    { id: 'a', code: 'Tet', off: { cents: 100 }, maxAll: 6 }, { id: 'b', code: 'KHÁCH', off: { cents: 200 }, maxEach: 1 }, { id: 'c', code: 'straße', off: { percent: '10' } }, { id: 'd', code: 'gone', off: { cents: 5 }, offNow: true },
  ] } as unknown as Kinds['house']
  let n = 0
  await keep.write(Object.entries(start).flatMap(([of, all]) => (all as unknown as Any[]).map((one) => { n += 1; return { n, id: `s${n}`, of, item: one.id, by: 'olga', at, was: null, now: one, whole: one } })) as unknown as Written[])
  await big.allSmall(); big.startBackground(); await big.ready()
  const box = new Box({} as Source, start as Held); box.whole = true; box.attachBacking(spoil(bigBoxBacking(big)))
  const plain: World = { all: (of) => box.all(of), one: (of, id) => box.one(of, id) }
  const order = (id: string, code?: string, more: object = {}) => ({ id, number: id, who: 'An', row: 'an', state: 'confirmed', by: 'olga', at, steps: [], currency: 'VND', lines: [{ id: 'l', words: 'Fan', price: 1000, count: 1, tax: '0' }], ...(code === undefined ? {} : { promo: { code, cents: 5 } }), ...more }) as unknown as Order
  const put = (id: string, now: Order | null): Change => ({ id: `c-${id}-${++n}`, of: 'order', item: id, by: 'olga', at, was: box.one('order', id) ?? null, now })
  const save = async (...step: Change[]) => { await keep.write(step.map(({ was, now, ...one }) => ({ ...one, n: ++n, ...slim(was, now), whole: now })) as unknown as Written[]); box.hear(step) }
  const ask = (...step: Change[]) => { const now = wrongPromo(box, step), then = wrongPromoAsItWas(plain, step); return { now, then } }
  return { box, order, put, save, ask, close: async () => { box.dispose(); await keep.close?.() } }
}

describe('a discount code on an order', () => {
  it('is judged on each of the five ways it comes onto an order, and on nothing else', async () => {
    const { box, order, put, save, ask, close } = await shop()
    const full = (one: { now: unknown; then: unknown }) => { expect(one.now).toBe(one.then); return one.now }
    // Six times is the most: all of them are taken, typed in every way.
    await save(...['Tet', 'TET', ' tet ', 'tEt', 'TET\t', 'tet'].map((code, k) => put(`u${k}`, order(`u${k}`, code))), put('none', order('none')), put('back', order('back', 'Tet', { state: 'cancelled' })), put('other', order('other', 'Straße')), put('kept', order('kept', 'KHÁCH', { row: 'kim' })))
    expect(box.all('order')).toHaveLength(10)
    const cases: [string, Change][] = [
      ['a new order', put('new', order('new', 'tet'))],
      ['brought back from cancelled', put('back', order('back', 'Tet'))],
      ['a code where there was none', put('none', order('none', 'TET'))],
      ['another code', put('other', order('other', 'tet'))],
    ]
    for (const [what, change] of cases) { expect(isFresh(change.was as Order | null, change.now as Order | null), what).toBe(true); expect(full(ask(change)), what).toBeTypeOf('string') }
    // More off is judged too: its own order does not count against it, so here it is the amount that is too much.
    const more = put('u0', order('u0', 'Tet', { promo: { code: 'Tet', cents: 101 } })); expect(full(ask(more))).toContain('more than this code allows')
    for (const quiet of [put('u0', order('u0', ' TET ')), put('u0', order('u0', 'Tet', { promo: { code: 'Tet', cents: 1 } })), put('u0', order('u0', 'Tet', { state: 'cancelled' })), put('u0', null), put('u0', order('u0')), put('back', order('back', 'Tet', { state: 'cancelled', note: 'x' }))]) { expect(isFresh(quiet.was as Order | null, quiet.now as Order | null)).toBe(false); expect(full(ask(quiet))).toBeUndefined() }
    // One use comes free: the last one goes to the first who asks, also within one step, and the one freed in the same step counts.
    const free = put('u1', order('u1', 'TET', { state: 'cancelled' }))
    expect(full(ask(free, put('back', order('back', 'Tet'))))).toBeUndefined()
    expect(full(ask(free, put('back', order('back', 'Tet')), put('new', order('new', 'tet'))))).toBeTypeOf('string')
    expect(full(ask(put('u1', null), put('new', order('new', 'tet'))))).toBeUndefined()
    await save(free); expect(full(ask(put('new', order('new', 'tet'))))).toBeUndefined()
    expect(full(ask(put('new', order('new', 'tet')), put('new2', order('new2', 'TeT'))))).toBeTypeOf('string')
    // Once for each customer.
    expect(full(ask(put('k2', order('k2', 'khách ', { row: 'kim' }))))).toBeTypeOf('string')
    expect(full(ask(put('k2', order('k2', 'khách ', { row: 'lan' }))))).toBeUndefined()
    expect(full(ask(put('k2', order('k2', 'khách', { row: 'lan' })), put('k3', order('k3', 'KHÁCH', { row: 'lan' }))))).toBeTypeOf('string')
    await close()
  }, 30_000)

  const random = async (seeds: number[], spoil?: (one: BoxBacking) => BoxBacking) => {
    let wrong = 0, said = 0, quiet = 0
    for (const seed of seeds) {
      const { box, order, put, save, ask, close } = await shop(spoil), roll = dice(seed), pick = <T,>(from: readonly T[]): T => from[Math.floor(roll() * from.length)]!
      const CODES = ['Tet', 'TET', ' tet', 'tet\u00a0', 'KHÁCH', 'khách', 'khách'.normalize('NFD'), 'straße', 'STRASSE', 'gone', 'nobody', undefined, undefined]
      for (let k = 0; k < 160; k += 1) {
        const step: Change[] = []
        for (let many = pick([1, 1, 2, 3]); many > 0; many -= 1) { const id = `o${Math.floor(roll() * 24)}`; if (!step.some((one) => one.item === id)) step.push(put(id, roll() < 0.12 ? null : order(id, pick(CODES), { state: pick(['draft', 'confirmed', 'confirmed', 'cancelled']), row: pick(['an', 'kim', undefined]), ...(roll() < 0.3 ? { placed: { email: pick(['A@example.com', 'a@example.com']), phone: pick(['+1 202 555 0153', '2025550153']) } } : {}) }))) }
        const real = step.filter((one) => one.was || one.now), { now, then } = ask(...real)
        if (now !== then) wrong += 1
        if (then) said += 1; else quiet += 1
        if (real.length && (!then || roll() < 0.1)) await save(...real)
      }
      expect(box.all('order').length).toBeGreaterThan(5); await close()
    }
    return { wrong, said, quiet }
  }
  it('says the same as before on made-up orders', async () => { const { wrong, said, quiet } = await random([1, 2, 3, 4]); expect(wrong).toBe(0); expect(Math.min(said, quiet)).toBeGreaterThan(80) }, 60_000)
  it.each<[string, (one: BoxBacking) => BoxBacking]>([
    ['one way a code was typed', (one) => ({ ...one, values: (kind, field) => one.values!(kind, field)?.slice(1) })],
    ['one order that has it', (one) => ({ ...one, linked: (kind, field, value) => (field === 'promo.code' ? one.linked!(kind, field, value)?.slice(1) : one.linked!(kind, field, value)) })],
  ])('notices when the index misses %s', async (_what, spoil) => { expect((await random([1, 2], spoil)).wrong).toBeGreaterThan(0) }, 60_000)
})
