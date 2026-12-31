// origin: siso build. Money owed is conserved: what is still open on a paper is what it comes to, less everything entered against it. The pages take that from
// the paper as it stands; here it is counted once more from the entries themselves, and the debt rule (`shop-rules/debt.ts`) puts the two side by side, each
// currency by itself. One unit apart, and the paper is named: no page calls its balance right, and nothing more is written on it. Pure.
import type { Bill, Buy } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { billSum } from '../base/bill-sum.ts'
import { DebtDriftError, verifyDebtConservation, type CachedDebt, type DebtEvent } from '../shop-rules/index.ts'
import { backsBy, type Back } from './back.ts'
import { asksBy, owedOn, type Ask, type Owed } from './owed.ts'
import { sumOf } from './sums.ts'

/** One entry against a paper, in whole cents. `turns`: it takes back so much of that other one. */
export interface Entry { id: string; kind: 'invoice' | 'payment' | 'credit' | 'reversal'; cents: number; currency: string; turns?: string }
/** `shown`: what the pages say is open on it, less than nothing where too much was paid. */
export interface Paper { id: string; currency: string; shown: number; entries: readonly Entry[] }
/** `counted`: what the entries come to. Left out where they cannot be counted at all: one takes back more than there was, or is no whole number. */
export interface Uneven { id: string; currency: string; shown: number; counted?: number }

// Which day an entry is from says nothing about whether they add up, and dates brought over from an old book are often wrong.
const DAY = '2000-01-01', MANY = 200
function put(side: 'AR' | 'AP', papers: readonly Paper[], from: number): { events: DebtEvent[]; cached: CachedDebt[] } {
  const events: DebtEvent[] = [], cached: CachedDebt[] = []
  papers.forEach((paper, k) => {
    const party = 'p' + (from + k), names = new Map(paper.entries.map((one, n) => [one.id, `${party}.${n}`]))
    cached.push({ side, party, currency: paper.currency, balanceMinor: BigInt(paper.shown) })
    paper.entries.forEach((one, n) => {
      if (!one.cents) return
      const base = { side, party, currency: one.currency, id: `${party}.${n}`, day: DAY, amountMinor: BigInt(one.cents) }
      events.push(one.kind === 'reversal' ? { ...base, kind: 'reversal', target: names.get(one.turns ?? '') ?? 'none' } : { ...base, kind: one.kind })
    })
  })
  return { events, cached }
}
/** Those that do not add up, by paper. Counted in heaps, so a long book costs one walk; a heap with an entry the rule cannot read is gone through one by one. */
export function unevenOf(side: 'AR' | 'AP', papers: readonly Paper[]): Map<string, Uneven> {
  const out = new Map<string, Uneven>()
  const look = (some: readonly Paper[], from: number) => {
    try { const { events, cached } = put(side, some, from); verifyDebtConservation(events, cached) } catch (error) {
      if (error instanceof DebtDriftError) {
        for (const one of error.drift) { const paper = papers[Number(one.party.slice(1))]!; if (!out.has(paper.id)) out.set(paper.id, { id: paper.id, currency: one.currency, shown: Number(one.cachedMinor ?? 0n), counted: Number(one.recomputedMinor) }) }
      } else if (some.length > 1) some.forEach((one, k) => look([one], from + k))
      else out.set(some[0]!.id, { id: some[0]!.id, currency: some[0]!.currency, shown: some[0]!.shown })
    }
  }
  for (let at = 0; at < papers.length; at += MANY) look(papers.slice(at, at + MANY), at)
  return out
}

type Here = Pick<World, 'all' | 'one'>
/** What a paid request really came to against each purchase on it: line by line, and what the whole of it was more or less than its lines on the last one. */
function sentFor(bills: readonly Bill[], wanted: ReadonlySet<string>): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>()
  for (const bill of bills) {
    if (bill.way !== 'out' || bill.state !== 'paid' || bill.amountHidden) continue
    const last = bill.lines.findLast((line) => line.buy); if (!last || !bill.lines.some((line) => line.buy && wanted.has(line.buy))) continue
    let left = billSum(bill).all
    const part = bill.lines.map((line) => { const cents = Math.round(line.price * line.count); left -= cents; return cents })
    bill.lines.forEach((line, n) => { if (!line.buy) return; const cents = part[n]! + (line === last ? left : 0), all = out.get(line.buy) ?? []; all.push(cents < 0 ? { id: `${bill.id}.${n}`, kind: 'invoice', cents: -cents, currency: bill.currency } : { id: `${bill.id}.${n}`, kind: 'payment', cents, currency: bill.currency }); out.set(line.buy, all) })
  }
  return out
}
/** What was set against each purchase, from the supplier's own credit notes: the purchase only keeps a copy. */
function creditsFor(world: Here): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>()
  for (const credit of world.all('supplierCredit')) for (const one of credit.settlements) {
    const all = out.get(one.buy) ?? []; all.push({ id: one.id, kind: one.reverses ? 'reversal' : 'credit', cents: Math.abs(one.cents), currency: credit.currency, ...(one.reverses ? { turns: one.reverses } : {}) }); out.set(one.buy, all)
  }
  return out
}
/** What still has to be paid on a purchase, as the pages say it: `owes`, or what was paid too much. */
export const shownOn = (owed: Pick<Owed, 'owes' | 'spare'>): number => owed.owes - owed.spare
/** Purchases whose balance is not what their entries come to. Give what is worked out already, so that nothing is worked out twice. */
export function unevenBuys(world: Here, buys: readonly Buy[] = world.all('buy'), known: { asks?: ReadonlyMap<string, readonly Ask[]>; backs?: ReadonlyMap<string, readonly Back[]>; owed?: ReadonlyMap<string, Owed> } = {}): Map<string, Uneven> {
  const some = buys.filter((buy) => buy.state === 'in'); if (!some.length) return new Map()
  const bills = world.all('bill'), asks = known.asks ?? asksBy(bills), backs = known.backs ?? backsBy(world), sent = sentFor(bills, new Set(some.map((buy) => buy.id))), credits = creditsFor(world)
  return unevenOf('AP', some.map((buy): Paper => {
    const { currency } = buy, back = backs.get(buy.id) ?? [], owed = known.owed?.get(buy.id) ?? owedOn(buy, asks.get(buy.id), '', back), noted = credits.get(buy.id) ?? []
    // Whoever may not see the credit notes sees the copy on the purchase, and there is nothing to hold it against.
    const blind = (buy.credits ?? []).filter((one) => !world.one('supplierCredit', one.credit)).map((one): Entry => ({ id: one.id, kind: one.reverses ? 'reversal' : 'credit', cents: Math.abs(one.cents), currency, ...(one.reverses ? { turns: one.reverses } : {}) }))
    return { id: buy.id, currency, shown: shownOn(owed), entries: [
      { id: 'buy', kind: 'invoice', cents: sumOf(buy).all, currency }, ...(buy.paid ? [{ id: 'paid', kind: 'payment' as const, cents: buy.paid.cents, currency }] : []),
      ...back.map((one, n): Entry => ({ id: `back.${n}`, kind: 'credit', cents: one.cents, currency })), ...(sent.get(buy.id) ?? []), ...noted, ...blind] }
  }))
}
