import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { newId, type Alarm, type Bill, type Digest, type Held, type Order, type Payment, type Person, type Role, type Row, type Table, type Trip } from '../workspace/src/base/model.ts'
import { act, ALL } from '../workspace/src/hands/deeds.ts'
import { asFile, reportCsv, reportSvg, reportXlsx, safeFileName } from '../workspace/src/numbers/export.ts'
import { answerTo, behind, moveOf, refuseAsk, shopsIn, withFilter } from '../workspace/src/numbers/facts.ts'
import { drawnAs, fits } from '../workspace/src/numbers/fit.ts'
import { READY_PAGES, readyCards, visibleReadyPages } from '../workspace/src/numbers/ready.ts'
import { cardSays } from '../workspace/src/numbers/say.ts'
import { checkAlarms, mailFor, runDigests, type OutMail } from '../workspace/src/numbers/send.ts'
import { dueFor, nextOf } from '../workspace/src/numbers/when.ts'
import { returned, sumOf } from '../workspace/src/order-rules/order.ts'
import { asThem } from '../workspace/src/roles/open.ts'
import { FULL, NONE, OWNLY, READ } from '../workspace/src/roles/things.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { CARRY } from '../workspace/src/server/carry.ts'
import { openSheets } from '../workspace/src/sheets-in/xlsx.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const FIXED_NOW = Date.parse('2026-12-24T15:00:00Z')
const folders: string[] = []
const opened: Served[] = []
afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true })
})

function makeBox(held: Held, me = 'owner'): Box {
  const box = new Box({ rules: true, read: async () => held, write: async () => {} }, held)
  box.me = me
  return box
}

function viewAs(live: Box): (personId: string) => Box | null {
  return (personId: string) => {
    const view = asThem(live, { person: personId })
    if (!view) return null
    view.box.me = personId
    return view.box
  }
}

function makeOrder(part: Partial<Order> & { id: string; price: number; count?: number }): Order {
  const { id, price, count = 1, ...rest } = part
  return {
    id,
    number: `ORD-${id}`,
    who: 'Customer A',
    currency: 'USD',
    state: 'over',
    drawer: 'd0',
    lines: [{ id: `l-${id}`, words: 'Item A', count, price, tax: '0' }],
    steps: [],
    by: 'owner',
    at: Date.parse('2026-12-20T12:00:00Z'),
    ...rest,
  }
}

