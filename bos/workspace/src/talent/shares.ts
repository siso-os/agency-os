// origin: siso build. The money of a booking and of a month: what came in, what it cost, whose part is whose. Whole cents from end to end: the two parts
// always make the whole again. What was sent stands; what changed since is a line of the next month.
import type { Bill, Booking, Lang, Talent, TalentSplit, TStatement, TStatementLine, TStatementStep } from '../base/model.ts'
import { dayAfter } from '../base/clock.ts'

export const WHOLE = 10_000
/** The split that held on that day. Before the first there is none. */
export const splitOn = (splits: readonly TalentSplit[] | undefined, day: string): TalentSplit | undefined => (splits ?? []).filter((one) => one.from <= day).sort((a, z) => (a.from === z.from ? a.at - z.at : a.from < z.from ? -1 : 1)).at(-1)
export const bpsOf = (one: Booking, talent: Pick<Talent, 'splits'> | undefined): number | undefined => one.bps ?? splitOn(talent?.splits, one.from)?.bps
export interface Parts { /** What the client pays. */ client: number; fee: number; costs: number; /** What is left to split. */ left: number; theirs: number; ours: number; extra: number }
/** Costs come off first. Costs over the fee are the house's own; the talent never pays to work. */
export function partsOf(one: Pick<Booking, 'fee' | 'costs' | 'extra'>, bps: number): Parts {
  const left = Math.max(0, one.fee - one.costs), theirs = Math.floor((left * bps + WHOLE / 2) / WHOLE), extra = one.extra ?? 0
  return { client: one.fee + extra, fee: one.fee, costs: one.costs, left, theirs, ours: one.fee - one.costs - theirs, extra }
}
/** To the talent; below nought when the client paid them, and they owe the house its part and what it laid out. */
export const owedOf = (one: Booking, bps: number): number => { const { theirs, fee } = partsOf(one, bps); return one.pays === 'talent' ? theirs - fee : theirs }
export const isMoney = (cents: unknown): cents is number => Number.isSafeInteger(cents) && (cents as number) >= 0
export const isBps = (bps: unknown): bps is number => Number.isInteger(bps) && (bps as number) >= 0 && (bps as number) <= WHOLE
export const goodMoney = (one: Pick<Booking, 'fee' | 'costs' | 'extra' | 'bps' | 'currency'>) => isMoney(one.fee) && isMoney(one.costs) && (one.extra === undefined || isMoney(one.extra)) && (one.bps === undefined || isBps(one.bps)) && /^[A-Z]{3}$/.test(one.currency) && one.fee <= 1e11

type Bills = (id: string | undefined) => Pick<Bill, 'state'> | undefined
/** Both sides are written down and neither was taken back: the money of it is fixed. */
export const isMade = (one: Booking, bill: Bills) => !!one.toTalent && bill(one.toTalent)?.state !== 'void'
/** 70 from "70", "70%", "72,5". */
export const readBps = (typed: string): number | undefined => { const said = typed.replace('%', '').replace(',', '.').trim(); return /^\d{1,3}(\.\d{1,2})?$/.test(said) && Number(said) <= 100 ? Math.round(Number(said) * 100) : undefined }
export const sayBps = (bps: number, lang: Lang = 'en') => { const said = String(bps / 100); return `${lang === 'vi' ? said.replace('.', ',') : said}%` }

export const monthOf = (day: string) => day.slice(0, 7)
export const monthEnd = (month: string) => { const [year, at] = month.split('-').map(Number) as [number, number]; return dayAfter(`${at === 12 ? year + 1 : year}-${String(at === 12 ? 1 : at + 1).padStart(2, '0')}-01`, -1) }
export const statementId = (talent: string, month: string, currency: string) => `${talent}.${month}.${currency}`
export const isSent = (one: Pick<TStatement, 'steps'>) => one.steps.some((step) => step.to === 'sent')
/** The day a new split may hold from at the earliest: after every month that was sent. */
export const splitFrom = (talent: string, all: TStatement[]): string | undefined => { const last = all.filter((one) => one.talent === talent && isSent(one)).map((one) => one.month).sort().at(-1); return last && dayAfter(monthEnd(last)) }

export interface Sums { fee: number; costs: number; theirs: number; ours: number; owed: number; paid: number; /** Below nought: the talent pays the house. */ net: number }
export function sumsOf(lines: readonly TStatementLine[]): Sums {
  const out = { fee: 0, costs: 0, theirs: 0, ours: 0, owed: 0, paid: 0, net: 0 }
  for (const one of lines) { const { theirs, ours } = lineParts(one); out.fee += one.fee; out.costs += one.costs; out.theirs += theirs; out.ours += ours; out.owed += one.owed; out.paid += one.paid }
  return { ...out, net: out.owed - out.paid }
}
/** What is still open to settle on a statement right now: bookings whose talent bill is already paid count as zero. */
export function openNetOf(
  here: { one(of: 'booking', id: string | undefined): Booking | undefined; one(of: 'bill', id: string | undefined): Bill | undefined },
  statement: Pick<TStatement, 'lines'>,
): number {
  let net = 0
  for (const line of statement.lines) {
    const bill = here.one('bill', here.one('booking', line.booking)?.toTalent)
    if (bill?.state === 'paid') continue
    net += line.owed - line.paid
  }
  return net
}
/** A line that mends says only by how much an earlier one was wrong; it has no fee of its own. */
export const lineParts = (one: TStatementLine) => (one.mends ? { theirs: 0, ours: 0 } : (({ theirs, ours }) => ({ theirs, ours }))(partsOf(one, one.bps)))
/** What a month of a talent says, from the bookings that are over and written down on both sides. A booking an earlier statement spoke of stands again only
 *  with what is different now. */
