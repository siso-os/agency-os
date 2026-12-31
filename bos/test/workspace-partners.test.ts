// origin: siso build. Pure engine and server-wall tests for the partners module.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import type { Bill, Buyer, Change, Held, House, Known, Order, Payment, Person, Route, Row, ShareQuery, Table } from '../workspace/src/base/model.ts'
import { accountOf, agreed, codeOffCents, ledgerOf, nextLevelDelta, partnerCredit, partnerFor, sentStop, shareOf, wrongSent } from '../workspace/src/trade/sent.ts'
import { boardOf, exampleEarnings, levelProgressOf, partnersOf, planPayRun, statementFor } from '../workspace/src/partners/engine.ts'
import { isKnownAlready, registerKnown } from '../workspace/src/partners/known.ts'
import { approvePayRunBill, approvePayRunBillDetail, askQuery, runPayDay, setPartnerLevel } from '../workspace/src/partners/acts.ts'
import { fillKitBody, kitFor, linkStatsFor } from '../workspace/src/partners/links.ts'
import { sentOf } from '../workspace/src/trade/mine.ts'
import { dayKey } from '../workspace/src/fields/values.ts'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 25, 12, 0, 0)
const base = { by: 'me', at: NOW - 10 * DAY }

function makeBox(more: Held = {}, housePatch: Partial<House> = {}) {
  const start = bare({ name: 'Test House', currency: 'GBP', zone: 'UTC', ...housePatch })
  const table: Table = {
    id: 'contacts', name: 'Contacts', one: 'contact', icon: 'Users', order: 1, by: 'me', at: 1,
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'phone', name: 'Phone', type: 'phone' },
      { id: 'email', name: 'Email', type: 'email' },
    ],
    views: [],
  }
  const owner: Person = { id: 'me', name: 'Owner', role: 'Owner', team: 'Office', email: 'owner@test.example', access: 'owner', presence: 'here' }
  const held: Held = {
    ...start,
    house: [{ ...start.house![0]!, me: 'me', ...housePatch }],
    person: [owner, ...(more.person ?? [])],
    table: [table, ...(more.table ?? [])],
    ...Object.fromEntries(Object.entries(more).filter(([k]) => k !== 'person' && k !== 'table' && k !== 'house')),
  }
  return new Box(memorySource(), held)
}

const row = (id: string, name: string, phone = '', email = ''): Row => ({
  id, table: 'contacts', order: 1, by: 'me', at: 1, made: 1, values: { name, ...(phone ? { phone } : {}), ...(email ? { email } : {}) },
})
const buyer = (id: string, extra: Partial<Buyer> = {}): Buyer => ({ id, code: id.toUpperCase(), by: 'me', at: NOW - 120 * DAY, ...extra })
const order = (id: string, rowId: string, price: number, at: number, extra: Partial<Order> = {}): Order => ({
  id, number: `O-${id}`, row: rowId, who: rowId, currency: 'GBP', state: 'over',
  lines: [{ id: `${id}-l1`, words: 'Item', count: 1, price, tax: '0' }],
  steps: [{ id: `${id}-s1`, to: 'over', by: 'me', at }],
  by: 'me', at, ...extra,
})
const paid = (id: string, orderId: string, amount: number, at: number, dir: 'in' | 'back' = 'in'): Payment => ({
  id, order: orderId, dir, way: 'transfer', for: 'rest', amount, currency: 'GBP', on: dayKey(at), by: 'me', at,
})

