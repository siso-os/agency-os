// origin: siso build. Pure engine for partners desk, levels (any 2 of 4), payout runs, monthly statements, leaderboard, odd patterns, and calculator.
// Reads `trade/sent.ts` — never keeps a second share engine or stored sum.
import { rowName } from '../base/links.ts'
import type { Box } from '../base/box.ts'
import type { Buyer, Known, Partner, PartnerLevel, Route, ShareQuery } from '../base/model.ts'
import { billSum } from '../money/sums.ts'
import { dayKey } from '../fields/values.ts'
import { ledgerOf, nextLevelDelta, nextPayDayFor, nowOf, stateAt, termsAt, type Ledger, type ShareLine } from '../trade/sent.ts'
import type { Here } from '../trade/terms.ts'

const DAY_MS = 86_400_000

export interface OddPattern { kind: 'returns' | 'address' | 'taps'; count: number; detail?: string }

export interface LevelProgress {
  current?: PartnerLevel
  next?: PartnerLevel
  customers: number
  sold: number
  months: number
  coursePassed: boolean
  met: { customers: boolean; sold: boolean; months: boolean; course: boolean }
  metCount: number
  /** Ready to move up: at least 2 of 4 thresholds met. */
  reached: boolean
  /** One sentence describing what is still missing for the next level. */
  missingKey: 'customers' | 'sold' | 'months' | 'course' | 'ready' | 'top'
  missingNeed?: number
  /** Pending drop with 30-day notice. */
  drop?: { to: string; after: number }
}

export interface PartnerRow {
  id: string
  name: string
  buyer: Buyer
  partner: Partner
  state: NonNullable<Partner['state']>
  ledger: Ledger
  level?: PartnerLevel
  progress: LevelProgress
  sold: number
  brought: number
  lastAt?: number
  /** Days since last customer (for quiet 60-day check). */
  quietDays?: number
  /** Days since they became active (for new partners without a first customer). */
  daysToFirst?: number
  routes: Route[]
  taps: number
  known: Known[]
  openQueries: ShareQuery[]
  odds: OddPattern[]
  unreadable?: boolean
}

export interface DeskSummary {
  rows: PartnerRow[]
  totalDue: number
  totalHolding: number
  totalOwed: number
  payDay?: number
  nextPayDay?: string
  daysToPayDay?: number
  waiting: {
    applied: number
    registered: number
    questioned: number
    levelReached: number
  }
}

export function levelsOf(here: Here, now = Date.now()): PartnerLevel[] {
  return [...(termsAt(here, now)?.levels ?? [])].sort((a, z) => a.bps - z.bps || (a.fixed ?? 0) - (z.fixed ?? 0))
}

export function levelOf(here: Here, partner: Partner | undefined, now = Date.now()): PartnerLevel | undefined {
  if (!partner) return
  const levels = levelsOf(here, now)
  if (partner.level) return levels.find((l) => l.id === partner.level)
  return levels.find((l) => l.bps === partner.bps) ?? levels[0]
}

