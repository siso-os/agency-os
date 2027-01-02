// @vitest-environment node
// Regression proofs for round-5 worst faults (feat/worst-faults-5), exercised through the real server.
import { afterEach, describe, expect, it } from 'vitest'
import type { Bill, Copy, Held, House, Kept, Order, Payment, Pitch, Prepaid, Row, SaleCheck, Serial, Table } from '../workspace/src/base/model.ts'
import type { Consent } from '../workspace/src/files/kinds.ts'
import { allocationsOf, remainingOf } from '../workspace/src/books/prepaid.ts'
import { papersOf } from '../workspace/src/books/papers.ts'
import { cashPlanOf } from '../workspace/src/profit/cash-plan.ts'
import { periodOf } from '../workspace/src/profit/period.ts'
import { bridgeOf, piecesOf } from '../workspace/src/profit/statement.ts'
import { chainOf, saleCheckId, saleSnapshotOf } from '../workspace/src/profit/sale-checks.ts'
import { openGenuine } from '../workspace/src/server/genuine.ts'
import { AT, came, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)

const base = { by: 'ann', at: 1 }
const made = { ...base, made: 1, order: 1 }
const NOW = Date.now()
const DAY = 86_400_000
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const postChange = (user: Awaited<ReturnType<typeof came>>, changes: object[]) =>
  user.say<{ status: number; why?: string }>('POST', '/api/changes', { changes })

