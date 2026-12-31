// origin: a partner's rules, taken over as code and made general. What a bank says by itself, message by message: who may say it, how each of the two shapes
// is read, and which lines are new. The first shape is SePay's (https://developer.sepay.vn), written from its public pages; the second is ours, for anybody.
import { minorDigits } from '@siso-blocks/bos'
import type { Account, Entry } from '../base/model.ts'
import { equal, signed } from '../wires/whatsapp.ts'
import {
  BANK_FEED_DIRECTIONS,
  BankFeedError,
  assertIdentifier,
  assertIsoCurrency,
  makeEntryIdempotencyKey,
  makeEntryIdentityKey,
  normalizeRawStatementEntry,
  parseBankFeedCsv,
  parseDirection,
  parseIsoTimestampMs,
  parseStatementDate,
  parseStrictPositiveMinorAmount,
  resolveStatementParseOptions,
  type BankFeedDirection,
  type BankFeedErrorCode,
  type BankStatementEntry,
  type ParseBankFeedOptions,
  type RawBankStatementEntryInput,
} from './csv.ts'
import { freshOf } from './fresh.ts'
import type { Format, Stand } from './sheet.ts'

export {
  BANK_FEED_DIRECTIONS,
  BankFeedError,
  assertIdentifier,
  assertIsoCurrency,
  makeEntryIdempotencyKey,
  makeEntryIdentityKey,
  parseBankFeedCsv,
  parseDirection,
  parseIsoTimestampMs,
  parseStatementDate,
  parseStrictPositiveMinorAmount,
  type BankFeedDirection,
  type BankFeedErrorCode,
  type BankStatementEntry,
  type ParseBankFeedOptions,
  type RawBankStatementEntryInput,
}

export type FeedKind = 'plain' | 'sepay'
/** One line as it was said. `mark` is the bank's own number of it, `nth` which of the same ones it is where it has none. */
export interface FedLine { providerId?: string; mark?: string; nth?: number; on: string; cents: number; words: string; who?: string; iban?: string }
export interface Knock { bankBin?: string; account?: string; lines: FedLine[]; closes?: Stand; test?: boolean }
export type NoFeed = 'gateway' | 'sign' | 'late' | 'read' | 'account' | 'currency' | 'off'
// The sender signs whole seconds. Allow five minutes of clock skew in either direction.
export const WINDOW = 5 * 60 * 1000
export const LEAST_SECRET = 24
export const MOST_BODY = 256_000, MOST_LINES = 500
export const HEADS = { plain: { time: 'x-bank-time', sign: 'x-bank-signature' }, sepay: { time: 'x-sepay-timestamp', sign: 'x-sepay-signature' } } as const