export function levelProgressOf(here: Here, row: string, now = Date.now(), ledger?: Ledger): LevelProgress {
  const buyer = here.one('buyer', row)
  const partner = buyer?.partner
  const levels = levelsOf(here, now)
  const current = levelOf(here, partner, now)
  const curIdx = current ? levels.findIndex((l) => l.id === current.id) : -1
  const next = curIdx >= 0 && curIdx < levels.length - 1 ? levels[curIdx + 1] : undefined
  const leg = ledger ?? ledgerOf(here, row, now)
  const paidLines = leg.lines.filter((l) => l.status !== 'waiting_payment' && l.status !== 'blind' && l.status !== 'taken_back')
  const customers = new Set(paidLines.map((l) => nowOf(here, l.order.row) ?? l.order.placed?.thread ?? l.order.id)).size
  const sold = paidLines.reduce((n, l) => n + Math.max(0, l.net), 0)
  const started = partner?.firstAt ?? buyer?.at ?? now
  const months = Math.max(0, Math.floor((now - started) / (30 * DAY_MS)))
  const coursePassed = !!partner?.course?.done
  const need = next?.need
  const met = {
    customers: need?.customers !== undefined && customers >= need.customers,
    sold: need?.sold !== undefined && sold >= need.sold,
    months: need?.months !== undefined && months >= need.months,
    course: !!need?.course && coursePassed,
  }
  const metCount = Object.values(met).filter(Boolean).length
  const reached = !!next && metCount >= 2
  const drop = partner?.levelDrop ? { to: partner.levelDrop.to, after: partner.levelDrop.after } : undefined
  if (!next) return { ...(current ? { current } : {}), customers, sold, months, coursePassed, met, metCount, reached: false, missingKey: 'top', ...(drop ? { drop } : {}) }
  if (reached) return { ...(current ? { current } : {}), next, customers, sold, months, coursePassed, met, metCount, reached: true, missingKey: 'ready', ...(drop ? { drop } : {}) }
  const gaps: { key: 'customers' | 'sold' | 'months' | 'course'; need?: number }[] = []
  if (need?.customers !== undefined && !met.customers) gaps.push({ key: 'customers', need: need.customers - customers })
  if (need?.sold !== undefined && !met.sold) gaps.push({ key: 'sold', need: need.sold - sold })
  if (need?.months !== undefined && !met.months) gaps.push({ key: 'months', need: need.months - months })
  if (need?.course && !met.course) gaps.push({ key: 'course' })
  const firstGap = gaps[0]
  return {
    ...(current ? { current } : {}), next, customers, sold, months, coursePassed, met, metCount, reached: false,
    missingKey: firstGap?.key ?? 'customers',
    ...(firstGap?.need !== undefined ? { missingNeed: firstGap.need } : {}),
    ...(drop ? { drop } : {}),
  }
}

/** How near the next level is, from 0 to 1: two of its marks are enough, so the two that are furthest count. */
export function nearOf(progress: LevelProgress): number {
  if (!progress.next) return 1
  const need = progress.next.need, part = (has: number, of: number | undefined) => (of === undefined ? 0 : of <= 0 ? 1 : Math.min(1, has / of))
  const [a = 0, b = 0] = [part(progress.customers, need?.customers), part(progress.sold, need?.sold), part(progress.months, need?.months), need?.course && progress.coursePassed ? 1 : 0].sort((x, z) => z - x)
  return (a + b) / 2
}
/** What came over them in one month: new sales, who bought, and for how much. What is not paid yet is counted, what came back is not. */
export function broughtIn(row: Pick<PartnerRow, 'ledger'>, month: string): { sales: number; customers: number; sold: number } {
  const some = row.ledger.lines.filter((one) => one.status !== 'taken_back' && dayKey(one.order.at).startsWith(month))
  return { sales: some.length, customers: new Set(some.map((one) => one.order.row ?? one.order.placed?.thread ?? one.order.id)).size, sold: some.reduce((n, one) => n + Math.max(0, one.net), 0) }
}

/** What one level up would have paid on a specific order line. */
export function upgradePreviewFor(here: Here, row: string, line: ShareLine, now = Date.now()): number {
  const progress = levelProgressOf(here, row, now)
  if (!progress.next) return 0
  const curBps = here.one('buyer', row)?.partner?.bps ?? 0
  return nextLevelDelta(line.net, line.earned, curBps, progress.next)
}

/** Odd patterns are shown to a person and never punished automatically. */
export function oddPatternsOf(lines: ShareLine[], taps: number): OddPattern[] {
  const out: OddPattern[] = []
  const returns = lines.filter((l) => l.returned || l.status === 'taken_back').length
  if (returns >= 2 || (lines.length >= 3 && returns / lines.length >= 0.4)) out.push({ kind: 'returns', count: returns })
  const byPlace = new Map<string, number>()
  for (const l of lines) {
    const place = l.order.place?.trim().toLowerCase()
    if (!place) continue
    byPlace.set(place, (byPlace.get(place) ?? 0) + 1)
  }
  const topPlace = [...byPlace.entries()].sort((a, z) => z[1] - a[1])[0]
  if (topPlace && topPlace[1] >= 3) out.push({ kind: 'address', count: topPlace[1], detail: topPlace[0] })
  if (taps >= 25 && lines.length === 0) out.push({ kind: 'taps', count: taps })
  return out
}