describe('Reports engine: calculations, multi-currency, DST, pivot and drill-through', () => {
  it('computes count, sum, avg, median, and share with exact integer cents (no float drift)', () => {
    const held = bare({ name: 'Test Shop', currency: 'USD', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
    // 101 orders of $0.10 -> exact $10.10 (floating-point 0.1 * 101 often drifts to 10.100000000000001)
    held.order = Array.from({ length: 101 }, (_, i) =>
      makeOrder({ id: `c${i}`, price: 10, count: 1, ...(i < 60 ? { drawer: 'd0' } : { drawer: undefined, from: 'web' }) }),
    )
    const box = makeBox(held)

    const sumAns = answerTo(box, { of: 'orders', figure: 'net', calc: 'sum' }, FIXED_NOW)!
    expect(sumAns.all).toBe(10.1)
    expect(sumAns.unit.say(sumAns.all!)).toMatch(/10[.,]10/)

    const countAns = answerTo(box, { of: 'orders', figure: 'net', calc: 'count' }, FIXED_NOW)!
    expect(countAns.all).toBe(101)

    const avgAns = answerTo(box, { of: 'orders', figure: 'net', calc: 'avg' }, FIXED_NOW)!
    expect(avgAns.all).toBe(0.1)

    const shareAns = answerTo(box, { of: 'orders', figure: 'net', calc: 'share', by: 'channel' }, FIXED_NOW)!
    const shopDot = shareAns.dots.find((d) => d.key === 'shop')!
    const webDot = shareAns.dots.find((d) => d.key === 'web')!
    expect(Math.round((shopDot.value ?? 0) * 10) / 10).toBe(59.4)
    expect(Math.round((webDot.value ?? 0) * 10) / 10).toBe(40.6)

    // Median on skewed values [10, 20, 30, 40, 1000] -> exact middle 30 (whereas mean is 220)
    held.order = [1000, 2000, 3000, 4000, 100000].map((p, i) => makeOrder({ id: `m${i}`, price: p }))
    const box2 = makeBox(held)
    const medOdd = answerTo(box2, { of: 'orders', figure: 'net', calc: 'median' }, FIXED_NOW)!
    expect(medOdd.all).toBe(30)

    // Even-length median [10, 20, 40, 100] -> (20 + 40) / 2 = 30
    held.order = [1000, 2000, 4000, 10000].map((p, i) => makeOrder({ id: `e${i}`, price: p }))
    const box3 = makeBox(held)
    const medEven = answerTo(box3, { of: 'orders', figure: 'net', calc: 'median' }, FIXED_NOW)!
    expect(medEven.all).toBe(30)
  })

  it('never sums two currencies into one figure across engine, text, CSV and XLSX', () => {
    const held = bare({ name: 'Multi Currency Co', currency: 'USD', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
    held.order = [
      makeOrder({ id: 'u1', price: 10000, currency: 'USD', drawer: 'd0' }),
      makeOrder({ id: 'u2', price: 5000, currency: 'USD', drawer: undefined, from: 'web' }),
      makeOrder({ id: 'e1', price: 20000, currency: 'EUR', drawer: undefined, from: 'web' }),
    ]
    const box = makeBox(held)
    const ans = answerTo(box, { of: 'orders', figure: 'net' }, FIXED_NOW)!
    expect(ans.currencies.map((c) => [c.currency, c.all])).toEqual([['USD', 150], ['EUR', 200]])
    // Never 350!
    expect(ans.all).toBe(150)
    expect(ans.others).toBe(1)

    const text = cardSays(box, { ask: { of: 'orders', figure: 'net' } }, undefined, FIXED_NOW)
    expect(text).toContain('USD')
    expect(text).toContain('EUR')
    expect(text).not.toContain('350')

    const csv = reportCsv(ans, 'en')
    expect(csv).toContain('USD')
    expect(csv).toContain('EUR')
    expect(csv).not.toContain('350')

    const xlsx = reportXlsx([{ title: 'Sales', answer: ans }], 'en', FIXED_NOW)
    expect(xlsx[0]).toBe(0x50)
    expect(xlsx[1]).toBe(0x4b)
    const xml = new TextDecoder().decode(xlsx)
    expect(xml).toContain('USD')
    expect(xml).toContain('EUR')
    expect(xml).not.toContain('>350<')
  })

  it('builds crosswise pivot tables and drills into the exact records behind a cell', () => {
    const held = bare({ name: 'Pivot Co', currency: 'USD', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
    held.drawer = [
      { id: 'd-north', till: 'North Store', currency: 'USD', by: 'owner', at: 1, float: 0, moves: [] },
      { id: 'd-south', till: 'South Store', currency: 'USD', by: 'owner', at: 1, float: 0, moves: [] },
    ]
    held.order = [
      makeOrder({ id: 'o1', price: 4000, drawer: 'd-north' }),
      makeOrder({ id: 'o2', price: 6000, drawer: 'd-north', from: 'web' }),
      makeOrder({ id: 'o3', price: 2500, drawer: 'd-south' }),
      makeOrder({ id: 'o4', price: 7500, drawer: 'd-south', from: 'web' }),
    ]
    const box = makeBox(held)
    const ask = { of: 'orders' as const, figure: 'net', by: 'shop', then: 'channel' }
    const ans = answerTo(box, ask, FIXED_NOW)!
    expect(fits(ans)[0]).toBe('pivot')
    expect(drawnAs(ans)).toBe('pivot')
    expect(ans.pivot).toBeDefined()
    expect(ans.pivot!.grandTotal).toBe(200)
    expect(ans.pivot!.rowTotals['North Store']).toBe(100)
    expect(ans.pivot!.rowTotals['South Store']).toBe(100)
    expect(ans.pivot!.colTotals['shop']).toBe(65)
    expect(ans.pivot!.colTotals['web']).toBe(135)
    expect(ans.pivot!.cells['South Store~web']?.value).toBe(75)

    // Click cell South Store ~ web -> drills into exact record o4 only
    const drill = behind(ans, 'South Store~web')
    expect(drill.facts.map((f) => f.on.id)).toEqual(['o4'])
  })

  it('places sales on the right business day in house.zone across 23h and 25h DST days', () => {
    const held = bare({ name: 'NYC Shop', currency: 'USD', zone: 'America/New_York' }, { id: 'owner', name: 'Owner' })
    // 2026-03-08 is US spring-forward (23h day: 02:00 jumps to 03:00 EDT = UTC-4).
    // 2026-03-09T03:30:00Z is 2026-03-08 23:30 EDT (still Mar 8 in NY, even though UTC is Mar 9!).
    // 2026-03-09T04:30:00Z is 2026-03-09 00:30 EDT (Mar 9 in NY).
    // 2026-11-01 is US fall-back (25h day: 01:00 happens twice, EST = UTC-5 after 02:00).
    // 2026-11-02T04:30:00Z is 2026-11-01 23:30 EST (still Nov 1 in NY, even though UTC is Nov 2!).
    // 2026-11-02T05:30:00Z is 2026-11-02 00:30 EST (Nov 2 in NY).
    held.order = [
      makeOrder({ id: 'spr1', price: 1100, at: Date.parse('2026-03-09T03:30:00Z') }),
      makeOrder({ id: 'spr2', price: 2200, at: Date.parse('2026-03-09T04:30:00Z') }),
      makeOrder({ id: 'fal1', price: 3300, at: Date.parse('2026-11-02T04:30:00Z') }),
      makeOrder({ id: 'fal2', price: 4400, at: Date.parse('2026-11-02T05:30:00Z') }),
    ]
    const box = makeBox(held)
    const spring = answerTo(box, { of: 'orders', figure: 'net', step: 'day', many: 4 }, Date.parse('2026-03-10T18:00:00Z'))!
    expect(spring.dots.find((d) => d.key === '2026-03-08')?.value).toBe(11)
    expect(spring.dots.find((d) => d.key === '2026-03-09')?.value).toBe(22)

    const fall = answerTo(box, { of: 'orders', figure: 'net', step: 'day', many: 4 }, Date.parse('2026-11-03T18:00:00Z'))!
    expect(fall.dots.find((d) => d.key === '2026-11-01')?.value).toBe(33)
    expect(fall.dots.find((d) => d.key === '2026-11-02')?.value).toBe(44)

    // Digest due check at 07:59 vs 08:00 local on DST fall-back day (2026-11-01, EST = UTC-5)
    const d: Digest = { id: 'dg', name: 'Daily', ready: 'sales', every: 'day', hour: 8, to: ['owner'], file: 'csv', on: true, by: 'owner', at: 1, last: '2026-10-31' }
    expect(dueFor(d, Date.parse('2026-11-01T12:59:00Z'), 'America/New_York')).toBeNull() // 07:59 EST
    expect(dueFor(d, Date.parse('2026-11-01T13:01:00Z'), 'America/New_York')).toBe('2026-11-01') // 08:01 EST
  })

  it('names every shop: tills, places goods lie, and each shop on the web, in either language', () => {
    const held = bare({ name: 'Two Shops', currency: 'USD', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
    held.house![0]!.stores = [{ id: 'mill', name: 'The mill' }]
    held.site = [{ id: 's0', kind: 'shop', key: 'k0', on: true, by: 'owner', at: 1 }, { id: 's1', kind: 'shop', key: 'k1', on: true, by: 'owner', at: 1, shop: { slug: 'lamps', name: 'Lamps & Co' } as never }]
    held.trip = [{ id: 't1', row: 'g1', batch: 'b', do: 'in', n: 4, place: 'mill', by: 'owner', at: FIXED_NOW } as Trip]
    const web = { way: 'post', phone: '1', pay: 'transfer', lang: 'en', thread: '' } as const
    held.order = [makeOrder({ id: 'a', price: 1000, drawer: undefined, from: 'web', placed: { ...web } }), makeOrder({ id: 'b', price: 2000, drawer: undefined, from: 'web', placed: { ...web, shop: 's1' } }), makeOrder({ id: 'c', price: 4000, drawer: 'gone-0' })]
    held.payment = [{ id: 'p1', order: 'b', dir: 'in', way: 'card', for: 'rest', amount: 2000, currency: 'USD', by: 'owner', at: FIXED_NOW } as Payment]
    const box = makeBox(held), split = (ask: Parameters<typeof answerTo>[1]) => answerTo(box, ask, FIXED_NOW)!.dots.map((one) => [one.label, one.value])
    expect(shopsIn(box)).toEqual(['Lamps & Co', 'The mill', 'Web shop'])
    // A till nobody knows any more is not guessed to be one of the shops.
    expect(split({ of: 'orders', figure: 'total', by: 'shop' })).toEqual([['A till', 40], ['Lamps & Co', 20], ['Web shop', 10]])
    expect(split({ of: 'payments', figure: 'in', by: 'shop' })).toEqual([['Lamps & Co', 20]])
    expect(split({ of: 'stock', figure: 'in', by: 'shop' })).toEqual([['The mill', 4]])
    expect(answerTo(box, { of: 'stock', figure: 'in', only: { shop: 'The mill' } }, FIXED_NOW)!.all).toBe(4)
    expect(answerTo(box, { of: 'orders', figure: 'total', only: { shop: 'Cửa hàng web' } }, FIXED_NOW)!.all).toBe(10)
  })

  it('applies shared board filters and period-over-period comparisons', () => {
    const held = bare({ name: 'Filter Shop', currency: 'USD', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
    held.person!.push({ id: 'sam', name: 'Sam', role: 'Sales', team: '', email: 'sam@example.com', access: 'member' })
    held.order = [
      // Last 7 days: Dec 18..24
      makeOrder({ id: 'n1', price: 10000, by: 'owner', at: Date.parse('2026-12-22T10:00:00Z') }),
      makeOrder({ id: 'n2', price: 5000, by: 'sam', at: Date.parse('2026-12-23T10:00:00Z') }),
      // Prior 7 days: Dec 11..17
      makeOrder({ id: 'p1', price: 8000, by: 'owner', at: Date.parse('2026-12-15T10:00:00Z') }),
      makeOrder({ id: 'p2', price: 2000, by: 'sam', at: Date.parse('2026-12-16T10:00:00Z') }),
    ]
    const box = makeBox(held)
    const baseAsk = { of: 'orders' as const, figure: 'net' }
    const filtered = withFilter(baseAsk, { days: 7, who: 'sam' })
    const ans = answerTo(box, filtered, FIXED_NOW)!
    expect(ans.all).toBe(50)

    const mv = moveOf(box, filtered, FIXED_NOW)
    expect(mv?.now).toBe(50)
    expect(mv?.was).toBe(20)
  })

  it('answers 20,000 sales in under 300 ms on the server', () => {
    const held = bare({ name: 'Scale Shop', currency: 'USD', zone: 'America/New_York' }, { id: 'owner', name: 'Owner' })
    held.drawer = [
      { id: 'd0', till: 'Main St', currency: 'USD', by: 'owner', at: 1, float: 0, moves: [] },
      { id: 'd1', till: 'Harbor', currency: 'USD', by: 'owner', at: 1, float: 0, moves: [] },
      { id: 'd2', till: 'West End', currency: 'USD', by: 'owner', at: 1, float: 0, moves: [] },
    ]
    const channels = [undefined, 'web', 'market', 'trade'] as const
    const start = FIXED_NOW - 365 * 86_400_000
    held.order = Array.from({ length: 20_000 }, (_, i): Order => ({
      id: `s${i}`,
      number: `S-${i}`,
      who: `Buyer ${i % 400}`,
      currency: 'USD',
      state: 'over',
      ...(channels[i % 4] ? { from: channels[i % 4] } : {}),
      drawer: `d${i % 3}`,
      lines: [{ id: `l${i}`, words: `Item ${i % 50}`, count: (i % 4) + 1, price: 1250 + (i % 7) * 250, tax: '0' }],
      steps: [],
      by: 'owner',
      at: start + Math.floor((i / 20_000) * 365 * 86_400_000),
    }))
    // The best of a few tries, each on a business that was never read before: what the reckoning costs, whatever else the computer is doing.
    const timed = (asked: Parameters<typeof answerTo>[1]) => {
      const tries = [1, 2, 3, 4].map(() => { const box = makeBox(held), at = performance.now(), said = answerTo(box, asked, FIXED_NOW)!; return { said, ms: performance.now() - at } })
      return { said: tries[0]!.said, ms: Math.min(...tries.map((one) => one.ms)) }
    }
    const { said: daily, ms: tDaily } = timed({ of: 'orders', figure: 'net', step: 'day', many: 30 })
    const { said: pivot, ms: tPivot } = timed({ of: 'orders', figure: 'net', by: 'shop', then: 'channel' })
    const { said: median, ms: tMedian } = timed({ of: 'orders', figure: 'net', calc: 'median' })

    expect(daily.dots.length).toBe(30)
    expect(pivot.facts.length).toBe(20_000)
    expect(pivot.pivot?.rows.length).toBe(3)
    expect(pivot.pivot?.cols.length).toBe(4)
    expect(median.all).toBeGreaterThan(0)
    expect(tDaily).toBeLessThan(300)
    expect(tPivot).toBeLessThan(300)
    expect(tMedian).toBeLessThan(300)
  })
})

describe('Role safety, scheduled digests, role revocation, alerts, exports and server endpoints', () => {
  const SECRET_COST = 884422
  function restrictedFixture() {
    const held = bare({ name: 'Role Shop', currency: 'USD', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
    held.person![0]!.email = 'owner@example.com'
    const clerkRole: Role = {
      id: 'clerk',
      name: 'Clerk',
      icon: 'User',
      order: 1,
      opens: ['tables'],
      parts: { numbers: READ, bills: NONE, orders: FULL, customers: READ },
      tables: { goods: { sees: 'all', change: false, columns: { cost: 'hidden' } }, secret: NONE },
      by: 'owner',
      at: 1,
    }
    const goods: Table = {
      id: 'goods',
      name: 'Goods',
      one: 'item',
      icon: 'Package',
      order: 1,
      stock: { field: 'qty', cost: 'cost', moves: [] },
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'qty', name: 'Qty', type: 'number' },
        { id: 'cost', name: 'Cost', type: 'money' },
      ],
      views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }],
      by: 'owner',
      at: 1,
    }
    const secret: Table = {
      id: 'secret',
      name: 'Executive Pay',
      one: 'record',
      icon: 'Lock',
      order: 2,
      fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'pay', name: 'Pay', type: 'money' }],
      views: [],
      by: 'owner',
      at: 1,
    }
    held.role = [clerkRole]
    held.table = [goods, secret]
    held.row = [
      { id: 'g1', table: 'goods', order: 1, values: { name: 'Widget', qty: 10, cost: SECRET_COST }, by: 'owner', at: 1, made: 1 } as Row,
      { id: 's1', table: 'secret', order: 1, values: { name: 'Bonus', pay: SECRET_COST }, by: 'owner', at: 1, made: 1 } as Row,
    ]
    held.bill = [
      { id: 'b1', way: 'in', number: 'INV-1', who: 'Client', currency: 'USD', state: 'paid', sent: '2026-12-20', due: '2026-12-20', paid: '2026-12-20', tax: '0', lines: [{ id: 'bl1', words: 'Work', count: 1, price: SECRET_COST }], by: 'owner', at: 1 } as Bill,
    ]
    held.person!.push(
      { id: 'lee', name: 'Lee', role: 'Clerk', team: '', email: 'lee@example.com', access: 'member', roles: ['clerk'] },
      { id: 'pat', name: 'Pat', role: 'Manager', team: '', email: 'pat@example.com', access: 'owner' },
      { id: 'bot', name: 'Helper', role: 'Agent', team: '', email: 'bot@example.com', access: 'member', agent: true, boss: 'lee', may: { rows: 'alone', pages: 'alone', talk: 'alone', customers: 'alone', days: 'alone', money: 'never', setup: 'never', people: 'never', delete: 'never' } },
    )
    held.order = [makeOrder({ id: 'o1', price: 25000 })]
    return held
  }

  it('refuses hidden tables, columns and money in engine and revokes scheduled mail on role loss', async () => {
    const held = restrictedFixture()
    const box = makeBox(held)
    const viewOf = viewAs(box)

    // Clerk (lee) cannot see hidden cost column, secret table, or bills
    expect(refuseAsk(box, 'lee', { of: 'table', table: 'goods', figure: 'cost' })).toBeTruthy()
    expect(refuseAsk(box, 'lee', { of: 'table', table: 'secret', figure: 'pay' })).toBeTruthy()
    expect(refuseAsk(box, 'lee', { of: 'money', figure: 'in' })).toBeTruthy()
    expect(refuseAsk(box, 'lee', { of: 'stock', figure: 'value' })).toBeTruthy()
    // Clerk CAN see orders (orders: FULL) and visible goods.qty
    expect(refuseAsk(box, 'lee', { of: 'orders', figure: 'net' })).toBeNull()
    expect(refuseAsk(box, 'lee', { of: 'table', table: 'goods', figure: 'qty' })).toBeNull()

    // Scheduled digest of money report sent to pat (owner) and lee (clerk)
    const digest: Digest = {
      id: 'd-money',
      name: 'Money Summary',
      ready: 'money',
      every: 'day',
      hour: 8,
      to: ['pat', 'lee'],
      file: 'xlsx',
      on: true,
      by: 'owner',
      at: 1,
    }
    box.put('digest', digest)

    // Mail #1: pat (owner) gets the email + valid XLSX attachment; lee (clerk, no bills access) gets NOTHING!
    const sent1: OutMail[] = []
    await runDigests(box, { now: Date.parse('2026-12-24T09:00:00Z'), viewOf, enqueue: (m) => { sent1.push(m) } })
    expect(sent1.map((m) => m.to)).toEqual(['pat@example.com'])
    expect(sent1[0]!.words).toContain('Money Summary')
    expect(sent1[0]!.files?.[0]?.name).toMatch(/\.xlsx$/)
    const xlsxBytes = Buffer.from(sent1[0]!.files![0]!.content, 'base64')
    expect(xlsxBytes[0]).toBe(0x50)
    expect(xlsxBytes[1]).toBe(0x4b)

    // Running again on the same day sends nothing (deduped by digest.last)
    const sentSameDay: OutMail[] = []
    await runDigests(box, { now: Date.parse('2026-12-24T11:00:00Z'), viewOf, enqueue: (m) => { sentSameDay.push(m) } })
    expect(sentSameDay.length).toBe(0)

    // Role revocation: pat loses owner role and is given restricted clerk role!
    box.patch('person', 'pat', { access: 'member', roles: ['clerk'] })

    // Mail #2 on next day: pat now gets ZERO emails and ZERO leaked figures!
    const sent2: OutMail[] = []
    await runDigests(box, { now: Date.parse('2026-12-25T09:00:00Z'), viewOf, enqueue: (m) => { sent2.push(m) } })
    expect(sent2.length).toBe(0)
    expect(mailFor(viewOf('pat')!, box.one('digest', 'd-money')!, 'pat', Date.parse('2026-12-25T09:00:00Z'), box)).toBeNull()
  })

  it('fires threshold alerts once per crossing, re-arms when safe, and enforces recipient roles', async () => {
    const held = restrictedFixture()
    const box = makeBox(held)
    const viewOf = viewAs(box)

    const alarm: Alarm = {
      id: 'a-rev',
      name: 'Money in over $1,000',
      ask: { of: 'money', figure: 'in' },
      way: 'over',
      bound: 1000,
      to: ['owner', 'lee'],
      mail: true,
      on: true,
      by: 'owner',
      at: 1,
    }
    box.put('alarm', alarm)

    const mails: OutMail[] = []
    // First crossing: bill is $8,844.22 > $1,000 -> fires ONCE to owner only (lee has no bills access!)
    const f1 = await checkAlarms(box, { now: FIXED_NOW, viewOf, enqueue: (m) => { mails.push(m) } })
    expect(f1).toBe(1)
    expect(box.one('alarm', 'a-rev')?.crossed).toBe(true)
    expect(box.all('notice').map((n) => n.to)).toEqual(['owner'])
    expect(mails.map((m) => m.to)).toEqual(['owner@example.com'])

    // Still crossed -> stays silent!
    const f2 = await checkAlarms(box, { now: FIXED_NOW + 60_000, viewOf, enqueue: (m) => { mails.push(m) } })
    expect(f2).toBe(0)
    expect(box.all('notice').length).toBe(1)

    // Drops below threshold ($500 < $1,000) -> re-arms!
    box.patch('bill', 'b1', { lines: [{ id: 'bl1', words: 'Work', count: 1, price: 50000 }] })
    const f3 = await checkAlarms(box, { now: FIXED_NOW + 120_000, viewOf, enqueue: (m) => { mails.push(m) } })
    expect(f3).toBe(0)
    expect(box.one('alarm', 'a-rev')?.crossed).toBe(false)

    // Crosses again ($2,000 > $1,000) -> fires a second time!
    box.patch('bill', 'b1', { lines: [{ id: 'bl1', words: 'Work', count: 1, price: 200000 }] })
    // A figure that dances about its line does not ring all day.
    expect(await checkAlarms(box, { now: FIXED_NOW + 180_000, viewOf, enqueue: (m) => { mails.push(m) } })).toBe(0)
    const f4 = await checkAlarms(box, { now: FIXED_NOW + 7 * 3_600_000, viewOf, enqueue: (m) => { mails.push(m) } })
    expect(f4).toBe(1)
    expect(box.all('notice').length).toBe(2)
  })

  it('forwards email attachments through CARRY.email.send (Resend)', async () => {
    let sentBody: Record<string, unknown> | undefined
    const fakeFetch: typeof fetch = async (_url, init) => {
      sentBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      return new Response(JSON.stringify({ id: 're_123' }), { status: 200 })
    }
    const fakeKey = `tok-${'pretend'.repeat(3)}`
    const went = await CARRY.email.send(
      {
        id: 'parcel-1',
        to: 'owner@example.com',
        head: 'Daily Sales',
        words: 'Net sales: $250.00',
        house: 'Role Shop',
        files: [{ name: 'sales.csv', content: Buffer.from('a,b\n1,2\n').toString('base64'), type: 'text/csv' }],
      },
      { key: fakeKey, from: 'reports@example.com' },
      fakeFetch,
    )
    expect(went).toEqual({ ref: 're_123' })
    expect(sentBody?.attachments).toEqual([{ filename: 'sales.csv', content: Buffer.from('a,b\n1,2\n').toString('base64') }])
  })

  it('mails a report at once only to whoever it is for, and only their own figures', async () => {
    const data = mkdtempSync(join(tmpdir(), 'bos-reports-')); folders.push(data)
    const os = await serve({ keep: sqliteKeep(data), first: () => { const held = restrictedFixture(); held.digest = [{ id: 'd1', name: 'Doanh số tuần', ready: 'sales', every: 'week', onDay: 1, hour: 8, to: ['lee'], file: 'csv', on: true, by: 'pat', at: 1 }, { id: 'd2', name: 'Money', ready: 'money', every: 'week', onDay: 1, hour: 8, to: ['lee'], file: 'csv', on: true, by: 'pat', at: 1 }, { id: 'd3', name: 'Not theirs', ready: 'sales', every: 'week', onDay: 1, hour: 8, to: ['pat'], file: 'csv', on: true, by: 'pat', at: 1 }]; return held } })
    opened.push(os)
    const come = async (person: string) => { const link = (await os.link(person)).split('/').at(-1)!, answer = await os.fetch(new Request('http://team.test/api/door', { method: 'POST', headers: { origin: 'http://team.test', 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1'); return answer.headers.get('set-cookie')!.split(';')[0]! }
    const say = (cookie: string, path: string, body: unknown) => os.fetch(new Request(`http://team.test${path}`, { method: 'POST', headers: { origin: 'http://team.test', cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) }), '10.0.0.1')
    const owner = await come('owner'), clerk = await come('lee')
    const early = await say(clerk, '/api/reports/now', { id: 'd1' })
    expect(early.status).toBe(409)
    await say(owner, '/api/services/email', { fields: { key: 're_madeupkey_long_enough', from: 'hello@hearth.test' } }); await say(owner, '/api/send', { rules: { on: { email: true } } })
    const sent = await say(clerk, '/api/reports/now', { id: 'd1' })
    expect([sent.status, await sent.json()]).toEqual([200, { sent: 'lee@example.com' }])
    // What they may not see is not sent, and says nothing of what it is.
    const shut = await say(clerk, '/api/reports/now', { id: 'd2' })
    expect(shut.status).toBe(409)
    expect(await shut.text()).not.toMatch(/8[.,]?844/)
    expect((await say(clerk, '/api/reports/now', { id: 'd3' })).status).toBe(404)
    expect((await say(clerk, '/api/reports/now', { id: 'none' })).status).toBe(404)
  })

  it('sends Monday’s report on Wednesday when the server slept, once, and about the days that were over on Monday', async () => {
    const held = restrictedFixture()
    held.order = [makeOrder({ id: 'sun', price: 10_000, at: Date.parse('2026-12-20T12:00:00Z') }), makeOrder({ id: 'mon', price: 77_700, at: Date.parse('2026-12-21T06:00:00Z') })]
    const box = makeBox(held), mails: OutMail[] = [], how = { viewOf: viewAs(box), enqueue: (one: OutMail) => { mails.push(one) } }
    box.put('digest', { id: 'w', name: 'The week', ready: 'sales', filter: { days: 7 }, every: 'week', onDay: 1, hour: 8, to: ['owner'], file: 'csv', on: true, by: 'owner', at: Date.parse('2026-12-18T10:00:00Z') })
    expect(await runDigests(box, { ...how, now: Date.parse('2026-12-23T10:00:00Z') })).toBe(1)
    expect(mails.map((one) => one.once)).toEqual(['digest.w.2026-12-21.owner'])
    expect(mails[0]!.words).toContain('100')
    expect(mails[0]!.words).not.toContain('777')
    expect(await runDigests(box, { ...how, now: Date.parse('2026-12-23T10:01:00Z') })).toBe(0)
    // Until mail is joined it waits, and is not taken for sent.
    box.patch('digest', 'w', { last: undefined })
    expect(await runDigests(box, { ...how, now: Date.parse('2026-12-23T10:02:00Z'), goes: false })).toBe(0)
    expect(box.one('digest', 'w')!.last).toBeUndefined()
  })

  it('knows when a report is due: not before it was made, and on the last day of a short month', () => {
    const made = Date.parse('2026-12-21T10:00:00Z'), one: Digest = { id: 'm', name: 'M', ready: 'sales', every: 'week', onDay: 1, hour: 8, to: ['owner'], file: 'csv', on: true, by: 'owner', at: made }
    expect(dueFor(one, Date.parse('2026-12-21T11:00:00Z'), 'UTC')).toBeNull()
    expect(nextOf(one, made, 'UTC')).toBe(Date.parse('2026-12-28T08:00:00Z'))
    const last: Digest = { ...one, every: 'month', onDay: 31, last: '2027-01-31' }
    expect(dueFor(last, Date.parse('2027-02-27T09:00:00Z'), 'UTC')).toBeNull()
    expect(dueFor(last, Date.parse('2027-02-28T09:00:00Z'), 'UTC')).toBe('2027-02-28')
  })

  it('tells an alert about the whole only to those who see the whole, and works it out again only when something moved', async () => {
    const held = restrictedFixture()
    held.role!.push({ id: 'seller', name: 'Seller', icon: 'User', order: 2, opens: [], parts: { numbers: READ, orders: OWNLY }, tables: {}, by: 'owner', at: 1 })
    held.person!.push({ id: 'sam', name: 'Sam', role: 'Seller', team: '', email: 'sam@example.com', access: 'member', roles: ['seller'] })
    held.order = [makeOrder({ id: 'o1', price: 90_000, by: 'owner' }), makeOrder({ id: 'o2', price: 30_000, by: 'sam' })]
    const box = makeBox(held), looked = new Map<string, string>(), viewOf = viewAs(box), mails: OutMail[] = []
    let views = 0
    const how = { viewOf: (who: string) => { views += 1; return viewOf(who) }, enqueue: (one: OutMail) => { mails.push(one) }, looked }
    box.put('alarm', { id: 'a', name: 'Orders', ask: { of: 'orders', figure: 'total' }, way: 'over', bound: 200, currency: 'USD', to: ['owner', 'sam'], mail: true, on: true, by: 'owner', at: 1 })
    expect(await checkAlarms(box, { ...how, now: FIXED_NOW })).toBe(1)
    expect(mails.map((one) => one.to)).toEqual(['owner@example.com'])
    expect(box.all('notice').map((one) => [one.to, one.alarm])).toEqual([['owner', undefined]])
    await checkAlarms(box, { ...how, now: FIXED_NOW + 20_000 }); views = 0
    await checkAlarms(box, { ...how, now: FIXED_NOW + 40_000 })
    expect(views).toBe(0)
    box.patch('order', 'o1', { state: 'cancelled' }); await checkAlarms(box, { ...how, now: FIXED_NOW + 60_000 })
    expect(views).toBeGreaterThan(0)
  })

  it('writes a sheet for every report, as wide as it is, and files an office reads', async () => {
    const held = restrictedFixture()
    const tills = ['d1', 'd2', 'd3', 'd4', 'd5']
    held.drawer = tills.map((id) => ({ id, till: `Till ${id}`, currency: 'USD', by: 'owner', at: 1, float: 0, moves: [] }))
    held.order = tills.flatMap((drawer, n) => [makeOrder({ id: `a${n}`, price: 1000 * (n + 1), drawer }), makeOrder({ id: `b${n}`, price: 500, drawer, from: 'web' })])
    const box = makeBox(held), wide = answerTo(box, { of: 'orders', figure: 'total', by: 'channel', then: 'shop' }, FIXED_NOW)!, small = answerTo(box, { of: 'orders', figure: 'many' }, FIXED_NOW)!
    const file = new File([reportXlsx([{ title: 'Kênh/cửa hàng', answer: wide }, { title: 'Orders', answer: small }, { title: 'orders', answer: small }], 'en', FIXED_NOW)], 'one.xlsx'), sheets = await openSheets(file, () => [])
    expect(sheets.map((one) => one.name)).toEqual(['Kênh cửa hàng', 'Orders', 'orders 2'])
    expect(sheets[0]!.cells[0]!.length).toBe(wide.pivot!.cols.length + 2)
    expect(wide.pivot!.cols.length).toBeGreaterThan(3)
    expect(safeFileName('Doanh số tuần này', 'xlsx')).toBe('doanh-so-tuan-nay.xlsx')
    expect(asFile(reportCsv(wide, 'vi')).charCodeAt(0)).toBe(0xfeff)
  })

  it('supports widened agent chart tool (read-only, pivot, csv, schedule, alert)', () => {
    expect(ALL.some((t) => t.name === 'chart')).toBe(true)

    const held = restrictedFixture()
    const ownerBot: Person = { id: 'bossbot', name: 'Boss Bot', role: 'Agent', team: '', email: 'bossbot@example.com', access: 'owner', agent: true, boss: 'owner', may: { rows: 'alone', pages: 'alone', talk: 'alone', customers: 'alone', days: 'alone', money: 'alone', setup: 'alone', people: 'alone', delete: 'alone' } }
    held.person!.push(ownerBot)
    const box = makeBox(held, 'owner')

    // Read-only report ask (save: false) creates zero cards
    const beforeCards = box.all('card').length
    const res1 = act(box, 'bossbot', 'chart', { about: 'orders', figure: 'net', save: false })
    expect(res1.wrong).toBeUndefined()
    expect(res1.text).toContain('250')
    expect(box.all('card').length).toBe(beforeCards)

    // CSV output via chart tool
    const resCsv = act(box, 'bossbot', 'chart', { about: 'orders', figure: 'net', csv: true })
    expect(resCsv.wrong).toBeUndefined()
    expect(resCsv.text).toContain('250')

    // Restricted agent (bot, answers to clerk lee without money) is refused on money!
    const resDenied = act(box, 'bot', 'chart', { about: 'money', figure: 'in', save: false })
    expect(resDenied.wrong).toBe(true)
    expect(resDenied.text).not.toContain(String(SECRET_COST))

    // Schedule digest & alert via chart tool
    const resSched = act(box, 'bossbot', 'chart', { name: 'Weekly Sales', schedule: { every: 'week', to: ['Owner'], file: 'xlsx', ready: 'sales' } })
    expect(resSched.wrong).toBeUndefined()
    expect(box.all('digest').length).toBe(1)

    expect(box.all('digest')[0]).toMatchObject({ ready: 'sales', onDay: 1, hour: 8 })
    // A name nobody knows is said so: quietly every figure would be nothing.
    expect(act(box, 'bossbot', 'chart', { about: 'orders', figure: 'net', only: { shop: 'Atlantis' }, save: false })).toMatchObject({ wrong: true, text: expect.stringContaining('no shop Atlantis') })
    expect(act(box, 'bossbot', 'chart', { about: 'orders', figure: 'net', only: { store: 'x' }, save: false })).toMatchObject({ wrong: true, text: expect.stringContaining('not store') })
    expect(act(box, 'bossbot', 'chart', { schedule: { every: 'fortnight', ready: 'sales' } })).toMatchObject({ wrong: true })

    const resAlert = act(box, 'bossbot', 'chart', { about: 'orders', figure: 'net', name: 'Low Sales', alert: { way: 'under', bound: 500, to: ['Owner'] } })
    expect(resAlert.wrong).toBeUndefined()
    expect(box.all('alarm').length).toBe(1)
  })
})

describe('Example shop: six ready pages and 12 hand-checked figures', () => {
  let shopBox: Box

  beforeAll(async () => {
    const start = await shop({ seed: 7, now: FIXED_NOW })
    const held = ((start as { held?: Held }).held ?? start) as Held
    const owner = held.person!.find((p) => p.access === 'owner') ?? held.person![0]!
    shopBox = makeBox(held, owner.id)
  }, 60_000)

  it('the first figure of Sales says that returns are off and that tax is in it, and stays the same card', () => {
    const page = READY_PAGES.find((one) => one.id === 'sales')!, of = (lang: 'en' | 'vi') => { const one = readyCards(page, lang)[0]!; return [one.id, one.name] }
    expect([of('en'), of('vi')]).toEqual([['ready-sales-net', 'Sales after returns, tax included'], ['ready-sales-net', 'Doanh thu sau trả hàng, đã gồm thuế']])
  })
  it('ships six ready report pages with EN+VI titles and live answers with no setup', () => {
    expect(READY_PAGES.map((p) => p.id)).toEqual(['sales', 'products', 'customers', 'money', 'people', 'inbox'])
    expect(visibleReadyPages(shopBox).length).toBe(6)
    for (const page of READY_PAGES) {
      expect(page.name.en.length).toBeGreaterThan(0)
      expect(page.name.vi.length).toBeGreaterThan(0)
      const cards = readyCards(page, 'en')
      let answered = 0
      for (const c of cards) {
        const ans = answerTo(shopBox, c.ask, FIXED_NOW)
        if (ans && ans.facts.length > 0) answered += 1
      }
      expect(answered).toBeGreaterThan(0)
    }
  })

  it('weekdays and hours are the house\'s own and keep their order, with the quiet hour between', () => {
    const held = bare({ name: 'Test Shop', currency: 'USD', zone: 'Asia/Ho_Chi_Minh' }, { id: 'owner', name: 'Owner' })
    // A Sunday in Greenwich: 18:30 there is 01:30 on Monday in Hanoi.
    held.order = [
      makeOrder({ id: 'late', price: 100, at: Date.parse('2026-12-20T18:30:00Z') }),
      makeOrder({ id: 'noon', price: 200, at: Date.parse('2026-12-20T05:10:00Z') }),
      makeOrder({ id: 'noon2', price: 300, at: Date.parse('2026-12-20T05:50:00Z') }),
      makeOrder({ id: 'two', price: 400, at: Date.parse('2026-12-22T07:00:00Z') }),
    ]
    const box = makeBox(held), days = answerTo(box, { of: 'orders', figure: 'many', by: 'weekday' }, FIXED_NOW)!
    expect(days.dots.map((one) => `${one.label} ${one.value}`)).toEqual(['Monday 1', 'Tuesday 1', 'Wednesday 0', 'Thursday 0', 'Friday 0', 'Saturday 0', 'Sunday 2'])
    const busy = answerTo(box, { of: 'orders', figure: 'many', by: 'weekday', then: 'hour' }, FIXED_NOW)!.pivot!
    expect(busy.cols.map((one) => one.label)).toEqual(Array.from({ length: 14 }, (_, n) => `${n + 1}:00`))
    expect(busy.cells['7~12']!.facts.map((one) => one.on.id)).toEqual(['noon', 'noon2'])
    expect(busy.cells['1~1']!.value).toBe(1)
    expect(busy.cells['3~12']!.value).toBeNull()
    expect(answerTo(box, { of: 'lines', figure: 'total', by: 'hour' }, FIXED_NOW)!.dots.filter((one) => one.value).map((one) => `${one.key} ${one.value}`)).toEqual(['1 1', '12 5', '14 4'])
  })

  it('an address to deliver to is no shop', () => {
    const held = bare({ name: 'Test Shop', currency: 'USD', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
    held.order = [makeOrder({ id: 'home', price: 100, drawer: undefined, place: '44 Mason Yard' })]
    expect(answerTo(makeBox(held), { of: 'orders', figure: 'total', by: 'shop' }, FIXED_NOW)!.dots.map((one) => one.label)).toEqual(['Direct'])
  })

  it('matches 12 exact figures computed by hand directly from the example shop data', () => {
    const orders = shopBox.all('order').filter((o) => o.state !== 'draft' && o.state !== 'cancelled')
    const netCents = (o: Order) => sumOf(o).all - returned(o).all
    const orderNets = orders.map(netCents)

    // 1. Total net sales (whole cents)
    const handNetSales = orderNets.reduce((s, n) => s + n, 0) / 100
    expect(answerTo(shopBox, { of: 'orders', figure: 'net' }, FIXED_NOW)!.all).toBe(handNetSales)

    // 2. Active/completed order count
    expect(answerTo(shopBox, { of: 'orders', figure: 'many' }, FIXED_NOW)!.all).toBe(orders.length)

    // 3. Average order net value (whole-cent arithmetic)
    const handAvg = Math.round(orderNets.reduce((s, n) => s + n, 0) / orders.length) / 100
    expect(answerTo(shopBox, { of: 'orders', figure: 'net', calc: 'avg' }, FIXED_NOW)!.all).toBe(handAvg)

    // 4. Median order net value
    const sorted = [...orderNets].sort((a, z) => a - z)
    const mid = Math.floor(sorted.length / 2)
    const handMedian = (sorted.length % 2 === 1 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2)) / 100
    expect(answerTo(shopBox, { of: 'orders', figure: 'net', calc: 'median' }, FIXED_NOW)!.all).toBe(handMedian)

    // 5. Net sales on web channel
    const webOrders = orders.filter((o) => (o.from ?? (o.placed ? 'web' : 'shop')) === 'web')
    const handWebSales = webOrders.reduce((s, o) => s + netCents(o), 0) / 100
    expect(answerTo(shopBox, { of: 'orders', figure: 'net', only: { channel: 'web' } }, FIXED_NOW)!.all).toBe(handWebSales)

    // 6. Total units sold across order lines (net of returns)
    const handUnits = orders.reduce((tot, o) => {
      const back = new Map<string, number>()
      for (const b of o.back ?? []) for (const bl of b.lines) back.set(bl.line, (back.get(bl.line) ?? 0) + bl.count)
      return tot + o.lines.reduce((s, l) => s + Math.max(0, l.count - (back.get(l.id) ?? 0)), 0)
    }, 0)
    expect(answerTo(shopBox, { of: 'lines', figure: 'qty' }, FIXED_NOW)!.all).toBe(handUnits)

    // 7. Top product revenue matches direct line sum
    const byProd = new Map<string, number>()
    for (const o of orders) {
      const s = sumOf(o), back = new Map<string, number>()
      for (const b of o.back ?? []) for (const bl of b.lines) back.set(bl.line, (back.get(bl.line) ?? 0) + bl.count)
      o.lines.forEach((l, i) => {
        const left = Math.max(0, l.count - (back.get(l.id) ?? 0))
        if (!left) return
        const ls = s.lines[i]!, amt = back.get(l.id) ? Math.round(ls.all * (left / l.count)) : ls.all
        const key = l.stock || l.words
        byProd.set(key, (byProd.get(key) ?? 0) + amt)
      })
    }
    const handTopProd = Math.max(...byProd.values()) / 100
    const prodAns = answerTo(shopBox, { of: 'lines', figure: 'total', by: 'product' }, FIXED_NOW)!
    expect(prodAns.dots[0]!.value).toBe(handTopProd)

    // 8. Distinct buying customers
    const buyerCounts = new Map<string, number>()
    for (const o of orders) {
      const key = o.row || o.who
      if (key) buyerCounts.set(key, (buyerCounts.get(key) ?? 0) + 1)
    }
    expect(answerTo(shopBox, { of: 'buyers', figure: 'many' }, FIXED_NOW)!.all).toBe(buyerCounts.size)

    // 9. Repeat buying customers (2+ orders)
    const handRepeat = [...buyerCounts.values()].filter((n) => n >= 2).length
    expect(answerTo(shopBox, { of: 'buyers', figure: 'repeat' }, FIXED_NOW)!.all).toBe(handRepeat)

    // 10. Total payments received (`in`), excluding turned/offset reversals
    const allPays = shopBox.all('payment')
    const turnedPays = new Set(allPays.flatMap((p) => p.turns ?? []))
    const payIn = allPays.filter((p: Payment) => p.dir === 'in' && !p.offset && !p.turns && !turnedPays.has(p.id))
    const handPayIn = payIn.reduce((s, p) => s + p.amount, 0) / 100
    expect(answerTo(shopBox, { of: 'payments', figure: 'in' }, FIXED_NOW)!.all).toBe(handPayIn)

    // 11. Payments received by card
    const handCardIn = payIn.filter((p) => p.way === 'card').reduce((s, p) => s + p.amount, 0) / 100
    const payByWay = answerTo(shopBox, { of: 'payments', figure: 'in', by: 'way' }, FIXED_NOW)!
    expect(payByWay.dots.find((d) => d.key === 'card')?.value ?? 0).toBe(handCardIn)

    // 12. Stock trips out total quantity (excluding undone trips)
    const allTrips = shopBox.all('trip')
    const undoneTrips = new Set(allTrips.flatMap((t) => (t.undoes ? [t.undoes] : [])))
    const handStockOut = allTrips.filter((t: Trip) => t.do === 'out' && !t.undoes && !undoneTrips.has(t.id)).reduce((s, t) => s + t.n, 0)
    expect(answerTo(shopBox, { of: 'stock', figure: 'out' }, FIXED_NOW)!.all).toBe(handStockOut)

    // Bonus sanity: SVG export on example shop pivot renders cleanly
    const pivot = answerTo(shopBox, { of: 'orders', figure: 'net', by: 'shop', then: 'channel' }, FIXED_NOW)!
    expect(reportSvg(pivot, 'en', 'Sales by Shop & Channel')).toContain('<svg')
  })
})