const words = new TextEncoder(), hex = (all: Uint8Array) => [...all].map((one) => one.toString(16).padStart(2, '0')).join('')
const over = (time: string, raw: Uint8Array) => { const head = words.encode(`${time}.`), all = new Uint8Array(head.length + raw.length); all.set(head); all.set(raw, head.length); return all }
/** What a sender writes beside a body. The time is signed with it, so an old message cannot be sent again as a new one. */
export async function sign(kind: FeedKind, secret: string, raw: Uint8Array, now = Date.now()): Promise<Record<string, string>> {
  const time = String(Math.floor(now / 1000)), key = await crypto.subtle.importKey('raw', words.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return { [HEADS[kind].time]: time, [HEADS[kind].sign]: `sha256=${hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, over(time, raw))))}` }
}
/** Read off the bytes as they came, before anybody looks at what they say. */
export async function checkSign(kind: FeedKind, secret: string, headers: Pick<Headers, 'get'>, raw: Uint8Array, now = Date.now()): Promise<'sign' | 'late' | null> {
  const names = HEADS[kind]
  const stamp = headers.get(names.time)
  if (!stamp || stamp.length !== 10 || /[^0-9]/.test(stamp) || secret.length < LEAST_SECRET) return 'sign'
  const valid = await signed(over(stamp, raw), headers.get(names.sign), secret)
  if (!valid) return 'sign'
  const sent = Number(stamp) * 1000
  return sent < now - WINDOW || sent > now + WINDOW ? 'late' : null
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/
/** A day that is in the calendar, or nothing. */
function dayIn(value: unknown): string | undefined { const got = typeof value === 'string' ? DAY.exec(value) : null; if (!got) return; const day = `${got[1]}-${got[2]}-${got[3]}`, at = new Date(`${day}T00:00:00Z`); return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day ? day : undefined }
/** "-12.50" in cents: exactly, or not at all. Never a number of a computer that lost some of it on the way. */
export function centsIn(value: unknown, currency: string): number | undefined {
  const digits = minorDigits(currency), text = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value, got = typeof text === 'string' ? /^([+-]?)(\d{1,13})(?:\.(\d{1,4}))?$/.exec(text.trim()) : null; if (!got) return
  const [, sign_, whole, part = ''] = got; if (/[1-9]/.test(part.slice(digits))) return
  const cents = Number(`${whole}${part.slice(0, digits).padEnd(digits, '0')}`); return Number.isSafeInteger(cents) ? (sign_ === '-' ? -cents : cents) : undefined
}
// Nothing that cannot be seen comes in with the words.
const line = (value: unknown, most: number) => (typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : ''), thing = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const naming = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : line(value, 120))
export function readKnock(kind: FeedKind, raw: Uint8Array, currency: string, keepProviderId = false, region?: Pick<import('./region.ts').BankRegion, 'currency' | 'binOfGateway'>): Knock | NoFeed {
  let body: unknown; try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)) } catch { return 'read' }
  if (!thing(body)) return 'read'
  if (kind === 'sepay') {
    const cents = centsIn(body.transferAmount, currency), on = dayIn(body.transactionDate), id = body.id, account = naming(body.accountNumber), mark = naming(body.referenceCode) || String(id), content = line(body.content, 900), code = line(body.code, 120)
    if (!Number.isSafeInteger(id) || Number(id) < 0 || !cents || cents < 0 || !on || !account || !['in', 'out'].includes(String(body.transferType))) return 'read'
    const resolve = region?.currency === currency && id !== 0
    const bankBin = resolve ? region.binOfGateway(body.gateway) : undefined
    if (resolve && !bankBin) return 'gateway'
    return { account, ...(bankBin ? { bankBin } : {}), lines: [{ ...(keepProviderId ? { providerId: String(id) } : {}), mark, on, cents: body.transferType === 'in' ? cents : -cents, words: code && !content.includes(code) ? `${content} ${code}`.trim() : content }], ...(id === 0 ? { test: true } : {}) }
  }
  const { account, lines, balance, test } = body; if (!Array.isArray(lines) || lines.length > MOST_LINES) return 'read'
  const out: FedLine[] = [], seen = new Map<string, number>()
  for (const one of lines) {
    if (!thing(one)) return 'read'
    const on = dayIn(one.day), cents = centsIn(one.amount, currency), mark = naming(one.id), said = line(one.words, 900), who = line(one.who, 120), iban = line(one.iban, 40)
    if (!on || !cents || (one.nth !== undefined && !(Number.isSafeInteger(one.nth) && Number(one.nth) > 0))) return 'read'
    if (one.currency !== undefined && one.currency !== currency) return 'currency'
    // Without a number of its own: the second of two that are the same in one message is another one.
    const same = `${on} ${cents} ${said}`, n = Number(one.nth ?? (seen.get(same) ?? 0) + 1); seen.set(same, n)
    out.push({ on, cents, words: said, ...(mark ? { mark } : { nth: n }), ...(who ? { who } : {}), ...(iban ? { iban } : {}) })
  }
  let closes: Stand | undefined
  if (balance !== undefined) { const on = thing(balance) ? dayIn(balance.day) : undefined, cents = thing(balance) ? centsIn(balance.amount, currency) : undefined; if (!on || cents === undefined) return 'read'; closes = { on, cents } }
  return { ...(naming(account) ? { account: naming(account) } : {}), lines: out, ...(closes ? { closes } : {}), ...(test === true ? { test: true } : {}) }
}

const plain = (number: string) => number.replace(/\W/g, '').toLowerCase()
/** It is about the account this door was opened for. One that ends like it is it too, for some banks leave the branch out. */
export function isOf(account: Pick<Account, 'number'>, said: string | undefined): boolean {
  if (!said) return true
  const mine = plain(account.number ?? ''), theirs = plain(said); return !!mine && (mine === theirs || (Math.min(mine.length, theirs.length) > 5 && (mine.endsWith(theirs) || theirs.endsWith(mine))))
}
/** What a line is known by here for ever: the bank's own number of it, or its day, its sum, its words and which of the same it is. */
export const nameOfLine = (one: FedLine) => (one.mark ? `#${one.mark} ${one.cents}` : `${one.on} ${one.cents} ${one.nth ?? 1} ${one.words.toLowerCase()}`)
type Had = Pick<Entry, 'id' | 'on' | 'cents' | 'words' | 'who' | 'mark' | 'fed' | 'providerId'>
/** Which of them are new. `claims`: a line that a file had brought already, and what the bank calls it by itself: from then on it answers for that one only. */
export function landing(lines: FedLine[], had: readonly Had[], formatOf: (id: string) => Format): { fresh: FedLine[]; claims: { id: string; fed: string; providerId?: string }[]; known: number } {
  const names = new Set(had.flatMap((one) => one.fed ?? [])), free = had.filter((one) => !one.fed), fresh: FedLine[] = [], claims: { id: string; fed: string; providerId?: string }[] = [], taken = new Set<string>(); let known = 0
  // A correction with the same external reference is never a second payment, even if its amount changed.
  const providers = new Set(had.flatMap(one => one.providerId ?? []))
  const seenMarks = new Set<string>(), fileAmounts = new Map<string, number>()
  for (const previous of had) {
    if (!previous.fed && previous.mark) fileAmounts.set(previous.mark, previous.cents)
    if (previous.fed && previous.mark) seenMarks.add(previous.mark)
    // A file without identifiers may already have been claimed by a signed delivery.
    if (previous.fed?.startsWith('#')) seenMarks.add(previous.fed.slice(1, previous.fed.lastIndexOf(' ')))
  }
  const identities = new Map<string, string>(), conflicts = new Set<string>()
  for (const one of lines) if (one.mark) {
    const identity = JSON.stringify([one.on, one.cents, one.words])
    if (identities.has(one.mark) && identities.get(one.mark) !== identity) conflicts.add(one.mark)
    identities.set(one.mark, identity)
  }
  for (const one of lines) {
    if (one.providerId && providers.has(one.providerId)) { known++; continue }
    if (one.providerId) providers.add(one.providerId)
    if (one.mark && (seenMarks.has(one.mark) || conflicts.has(one.mark) || (fileAmounts.has(one.mark) && fileAmounts.get(one.mark) !== one.cents))) { known++; continue }
    if (one.mark) seenMarks.add(one.mark)
    const fed = nameOfLine(one); if (names.has(fed)) { known += 1; continue }
    names.add(fed)
    const open = free.filter((each) => !taken.has(each.id)), by = one.mark ? open.find((each) => each.mark === one.mark && each.cents === one.cents) : undefined, id = by?.id ?? freshOf([one], open.map((each) => ({ ...each, format: formatOf(each.id) })), 'feed').known[0]?.id
    if (id) { taken.add(id); claims.push({ id, fed, ...(one.providerId ? { providerId: one.providerId } : {}) }); known += 1 } else fresh.push(one)
  }
  return { fresh, claims, known }
}

