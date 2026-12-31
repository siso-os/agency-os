// origin: siso build. What each person sees of the large kinds is kept (server/big-query.ts) instead of weighed anew. Here that is held against
// the slow, sure way, every record put to `sees`, id for id: for every ready-made role, mixed roles, View As, a person who left and more,
// on made-up data and after every kind of change.
import { toTheEnd } from '../workspace/src/base/bites.ts'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { latestOf, makeReady, newestOrders, readBigPage, seenList, type Look } from '../workspace/src/server/big-query.ts'
import { rowsHolding } from '../workspace/src/server/big-shared.ts'
import type { BigKind } from '../workspace/src/server/big-tables.ts'
import { allOf, BIG, CHANGES, sure, tidyWorlds, world, type Any, type Put, type World } from './big-world-kit.ts'

afterAll(tidyWorlds)
const KEY = '00000000-0000-4000-8000-000000000000'
function paged(w: World, look: Look, kind: BigKind, open = w.snaps.remember(look.me.id, undefined, false, 0, {}, ''), from = 0, limit = 53) {
  const snap = w.snaps.find(open, look.me.id, undefined, false, '')!, ids: string[] = []
  let total = 0
  for (let start = from; ;) {
    const part = readBigPage({ big: w.big, ...look, shut: false, kind, snap, offset: start, limit, token: (_key, _kind, next) => `${next}`, key: KEY })!
    ids.push(...part.rows.map((one) => one.id)); total = part.total
    if (part.nextCursor === null) return { ids, total }
    start = Number(part.nextCursor)
  }
}
/** Everybody, every large kind. Gives how many lists were kept, so a run that kept none is not taken for a good one. */
function compare(w: World, when: string, only?: string) {
  const all = allOf(w.big)
  let kept = 0
  for (const { name, look } of w.lookers()) for (const kind of BIG) {
    if (only && name !== only) continue
    const want = sure(all, look, kind), where = `${when}: ${name}, ${kind}`
    const list = seenList(w.big, look, kind)
    if (list) { kept += 1; expect(list.ids, where).toEqual(want.ids); expect(latestOf(w.big, list), where).toBe(want.latest) }
    const got = paged(w, look, kind)
    expect(got.ids, where).toEqual(want.ids); expect(got.total, where).toBe(want.ids.length)
  }
  return kept
}

