// origin: siso build. Selling-platform statement reconciliation against our own counted events. Unknown line kinds stay visible
// as 'other' (never folded into primary sales); non-primary actions stay in labelled totals; daily diffs wait behind timezone
// verification; and any discrepancy or incomplete provider credit holds the bill until a named person releases it. Pure.

import { cellsOf, splitOf } from './csv.ts'
import { figure, pointOf } from './figures.ts'

/** Four coarse buckets plus fee, kept distinct from primary sales. */
export type StatementAction = 'primary' | 'private' | 'refund' | 'fee' | 'other'
export const STATEMENT_ACTIONS: readonly StatementAction[] = ['primary', 'private', 'refund', 'fee', 'other']

/** Finer classification before folding into a bucket. Unrecognised labels always land in 'other'. */
export type StatementKind = 'sale' | 'tip' | 'private' | 'group' | 'ticket' | 'subscription' | 'media' | 'refund' | 'fee' | 'other'
export const ACTION_OF_KIND: Readonly<Record<StatementKind, StatementAction>> = {
  sale: 'primary',
  tip: 'primary',
  private: 'private',
  group: 'private',
  ticket: 'other',
  subscription: 'other',
  media: 'other',
  refund: 'refund',
  fee: 'fee',
  other: 'other',
}

const FROM_ON = /(?:^|\s)(?:from|with|by)\s/i
const KIND_RULES: readonly (readonly [RegExp, StatementKind])[] = [
  [/charge\s?-?backs?|refund|reversal|reversed|dispute/i, 'refund'],
  [/\bfees?\b|\bcommission\b|\bwithholding\b/i, 'fee'],
  [/\b(?:sent|given|paid)\s+to\b/i, 'other'],
  [/\btips?\b/i, 'tip'],
  [/\bsales?\b|\bpurchase\b|\border\b/i, 'sale'],
  [/\btickets?\b|\bticketed\b/i, 'ticket'],
  [/\b(?:subscription|membership|club)\b/i, 'subscription'],
  [/\bgroup\b/i, 'group'],
  [/\b(?:private|exclusive|session)\b/i, 'private'],
  [/\b(?:media|photos?|videos?|album|content|download)\b/i, 'media'],
]

/** Classify a platform statement line label. Only words before "from/with/by" are inspected so buyer text cannot spoof a kind. */
export function kindOfLine(label: string, units = 0): StatementKind {
  const head = label.split(FROM_ON, 1)[0] ?? ''
  const kind = KIND_RULES.find(([re]) => re.test(head))?.[1] ?? 'other'
  return units < 0 && kind !== 'other' && kind !== 'fee' ? 'refund' : kind
}

/** One parsed row from a selling platform statement (units as integer hundredths or whole numbers, cents optional). */
export interface PlatformLine {
  day: string
  label: string
  kind: StatementKind
  action: StatementAction
  /** Integer units in hundredths (e.g. 125 = 1.25) or whole units when caller chooses scale 1. */
  units: number
  cents: number | null
}

/** One day's aggregated totals for one coarse action, keeping finer kind breakdown visible. */
export interface StatementDay {
  day: string
  action: StatementAction
  units: number
  cents: number | null
  kinds: Partial<Record<StatementKind, number>>
}

export interface ParsedStatement {
  ok: true
  days: StatementDay[]
  unknownLabels: string[]
  skipped: number
}
export interface ParseRefusal {
  ok: false
  why: 'empty' | 'no-date-column' | 'no-amount-column' | 'no-rows'
}

const DATE_HEAD = /date|^day$|period/i
const UNIT_HEAD = /units?|tokens?|qty|count|quantity/i
const CENTS_HEAD = /usd|\$|eur|amount|earning|payout|total|net/i
const KIND_HEAD = /type|kind|description|label|action|memo|event/i
const ISO_DAY = /^\d{4}-\d{2}-\d{2}/

/** Parse raw CSV text using bank/csv.ts (handles UTF-8 BOM, sep=, quotes, semicolons/tabs/pipes/commas, and both decimal marks). */
export function parsePlatformCsv(text: string): ParsedStatement | ParseRefusal {
  const clean = text.replace(/^\uFEFF/, '')
  const sepMatch = /^sep=(.)\r?\n/i.exec(clean)
  const body = sepMatch ? clean.slice(sepMatch[0].length) : clean
  if (!body.trim()) return { ok: false, why: 'empty' }
  const split = sepMatch?.[1] ?? splitOf(body)
  return parsePlatformStatement(cellsOf(body, split))
}

