// origin: siso build. Read-only aggregated sales, debt and reorder totals for the assistant.
// Zero customer, staff or supplier names ever leave here: sellers and debtors are returned as refs
// (`person/<id>`, `row/<id>`, `bill/<id>`, `order/<id>`) so the screen displays names beside the answer.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Bill, Order, Row, Table } from '../base/model.ts'
import { dayIn, zoneOf } from '../calendar/clock.ts'
import { payables } from '../cash/payables.ts'
import { debtors } from '../debts/owed.ts'
import { onTheWay } from '../debts/way.ts'
import { billSum } from '../money/sums.ts'
import { textIn, thingOf, thingsOf } from '../goods/list.ts'
import { countGroups, rivalGroups, seesRivals } from '../goods-stalls/api.ts'
import { BEST_DAILY, bestSellers } from '../prices/door.ts'
import { hiddenSupplier, limitsOf, noSupplierPrices } from '../roles/api.ts'
import { Wrong } from './names.ts'

export type TotalsPeriod = 'today' | 'yesterday' | 'week' | 'last_week' | 'month' | 'last_month' | 'all'
export type TotalsCompare = 'none' | 'prev' | 'last_month'
export type TotalsBy = 'none' | 'day' | 'seller' | 'product' | 'brand'
export type TotalsAbout = 'sales' | 'debts' | 'top_debtors' | 'reorder' | 'competitors' | 'all'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const PERIODS: readonly TotalsPeriod[] = ['today', 'yesterday', 'week', 'last_week', 'month', 'last_month', 'all']
const COMPARES: readonly TotalsCompare[] = ['none', 'prev', 'last_month']
const BYS: readonly TotalsBy[] = ['none', 'day', 'seller', 'product', 'brand']
const ABOUTS: readonly TotalsAbout[] = ['sales', 'debts', 'top_debtors', 'reorder', 'competitors', 'all']

function shiftDay(day: string, delta: number): string {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10)
}

function dayDiffInclusive(from: string, until: string): number {
  const [y1 = 1970, m1 = 1, d1 = 1] = from.split('-').map(Number)
  const [y2 = 1970, m2 = 1, d2 = 1] = until.split('-').map(Number)
  return Math.max(1, Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000) + 1)
}

function prevMonthRange(day: string): { from: string; until: string } {
  const monthStart = `${day.slice(0, 7)}-01`
  const lastOfPrev = shiftDay(monthStart, -1)
  return { from: `${lastOfPrev.slice(0, 7)}-01`, until: lastOfPrev }
}

function rangeForPeriod(period: TotalsPeriod, today: string): { from: string; until: string } {
  if (period === 'today') return { from: today, until: today }
  if (period === 'yesterday') {
    const y = shiftDay(today, -1)
    return { from: y, until: y }
  }
  if (period === 'week' || period === 'last_week') {
    const [y = 1970, m = 1, d = 1] = today.split('-').map(Number)
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    const thisMon = shiftDay(today, -((dow + 6) % 7))
    return period === 'week'
      ? { from: thisMon, until: today }
      : { from: shiftDay(thisMon, -7), until: shiftDay(thisMon, -1) }
  }
  if (period === 'month') return { from: `${today.slice(0, 7)}-01`, until: today }
  if (period === 'last_month') return prevMonthRange(today)
  return { from: '0000-01-01', until: '9999-12-31' }
}

function toMajor(minor: number, currency: string): number {
  const digits = minorDigits(currency)
  return digits === 0 ? Math.round(minor) : Math.round(minor) / (10 ** digits)
}

function clampMost(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 8
  return Math.min(20, Math.max(1, n))
}

function billDate(bill: Bill, zone: string): string {
  return bill.sent && DAY_RE.test(bill.sent) ? bill.sent : dayIn(bill.at, zone)
}

function sellerOf(bill: Bill, ordersById: Map<string, Order>): string {
  return bill.seller ?? (bill.order ? ordersById.get(bill.order)?.by : undefined) ?? bill.by ?? 'unknown'
}

function moneyMapToList(totals: Map<string, { minor: number; count: number }>) {
  return [...totals.entries()]
    .sort((a, z) => z[1].minor - a[1].minor)
    .map(([currency, v]) => ({ currency, money: toMajor(v.minor, currency), count: v.count }))
}