// ─── When it is quiet ───────────────────────────────────────────────────────
const HOUR = 3_600_000, DAYS = 24 * HOUR
/** How long it may say nothing before that is odd: half as long again as its longest pause, once we know it for more than a week. */
export function patience(came: readonly number[]): number {
  const all = [...came].sort((a, z) => a - z), pauses = all.slice(1).map((at, n) => at - all[n]!)
  return all.length < 5 || all.at(-1)! - all[0]! < 8 * DAYS ? 4 * DAYS : Math.min(14 * DAYS, Math.max(26 * HOUR, 1.5 * Math.max(...pauses)))
}
/** For how long it has been too quiet; nothing while it is not. One that never said anything is not late: it is not set up yet. */
export const quietFor = (came: readonly number[], now: number): number | undefined => { const last = Math.max(...came); return came.length && now - last > patience(came) ? now - last : undefined }

/** A line to try it with, as the sender would write it. */
export function tryBody(kind: FeedKind, account: Pick<Account, 'number' | 'currency'>, day: string): string {
  return JSON.stringify(kind === 'sepay' ? { id: 0, gateway: 'TEST', transactionDate: `${day} 09:00:00`, accountNumber: account.number ?? '', transferType: 'in', transferAmount: 1000, content: 'TEST', referenceCode: 'TEST' } : { account: account.number, test: true, lines: [{ id: 'TEST-1', day, amount: '10', words: 'TEST' }] }, null, 2)
}
export interface Feeding { id: string; account: string; kind: FeedKind; /** Where it knocks. */ path: string; by: string; at: number; last?: number; many: number; /** The last one that was turned away, and why. */ wrong?: { at: number; why: NoFeed; times: number }; /** Longer without a word than it ever was. */ quiet?: number }
export interface Tried { ok: boolean; why?: NoFeed; line?: { on: string; cents: number; words: string } }
export interface FeedSource { list(): Promise<{ ready: boolean; all: Feeding[] }>; make(account: string, kind: FeedKind, key?: string): Promise<{ feed: Feeding; key: string }>; try(id: string): Promise<Tried>; end(id: string): Promise<void> }

// ─── Structured feed ledger, ENTRY_TAMPERING_CONFLICT guard & BigInt balance conservation ───

export const ORDER_STATUSES = ['open', 'settled', 'cancelled', 'void'] as const
export type ReconcileOrderStatus = (typeof ORDER_STATUSES)[number]

export type ReconcileOutcomeKind =
  | 'matched_exact'
  | 'amount_mismatch'
  | 'unmatched_review'
  | 'duplicate_payment_review'
  | 'ignored_debit'

export interface BankFeedLedgerState {
  readonly entries: readonly BankStatementEntry[]
  readonly entriesByKey: ReadonlyMap<string, BankStatementEntry>
  readonly entriesByIdentity: ReadonlyMap<string, BankStatementEntry>
}

export interface ImportBankFeedResult {
  readonly state: BankFeedLedgerState
  readonly added: readonly BankStatementEntry[]
  readonly addedCount: number
  readonly duplicateSkippedCount: number
  readonly skippedKeys: readonly string[]
}

export interface ReconcileOrderInput {
  readonly orderId: string
  readonly orderCode: string
  readonly expectedMinor: bigint | number
  readonly currency: string
  readonly status: ReconcileOrderStatus
  readonly customerName?: string
}

export interface ReconcileBankFeedOptions {
  /** Optional custom regex for extracting transfer-reference codes from bank memos. */
  readonly referencePattern?: RegExp
}

export interface ReconcileBankFeedInput {
  readonly entries: readonly BankStatementEntry[]
  readonly orders: readonly ReconcileOrderInput[]
  readonly reconciledAtIso: string
  readonly options?: ReconcileBankFeedOptions
}

export interface ReconcileItem {
  readonly entry: BankStatementEntry
  readonly outcome: ReconcileOutcomeKind
  readonly matchedOrderId: string | null
  readonly matchedOrderCode: string | null
  readonly extractedCodes: readonly string[]
  readonly candidateOrderIds: readonly string[]
  readonly expectedMinor: bigint | null
  readonly creditMinor: bigint
  readonly deltaMinor: bigint | null
  readonly autoMarkPaid: boolean
  readonly reason: string
}