export function partnersOf(here: Here, now = Date.now()): PartnerRow[] {
  const allRoutes = here.all('route')
  const allKnown = here.all('known')
  const allQueries = here.all('query')
  return here.all('buyer')
    .filter((b): b is Buyer & { partner: Partner } => !!b.partner)
    .map((buyer): PartnerRow => {
      const id = buyer.id, partner = buyer.partner
      const state = stateAt(partner, now) ?? 'active'
      const ledger = ledgerOf(here, id, now)
      const progress = levelProgressOf(here, id, now, ledger)
      const routes = allRoutes.filter((r) => r.partner === id || r.id === partner.route)
      const taps = routes.reduce((n, r) => n + Object.values(r.taps ?? {}).reduce((a, b) => a + b, 0), 0)
      const known = allKnown.filter((k) => nowOf(here, k.partner) === id).sort((a, z) => z.at - a.at)
      const openQueries = allQueries.filter((q) => nowOf(here, q.partner) === id && q.state === 'open')
      const sold = ledger.lines.reduce((n, l) => n + (l.status === 'waiting_payment' ? 0 : Math.max(0, l.net)), 0)
      const lastAt = ledger.lines.map((l) => l.order.at).sort((a, z) => z - a)[0]
      const quietDays = lastAt !== undefined && state === 'active' ? Math.max(0, Math.floor((now - lastAt) / DAY_MS)) : undefined
      const started = partner.firstAt ?? buyer.at
      const daysToFirst = lastAt === undefined && state === 'active' ? Math.max(0, Math.floor((now - started) / DAY_MS)) : undefined
      const name = rowName(here as unknown as Box, id) || id
      const unreadable = Number.isNaN(ledger.due) || Number.isNaN(ledger.earned)
      return {
        id, name, buyer, partner, state, ledger, ...(progress.current ? { level: progress.current } : {}),
        progress, sold, brought: ledger.came, ...(lastAt !== undefined ? { lastAt } : {}),
        ...(quietDays !== undefined ? { quietDays } : {}), ...(daysToFirst !== undefined ? { daysToFirst } : {}),
        routes, taps, known, openQueries, odds: oddPatternsOf(ledger.lines, taps),
        ...(unreadable ? { unreadable } : {}),
      }
    })
    .sort((a, z) => {
      const rank = (s: NonNullable<Partner['state']>) => (s === 'asked' ? 0 : s === 'active' ? 1 : s === 'paused' ? 2 : 3)
      return rank(a.state) - rank(z.state) || z.ledger.due - a.ledger.due || a.name.localeCompare(z.name)
    })
}

export function deskSummary(here: Here, now = Date.now()): DeskSummary {
  const rows = partnersOf(here, now)
  const terms = termsAt(here, now)
  const nextPayDay = nextPayDayFor(terms?.payDay, now)
  const daysToPayDay = nextPayDay ? Math.max(0, Math.ceil((Date.parse(`${nextPayDay}T12:00:00Z`) - now) / DAY_MS)) : undefined
  return {
    rows,
    totalDue: rows.reduce((n, r) => n + Math.max(0, r.ledger.due), 0),
    totalHolding: rows.reduce((n, r) => n + r.ledger.holding, 0),
    totalOwed: rows.reduce((n, r) => n + Math.max(0, r.ledger.owes), 0),
    ...(terms?.payDay ? { payDay: terms.payDay } : {}),
    ...(nextPayDay ? { nextPayDay } : {}),
    ...(daysToPayDay !== undefined ? { daysToPayDay } : {}),
    waiting: {
      applied: rows.filter((r) => r.state === 'asked').length,
      registered: here.all('known').filter((k) => k.step === 'received').length,
      questioned: here.all('query').filter((q) => q.state === 'open').length,
      levelReached: rows.filter((r) => r.state === 'active' && r.progress.reached).length,
    },
  }
}

export interface PayRunLine { partner: string; name: string; due: number; minPay: number; eligible: boolean; carryOver: number; taxBlocked: boolean; disputed: number; holding: number }
export interface PayRunPlan { month: string; lines: PayRunLine[]; total: number; eligibleCount: number }

export function planPayRun(here: Here, month: string, now = Date.now()): PayRunPlan {
  const rows = partnersOf(here, now)
  const lines: PayRunLine[] = rows.filter((r) => r.state !== 'asked').map((r) => {
    const taxBlocked = r.ledger.needTax && !r.ledger.hasTax
    const eligible = r.ledger.due > 0 && r.ledger.due >= r.ledger.minPay && !taxBlocked
    return {
      partner: r.id, name: r.name, due: r.ledger.due, minPay: r.ledger.minPay,
      eligible, carryOver: eligible ? 0 : r.ledger.due, taxBlocked,
      disputed: r.ledger.disputed, holding: r.ledger.holding,
    }
  })
  const eligible = lines.filter((l) => l.eligible)
  return { month, lines, total: eligible.reduce((n, l) => n + l.due, 0), eligibleCount: eligible.length }
}