/** Parse a table of strings (first row headers) into grouped StatementDay rows without guessing missing columns. */
export function parsePlatformStatement(rows: readonly (readonly string[])[]): ParsedStatement | ParseRefusal {
  if (!rows.length) return { ok: false, why: 'empty' }
  const heads = rows[0]!.map((h) => h.trim())
  const dateCol = heads.findIndex((h) => DATE_HEAD.test(h))
  if (dateCol < 0) return { ok: false, why: 'no-date-column' }
  const unitCol = heads.findIndex((h) => UNIT_HEAD.test(h))
  const centsCol = heads.findIndex((h) => h !== heads[unitCol] && CENTS_HEAD.test(h))
  if (unitCol < 0 && centsCol < 0) return { ok: false, why: 'no-amount-column' }
  const kindCol = heads.findIndex((h) => KIND_HEAD.test(h))
  const moneySamples = centsCol >= 0 ? rows.slice(1).map((r) => (r[centsCol] ?? '').trim()).filter(Boolean) : []
  const point = pointOf(moneySamples, 2) ?? '.'
  const unitSamples = unitCol >= 0 ? rows.slice(1).map((r) => (r[unitCol] ?? '').trim()).filter(Boolean) : []
  const unitPoint = pointOf(unitSamples, 0) ?? '.'

  const grouped = new Map<string, StatementDay>()
  const unknown = new Set<string>()
  let skipped = 0
  let kept = 0
  for (const row of rows.slice(1)) {
    const rawDay = (row[dateCol] ?? '').trim()
    const m = ISO_DAY.exec(rawDay)
    if (!m) { skipped++; continue }
    const day = m[0]
    const rawUnits = unitCol >= 0 ? (row[unitCol] ?? '').trim() : ''
    const rawCents = centsCol >= 0 ? (row[centsCol] ?? '').trim() : ''
    const parsedUnitFig = rawUnits ? figure(rawUnits, unitPoint, 0) : { cents: 0 }
    const parsedCentsFig = rawCents ? figure(rawCents, point, 2) : null
    if (!parsedUnitFig || (rawCents && !parsedCentsFig)) { skipped++; continue }
    const parsedUnits = parsedUnitFig.cents
    const cents = parsedCentsFig ? parsedCentsFig.cents : null
    const label = kindCol >= 0 ? (row[kindCol] ?? '').trim() : 'sale'
    const kind = kindOfLine(label, parsedUnits || (cents ?? 0))
    const action = ACTION_OF_KIND[kind]
    if (kind === 'other' && label) unknown.add(label)
    const key = `${day}\0${action}`
    const prev = grouped.get(key)
    if (prev) {
      prev.units += parsedUnits
      if (cents !== null) prev.cents = (prev.cents ?? 0) + cents
      prev.kinds[kind] = (prev.kinds[kind] ?? 0) + parsedUnits
    } else {
      grouped.set(key, { day, action, units: parsedUnits, cents, kinds: { [kind]: parsedUnits } })
    }
    kept++
  }
  if (!kept) return { ok: false, why: 'no-rows' }
  return { ok: true, days: [...grouped.values()].sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : a.action.localeCompare(z.action))), unknownLabels: [...unknown], skipped }
}

/** Input describing one selling platform's statement vs our own counted events. */
export interface PlatformCheckInput {
  source: string
  /** Whether the statement's day boundary / time zone has been confirmed against real data. */
  dayVerified: boolean
  /** Imported statement days (all actions). */
  stated: readonly StatementDay[]
  /** Our own counted primary events by day (YYYY-MM-DD -> integer units). */
  countedByDay: Readonly<Record<string, number>>
  /** Whether the provider statement read itself was complete (no missing records or null amounts). */
  credit?: ProviderCredit
}

export interface ProviderCredit {
  events: number
  nullAmount: number
}

export type DiffVerdict =
  | { tone: 'ok'; text: 'matches'; diff: 0 }
  | { tone: 'more'; text: 'counted_more'; diff: number }
  | { tone: 'less'; text: 'stated_more'; diff: number }
  | { tone: 'pending'; text: 'pending_timezone'; diff: null }

export interface DayComparison {
  day: string
  stated: number
  counted: number
  verdict: DiffVerdict
}

export interface PlatformReconcile {
  source: string
  dayVerified: boolean
  statedPrimary: number
  countedPrimary: number
  verdict: DiffVerdict | null
  others: { action: Exclude<StatementAction, 'primary'>; units: number }[]
  unknownKinds: boolean
  days: DayComparison[]
  hold: DiscrepancyHold | null
}

/** Compare counted vs stated primary units, keeping non-primary actions in labelled totals and gating daily verdicts behind dayVerified. */
export function reconcileStatement(input: PlatformCheckInput): PlatformReconcile {
  const byDayStated = new Map<string, number>()
  const otherTotals = new Map<Exclude<StatementAction, 'primary'>, number>()
  let statedPrimary = 0
  let unknownKinds = false
  for (const row of input.stated) {
    if (row.action === 'primary') {
      statedPrimary += row.units
      byDayStated.set(row.day, (byDayStated.get(row.day) ?? 0) + row.units)
    } else {
      otherTotals.set(row.action, (otherTotals.get(row.action) ?? 0) + row.units)
      if (row.action === 'other') unknownKinds = true
    }
  }
  const allDays = [...new Set([...byDayStated.keys(), ...Object.keys(input.countedByDay)])].sort()
  let countedPrimary = 0
  const days: DayComparison[] = allDays.map((day) => {
    const s = byDayStated.get(day) ?? 0
    const c = input.countedByDay[day] ?? 0
    countedPrimary += c
    return { day, stated: s, counted: c, verdict: verdictOf(c - s, input.dayVerified) }
  })
  const hasStatement = input.stated.length > 0
  const verdict = !hasStatement ? null : verdictOf(countedPrimary - statedPrimary, input.dayVerified)
  const others = (['private', 'refund', 'fee', 'other'] as const)
    .filter((action) => otherTotals.has(action))
    .map((action) => ({ action, units: otherTotals.get(action)! }))
  const hold = hasStatement || input.credit !== undefined
    ? compareDiscrepancy(String(statedPrimary), { events: allDays.length, units: String(countedPrimary) }, input.credit)
    : null
  return { source: input.source, dayVerified: input.dayVerified, statedPrimary, countedPrimary, verdict, others, unknownKinds, days, hold }
}