export interface ReconcileSummary {
  readonly totalEntries: number
  readonly matchedExact: number
  readonly amountMismatch: number
  readonly unmatchedReview: number
  readonly duplicateReview: number
  readonly ignoredDebit: number
  readonly totalCreditMinor: bigint
  readonly matchedCreditMinor: bigint
  readonly mismatchCreditMinor: bigint
  readonly unmatchedCreditMinor: bigint
  readonly duplicateCreditMinor: bigint
  readonly totalDebitMinor: bigint
}

export interface ReconcileReport {
  readonly reconciledAtIso: string
  readonly currency: string | null
  readonly items: readonly ReconcileItem[]
  readonly matchedPayments: readonly ReconcileItem[]
  readonly exceptionQueue: readonly ReconcileItem[]
  readonly summary: ReconcileSummary
}

export interface BalanceConservationInput {
  readonly openingMinor: bigint
  readonly closingMinor: bigint
  readonly entries: readonly Pick<BankStatementEntry, 'direction' | 'amountMinor'>[]
}

export interface BalanceConservationResult {
  readonly conserved: boolean
  readonly openingMinor: bigint
  readonly totalCreditMinor: bigint
  readonly totalDebitMinor: bigint
  readonly netMovementMinor: bigint
  readonly expectedClosingMinor: bigint
  readonly actualClosingMinor: bigint
  readonly deltaMinor: bigint
}

export function emptyBankFeedState(): BankFeedLedgerState {
  return Object.freeze({
    entries: Object.freeze([]),
    entriesByKey: new Map<string, BankStatementEntry>(),
    entriesByIdentity: new Map<string, BankStatementEntry>(),
  })
}

/**
 * Pure offline parser for structured JSON bank statement exports.
 * Accepts either a JSON string or pre-parsed array / `{ accountId?, bankCode?, currency?, entries: [...] }` envelope.
 */