export interface PartnerStatement {
  partner: string
  name: string
  month: string
  currency: string
  lines: ShareLine[]
  earned: number
  holding: number
  disputed: number
  asked: number
  paid: number
  due: number
  carryOver: number
  bills: { id: string; number: string; day: string; cents: number; paid: boolean }[]
}

/** Monthly statement that adds up to the exact cent: due = earned - holding - disputed - asked - paid. */
export function statementFor(here: Here, row: string, month: string, now = Date.now()): PartnerStatement {
  const currency = here.one('house', 'house')!.currency
  const ledger = ledgerOf(here, row, now)
  const lines = ledger.lines.filter((l) => dayKey(l.order.at).startsWith(month) || (l.paidOn?.startsWith(month) ?? false) || (l.availableOn?.startsWith(month) ?? false))
  const bills = here.all('bill')
    .filter((b) => b.shares && b.way === 'out' && nowOf(here, b.row) === row && (b.state === 'sent' || b.state === 'paid'))
    .map((b) => ({ id: b.id, number: b.number, day: b.paid ?? b.sent, cents: billSum(b).all, paid: b.state === 'paid' }))
    .filter((b) => b.day.startsWith(month))
  const monthEarned = lines.reduce((n, l) => n + l.cents, 0)
  const monthHolding = lines.filter((l) => l.status === 'holding').reduce((n, l) => n + l.cents, 0)
  const monthDisputed = lines.filter((l) => l.status === 'disputed').reduce((n, l) => n + l.cents, 0)
  const monthPaid = bills.filter((b) => b.paid).reduce((n, b) => n + b.cents, 0)
  const monthAsked = bills.filter((b) => !b.paid).reduce((n, b) => n + b.cents, 0)
  const due = monthEarned - monthHolding - monthDisputed - monthAsked - monthPaid
  const carryOver = due < 0 || (due > 0 && due < ledger.minPay) ? due : 0
  return {
    partner: row, name: rowName(here as unknown as Box, row) || row, month, currency, lines,
    earned: monthEarned, holding: monthHolding, disputed: monthDisputed, asked: monthAsked, paid: monthPaid, due, carryOver, bills,
  }
}

export interface BoardEntry { partner: string; label: string; customers: number; place: number }
/** Leaderboard: customers brought this month, never money; opt-in only; ties share a place; nobody with 0 appears. */
export function boardOf(here: Here, month: string, now = Date.now()): { on: boolean; entries: BoardEntry[] } {
  const terms = termsAt(here, now)
  if (!terms?.board) return { on: false, entries: [] }
  const rows = partnersOf(here, now).filter((r) => r.partner.board?.on && r.state === 'active')
  const scored = rows.map((r) => {
    const customers = new Set(
      r.ledger.lines
        .filter((l) => l.status !== 'waiting_payment' && l.status !== 'taken_back' && dayKey(l.order.at).startsWith(month))
        .map((l) => nowOf(here, l.order.row) ?? l.order.placed?.thread ?? l.order.id),
    ).size
    const first = r.name.trim().split(/\s+/)[0] ?? r.name
    const label = r.partner.board?.alias?.trim() || first
    return { partner: r.id, label, customers }
  }).filter((e) => e.customers > 0).sort((a, z) => z.customers - a.customers || a.label.localeCompare(z.label))
  let place = 0, prev = -1
  const entries = scored.map((e, i) => {
    if (e.customers !== prev) { place = i + 1; prev = e.customers }
    return { ...e, place }
  })
  return { on: true, entries }
}

/** Example calculator on the apply page (whole cents, BigInt math). */
export function exampleEarnings(customersPerMonth: number, avgOrderCents: number, bps: number, fixed?: number): number {
  const c = Math.max(0, Math.round(customersPerMonth))
  const o = Math.max(0, Math.round(avgOrderCents))
  if (fixed && fixed > 0 && !bps) return c * fixed
  return Number((BigInt(c) * BigInt(o) * BigInt(Math.max(0, bps))) / 10_000n)
}