function verdictOf(diff: number, verified: boolean): DiffVerdict {
  if (!verified) return { tone: 'pending', text: 'pending_timezone', diff: null }
  if (diff === 0) return { tone: 'ok', text: 'matches', diff: 0 }
  return diff > 0 ? { tone: 'more', text: 'counted_more', diff } : { tone: 'less', text: 'stated_more', diff }
}

/** Exact integer hundredths parsed via BigInt so decimal discrepancies never touch JS floats. */
const toHundredths = (raw: string): bigint => {
  const clean = raw.trim(), neg = clean.startsWith('-')
  const [whole = '0', frac = ''] = (neg ? clean.slice(1) : clean).split('.')
  const val = BigInt(whole || '0') * 100n + BigInt((frac + '00').slice(0, 2))
  return neg ? -val : val
}
const formatHundredths = (val: bigint): string => {
  const neg = val < 0n, abs = neg ? -val : val
  return `${neg ? '-' : ''}${(abs / 100n).toString()}.${(abs % 100n).toString().padStart(2, '0')}`
}

export interface DiscrepancyHold {
  providerUnits: string
  countedUnits: string
  diffUnits: string
  events: number
  /** When set, the provider total itself is incomplete (unknown is not zero). */
  gap?: 'none' | 'null-amount'
  gapCount?: number
}

export interface HoldRelease {
  by: string
  note: string
  at: number
  hold: DiscrepancyHold
}

/**
 * Compare provider units against our counted events in exact hundredths.
 * Returns a hold whenever amounts differ OR when provider credit is missing / has null amounts.
 */
export function compareDiscrepancy(providerUnits: string, counted: { events: number; units: string }, credit?: ProviderCredit): DiscrepancyHold | null {
  if (counted.events === 0 && credit === undefined) return null
  const diff = toHundredths(counted.units) - toHundredths(providerUnits)
  const gap = credit === undefined ? undefined : credit.nullAmount > 0 ? 'null-amount' as const : credit.events === 0 ? 'none' as const : undefined
  if (diff === 0n && !gap) return null
  return {
    providerUnits: formatHundredths(toHundredths(providerUnits)),
    countedUnits: formatHundredths(toHundredths(counted.units)),
    diffUnits: `${diff > 0n ? '+' : ''}${formatHundredths(diff)}`,
    events: counted.events,
    ...(gap ? { gap, gapCount: gap === 'none' ? 0 : credit?.nullAmount ?? 0 } : {}),
  }
}

/** A held bill may only be released by a named person with a written reason. */
export function releaseHold(hold: DiscrepancyHold, by: string, note: string, now = Date.now()): HoldRelease | { error: 'person' | 'note' } {
  const who = by.trim(), reason = note.trim()
  if (!who) return { error: 'person' }
  if (!reason) return { error: 'note' }
  return { by: who, note: reason, at: now, hold }
}

/** Plain explanation for why a bill is held (English or Vietnamese). */
export function holdText(hold: DiscrepancyHold, lang: 'en' | 'vi' = 'en'): string {
  if (hold.gap === 'none') {
    return lang === 'vi'
      ? 'Sao kê chưa ghi gì cho những ngày này. Chưa biết không có nghĩa là không bán được: hãy xem lại, rồi ghi vì sao được trả.'
      : 'It says nothing about these days. That is not the same as nothing sold: look at it, then say why it may be paid.'
  }
  if (hold.gap === 'null-amount') {
    return lang === 'vi'
      ? `${hold.gapCount ?? 0} dòng trên sao kê không có số nên chưa rõ tổng. Hãy xem lại, rồi ghi vì sao được trả.`
      : `${hold.gapCount ?? 0} of its lines have no number, so nobody knows the sum. Look at it, then say why it may be paid.`
  }
  return lang === 'vi'
    ? `Sao kê ghi ${hold.providerUnits}, chúng ta đếm ${hold.countedUnits} (${hold.diffUnits}). Hãy đối chiếu, rồi ghi vì sao được trả.`
    : `It says ${hold.providerUnits}, we counted ${hold.countedUnits} (${hold.diffUnits}). Look at both, then say why it may be paid.`
}