export function parseBankFeedJson(
  input: string | readonly RawBankStatementEntryInput[] | {
    readonly accountId?: string
    readonly bankCode?: string
    readonly currency?: string
    readonly entries: readonly RawBankStatementEntryInput[]
  },
  options: ParseBankFeedOptions,
): readonly BankStatementEntry[] {
  const baseResolved = resolveStatementParseOptions(options)
  let payload: unknown = input
  if (typeof input === 'string') {
    const clean = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
    try {
      payload = JSON.parse(clean)
    } catch (err) {
      throw new BankFeedError(
        'INVALID_JSON',
        `failed to parse bank statement JSON: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  let rawEntries: unknown
  let envelopeAccountId = baseResolved.defaultAccountId
  let envelopeBankCode = baseResolved.defaultBankCode
  let envelopeCurrency = baseResolved.defaultCurrency

  if (Array.isArray(payload)) {
    rawEntries = payload
  } else if (payload && typeof payload === 'object') {
    const env = payload as Record<string, unknown>
    if (!Array.isArray(env.entries)) {
      throw new BankFeedError('INVALID_JSON', 'JSON statement envelope must contain an "entries" array')
    }
    rawEntries = env.entries
    if (env.accountId !== undefined) envelopeAccountId = assertIdentifier(env.accountId, 'envelope.accountId')
    if (env.bankCode !== undefined) envelopeBankCode = assertIdentifier(env.bankCode, 'envelope.bankCode')
    if (env.currency !== undefined) envelopeCurrency = assertIsoCurrency(env.currency, 'envelope.currency')
  } else {
    throw new BankFeedError('INVALID_JSON', 'JSON bank statement must be an array or envelope object')
  }

  const resolved = Object.freeze({
    importedAtIso: baseResolved.importedAtIso,
    ...(envelopeAccountId !== undefined ? { defaultAccountId: envelopeAccountId } : {}),
    ...(envelopeBankCode !== undefined ? { defaultBankCode: envelopeBankCode } : {}),
    defaultCurrency: envelopeCurrency,
  })

  const list = rawEntries as readonly RawBankStatementEntryInput[]
  return Object.freeze(list.map((raw, i) => normalizeRawStatementEntry(raw, resolved, i)))
}

function compareStatementEntries(a: BankStatementEntry, b: BankStatementEntry): number {
  return (
    a.bookingDate.localeCompare(b.bookingDate) ||
    a.accountId.localeCompare(b.accountId) ||
    a.referenceId.localeCompare(b.referenceId) ||
    a.idempotencyKey.localeCompare(b.idempotencyKey)
  )
}

/**
 * Fail-closed tampering guard for live webhook `FedLine[]` batches against previously stored `Had[]` rows.
 * Throws `BankFeedError('ENTRY_TAMPERING_CONFLICT')` when a duplicate `mark` carries a mutated amount or date
 * either within the incoming batch or against persisted lines.
 */
export function assertNoFeedTampering(lines: readonly FedLine[], had: readonly Had[]): void {
  const persistedByMark = new Map<string, { on: string; cents: number }>()
  for (const prev of had) {
    if (prev.mark) persistedByMark.set(prev.mark, { on: prev.on, cents: prev.cents })
  }
  const batchByMark = new Map<string, { on: string; cents: number }>()
  for (const one of lines) {
    if (!one.mark) continue
    const prior = persistedByMark.get(one.mark)
    if (prior && (prior.cents !== one.cents || prior.on !== one.on)) {
      throw new BankFeedError(
        'ENTRY_TAMPERING_CONFLICT',
        `tampering conflict on feed mark "${one.mark}": stored (${prior.on}, ${prior.cents}) vs incoming (${one.on}, ${one.cents})`,
      )
    }
    const inBatch = batchByMark.get(one.mark)
    if (inBatch && (inBatch.cents !== one.cents || inBatch.on !== one.on)) {
      throw new BankFeedError(
        'ENTRY_TAMPERING_CONFLICT',
        `tampering conflict within batch on feed mark "${one.mark}": (${inBatch.on}, ${inBatch.cents}) vs (${one.on}, ${one.cents})`,
      )
    }
    batchByMark.set(one.mark, { on: one.on, cents: one.cents })
  }
}

/**
 * Idempotently imports parsed statement entries into an immutable ledger state.
 * - Exact duplicate `(accountId, bookingDate, referenceId, amountMinor, direction)` with same currency is skipped.
 * - Same `(accountId, referenceId)` with altered amount, direction, date, or currency fails closed with
 *   `ENTRY_TAMPERING_CONFLICT`.
 */
export function importBankStatementEntries(
  state: BankFeedLedgerState,
  entries: readonly BankStatementEntry[],
): ImportBankFeedResult {
  if (!state || !(state.entriesByKey instanceof Map) || !(state.entriesByIdentity instanceof Map)) {
    throw new BankFeedError('INVALID_INPUT', 'state must be a valid BankFeedLedgerState')
  }
  if (!Array.isArray(entries)) {
    throw new BankFeedError('INVALID_INPUT', 'entries must be an array')
  }

  const nextByKey = new Map<string, BankStatementEntry>(state.entriesByKey)
  const nextByIdentity = new Map<string, BankStatementEntry>(state.entriesByIdentity)
  const added: BankStatementEntry[] = []
  const skippedKeys: string[] = []

  for (const entry of entries) {
    const sameIdentity = nextByIdentity.get(entry.identityKey)
    if (sameIdentity) {
      if (
        sameIdentity.idempotencyKey !== entry.idempotencyKey ||
        sameIdentity.currency !== entry.currency
      ) {
        throw new BankFeedError(
          'ENTRY_TAMPERING_CONFLICT',
          `tampering conflict on (${entry.accountId}, ${entry.referenceId}): existing (${sameIdentity.bookingDate}, ${sameIdentity.direction}, ${sameIdentity.amountMinor.toString()} ${sameIdentity.currency}) vs incoming (${entry.bookingDate}, ${entry.direction}, ${entry.amountMinor.toString()} ${entry.currency})`,
        )
      }
      skippedKeys.push(entry.idempotencyKey)
      continue
    }

    if (nextByKey.has(entry.idempotencyKey)) {
      skippedKeys.push(entry.idempotencyKey)
      continue
    }

    nextByKey.set(entry.idempotencyKey, entry)
    nextByIdentity.set(entry.identityKey, entry)
    added.push(entry)
  }

  const nextEntries = [...nextByKey.values()].sort(compareStatementEntries)
  return Object.freeze({
    state: Object.freeze({
      entries: Object.freeze(nextEntries),
      entriesByKey: nextByKey,
      entriesByIdentity: nextByIdentity,
    }),
    added: Object.freeze(added),
    addedCount: added.length,
    duplicateSkippedCount: skippedKeys.length,
    skippedKeys: Object.freeze(skippedKeys),
  })
}

export function importBankFeedCsv(
  state: BankFeedLedgerState,
  csvText: string,
  options: ParseBankFeedOptions,
): ImportBankFeedResult {
  const parsed = parseBankFeedCsv(csvText, options)
  return importBankStatementEntries(state, parsed)
}

export function importBankFeedJson(
  state: BankFeedLedgerState,
  input: Parameters<typeof parseBankFeedJson>[0],
  options: ParseBankFeedOptions,
): ImportBankFeedResult {
  const parsed = parseBankFeedJson(input, options)
  return importBankStatementEntries(state, parsed)
}

/**
 * Exact BigInt balance conservation check over a statement window:
 * `openingMinor + sum(credits) - sum(debits) === closingMinor`.
 */
export function checkBalanceConservation(input: BalanceConservationInput): BalanceConservationResult {
  if (!input || typeof input !== 'object' || !Array.isArray(input.entries)) {
    throw new BankFeedError('INVALID_INPUT', 'balance conservation input with entries is required')
  }
  if (typeof input.openingMinor !== 'bigint' || typeof input.closingMinor !== 'bigint') {
    throw new BankFeedError('INVALID_AMOUNT', 'openingMinor and closingMinor must be bigint minor units')
  }
  let totalCreditMinor = 0n
  let totalDebitMinor = 0n
  for (const entry of input.entries) {
    if (typeof entry.amountMinor !== 'bigint' || entry.amountMinor <= 0n) {
      throw new BankFeedError('INVALID_AMOUNT', 'every statement entry must have a strictly positive bigint amountMinor')
    }
    if (entry.direction === 'credit') totalCreditMinor += entry.amountMinor
    else if (entry.direction === 'debit') totalDebitMinor += entry.amountMinor
    else throw new BankFeedError('INVALID_DIRECTION', `invalid entry direction "${String(entry.direction)}"`)
  }
  const netMovementMinor = totalCreditMinor - totalDebitMinor
  const expectedClosingMinor = input.openingMinor + netMovementMinor
  const deltaMinor = input.closingMinor - expectedClosingMinor
  return Object.freeze({
    conserved: deltaMinor === 0n,
    openingMinor: input.openingMinor,
    totalCreditMinor,
    totalDebitMinor,
    netMovementMinor,
    expectedClosingMinor,
    actualClosingMinor: input.closingMinor,
    deltaMinor,
  })
}

export function assertBalanceConservation(input: BalanceConservationInput): BalanceConservationResult {
  const result = checkBalanceConservation(input)
  if (!result.conserved) {
    throw new BankFeedError(
      'BALANCE_CONSERVATION_ERROR',
      `statement balance conservation failed: expected closing ${result.expectedClosingMinor.toString()}, actual ${result.actualClosingMinor.toString()} (delta ${result.deltaMinor.toString()})`,
    )
  }
  return result
}

const ORDER_STATUS_SET = new Set<string>(ORDER_STATUSES)

/** Default case-insensitive word-bounded order/invoice reference code pattern (e.g. ORD-2026-0042). */
export const DEFAULT_REFERENCE_CODE_PATTERN =
  /(?<![A-Za-z0-9_-])(?:ORD|INV|SO|DH)-[A-Z0-9]+(?:-[A-Z0-9]+)*(?![A-Za-z0-9_-])/gi

interface ValidatedOrder {
  readonly orderId: string
  readonly orderCode: string
  readonly normalizedCode: string
  readonly expectedMinor: bigint
  readonly currency: string
  readonly status: ReconcileOrderStatus
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function validateOrder(raw: ReconcileOrderInput, index: number): ValidatedOrder {
  if (!raw || typeof raw !== 'object') {
    throw new BankFeedError('INVALID_ORDER', `orders[${index}] must be an object`)
  }
  const orderId = assertIdentifier(raw.orderId, `orders[${index}].orderId`)
  const orderCode = assertIdentifier(raw.orderCode, `orders[${index}].orderCode`)
  const expectedMinor = parseStrictPositiveMinorAmount(raw.expectedMinor, `orders[${index}].expectedMinor`)
  const currency = assertIsoCurrency(raw.currency, `orders[${index}].currency`)
  if (typeof raw.status !== 'string' || !ORDER_STATUS_SET.has(raw.status)) {
    throw new BankFeedError(
      'INVALID_ORDER',
      `orders[${index}].status "${String(raw.status)}" must be one of: ${ORDER_STATUSES.join(', ')}`,
    )
  }
  return Object.freeze({
    orderId,
    orderCode,
    normalizedCode: orderCode.toUpperCase(),
    expectedMinor,
    currency,
    status: raw.status,
  })
}

/**
 * Extracts unique uppercase transfer-reference code tokens from a bank statement memo
 * using word-bounded case-insensitive matching.
 */
export function extractReferenceCodes(
  memo: string,
  pattern: RegExp = DEFAULT_REFERENCE_CODE_PATTERN,
): readonly string[] {
  if (typeof memo !== 'string' || !memo.trim()) return Object.freeze([])
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  const globalRe = new RegExp(pattern.source, flags.includes('i') ? flags : `${flags}i`)
  const seen = new Set<string>()
  const codes: string[] = []
  for (const match of memo.matchAll(globalRe)) {
    const token = match[0]?.trim().toUpperCase()
    if (token && !seen.has(token)) {
      seen.add(token)
      codes.push(token)
    }
  }
  return Object.freeze(codes)
}

function memoContainsOrderCode(memo: string, orderCode: string): boolean {
  if (!memo) return false
  const re = new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(orderCode)}(?![A-Za-z0-9_-])`, 'i')
  return re.test(memo)
}

/**
 * Verifies exact BigInt credit-sum, entry-count, and auto-mark invariants on a reconciliation report.
 */
export function verifyReconcileConservation(report: ReconcileReport): boolean {
  const s = report.summary
  const countSum = s.matchedExact + s.amountMismatch + s.unmatchedReview + s.duplicateReview + s.ignoredDebit
  const creditSum = s.matchedCreditMinor + s.mismatchCreditMinor + s.unmatchedCreditMinor + s.duplicateCreditMinor
  const itemsCreditSum = report.items.reduce((acc, item) => acc + item.creditMinor, 0n)
  const itemsDebitSum = report.items.reduce(
    (acc, item) => acc + (item.outcome === 'ignored_debit' ? item.entry.amountMinor : 0n),
    0n,
  )
  const autoMarkSafe = report.items.every((item) => item.autoMarkPaid === (item.outcome === 'matched_exact'))
  return (
    countSum === s.totalEntries &&
    report.items.length === s.totalEntries &&
    report.matchedPayments.length === s.matchedExact &&
    report.exceptionQueue.length === s.amountMismatch + s.unmatchedReview + s.duplicateReview &&
    creditSum === s.totalCreditMinor &&
    itemsCreditSum === s.totalCreditMinor &&
    itemsDebitSum === s.totalDebitMinor &&
    autoMarkSafe
  )
}

/**
 * Reconciles bank statement entries against open/settled orders into exact auto-matches
 * and an explicit exception queue.
 *
 * Invariants guaranteed on every returned report:
 * - `matchedExact + amountMismatch + unmatchedReview + duplicateReview + ignoredDebit === totalEntries`
 * - `matchedCreditMinor + mismatchCreditMinor + unmatchedCreditMinor + duplicateCreditMinor === totalCreditMinor`
 * - `autoMarkPaid === true` ONLY on `matched_exact`
 */
export function reconcileBankFeedEntries(input: ReconcileBankFeedInput): ReconcileReport {
  if (!input || typeof input !== 'object') {
    throw new BankFeedError('INVALID_INPUT', 'reconciliation input is required')
  }
  const { iso: reconciledAtIso } = parseIsoTimestampMs(input.reconciledAtIso, 'reconciledAtIso')
  if (!Array.isArray(input.entries)) {
    throw new BankFeedError('INVALID_INPUT', 'entries must be an array')
  }
  if (!Array.isArray(input.orders)) {
    throw new BankFeedError('INVALID_INPUT', 'orders must be an array')
  }

  const pattern = input.options?.referencePattern ?? DEFAULT_REFERENCE_CODE_PATTERN
  if (!(pattern instanceof RegExp)) {
    throw new BankFeedError('INVALID_INPUT', 'options.referencePattern must be a RegExp')
  }

  const validatedOrders: ValidatedOrder[] = []
  const seenOrderIds = new Set<string>()
  const orderByCode = new Map<string, ValidatedOrder>()

  for (let i = 0; i < input.orders.length; i += 1) {
    const order = validateOrder(input.orders[i]!, i)
    if (seenOrderIds.has(order.orderId)) {
      throw new BankFeedError('DUPLICATE_ORDER_ID', `duplicate orderId "${order.orderId}"`)
    }
    if (orderByCode.has(order.normalizedCode)) {
      throw new BankFeedError('DUPLICATE_ORDER_CODE', `duplicate orderCode "${order.orderCode}"`)
    }
    seenOrderIds.add(order.orderId)
    orderByCode.set(order.normalizedCode, order)
    validatedOrders.push(order)
  }

  const currencies = new Set<string>()
  for (const entry of input.entries) currencies.add(entry.currency)
  for (const order of validatedOrders) currencies.add(order.currency)
  if (currencies.size > 1) {
    throw new BankFeedError(
      'MIXED_CURRENCY',
      `cannot reconcile mixed currencies (${[...currencies].sort().join(', ')}) in one run`,
    )
  }
  const currency = currencies.size === 1 ? [...currencies][0]! : null

  const settledOrderIds = new Set<string>(
    validatedOrders.filter((o) => o.status === 'settled').map((o) => o.orderId),
  )

  const items: ReconcileItem[] = []
  const matchedPayments: ReconcileItem[] = []
  const exceptionQueue: ReconcileItem[] = []

  let matchedExact = 0
  let amountMismatch = 0
  let unmatchedReview = 0
  let duplicateReview = 0
  let ignoredDebit = 0

  let totalCreditMinor = 0n
  let matchedCreditMinor = 0n
  let mismatchCreditMinor = 0n
  let unmatchedCreditMinor = 0n
  let duplicateCreditMinor = 0n
  let totalDebitMinor = 0n

  for (const entry of input.entries) {
    if (entry.direction === 'debit') {
      ignoredDebit += 1
      totalDebitMinor += entry.amountMinor
      items.push(
        Object.freeze({
          entry,
          outcome: 'ignored_debit',
          matchedOrderId: null,
          matchedOrderCode: null,
          extractedCodes: Object.freeze([]),
          candidateOrderIds: Object.freeze([]),
          expectedMinor: null,
          creditMinor: 0n,
          deltaMinor: null,
          autoMarkPaid: false,
          reason: 'Outbound debit entry is ignored for order payment collection',
        }),
      )
      continue
    }

    const creditMinor = entry.amountMinor
    totalCreditMinor += creditMinor

    const extractedSet = new Set<string>(extractReferenceCodes(entry.memo, pattern))
    const matchedOrders: ValidatedOrder[] = []
    const matchedOrderIds = new Set<string>()

    for (const code of extractedSet) {
      const order = orderByCode.get(code)
      if (order && !matchedOrderIds.has(order.orderId)) {
        matchedOrderIds.add(order.orderId)
        matchedOrders.push(order)
      }
    }
    for (const order of validatedOrders) {
      if (!matchedOrderIds.has(order.orderId) && memoContainsOrderCode(entry.memo, order.orderCode)) {
        matchedOrderIds.add(order.orderId)
        matchedOrders.push(order)
        extractedSet.add(order.normalizedCode)
      }
    }

    const extractedCodes = Object.freeze([...extractedSet].sort())

    if (matchedOrders.length === 0) {
      const sameAmountOpenCandidates = validatedOrders
        .filter((o) => o.status === 'open' && !settledOrderIds.has(o.orderId) && o.expectedMinor === creditMinor)
        .map((o) => o.orderId)
        .sort()

      unmatchedReview += 1
      unmatchedCreditMinor += creditMinor
      const item: ReconcileItem = Object.freeze({
        entry,
        outcome: 'unmatched_review',
        matchedOrderId: null,
        matchedOrderCode: null,
        extractedCodes,
        candidateOrderIds: Object.freeze(sameAmountOpenCandidates),
        expectedMinor: null,
        creditMinor,
        deltaMinor: null,
        autoMarkPaid: false,
        reason:
          sameAmountOpenCandidates.length > 1
            ? `Missing transfer reference code; ${sameAmountOpenCandidates.length} open orders share the same amount`
            : sameAmountOpenCandidates.length === 1
              ? 'Missing transfer reference code; amount-only match requires manual review'
              : 'No matching transfer reference code found in bank memo',
      })
      items.push(item)
      exceptionQueue.push(item)
      continue
    }

    if (matchedOrders.length > 1) {
      const candidateOrderIds = matchedOrders.map((o) => o.orderId).sort()
      unmatchedReview += 1
      unmatchedCreditMinor += creditMinor
      const item: ReconcileItem = Object.freeze({
        entry,
        outcome: 'unmatched_review',
        matchedOrderId: null,
        matchedOrderCode: null,
        extractedCodes,
        candidateOrderIds: Object.freeze(candidateOrderIds),
        expectedMinor: null,
        creditMinor,
        deltaMinor: null,
        autoMarkPaid: false,
        reason: `Ambiguous bank memo references ${matchedOrders.length} orders (${candidateOrderIds.join(', ')})`,
      })
      items.push(item)
      exceptionQueue.push(item)
      continue
    }

    const target = matchedOrders[0]!
    const deltaMinor = creditMinor - target.expectedMinor

    if (target.status === 'settled' || settledOrderIds.has(target.orderId)) {
      duplicateReview += 1
      duplicateCreditMinor += creditMinor
      const item: ReconcileItem = Object.freeze({
        entry,
        outcome: 'duplicate_payment_review',
        matchedOrderId: target.orderId,
        matchedOrderCode: target.orderCode,
        extractedCodes,
        candidateOrderIds: Object.freeze([target.orderId]),
        expectedMinor: target.expectedMinor,
        creditMinor,
        deltaMinor,
        autoMarkPaid: false,
        reason: `Order ${target.orderCode} is already settled; duplicate payment held for review`,
      })
      items.push(item)
      exceptionQueue.push(item)
      continue
    }

    if (target.status === 'cancelled' || target.status === 'void') {
      unmatchedReview += 1
      unmatchedCreditMinor += creditMinor
      const item: ReconcileItem = Object.freeze({
        entry,
        outcome: 'unmatched_review',
        matchedOrderId: target.orderId,
        matchedOrderCode: target.orderCode,
        extractedCodes,
        candidateOrderIds: Object.freeze([target.orderId]),
        expectedMinor: target.expectedMinor,
        creditMinor,
        deltaMinor,
        autoMarkPaid: false,
        reason: `Order ${target.orderCode} has status "${target.status}" and cannot be auto-settled`,
      })
      items.push(item)
      exceptionQueue.push(item)
      continue
    }

    if (deltaMinor === 0n) {
      settledOrderIds.add(target.orderId)
      matchedExact += 1
      matchedCreditMinor += creditMinor
      const item: ReconcileItem = Object.freeze({
        entry,
        outcome: 'matched_exact',
        matchedOrderId: target.orderId,
        matchedOrderCode: target.orderCode,
        extractedCodes,
        candidateOrderIds: Object.freeze([target.orderId]),
        expectedMinor: target.expectedMinor,
        creditMinor,
        deltaMinor: 0n,
        autoMarkPaid: true,
        reason: `Exact transfer reference code ${target.orderCode} and amount match`,
      })
      items.push(item)
      matchedPayments.push(item)
      continue
    }

    amountMismatch += 1
    mismatchCreditMinor += creditMinor
    const directionWord = deltaMinor < 0n ? 'underpayment' : 'overpayment'
    const item: ReconcileItem = Object.freeze({
      entry,
      outcome: 'amount_mismatch',
      matchedOrderId: target.orderId,
      matchedOrderCode: target.orderCode,
      extractedCodes,
      candidateOrderIds: Object.freeze([target.orderId]),
      expectedMinor: target.expectedMinor,
      creditMinor,
      deltaMinor,
      autoMarkPaid: false,
      reason: `Matched ${target.orderCode} with ${directionWord} delta ${deltaMinor.toString()} ${target.currency}`,
    })
    items.push(item)
    exceptionQueue.push(item)
  }

  const report: ReconcileReport = Object.freeze({
    reconciledAtIso,
    currency,
    items: Object.freeze(items),
    matchedPayments: Object.freeze(matchedPayments),
    exceptionQueue: Object.freeze(exceptionQueue),
    summary: Object.freeze({
      totalEntries: input.entries.length,
      matchedExact,
      amountMismatch,
      unmatchedReview,
      duplicateReview,
      ignoredDebit,
      totalCreditMinor,
      matchedCreditMinor,
      mismatchCreditMinor,
      unmatchedCreditMinor,
      duplicateCreditMinor,
      totalDebitMinor,
    }),
  })

  if (!verifyReconcileConservation(report)) {
    throw new BankFeedError('BALANCE_CONSERVATION_ERROR', 'reconciliation report failed BigInt conservation check')
  }

  return report
}