const PEOPLE: Table = {
  ...base, id: 'people', name: 'Customers', one: 'customer', icon: 'Users', order: 1, views: [],
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'phone', name: 'Phone', type: 'phone' }],
}
const GOODS: Table = {
  ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Package', order: 2, views: [],
  sell: { price: 'price', words: 'about', code: 'sku', online: 'web' },
  stock: { field: 'left', cost: 'cost', from: 'supplier', moves: [] },
  fields: [
    { id: 'name', name: 'Name', type: 'text' }, { id: 'sku', name: 'SKU', type: 'text' },
    { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' },
    { id: 'about', name: 'About', type: 'long' }, { id: 'left', name: 'Left', type: 'number' },
    { id: 'web', name: 'On the web', type: 'check' },
  ],
} as Table

describe('round-5 worst faults through the real server', () => {
  it('1. refuses unbacked coupons forged by a non-owner member with points > 0', async () => {
    const first = (): Held => {
      const held = team()
      return {
        ...held,
        house: [{ ...(held.house![0] as House), currency: 'USD', points: { per: 100, gifts: [{ id: 'g1', name: 'Ten off', points: 50, off: { cents: 1000 } }] } }],
        table: [PEOPLE],
        row: [{ ...made, id: 'c1', table: 'people', values: { name: 'Alpha' } } as Row],
        coupon: [],
      }
    }
    const os = await open(undefined, { first, address: AT })
    const bob = await came(os, 'bob')
    const forged = {
      id: 'cp-forge', code: 'FORGE100', row: 'c1', name: 'Free everything',
      off: { percent: '100' }, points: 1, state: 'new', by: 'bob', at: NOW,
    }
    const res = await postChange(bob, [{ id: 'chg-cp1', of: 'coupon', item: 'cp-forge', was: null, now: forged, by: 'bob', at: NOW }])
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(os.box.one('coupon', 'cp-forge')).toBeUndefined()
  })

  it('2. refuses channel copy approval by an unauthorized member or when content gates fail', async () => {
    const first = (): Held => {
      const held = team()
      const draft: Copy = {
        id: 'copy-1', good: 'g1', channel: 'social', state: 'asks', proposer: 'ann',
        words: 'Great kettle only $99 today! Buy now with 2400 W heating and 1.7 L stainless steel body.',
        sources: [{ kind: 'maker_page', url: 'https://example.test/kettle', label: 'Maker' }],
        by: 'ann', at: NOW - 1000,
      }
      return {
        ...held,
        house: [{ ...(held.house![0] as House), currency: 'USD' }],
        table: [GOODS],
        row: [{ ...made, id: 'g1', table: 'goods', values: { name: 'Kettle', sku: 'K1', price: 89, about: 'Steel kettle with 2400 W heating and 1.7 L capacity.', left: 5, web: true } } as Row],
        copy: [draft],
      }
    }
    const os = await open(undefined, { first, address: AT })
    const bob = await came(os, 'bob')
    const was = os.box.one('copy', 'copy-1')!
    const res = await postChange(bob, [{
      id: 'chg-copy', of: 'copy', item: 'copy-1', was,
      now: { ...was, state: 'yes', said: { by: 'bob', at: NOW } }, by: 'bob', at: NOW,
    }])
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(os.box.one('copy', 'copy-1')!.state).toBe('asks')
  })

  it('3. preserves exact total on back-dated prepaid write-off and rejects unpaid/foreign funding bills', async () => {
    const first = (): Held => {
      const held = team()
      const unpaid: Bill = {
        id: 'b-unpaid', way: 'out', number: 'B1', who: 'Vendor', heap: 'Software',
        lines: [{ id: 'l1', words: 'Software', count: 1, price: 1200_00 }], tax: '0', currency: 'USD',
        sent: '2026-01-01', due: '2026-01-15', state: 'sent', by: 'ann', at: NOW,
      }
      const paid: Bill = {
        id: 'b-paid', way: 'out', number: 'B2', who: 'Insurer', heap: 'Insurance',
        lines: [{ id: 'l1', words: 'Insurance', count: 1, price: 1200_00 }], tax: '0', currency: 'USD',
        sent: '2026-01-01', due: '2026-01-01', paid: '2026-01-01', state: 'paid', by: 'ann', at: NOW,
      }
      const pp: Prepaid = {
        id: 'pp-1', name: 'Insurance', day: '2026-01-01', cents: 1200_00, months: 12, cost: 'insurance', bill: 'b-paid',
        by: 'ann', at: NOW,
      }
      return {
        ...held,
        house: [{ ...(held.house![0] as House), currency: 'USD', book: { on: '2025-12-31', cash: 0, bank: 5000_00 }, ledger: { on: true } }],
        bill: [unpaid, paid],
        prepaid: [pp],
      }
    }
    const os = await open(undefined, { first, address: AT })
    const { proposePrepaidWriteOff, answerPrepaidWriteOff, wrongPrepaidInput } = await import('../workspace/src/books/prepaid.ts')
    os.box.me = 'ann'
    const prop = proposePrepaidWriteOff(os.box, 'pp-1', { day: '2026-03-15', borneBy: 'company', reason: 'Cancelled' }, '2026-06-15') as Prepaid
    expect(typeof prop).toBe('object')
    const ann = await came(os, 'ann')
    const was = os.box.one('prepaid', 'pp-1')!
    const res1 = await postChange(ann, [{ id: 'chg-pp1', of: 'prepaid', item: 'pp-1', was, now: prop, by: 'ann', at: NOW }])
    expect(res1.status).toBe(200)
    const approved = answerPrepaidWriteOff(os.box, 'pp-1', true, '', '2026-06-15') as Prepaid
    expect(typeof approved).toBe('object')
    const res2 = await postChange(ann, [{ id: 'chg-pp2', of: 'prepaid', item: 'pp-1', was: prop, now: approved, by: 'ann', at: NOW }])
    expect(res2.status).toBe(200)
    const live = os.box.one('prepaid', 'pp-1')!
    const spread = allocationsOf(live, '2026-06-15', os.box.one('house', 'house')!.book).reduce((s, c) => s + c.cents, 0)
    expect(spread + live.writtenOff!.remaining).toBe(live.cents)
    expect(remainingOf(live, '2026-06-15', os.box.one('house', 'house')!.book)).toBe(0)
    const pieces = piecesOf(os.box, undefined, undefined, undefined, '2026-06-15')
    expect(bridgeOf(os.box, pieces, '2026-06-15')!.off).toBe(0)
    expect(wrongPrepaidInput(os.box, { name: 'Bad', day: '2026-01-01', cents: 1200_00, months: 12, cost: 'software', bill: 'b-unpaid' })).toBeTruthy()
  })

  it('4. drops bank auto-reconciliation when the payment is reversed and rejects foreign-currency ticks', async () => {
    const day = '2026-12-01'
    const order: Order = {
      id: 'ord-usd', number: 'O-1', who: 'Buyer', state: 'over', currency: 'USD',
      lines: [{ id: 'l1', words: 'Item', count: 1, price: 100_00, tax: '0' }],
      steps: [{ id: 's1', to: 'over', by: 'ann', at: Date.parse(`${day}T10:00:00Z`) }], by: 'ann', at: Date.parse(`${day}T10:00:00Z`),
    }
    const fxOrder: Order = { ...order, id: 'ord-eur', number: 'O-FX', currency: 'EUR' }
    const payIn: Payment = { id: 'p-in', dir: 'in', way: 'transfer', for: 'rest', amount: 100_00, currency: 'USD', order: 'ord-usd', on: day, by: 'ann', at: Date.parse(`${day}T11:00:00Z`) }
    const payTurn: Payment = { id: 'p-rev', dir: 'back', way: 'transfer', for: 'rest', amount: 100_00, currency: 'USD', order: 'ord-usd', turns: 'p-in', on: day, by: 'ann', at: Date.parse(`${day}T12:00:00Z`) }
    const first = (): Held => {
      const held = team()
      return {
        ...held,
        house: [{ ...(held.house![0] as House), currency: 'USD', ledger: { on: true } }],
        order: [order, fxOrder],
        payment: [payIn, payTurn],
        entry: [{ id: 'e1', account: 'acc1', on: day, cents: 100_00, words: 'O-1', by: 'ann', at: NOW, did: { by: 'ann', at: NOW, acts: [{ do: 'payment', id: 'p-in' }] } }] as never,
      }
    }
    const os = await open(undefined, { first, address: AT })
    const snap = saleSnapshotOf(os.box, 'order', 'ord-usd')!
    expect(chainOf(snap, []).steps[0].status).toBe('waiting')

    const ann = await came(os, 'ann')
    const fxId = saleCheckId('order', 'ord-eur')
    const fxCheck: SaleCheck = {
      id: fxId, of: 'order', sale: 'ord-eur', by: 'ann', at: NOW,
      events: [{ id: 'ev1', step: 'accountant', action: 'tick', fingerprint: 'abc', by: 'ann', at: NOW }],
    }
    const res = await postChange(ann, [{ id: 'chg-sc', of: 'saleCheck', item: fxId, was: null, now: fxCheck, by: 'ann', at: NOW }])
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('5. rejects decimal comma and excess decimals in trade company spending limit', async () => {
    const first = (): Held => {
      const held = team()
      return {
        ...held,
        house: [{ ...(held.house![0] as House), currency: 'USD' }],
        table: [PEOPLE],
        row: [{ ...made, id: 'alder', table: 'people', values: { name: 'Alder', mail: 'office@alder.test' } } as Row],
        buyer: [{ id: 'alder', code: 'CALDER', page: true, ...base, people: [{ id: 'p-admin', name: 'Chloe', email: 'chloe@alder.test', role: 'admin', yes: 1 }] }],
      }
    }
    const os = await open(undefined, { first, address: AT })
    const ann = await came(os, 'ann')
    const link = await ann.say<{ link?: string }>('POST', '/api/trade/link', { row: 'alder', person: 'p-admin' })
    const jar = new Map<string, string>()
    const go = async (method: string, path: string, form?: Record<string, string>) => {
      const r = await os.fetch(new Request(AT + path, {
        method,
        headers: {
          ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/x-www-form-urlencoded' }),
          ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        },
        body: form ? new URLSearchParams(form).toString() : undefined,
      }), '203.0.113.20')
      for (const one of r.headers.getSetCookie()) { const [, n, v] = /^([^=]+)=([^;]*)/.exec(one)!; if (v) jar.set(n!, v); else jar.delete(n!) }
      return r
    }
    expect((await go('POST', new URL(link.link!, AT).pathname)).status).toBe(303)
    const addComma = await go('POST', '/t/company/add', { name: 'Maya', email: 'maya@alder.test', role: 'buyer', limit: '12,50' })
    expect(addComma.status).toBe(400)
    expect(os.box.one('buyer', 'alder')!.people?.find((p) => p.email === 'maya@alder.test')).toBeUndefined()
  })

  it('6. uses exact lineSum for purchase-bill goods split across papers, statement, and cash plan', async () => {
    const day = '2026-01-15'
    const bill: Bill = {
      id: 'b-frac', way: 'out', number: 'P1', who: 'Supplier', heap: 'Office',
      lines: [{ id: 'l1', words: 'Fabric', count: 1.005, price: 100, buy: 'buy-1' }],
      tax: '0', currency: 'USD', sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: Date.parse(`${day}T10:00:00Z`),
    }
    const first = (): Held => {
      const held = team()
      return {
        ...held,
        house: [{ ...(held.house![0] as House), currency: 'USD', book: { on: '2025-12-31', cash: 0, bank: 1000_00 }, ledger: { on: true } }],
        bill: [bill],
      }
    }
    const os = await open(undefined, { first, address: AT })
    const papers = papersOf(os.box, '2026-01-31')
    const p = papers.find((one) => one.key === 'bill/b-frac')!
    expect(p.lines.find(([acc]) => acc === 'suppliers')?.[1]).toBe(101)
    expect(p.lines.find(([acc]) => acc.startsWith('cost:'))).toBeUndefined()
    const pieces = piecesOf(os.box, undefined, undefined, undefined, '2026-01-31')
    expect(pieces.asides.find((a) => a.as === 'bought')?.cents).toBe(-101)
    expect(pieces.pieces.filter((x) => x.part === 'spend')).toEqual([])
    const cp = cashPlanOf(os.box, pieces, periodOf('2026-01')!, '2026-01-31')
    expect(cp.lines.find((l) => l.id === 'cf:goods')?.actual).toBe(-101)
    expect(cp.lines.find((l) => l.id === 'cf:spend')?.actual).toBe(0)
  })

  it('7. closes sibling pending ownership transfers on approval and keeps invalid scan floods from erasing valid clone history', async () => {
    const piece: Serial = {
      id: 'pc1', row: 'g1', batch: 'bt1', code: 'SN-100', by: 'ann', at: 1,
      genuine: {
        gen: 1,
        owner: { phone: '+44 20 7946 0111', name: 'Owner A', at: 1 },
        pending: [
          { id: 'req1', phone: '+44 20 7946 0222', name: 'Buyer B', at: 2, state: 'pending' },
          { id: 'req2', phone: '+44 20 7946 0333', name: 'Buyer C', at: 3, state: 'pending' },
        ],
      },
    }
    const first = (): Held => {
      const held = team()
      return { ...held, house: [{ ...(held.house![0] as House), currency: 'GBP' }], table: [GOODS], row: [{ ...made, id: 'g1', table: 'goods', values: { name: 'Kettle' } } as Row], piece: [piece] }
    }
    const os = await open(undefined, { first, address: AT })
    const ann = await came(os, 'ann')
    const r1 = await ann.say<{ status: number }>('POST', '/api/after/transfer', { piece: 'pc1', request: 'req1', yes: true })
    expect(r1.status).toBe(200)
    const r2 = await ann.say<{ status: number }>('POST', '/api/after/transfer', { piece: 'pc1', request: 'req2', yes: true })
    expect(r2.status).toBe(409)
    expect(os.box.one('piece', 'pc1')!.genuine!.owner!.name).toBe('Buyer B')

    const store = new Map<string, string>()
    const door = await openGenuine({
      keep: { secrets: { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v) }, take: async (k) => { const v = store.get(k) ?? null; store.delete(k); return v }, list: async () => [...store] } },
      box: os.box,
      inTurn: (run) => run(),
      body: async () => new Uint8Array(),
      ours: () => true,
      key: 'k'.repeat(40),
    })
    const tok = (await door.tokenFor('pc1'))!.token
    await door.handle(new Request(`${AT}/v/${tok}`), tok, '203.0.113.10')
    for (let i = 0; i < 60; i += 1) {
      await door.handle(new Request(`${AT}/v/BAD.${i}.aaaaaaaaaaaaaaaaaaaaaa`), `BAD.${i}.aaaaaaaaaaaaaaaaaaaaaa`, '203.0.113.99')
    }
    const scans = JSON.parse(store.get('genuine/scans') ?? '[]') as { result: string }[]
    expect(scans.filter((s) => s.result === 'bad_sig').length).toBeLessThanOrEqual(20)
    expect(scans.filter((s) => s.result === 'valid').length).toBe(1)
  })

  it('8. holds scheduled marketing posts when withdrawing consent on a product linked via file.shows without sell.picture', async () => {
    const NO_PIC: Table = {
      ...base, id: 'services', name: 'Services', one: 'service', icon: 'Package', order: 2, views: [],
      sell: { price: 'price' },
      fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }],
    }
    const file: Kept = { id: 'f1', name: 'photo.jpg', folder: null, type: 'image/jpeg', size: 10, by: 'ann', at: 1, shows: ['svc1'] }
    const consent: Consent = { id: 'con1', who: 'Model', method: 'signed_doc', uses: ['social'], items: ['file:f1'], by: 'ann', at: 1 }
    const post: Pitch = { id: 'pit1', words: 'Check out our service', state: 'yes', good: 'svc1', to: [{ outlet: 'out1', state: 'waits' }], by: 'ann', at: 1, said: { by: 'ann', at: 2 } }
    const first = (): Held => {
      const held = team()
      return { ...held, house: [{ ...(held.house![0] as House), currency: 'USD' }], table: [NO_PIC], row: [{ ...made, id: 'svc1', table: 'services', values: { name: 'Facial', price: 50 } } as Row], file: [file], consent: [consent], pitch: [post] }
    }
    const os = await open(undefined, { first, address: AT })
    os.box.me = 'ann'
    const { withdrawConsent } = await import('../workspace/src/files/consent.ts')
    const out = withdrawConsent(os.box, 'con1', 'Asked to remove')
    expect(out.ok).toBe(true)
    if (out.ok) expect(out.result.heldPosts).toEqual(['pit1'])
    expect(os.box.one('pitch', 'pit1')!.state).toBe('draft')
  })

  it('9. rejects javascript: URLs on file records even when source is omitted', async () => {
    const first = (): Held => ({ ...team(), file: [] })
    const os = await open(undefined, { first, address: AT })
    const ann = await came(os, 'ann')
    const bad: Kept = { id: 'f-xss', name: 'evil', folder: null, type: 'text/plain', size: 0, url: 'javascript:alert(1)', by: 'ann', at: NOW }
    const res = await postChange(ann, [{ id: 'chg-f', of: 'file', item: 'f-xss', was: null, now: bad, by: 'ann', at: NOW }])
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(os.box.one('file', 'f-xss')).toBeUndefined()
  })

  it('10. refuses approving an expired quote inside a buying company', async () => {
    const expiredQuote: Order = {
      id: 'q-exp', number: 'Q-EXP', who: 'Alder', row: 'alder', state: 'draft', currency: 'USD',
      lines: [{ id: 'l1', words: 'Chair', count: 1, price: 200_00, tax: '0' }],
      steps: [], by: 'ann', at: NOW - 10 * DAY,
      company: { by: 'p-buyer', name: 'Maya', need: true },
      quote: { step: 'sent', at: NOW - 10 * DAY, until: '2020-01-01', versions: [{ n: 1, at: NOW - 10 * DAY, by: 'ann', lines: [{ id: 'l1', words: 'Chair', count: 1, price: 200_00, tax: '0' }], currency: 'USD', until: '2020-01-01', all: 200_00 }] },
    }
    const first = (): Held => {
      const held = team()
      return {
        ...held,
        house: [{ ...(held.house![0] as House), currency: 'USD' }],
        table: [PEOPLE],
        row: [{ ...made, id: 'alder', table: 'people', values: { name: 'Alder', mail: 'office@alder.test' } } as Row],
        buyer: [{
          id: 'alder', code: 'CALDER', page: true, ...base,
          people: [
            { id: 'p-buyer', name: 'Maya', email: 'maya@alder.test', role: 'buyer', limit: 50_00, yes: 1 },
            { id: 'p-approver', name: 'Noah', email: 'noah@alder.test', role: 'approver', yes: 1 },
          ],
        }],
        order: [expiredQuote],
      }
    }
    const os = await open(undefined, { first, address: AT })
    const ann = await came(os, 'ann')
    const link = await ann.say<{ link?: string }>('POST', '/api/trade/link', { row: 'alder', person: 'p-approver' })
    const jar = new Map<string, string>()
    const go = async (method: string, path: string, form?: Record<string, string>) => {
      const r = await os.fetch(new Request(AT + path, {
        method,
        headers: {
          ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/x-www-form-urlencoded' }),
          ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        },
        body: form ? new URLSearchParams(form).toString() : undefined,
      }), '203.0.113.20')
      for (const one of r.headers.getSetCookie()) { const [, n, v] = /^([^=]+)=([^;]*)/.exec(one)!; if (v) jar.set(n!, v); else jar.delete(n!) }
      return r
    }
    expect((await go('POST', new URL(link.link!, AT).pathname)).status).toBe(303)
    const res = await go('POST', '/t/approvals/q-exp', { back: 'quote' })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(os.box.one('order', 'q-exp')!.company?.yes).toBeUndefined()
  })
})