export function linesFor(talent: Talent, month: string, currency: string, bookings: Booking[], sent: TStatement[], bill: Bills, today: string): TStatementLine[] {
  const end = monthEnd(month), earlier = sent.filter((one) => one.talent === talent.id && one.currency === currency && one.month < month && isSent(one)), later = new Set(sent.filter((one) => one.talent === talent.id && one.currency === currency && one.month > month && isSent(one)).flatMap((one) => one.lines.map((line) => line.booking))), out: TStatementLine[] = []
  for (const one of bookings.filter((each) => each.talent === talent.id && each.currency === currency && each.until <= end && each.until < today).sort((a, z) => (a.from === z.from ? (a.id < z.id ? -1 : 1) : a.from < z.from ? -1 : 1))) {
    if (later.has(one.id)) continue
    const said = earlier.flatMap((each) => each.lines.filter((line) => line.booking === one.id)), stands = one.state === 'sure' && isMade(one, bill), bps = bpsOf(one, talent) ?? 0, owed = stands ? owedOf(one, bps) : 0, words = one.title || one.client
    if (said.length) { const off = owed - said.reduce((n, line) => n + line.owed, 0); if (off) out.push({ id: one.id, booking: one.id, day: one.from, words, fee: 0, costs: 0, bps, owed: off, paid: 0, mends: true }) }
    else if (stands) out.push({ id: one.id, booking: one.id, day: one.from, words, fee: one.fee, costs: one.costs, bps, owed, paid: bill(one.toTalent)?.state === 'paid' ? owed : 0 })
  }
  return out
}

export type StatementIs = 'draft' | TStatementStep['to']
/** Where it stands. Having seen it again after a question or an answer changes nothing. */
export const isOf = (one: Pick<TStatement, 'steps'>): StatementIs => { let at: StatementIs = 'draft'; for (const { to } of one.steps) if (at !== 'settled' && !(to === 'seen' && at !== 'sent')) at = to; return at }
const NEXT: Record<StatementIs, { house: TStatementStep['to'][]; them: TStatementStep['to'][] }> = {
  draft: { house: ['sent'], them: [] }, sent: { house: ['settled'], them: ['seen', 'asked', 'claimed'] }, seen: { house: ['settled'], them: ['asked', 'claimed'] },
  asked: { house: ['answered', 'settled'], them: ['asked', 'claimed'] }, answered: { house: ['settled'], them: ['asked', 'claimed'] }, claimed: { house: ['settled', 'answered'], them: ['asked'] }, settled: { house: [], them: [] },
}
/** May this side say that now? "I paid" is only for whoever owes, and never settles it: the house looks at the bank first. */
export const mayStep = (one: Pick<TStatement, 'steps' | 'lines'>, to: TStatementStep['to'], who: 'house' | 'them') => NEXT[isOf(one)][who].includes(to) && (to !== 'claimed' || sumsOf(one.lines).net < 0)
/** Every talent and currency that has something for that month and no statement that was sent. */
export function dueFor(month: string, talents: Talent[], bookings: Booking[], sent: TStatement[], bill: Bills, today: string): { talent: Talent; currency: string; lines: TStatementLine[] }[] {
  if (monthEnd(month) >= today) return []
  return talents.flatMap((talent) => [...new Set(bookings.filter((one) => one.talent === talent.id).map((one) => one.currency))].sort().flatMap((currency) => {
    if (sent.some((one) => one.id === statementId(talent.id, month, currency) && isSent(one))) return []
    const lines = linesFor(talent, month, currency, bookings, sent, bill, today)
    return lines.length ? [{ talent, currency, lines }] : []
  }))
}
export interface Earned { currency: string; fee: number; costs: number; theirs: number; ours: number; many: number }
/** What the days in between brought, one sum for each currency: they are never put together. */
export function earnedIn(talent: Talent, bookings: Booking[], from: string, until: string): Earned[] {
  const out = new Map<string, Earned>()
  for (const one of bookings) {
    if (one.talent !== talent.id || one.state !== 'sure' || one.until < from || one.until > until) continue
    const parts = partsOf(one, bpsOf(one, talent) ?? 0), had = out.get(one.currency) ?? { currency: one.currency, fee: 0, costs: 0, theirs: 0, ours: 0, many: 0 }
    out.set(one.currency, { ...had, fee: had.fee + parts.fee, costs: had.costs + parts.costs, theirs: had.theirs + parts.theirs, ours: had.ours + parts.ours, many: had.many + 1 })
  }
  return [...out.values()]
}