describe('the kept lists say what the rules say, id for id', () => {
  it.each([1, 2, 3])('after every kind of change (made-up business %i)', async (seed) => {
    const w = await world(seed, 120)
    expect(compare(w, 'at first')).toBeGreaterThan(60)
    // The heap comes before the wall: behind a wall every record is weighed, as before.
    for (const [what, change] of CHANGES.slice(0, -1)) { const puts = change(w); if (puts.length) await w.save(...puts); compare(w, what) }
    // And a heap at once, so the lists are behind by many.
    for (let n = 0; n < 25; n++) { const puts = w.pick(CHANGES.slice(0, 12))[1](w); if (puts.length) await w.save(...puts) }
    compare(w, 'after a heap of changes')
    const [what, change] = CHANGES.at(-1)!
    await w.save(...change(w)); compare(w, what)
    await w.keep.close?.()
  }, 60_000)

  it('a page that was opened before some writes goes on as it was', async () => {
    const w = await world(7, 160)
    const before = allOf(w.big), open = w.lookers().flatMap(({ name, look }) => BIG.map((kind) => ({ name, look, kind, want: sure(before, look, kind).ids })))
    for (let from = 0; from < open.length; from += 8) {
      const now = allOf(w.big), some = open.slice(from, from + 8).map((one) => ({ ...one, want: sure(now, one.look, one.kind).ids, key: w.snaps.remember(one.look.me.id, undefined, false, 0, {}, '') }))
      const halfway = some.map((one, n) => (n % 2 ? readBigPage({ big: w.big, ...one.look, shut: false, kind: one.kind, snap: w.snaps.find(one.key, one.look.me.id, undefined, false, '')!, offset: 0, limit: 5, token: (_k, _i, next) => `${next}`, key: KEY }) : undefined))
      for (let n = 0; n < 12; n++) { const puts = CHANGES[n]![1](w); if (puts.length) await w.save(...puts) }
      some.forEach((one, n) => {
        const first = halfway[n], rest = first && first.nextCursor === null ? { ids: [], total: first.total } : paged(w, one.look, one.kind, one.key, first ? Number(first.nextCursor) : 0)
        expect([...(first?.rows.map((each) => each.id) ?? []), ...rest.ids], `${one.name}, ${one.kind}`).toEqual(one.want)
        expect(rest.total).toBe(one.want.length)
      })
    }
    await w.keep.close?.()
  }, 60_000)

  it.each(['orders bills', 'orders', 'bills', ''])('with customers nobody has open to every seller, what follows them being: %s', async (given) => {
    const follows = given.split(' ').filter(Boolean), w = await world(21, 160), rep = (id: string) => (w.box.one('row', id) as unknown as Any).values as Record<string, unknown>
    const table = (assignment: unknown): Put => ['table', 'people', { ...(w.box.one('table', 'people') as unknown as Any), assignment }], person = (id: string, more: object): Put => ['person', id, { ...(w.box.one('person', id) as unknown as Any), ...more }]
    const give = (id: string, to: unknown): Put => ['row', id, { ...(w.box.one('row', id) as unknown as Any), values: { ...rep(id), rep: to } }]
    // Customers somebody ordered from us, by who has them.
    const buyers = [...new Set(w.ids.order.map((id) => (w.box.one('order', id) as { row?: string } | undefined)?.row))].filter((id): id is string => !!id && w.box.one('row', id)?.table === 'people')
    const theirs = buyers.filter((id) => rep(id).rep === 'north'), free = buyers.filter((id) => !rep(id).rep), left = buyers.filter((id) => rep(id).rep === 'gone')
    expect([theirs.length, free.length, left.length].every((many) => many > 0)).toBe(true)
    const seen = () => seenList(w.big, w.lookers().find((one) => one.name === 'own')!.look, 'order')!.ids.length, before = seen()
    await w.save(table({ field: 'rep', unassigned: true, ...(follows.length ? { follows } : {}), reassign: false }))
    expect(compare(w, 'the setting on')).toBeGreaterThan(60)
    if (!follows.length || follows.includes('orders')) expect(seen()).not.toBe(before)
    for (const [what, puts] of [
      ['a seller leaves', () => [person('north', { left: '2026-12-01' })]], ['and comes back', () => [person('north', { left: undefined })]],
      ['one who left long ago comes back', () => [person('gone', { left: undefined })]], ['and leaves', () => [person('gone', { left: '2026-12-02' })]],
      ['a free customer is taken', () => [give(free[0]!, 'own')]], ['and let go', () => [give(free[0]!, undefined)]], ['one is handed over', () => [give(theirs[0]!, 'p-sales')]],
      ['two have one', () => [give(theirs[0]!, ['north', 'gone'])]], ['nobody of this name', () => [give(theirs[0]!, 'nobody')]], ['the lead changes', () => [person('north', { team: '' })]],
      ['no longer open', () => [table({ field: 'rep', unassigned: false })]], ['the setting off', () => [table(undefined)]],
    ] as [string, () => Put[]][]) { await w.save(...puts()); compare(w, what) }
    await w.keep.close?.()
  }, 60_000)

  it('made beforehand in small steps, with writes in between, comes to the same', async () => {
    const w = await world(11, 160)
    let settled = true
    const making = w.names.map((id) => makeReady(w.big, () => ({ box: w.box, here: w.box, me: w.box.one('person', id)!, as: undefined }), () => settled))
    for (let n = 0; n < 40; n++) { settled = false; const puts = CHANGES[n % CHANGES.length]![1](w); if (puts.length) await w.save(...puts); settled = true; await new Promise((done) => setImmediate(done)) }
    await Promise.all(making)
    compare(w, 'made beforehand')
    await w.keep.close?.()
  }, 60_000)

  it('a ready orders page does not wait for the rest of an opening', async () => {
    const w = await world(12, 160), seller = w.lookers().find(one => one.name === 'p-sales')!.look
    let held = true, answered = false
    await makeReady(w.big, () => seller, () => true, 'order')
    const opening = makeReady(w.big, () => seller, () => !held)
    const page = makeReady(w.big, () => seller, () => true, 'order').then(() => { answered = true })
    try {
      await new Promise(done => setImmediate(done))
      expect(answered).toBe(true)
      expect(paged(w, seller, 'order').ids).toEqual(sure(allOf(w.big), seller, 'order').ids)
    } finally {
      held = false
      await Promise.all([opening, page])
      await w.keep.close?.()
    }
  })

  it('one wrong and one missing entry are both noticed', async () => {
    const w = await world(5, 160), { look } = w.lookers().find((one) => one.name === 'p-sales')!
    for (const kind of ['order', 'payment', 'row'] as const) {
      compare(w, 'whole', 'p-sales')
      const list = seenList(w.big, look, kind)!, whole = list.ids, foreign = w.big.allOf(kind).find((one) => !whole.includes(one.id))!.id
      list.ids = whole.slice(1)
      expect(() => compare(w, 'one missing', 'p-sales'), `${kind}, one missing`).toThrow()
      list.ids = [...whole, foreign].sort((a, z) => (a < z ? -1 : 1))
      expect(() => compare(w, 'one too many', 'p-sales'), `${kind}, one too many`).toThrow()
      // A wrong entry makes the count wrong, but the record itself still does not go out.
      expect(paged(w, look, kind).ids).toEqual(whole)
      list.ids = whole
    }
    await w.keep.close?.()
  }, 60_000)
})