describe('partners credit rules and legacy compatibility', () => {
  it('keeps old records without new fields giving exact same sums as today', () => {
    const box = makeBox(
      {
        row: [row('p1', 'Pat'), row('c1', 'Chris')],
        buyer: [buyer('p1', { partner: { bps: 1000 } }), buyer('c1', { sent: [{ id: 's1', row: 'p1', by: 'me', at: NOW - 40 * DAY }] })],
        order: [order('a', 'c1', 10_000, NOW - 2 * DAY)],
        payment: [paid('pa', 'a', 10_000, NOW - 1 * DAY)],
      },
      { partners: { bps: 1000 } },
    )
    expect(partnerFor(box, box.one('order', 'a')!)).toEqual({ row: 'p1', bps: 1000 })
    const acc = accountOf(box, 'p1')
    expect(acc.earned).toBe(1000)
    expect(acc.owes).toBe(1000)
    expect(ledgerOf(box, 'p1', NOW).holding).toBe(0)
    expect(ledgerOf(box, 'p1', NOW).due).toBe(1000)
  })

  it('ranks the four credit rules: said > known > code > link', () => {
    const route: Route = { id: 'r1', code: 'abcd234', name: 'Link', to: '/s/', for: 'person', partner: 'p4', ...base }
    const known: Known = { id: 'k1', partner: 'p2', lead: 'c1', name: 'Chris', knows: true, step: 'received', until: NOW + 30 * DAY, steps: [{ to: 'received', by: 'me', at: NOW - 10 * DAY }], by: 'me', at: NOW - 10 * DAY }
    const box = makeBox(
      {
        row: [row('p1', 'P1'), row('p2', 'P2'), row('p3', 'P3'), row('p4', 'P4'), row('c1', 'Chris')],
        buyer: [
          buyer('p1', { partner: { bps: 1000, code: 'ONE10' } }),
          buyer('p2', { partner: { bps: 1000, code: 'TWO10' } }),
          buyer('p3', { partner: { bps: 1000, code: 'THREE10' } }),
          buyer('p4', { partner: { bps: 1000, route: 'r1' } }),
          buyer('c1', { sent: [{ id: 's1', row: 'p1', by: 'me', at: NOW - 5 * DAY }] }),
        ],
        route: [route],
        known: [known],
      },
      { partners: { bps: 1000, codeOffBps: 1000 } },
    )
    const ord = order('x', 'c1', 10_000, NOW - 1 * DAY, { partnerCode: 'three10', came: { first: { at: NOW - 2 * DAY, route: 'r1' } } })
    expect(partnerCredit(box, ord)?.rule).toBe('said')
    expect(partnerCredit(box, ord)?.row).toBe('p1')

    box.patch('buyer', 'c1', { sent: [] })
    expect(partnerCredit(box, ord)?.rule).toBe('known')
    expect(partnerCredit(box, ord)?.row).toBe('p2')

    box.drop('known', 'k1')
    expect(partnerCredit(box, ord)?.rule).toBe('code')
    expect(partnerCredit(box, ord)?.row).toBe('p3')

    const noCodeOrd = order('y', 'c1', 10_000, NOW - 1 * DAY, { came: { first: { at: NOW - 2 * DAY, route: 'r1' } } })
    expect(partnerCredit(box, noCodeOrd)?.rule).toBe('link')
    expect(partnerCredit(box, noCodeOrd)?.row).toBe('p4')

    // Spoken code discount never dips below floor price
    expect(codeOffCents(box, { partnerCode: 'three10', at: NOW, lines: [{ id: 'l', words: 'X', count: 1, price: 10_000, tax: '0' }] }, () => 9_500)).toBe(500)
  })
})

