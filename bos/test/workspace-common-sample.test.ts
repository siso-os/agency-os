// Verifies that Common's sample data adds up in both languages: till sums, stock ledger, daily reports, after-sales, deliveries, pay, flows, guides, found, and product words.
import { describe, expect, it } from 'vitest'
import { dayStart } from '../workspace/src/base/words.ts'
import { seenOf } from '../workspace/src/daily/day.ts'
import { sumOf } from '../workspace/src/order-rules/order.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import type { World } from '../workspace/src/base/line.ts'
import { sample } from '../workspace/src/sample.ts'
import { COMMON_PIC_IDS } from '../workspace/src/sample/common/pictures.ts'

const worldOf = (held: ReturnType<typeof sample>) => ({
  all: (of: string) => (held[of as keyof typeof held] ?? []) as never,
  one: (of: string, id: string) => ((held[of as keyof typeof held] ?? []) as { id: string }[]).find((x) => x.id === id) as never,
}) as unknown as World

for (const lang of ['en', 'vi'] as const) {
  describe(`Common sample (${lang})`, () => {
    const data = sample({ lang }, 'https://pictures.test/common')
    const world = worldOf(data)

    it('fills all nine previously empty areas', () => {
      expect(data.claim!.length).toBeGreaterThanOrEqual(5)
      expect(data.errand!.length).toBeGreaterThanOrEqual(2)
      expect(data.daily!.length).toBeGreaterThanOrEqual(10)
      expect(data.parcel!.length).toBeGreaterThanOrEqual(6)
      expect(data.transit!.length).toBeGreaterThanOrEqual(1)
      expect(data.flow!.length).toBeGreaterThanOrEqual(4)
      expect(data.case!.length).toBeGreaterThanOrEqual(5)
      expect(data.terms!.length).toBeGreaterThanOrEqual(9)
      expect(data.share!.length).toBeGreaterThanOrEqual(3)
      expect(data.amend!.length).toBeGreaterThanOrEqual(2)
      expect(data.copy!.length).toBeGreaterThanOrEqual(5)
      expect(data.phrase!.length).toBeGreaterThanOrEqual(5)
      expect(data.moved!.length).toBeGreaterThanOrEqual(2)
      expect(data.leaf!.length).toBeGreaterThanOrEqual(1)
      expect(data.heading!.length).toBeGreaterThanOrEqual(2)
      expect(data.site!.some((s) => s.kind === 'shop' && s.on)).toBe(true)
      expect(data.house![0]!.stores!.length).toBeGreaterThanOrEqual(2)
      expect(data.house![0]!.carriers!.length).toBeGreaterThanOrEqual(2)
      expect(data.house![0]!.daily).toBeDefined()
    })

    it('gives every counter and storeroom item a real picture URL', () => {
      const rows = data.row!.filter((r) => r.table === 'counter' || r.table === 'storeroom')
      expect(rows.length).toBe(COMMON_PIC_IDS.length)
      for (const id of COMMON_PIC_IDS) {
        const row = rows.find((r) => r.id === id)
        expect(row, `missing row ${id}`).toBeDefined()
        expect(String(row!.values.picture)).toBe(`https://pictures.test/common/${id}-800.webp`)
      }
      const counter = data.table!.find((t) => t.id === 'counter')!
      expect(counter.sell?.picture).toBe('picture')
      expect(counter.sell?.words).toBe('words')
      expect(counter.sell?.online).toBe('online')
      expect(counter.stock?.field).toBe('here')
    })

    it('keeps till drawers and payments exact', () => {
      const till = tillOf(world)
      for (const order of data.order!.filter((o) => o.id.startsWith('sale-') && o.state === 'over')) {
        const net = sumOf(order).all
        const paid = data.payment!.filter((p) => p.order === order.id).reduce((s, p) => s + (p.dir === 'in' ? p.amount : -p.amount), 0)
        const backSum = (order.back ?? []).reduce((s, b) => s + b.lines.reduce((n, l) => { const line = order.lines.find((x) => x.id === l.line)!; return n + sumOf({ lines: [{ ...line, count: l.count }], taxIn: order.taxIn }).all }, 0), 0)
        expect(paid).toBe(net - backSum)
      }
      for (const t of data.transit!) {
        const order = data.order!.find((o) => o.id === t.order)!
        expect(order).toBeDefined()
        expect(t.cents).toBe(till.order(order).owes)
        expect(t.cents).toBeGreaterThan(0)
      }
    })

    it('keeps counter stock trips honest against sales', () => {
      const counterRows = data.row!.filter((r) => r.table === 'counter')
      for (const row of counterRows) {
        const trips = data.trip!.filter((t) => t.row === row.id)
        const came = trips.filter((t) => t.do === 'in').reduce((s, t) => s + t.n, 0)
        const soldOut = trips.filter((t) => t.do === 'out').reduce((s, t) => s + t.n, 0)
        const soldOrders = data.order!.filter((o) => o.state === 'over' && o.id.startsWith('sale-')).flatMap((o) => o.lines).filter((l) => l.stock === row.id).reduce((s, l) => s + l.count, 0)
        expect(trips.every((t) => t.n > 0)).toBe(true)
        expect(trips.every((t) => t.at >= row.lots!.at)).toBe(true)
        expect(came).toBeGreaterThan(0)
        expect(soldOut).toBeCloseTo(soldOrders, 6)
        expect(came - soldOut).toBeGreaterThanOrEqual(0)
      }
    })

    it('links claims, errands, parcels, cases, guides, and copies to real records', () => {
      const orders = new Set(data.order!.map((o) => o.id))
      const rows = new Set(data.row!.map((r) => r.id))
      const days = new Set(data.day!.map((d) => d.id))
      const docs = new Set(data.doc!.map((d) => d.id))
      const flows = new Set(data.flow!.map((f) => f.id))
      const people = new Set(data.person!.filter((p) => !p.agent).map((p) => p.id))

      for (const c of data.claim!) {
        if (c.order) expect(orders.has(c.order)).toBe(true)
        if (c.good) expect(rows.has(c.good)).toBe(true)
        if (c.row) expect(rows.has(c.row)).toBe(true)
      }
      for (const e of data.errand!) {
        expect(days.has(e.day)).toBe(true)
        if (e.order) expect(orders.has(e.order)).toBe(true)
      }
      for (const p of data.parcel!) expect(orders.has(p.order)).toBe(true)
      for (const c of data.case!) expect(flows.has(c.flow)).toBe(true)
      for (const a of data.amend!) expect(docs.has(a.doc)).toBe(true)
      for (const cp of data.copy!) {
        expect(rows.has(cp.good)).toBe(true)
        const target = data.row!.find((r) => r.id === cp.good)!
        expect(target.values.words).toBeUndefined()
      }
      for (const id of people) expect(data.terms!.some((t) => t.who === id)).toBe(true)
      for (const w of data.wage!) {
        if (w.id === 'week') continue
        const latest = data.terms!.filter((t) => t.who === w.id && t.is === 'hour').sort((a, b) => a.from.localeCompare(b.from)).at(-1)
        if (latest) expect(latest.cents).toBe(w.cents)
      }
      // Daily report figures match seenOf() for non-owners.
      for (const d of data.daily!) {
        expect(d.who).not.toBe('ines')
        expect(d.saw).toEqual(seenOf(world, d.who, d.day, d.at))
      }
      expect(dayStart(Date.now())).toBeGreaterThan(0)
    })
  })
}