it('the newest page agrees with reading every order, including when a customer changes hands and another order arrives', async () => {
  const w = await world(24, 360)
  const check = (look: Look) => {
    const ids = new Set(sure(allOf(w.big), look, 'order').ids)
    const want = w.big.allOf('order').filter(one => ids.has(one.id)).sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1)).slice(0, 100)
    expect(toTheEnd(newestOrders(w.big, look, false)).map(one => one.id)).toEqual(want.map(one => one.id))
    const recent = new Set(w.big.pageByAt('order', 500).map(one => one.id))
    expect(toTheEnd(newestOrders(w.big, look, false, true)).map(one => one.id)).toEqual(want.filter(one => recent.has(one.id)).slice(0, 5).map(one => one.id))
  }
  for (const { look } of w.lookers()) check(look)
  const seller = w.lookers().find(one => one.name === 'p-sales')!.look
  const customer = (rep: string): Put => ['row', 'customer', { ...w.makes.row('customer'), table: 'people', maker: 'north', by: 'north', values: { name: 'Customer', rep } }]
  const sale = (id: string, at: number, by = 'north'): Put => ['order', id, { ...w.makes.order(id), at, by, whose: undefined, row: 'customer' }]
  await w.save(customer('p-sales'), sale('changes', 3e12), ...Array.from({ length: 2100 }, (_, n) => sale('older' + n, 2e12)))
  const steps = newestOrders(w.big, seller, false)
  // The first hundred belong to the seller. Change hands before a second walk reaches the older, sparse sales.
  expect(toTheEnd(steps)).toHaveLength(100)
  await w.save(customer('north'))
  const page = vi.spyOn(w.big, 'pageByAt'), scan = vi.spyOn(w.big, 'stream')
  expect(toTheEnd(newestOrders(w.big, seller, false, true))).toEqual([])
  expect(page).toHaveBeenCalledTimes(5)
  expect(scan).not.toHaveBeenCalled()
  page.mockRestore(); scan.mockRestore()
  const sparse = newestOrders(w.big, seller, false)
  expect(sparse.next().done).toBe(false)
  await w.save(customer('p-sales'), sale('just-in', 4e12, 'p-sales'))
  const caught = toTheEnd(sparse)
  expect(caught[0]?.id).toBe('just-in')
  expect(caught).toEqual(toTheEnd(newestOrders(w.big, seller, false)))
  await w.save(customer('north'))
  check(seller)
  await w.keep.close?.()
})

it('shares one cold customer scan across sellers even if the first stops reading', async () => {
  const w = await world(31, 0)
  const row = (id: string, rep: string): Put => ['row', id, { ...w.makes.row(id), table: 'people', values: { rep } }]
  try {
    await w.save(...Array.from({ length: 2100 }, (_, n) => row('shared-' + n, n % 2 ? 'first-rep' : 'next-rep')))
    const stream = vi.spyOn(w.big, 'stream'), both = () => ['first-rep', 'next-rep']
    const first = rowsHolding(w.big, new Set(['first-rep']), both)
    expect(first.next().done).toBe(false)
    await w.save(row('added-before-cursor', 'next-rep'))
    const second = toTheEnd(rowsHolding(w.big, new Set(['next-rep']), both))
    expect(second).toHaveLength(1051)
    expect(second).toContain('added-before-cursor')
    expect(toTheEnd(first)).toHaveLength(1050)
    expect(stream.mock.calls.filter(([sql]) => sql.includes("WHERE kind = 'row' AND id > ? ORDER BY id LIMIT 1000"))).toHaveLength(3)
  } finally { await w.keep.close?.() }
})