describe('hold period, returns, disputes, tax paper, and seen-sum payout', () => {
  it('holds on day 29 and releases on day 30', () => {
    const paidAt = NOW - 29 * DAY
    const box = makeBox(
      {
        row: [row('p1', 'Pat'), row('c1', 'Chris')],
        buyer: [buyer('p1', { partner: { bps: 1000 } }), buyer('c1', { sent: [{ id: 's1', row: 'p1', by: 'me', at: NOW - 40 * DAY }] })],
        order: [order('a', 'c1', 20_000, paidAt - 1000)],
        payment: [paid('pa', 'a', 20_000, paidAt)],
      },
      { partners: { bps: 1000, holdDays: 30 } },
    )
    expect(ledgerOf(box, 'p1', paidAt + 29 * DAY).holding).toBe(2000)
    expect(ledgerOf(box, 'p1', paidAt + 29 * DAY).due).toBe(0)
    expect(ledgerOf(box, 'p1', paidAt + 30 * DAY).holding).toBe(0)
    expect(ledgerOf(box, 'p1', paidAt + 30 * DAY).due).toBe(2000)
  })

  it('handles link to payment, return after pay day (negative carry-over), statement equals run equals bills', () => {
    const route: Route = { id: 'r1', code: 'link234', name: 'Main', to: '/s/', for: 'person', partner: 'p1', taps: { [dayKey(NOW)]: 10 }, ...base }
    const box = makeBox(
      {
        row: [row('p1', 'Pat'), row('c1', 'Chris'), row('c2', 'Sam')],
        buyer: [buyer('p1', { partner: { bps: 1000, route: 'r1', tax: { id: 'T1', at: NOW - 50 * DAY } } }), buyer('c1'), buyer('c2')],
        route: [route],
        order: [
          order('a', 'c1', 10_000, NOW - 40 * DAY, { came: { first: { at: NOW - 41 * DAY, route: 'r1' } } }),
          order('b', 'c2', 15_000, NOW - 35 * DAY, { came: { first: { at: NOW - 36 * DAY, route: 'r1' } } }),
        ],
        payment: [
          paid('pa', 'a', 10_000, NOW - 40 * DAY),
          paid('pb', 'b', 15_000, NOW - 35 * DAY),
        ],
      },
      { partners: { bps: 1000, holdDays: 30, minPay: 500, needTax: true, payDay: 5 } },
    )
    const month = dayKey(NOW).slice(0, 7)
    const plan = planPayRun(box, month, NOW)
    const line = plan.lines.find((l) => l.partner === 'p1')!
    expect(line.due).toBe(2500)
    expect(linkStatsFor(box, 'p1')[0]).toMatchObject({ taps: 10, orders: 2, sold: 25_000 })

    const bills = runPayDay(box, month, NOW)
    expect(bills).toHaveLength(1)
    expect(bills[0]!.shareRun?.seen).toBe(2500)
    // Stale seen sum refused!
    expect(approvePayRunBill(box, bills[0]!.id, 2400, NOW)).toBe('stale')
    // If a new paid order changes the partner's live payable sum after drafting, approval AND server wall refuse and show the new sum!
    box.put('order', order('c', 'c1', 5_000, NOW - 40 * DAY, { came: { first: { at: NOW - 41 * DAY, route: 'r1' } } }))
    box.put('payment', paid('pc', 'c', 5_000, NOW - 39 * DAY))
    const detail = approvePayRunBillDetail(box, bills[0]!.id, 2500, NOW)
    expect(detail).toEqual({ ok: false, why: 'stale', now: 3000 })
    const sentBill: Bill = { ...bills[0]!, state: 'sent', yes: { by: 'me', at: NOW } }
    const stopMsg = sentStop(box, [{ of: 'bill', item: sentBill.id, was: bills[0]!, now: sentBill, by: 'me' }], 'en')
    expect(stopMsg).toContain('£30.00')
    // Remove order c so the original 2500 matches again and succeeds.
    box.drop('payment', 'pc'); box.drop('order', 'c')
    expect(approvePayRunBill(box, bills[0]!.id, 2500, NOW)).toBe('ok')
    box.patch('bill', bills[0]!.id, { state: 'paid', paid: dayKey(NOW) })

    const stmt = statementFor(box, 'p1', dayKey(NOW - 40 * DAY).slice(0, 7), NOW)
    expect(stmt.earned).toBe(2500)

    // Return order b after pay day -> negative balance carried over
    box.patch('order', 'b', { back: [{ id: 'bk1', by: 'me', at: NOW, why: 'Returned', lines: [{ line: 'b-l1', count: 1 }] }] })
    box.put('payment', paid('pb-back', 'b', 15_000, NOW, 'back'))
    expect(ledgerOf(box, 'p1', NOW).due).toBe(-1500)
    expect(ledgerOf(box, 'p1', NOW).carryOver).toBe(-1500)
  })

  it('pauses only disputed lines and enforces tax paper and self-approval walls', () => {
    const staff: Person = { id: 'colleague', name: 'Col', role: 'Sales', team: 'Outreach', email: 'c@t.example', access: 'member', presence: 'here' }
    const box = makeBox(
      {
        person: [staff],
        row: [row('p1', 'Pat'), row('c1', 'C1'), row('c2', 'C2')],
        buyer: [
          buyer('p1', { partner: { bps: 1000, person: 'colleague' } }),
          buyer('c1', { sent: [{ id: 's1', row: 'p1', by: 'me', at: NOW - 40 * DAY }] }),
          buyer('c2', { sent: [{ id: 's2', row: 'p1', by: 'me', at: NOW - 40 * DAY }] }),
        ],
        order: [order('a', 'c1', 10_000, NOW - 40 * DAY), order('b', 'c2', 20_000, NOW - 40 * DAY)],
        payment: [paid('pa', 'a', 10_000, NOW - 40 * DAY), paid('pb', 'b', 20_000, NOW - 40 * DAY)],
      },
      { partners: { bps: 1000, needTax: true } },
    )
    const qid = askQuery(box, 'p1', 'a', 'Check amount', NOW)
    expect(qid).toBeTruthy()
    const leg = ledgerOf(box, 'p1', NOW)
    expect(leg.disputed).toBe(1000)
    expect(leg.due).toBe(2000)

    const bill: Bill = { id: 'pb1', way: 'out', number: 'P1', who: 'Pat', row: 'p1', shares: true, lines: [{ id: 'l', words: 'Share', count: 1, price: 2000 }], tax: '0', currency: 'GBP', sent: dayKey(NOW), due: dayKey(NOW), state: 'sent', by: 'me', at: NOW }
    // Missing tax paper -> blocked on server wall
    expect(wrongSent(box, [{ of: 'bill', item: 'pb1', was: null, now: bill, by: 'me' }])).toBe('tax')
    // Colleague approving own payment -> blocked
    expect(wrongSent(box, [{ of: 'bill', item: 'pb1', was: null, now: bill, by: 'colleague' }])).toBe('own_yes')
    // Colleague setting own share -> blocked
    expect(wrongSent(box, [{ of: 'buyer', item: 'p1', was: box.one('buyer', 'p1')!, now: { ...box.one('buyer', 'p1')!, partner: { bps: 5000, person: 'colleague' } }, by: 'colleague' }])).toBe('own_yes')
  })
})