export function totalsSummary(box: Box, given: Record<string, unknown>, now = Date.now()): string {
  const house = box.one('house', 'house')
  const defaultCurrency = house?.currency ?? 'VND'
  const zone = zoneOf(box)
  const today = dayIn(now, zone)
  const me = box.one('person', box.me)
  const limits = limitsOf(box, me)
  const hideSuppliers = hiddenSupplier(limits)
  const canSeeSupplierOwed = !hideSuppliers && !noSupplierPrices(box, limits)

  const periodRaw = typeof given.period === 'string' && given.period ? given.period : undefined
  const fromRaw = typeof given.from === 'string' && given.from ? given.from.trim() : undefined
  const untilRaw = typeof given.until === 'string' && given.until ? given.until.trim() : undefined
  const compareRaw = typeof given.compare === 'string' && given.compare ? given.compare : 'none'
  const byRaw = typeof given.by === 'string' && given.by ? given.by : 'none'
  const aboutRaw = typeof given.about === 'string' && given.about ? given.about : 'sales'
  const most = clampMost(given.most)

  if (periodRaw && !PERIODS.includes(periodRaw as TotalsPeriod)) throw new Wrong(`period must be one of ${PERIODS.join(', ')}.`)
  if (!COMPARES.includes(compareRaw as TotalsCompare)) throw new Wrong(`compare must be one of ${COMPARES.join(', ')}.`)
  if (!BYS.includes(byRaw as TotalsBy)) throw new Wrong(`by must be one of ${BYS.join(', ')}.`)
  if (!ABOUTS.includes(aboutRaw as TotalsAbout)) throw new Wrong(`about must be one of ${ABOUTS.join(', ')}.`)
  if (fromRaw && !DAY_RE.test(fromRaw)) throw new Wrong('from must be YYYY-MM-DD.')
  if (untilRaw && !DAY_RE.test(untilRaw)) throw new Wrong('until must be YYYY-MM-DD.')

  const period = (periodRaw ?? (fromRaw || untilRaw ? undefined : 'month')) as TotalsPeriod | undefined
  const range = fromRaw || untilRaw
    ? { from: fromRaw ?? '0000-01-01', until: untilRaw ?? today }
    : rangeForPeriod(period ?? 'month', today)
  if (range.from > range.until) throw new Wrong('from must not be after until.')

  const compare = compareRaw as TotalsCompare
  const by = byRaw as TotalsBy
  const about = aboutRaw as TotalsAbout
  const needSales = about === 'sales' || about === 'all'
  const needDebts = about === 'debts' || about === 'all'
  const needTopDebtors = about === 'top_debtors' || about === 'all'
  const needReorder = about === 'reorder' || about === 'all'

  const bills = box.all('bill')
  const ordersById = new Map(box.all('order').map((one) => [one.id, one]))
  const inBills = bills.filter((one) => one.way === 'in' && (one.state === 'sent' || one.state === 'paid'))
  const datedInBills = inBills.map((bill) => ({ bill, day: billDate(bill, zone), all: billSum(bill).all }))

  const out: Record<string, unknown> = { today }
  let hasRefs = false

  if (needSales) {
    const sumRange = (from: string, until: string) => {
      const byCur = new Map<string, { minor: number; count: number }>()
      const picked: { bill: Bill; day: string; all: number }[] = []
      for (const entry of datedInBills) {
        if (entry.day < from || entry.day > until) continue
        picked.push(entry)
        const cur = entry.bill.currency || defaultCurrency
        const had = byCur.get(cur) ?? { minor: 0, count: 0 }
        had.minor += entry.all
        had.count += 1
        byCur.set(cur, had)
      }
      return { byCur, picked }
    }

    const main = sumRange(range.from, range.until)
    const mainList = moneyMapToList(main.byCur)
    const salesOut: Record<string, unknown> = {
      ...(period ? { period } : {}),
      range: range.from === '0000-01-01' ? { from: 'all', until: today } : range,
      ...(mainList.length <= 1
        ? { currency: mainList[0]?.currency ?? defaultCurrency, money: mainList[0]?.money ?? 0, count: mainList[0]?.count ?? 0 }
        : { totals: mainList }),
    }

    if (compare !== 'none' && range.from !== '0000-01-01') {
      const cmpRange = compare === 'last_month' || period === 'month'
        ? prevMonthRange(range.from)
        : { from: shiftDay(range.from, -dayDiffInclusive(range.from, range.until)), until: shiftDay(range.from, -1) }
      const cmp = sumRange(cmpRange.from, cmpRange.until)
      const cmpList = moneyMapToList(cmp.byCur)
      salesOut.compareRange = cmpRange
      if (cmpList.length <= 1) {
        const cur = cmpList[0]?.currency ?? mainList[0]?.currency ?? defaultCurrency
        const prevMoney = cmpList[0]?.money ?? 0
        const curMoney = mainList.find((one) => one.currency === cur)?.money ?? 0
        salesOut.compare = {
          currency: cur,
          money: prevMoney,
          count: cmpList[0]?.count ?? 0,
          diff: curMoney - prevMoney,
          ...(prevMoney > 0 ? { diffPct: Math.round(((curMoney - prevMoney) / prevMoney) * 1000) / 10 } : {}),
        }
      } else {
        salesOut.compare = { totals: cmpList }
      }
    }

    if (by !== 'none') {
      if (by === 'day') {
        const groups = new Map<string, { minor: number; count: number; currency: string }>()
        for (const entry of main.picked) {
          const cur = entry.bill.currency || defaultCurrency
          const had = groups.get(entry.day) ?? { minor: 0, count: 0, currency: cur }
          had.minor += entry.all
          had.count += 1
          groups.set(entry.day, had)
        }
        salesOut.byDay = [...groups.entries()]
          .sort((a, z) => z[0].localeCompare(a[0]))
          .slice(0, most)
          .map(([day, v]) => ({ day, money: toMajor(v.minor, v.currency), count: v.count, currency: v.currency }))
      } else if (by === 'seller') {
        hasRefs = true
        const groups = new Map<string, { minor: number; count: number; currency: string }>()
        for (const entry of main.picked) {
          const id = sellerOf(entry.bill, ordersById)
          const cur = entry.bill.currency || defaultCurrency
          const had = groups.get(id) ?? { minor: 0, count: 0, currency: cur }
          had.minor += entry.all
          had.count += 1
          groups.set(id, had)
        }
        salesOut.bySeller = [...groups.entries()]
          .sort((a, z) => z[1].minor - a[1].minor)
          .slice(0, most)
          .map(([id, v]) => ({ ref: `person/${id}`, money: toMajor(v.minor, v.currency), count: v.count, currency: v.currency }))
      } else {
        const productGroups = new Map<string, { ref?: string; code?: string; label: string; qty: number; minor: number; count: number; currency: string }>()
        const brandGroups = new Map<string, { brand: string; qty: number; minor: number; bills: Set<string>; currency: string }>()
        for (const entry of main.picked) {
          const cur = entry.bill.currency || defaultCurrency
          for (const line of entry.bill.lines) {
            const qty = typeof line.count === 'number' && Number.isFinite(line.count) ? line.count : 0
            const lineAll = billSum({ lines: [line], tax: line.tax ?? entry.bill.tax, taxIn: entry.bill.taxIn }).all
            const row = line.stock ? box.one('row', line.stock) : undefined
            const table = row ? box.one('table', row.table) : undefined
            if (by === 'product') {
              const key = row ? `row/${row.id}` : 'unlinked'
              if (row) hasRefs = true
              const code = row && table?.sell?.code ? textIn(table, row, table.sell.code) : undefined
              const name = row && table && table.fields[0] ? textIn(table, row, table.fields[0].id) : 'Unlinked item'
              const had = productGroups.get(key) ?? { ...(row ? { ref: key } : {}), ...(code ? { code: code.slice(0, 40) } : {}), label: name.slice(0, 60), qty: 0, minor: 0, count: 0, currency: cur }
              had.qty += qty
              had.minor += lineAll
              had.count += 1
              productGroups.set(key, had)
            } else {
              const brand = (row && table?.sell?.brand ? textIn(table, row, table.sell.brand) : '') || 'Unknown'
              const had = brandGroups.get(brand) ?? { brand: brand.slice(0, 40), qty: 0, minor: 0, bills: new Set<string>(), currency: cur }
              had.qty += qty
              had.minor += lineAll
              had.bills.add(entry.bill.id)
              brandGroups.set(brand, had)
            }
          }
        }
        if (by === 'product') {
          salesOut.byProduct = [...productGroups.values()]
            .sort((a, z) => z.minor - a.minor || z.qty - a.qty)
            .slice(0, most)
            .map((v) => ({ ...(v.ref ? { ref: v.ref } : {}), ...(v.code ? { code: v.code } : {}), name: v.label, qty: v.qty, money: toMajor(v.minor, v.currency), count: v.count }))
        } else {
          salesOut.byBrand = [...brandGroups.values()]
            .sort((a, z) => z.minor - a.minor || z.qty - a.qty)
            .slice(0, most)
            .map((v) => ({ brand: v.brand, qty: v.qty, money: toMajor(v.minor, v.currency), count: v.bills.size }))
        }
      }
    }
    out.sales = salesOut
  }

  if (needDebts || needTopDebtors) {
    const list = debtors(box, today)
    if (needDebts) {
      const custByCur = new Map<string, { owes: number; over: number; count: number }>()
      for (const one of list) {
        const had = custByCur.get(one.currency) ?? { owes: 0, over: 0, count: 0 }
        had.owes += one.owes
        had.over += one.over
        had.count += 1
        custByCur.set(one.currency, had)
      }
      const debtsOut: Record<string, unknown> = {
        customers: [...custByCur.entries()].map(([currency, v]) => ({
          currency,
          owed: toMajor(v.owes, currency),
          late: toMajor(v.over, currency),
          debtorCount: v.count,
        })),
      }
      const ways = onTheWay(box, today)
      const codByCur = new Map<string, { amount: number; invoices: Set<string>; customers: Set<string>; overdue30: number; carriers: Map<string, { amount: number; count: number; overdue30: number }> }>()
      const ckByCur = new Map<string, { amount: number; invoices: Set<string> }>()
      for (const w of ways) {
        const cur = w.transit.currency || defaultCurrency
        const invKey = w.transit.bill ?? w.transit.order ?? w.transit.id
        if (w.transit.how === 'carrier') {
          const had = codByCur.get(cur) ?? { amount: 0, invoices: new Set(), customers: new Set(), overdue30: 0, carriers: new Map() }
          had.amount += w.left; had.invoices.add(invKey); if (w.row) had.customers.add(w.row); if (w.days > 30) had.overdue30 += 1
          const label = w.transit.holder?.trim() || 'Chưa ghi hãng'
          const c = had.carriers.get(label) ?? { amount: 0, count: 0, overdue30: 0 }
          c.amount += w.left; c.count += 1; if (w.days > 30) c.overdue30 += 1
          had.carriers.set(label, c); codByCur.set(cur, had)
        } else {
          const had = ckByCur.get(cur) ?? { amount: 0, invoices: new Set() }
          had.amount += w.left; had.invoices.add(invKey); ckByCur.set(cur, had)
        }
      }
      if (codByCur.size) debtsOut.codInTransit = [...codByCur.entries()].map(([currency, v]) => ({
        currency,
        amount: toMajor(v.amount, currency),
        invoiceCount: v.invoices.size,
        customerCount: v.customers.size,
        overdue30Count: v.overdue30,
        byCarrier: [...v.carriers.entries()].sort((a, z) => z[1].amount - a[1].amount).map(([carrier, c]) => ({ carrier, invoiceCount: c.count, amount: toMajor(c.amount, currency), overdue30Count: c.overdue30 })),
      }))
      if (ckByCur.size) debtsOut.awaitedTransfers = [...ckByCur.entries()].map(([currency, v]) => ({
        currency,
        amount: toMajor(v.amount, currency),
        invoiceCount: v.invoices.size,
      }))
      if (canSeeSupplierOwed) {
        const supByCur = new Map<string, { minor: number; count: number }>()
        for (const one of payables(box, today)) {
          const cur = one.currency || defaultCurrency
          const had = supByCur.get(cur) ?? { minor: 0, count: 0 }
          had.minor += one.owes
          had.count += 1
          supByCur.set(cur, had)
        }
        debtsOut.suppliers = [...supByCur.entries()].map(([currency, v]) => ({
          currency,
          owed: toMajor(v.minor, currency),
          billCount: v.count,
        }))
      }
      out.debts = debtsOut
    }
    if (needTopDebtors) {
      const top = [...list]
        .sort((a, z) => z.owes - a.owes || z.over - a.over)
        .slice(0, most)
        .map((one) => {
          const piece = one.pieces.find((p) => p.of === 'bill' || p.of === 'order')
          const ref = one.row ? `row/${one.row.id}` : piece ? `${piece.of}/${piece.id}` : undefined
          if (ref) hasRefs = true
          return {
            ...(ref ? { ref } : {}),
            owes: toMajor(one.owes, one.currency),
            over: toMajor(one.over, one.currency),
            lateDays: one.late,
            currency: one.currency,
          }
        })
      out.topDebtors = top
    }
  }

  if (needReorder && house) {
    const start30 = shiftDay(today, -29)
    const sold30ByRow = new Map<string, number>()
    for (const entry of datedInBills) {
      if (entry.day < start30 || entry.day > today) continue
      for (const line of entry.bill.lines) {
        if (!line.stock) continue
        const qty = typeof line.count === 'number' && Number.isFinite(line.count) ? line.count : 0
        if (qty > 0) sold30ByRow.set(line.stock, (sold30ByRow.get(line.stock) ?? 0) + qty)
      }
    }
    const tables = box.all('table').filter((t: Table) => t.sell && t.stock)
    const rowsByTable = new Map(tables.map((t) => [t.id, t]))
    const picks: { tier: number; ref: string; code: string; name: string; stock: number; low?: number; sold30: number }[] = []
    for (const row of box.all('row') as Row[]) {
      if (row.bin) continue
      const table = rowsByTable.get(row.table)
      if (!table) continue
      const thing = thingOf(box, house, table, row, today)
      if (!thing) continue
      const sold30 = sold30ByRow.get(row.id) ?? 0
      const level = thing.level ?? 0
      const rawLow = table.stock?.low ? Number(row.values[table.stock.low]) : NaN
      const low = Number.isFinite(rawLow) && rawLow > 0 ? rawLow : undefined
      const outWithSales = level <= 0 && sold30 > 0
      const atOrUnderLow = low !== undefined && level <= low
      const fastAndLow = sold30 > 0 && level <= 3
      if (!outWithSales && !atOrUnderLow && !fastAndLow) continue
      const tier = outWithSales ? 0 : atOrUnderLow ? 1 : 2
      picks.push({ tier, ref: `row/${row.id}`, code: (thing.code || row.id).slice(0, 40), name: thing.name.slice(0, 60), stock: level, ...(low !== undefined ? { low } : {}), sold30 })
    }
    picks.sort((a, z) => a.tier - z.tier || z.sold30 - a.sold30 || a.stock - z.stock)
    if (picks.length) hasRefs = true
    out.reorder = picks.slice(0, most).map(({ tier: _t, ...rest }) => rest)
  }

  // Asked for by name only: working out who sells the same thing is the heavy part, and `all` is asked for money.
  // No key here says `price`: the masks take a figure under such a word for an amount and hide it from whoever sees no cost, and these are counts.
  if (about === 'competitors' && !seesRivals(box)) out.competitors = { closed: 'Whoever asks does not see what other shops ask. Say so and give no count.' }
  else if (about === 'competitors') {
    const groups = rivalGroups(box, thingsOf(box, today, { now }), now), all = countGroups(groups.values())
    const best = countGroups(bestSellers(box, BEST_DAILY, now).flatMap((id) => groups.get(id) ?? []))
    out.competitors = {
      products: all.total,
      competitorFound: all.priced,
      competitorNotFoundYet: all.missing,
      whyWithout: { shopFoundButNotUsableYet: all.waiting, searchedNothingFound: all.nothing, notSearchedYet: all.unasked, noCodeToSearchFor: all.nocode },
      bestSellers: { products: best.total, competitorFound: best.priced, competitorNotFoundYet: best.missing },
    }
  }

  if (hasRefs) out.note = 'Keep person/row/bill/order refs exact so the screen shows names.'
  return JSON.stringify(out)
}