describe('known registration, levels, leaderboard, shelf, and portal isolation', () => {
  it('handles simultaneous registrations and hides who sent an existing lead', () => {
    const box = makeBox(
      {
        row: [row('p1', 'P1'), row('p2', 'P2')],
        buyer: [buyer('p1', { partner: { bps: 1000, code: 'P1CODE' } }), buyer('p2', { partner: { bps: 1000, code: 'P2CODE' } })],
      },
      { partners: { bps: 1000, holdLeadDays: 60 } },
    )
    const first = registerKnown(box, 'p1', { name: 'Alex Roe', contact: '+44 20 7946 0123', need: 'Event', knows: true }, NOW)
    const second = registerKnown(box, 'p2', { name: 'Alex Roe', contact: '+44 20 7946 0123', need: 'Event', knows: true }, NOW + 1000)
    expect(first.ok && box.one('reach', first.known.lead)).toMatchObject({ state: 'open', source: 'partner', whose: 'me' })
    expect(second).toEqual({ ok: false, error: 'exists' })
    expect(isKnownAlready(box, '020 7946 0123', NOW + 2000)).toBe(true)

    // No consent -> forward text only, writes to nobody
    const third = registerKnown(box, 'p2', { name: 'Bo Kim', contact: 'bo@example.com', need: 'Audio', knows: false }, NOW)
    expect(third.ok && third.textOnly && !!third.forwardText).toBe(true)
  })

  it('tracks levels (any 2 of 4), 30-day drop notice, dated share, and next-level delta', () => {
    const levels = [
      { id: 'l1', name: 'Starter', bps: 1000 },
      { id: 'l2', name: 'Steady', bps: 1500, need: { customers: 2, sold: 10_000, months: 6, course: true as const } },
    ]
    const box = makeBox(
      {
        row: [row('p1', 'Pat'), row('c1', 'C1'), row('c2', 'C2')],
        buyer: [
          buyer('p1', { partner: { bps: 1000, level: 'l1', firstAt: NOW - 10 * DAY } }),
          buyer('c1', { sent: [{ id: 's1', row: 'p1', by: 'me', at: NOW - 20 * DAY }] }),
          buyer('c2', { sent: [{ id: 's2', row: 'p1', by: 'me', at: NOW - 20 * DAY }] }),
        ],
        order: [order('a', 'c1', 8_000, NOW - 15 * DAY), order('b', 'c2', 5_000, NOW - 10 * DAY)],
        payment: [paid('pa', 'a', 8_000, NOW - 15 * DAY), paid('pb', 'b', 5_000, NOW - 10 * DAY)],
      },
      { partners: { bps: 1000, levels, levelNoticeDays: 30 } },
    )
    const prog = levelProgressOf(box, 'p1', NOW)
    expect(prog.met.customers).toBe(true)
    expect(prog.met.sold).toBe(true)
    expect(prog.reached).toBe(true)
    expect(nextLevelDelta(10_000, 10_000, 1000, levels[1]!)).toBe(500)

    // Mid-month move up does not rewrite earlier order share
    expect(setPartnerLevel(box, 'p1', 'l2', NOW)).toBe('up')
    expect(partnerFor(box, box.one('order', 'a')!)?.bps).toBe(1000)

    // Going down gives 30-day notice first
    expect(setPartnerLevel(box, 'p1', 'l1', NOW + 1000)).toBe('notice')
    expect(box.one('buyer', 'p1')?.partner?.level).toBe('l2')
    expect(setPartnerLevel(box, 'p1', 'l1', NOW + 31 * DAY)).toBe('down')
    expect(box.one('buyer', 'p1')?.partner?.level).toBe('l1')
  })

  it('builds opt-in leaderboard with tied ranks, hides zero rows, filters expired kit, and isolates portal pages', () => {
    const month = dayKey(NOW).slice(0, 7)
    const box = makeBox(
      {
        row: [row('p1', 'Alice Smith'), row('p2', 'Bob Jones'), row('p3', 'Cara Zero'), row('c1', 'C1'), row('c2', 'C2')],
        buyer: [
          buyer('p1', { partner: { bps: 1000, board: { on: true } } }),
          buyer('p2', { partner: { bps: 1000, board: { on: true, alias: 'Bobby' } } }),
          buyer('p3', { partner: { bps: 1000, board: { on: true } } }),
          buyer('c1', { sent: [{ id: 's1', row: 'p1', by: 'me', at: NOW - 5 * DAY }] }),
          buyer('c2', { sent: [{ id: 's2', row: 'p2', by: 'me', at: NOW - 5 * DAY }] }),
        ],
        order: [order('a', 'c1', 5_000, NOW - 2 * DAY), order('b', 'c2', 5_000, NOW - 2 * DAY)],
        payment: [paid('pa', 'a', 5_000, NOW - 2 * DAY), paid('pb', 'b', 5_000, NOW - 2 * DAY)],
        kit: [
          { id: 'k1', title: 'Live', moment: 'before', kind: 'text', body: 'Try {link} ({code})', until: dayKey(NOW + 10 * DAY), by: 'me', at: NOW },
          { id: 'k2', title: 'Old', moment: 'before', kind: 'text', body: 'Last year', until: dayKey(NOW - 1 * DAY), by: 'me', at: NOW },
        ],
      },
      { partners: { bps: 1000, board: true } },
    )
    const board = boardOf(box, month, NOW)
    expect(board.on).toBe(true)
    expect(board.entries).toHaveLength(2)
    expect(board.entries[0]!.place).toBe(1)
    expect(board.entries[1]!.place).toBe(1)
    expect(board.entries.some((e) => e.partner === 'p3')).toBe(false)
    expect(kitFor(box, 'before', dayKey(NOW)).map((k) => k.id)).toEqual(['k1'])
    expect(fillKitBody({ body: 'Hi {code}' }, { code: 'LAN10', disclosure: 'I earn something if you buy through this.' })).toContain('I earn something')
    expect(exampleEarnings(5, 10_000, 1000)).toBe(5000)
    // Partner asking for another or missing page gets undefined
    expect(sentOf(box, 'does-not-exist')).toBeUndefined()
    expect(partnersOf(box, NOW).length).toBe(3)
  })
})
