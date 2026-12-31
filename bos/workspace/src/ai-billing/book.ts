// origin: siso build. The billing ledger of one workspace as its own records keep it: which way it pays, the credit it was given and what its AI used.
// What is written down is only what happened (each top-up once, by its payment reference; the use of each day). Balances are never stored: they are
// worked out from those lines by the ledger in `wallet.ts` each time, so two owners who top up at once both keep theirs and nothing can drift.
// Money stands there as text, whole microUsd (10^-6 USD), because JSON has no BigInt. Pure and browser-safe.
import { AiBillingError, type AuthorizeReserveResult, type BillingLedgerState, type ClientBillingConfig, type FundingMode, type ReserveRecord, type WalletConservationProof } from './model.ts'
import { assertWalletConservation, authorizeReserve, emptyBillingLedger, registerClientAccount, topUpPrepaidWallet } from './wallet.ts'

/** Credit that came in. `id` is the reference of the payment: the same one twice is one top-up. */
export interface BookTopUp { id: string; micro: string; at: number; by: string }
/** What the AI used on a day under one way of paying: `2026-12-15:prepaid_wallet`, and `2026-11:prepaid_wallet` once that month is over.
 *  `minor`: the same use as the house counted it, in its own money; that is how the next look knows what is new. */
export interface BookUse { id: string; micro: string; minor: number }
export interface BillingBook {
  v: 1
  mode: FundingMode
  /** Tell when the credit is down to `at`, and suggest `refill`. */
  wallet?: { at: string | null; refill: string | null }
  cap?: { month: string; day: string | null }
  topUps: BookTopUp[]
  used: BookUse[]
}
export type ReadBook = { ok: true; book: BillingBook } | { ok: false; why: string }
/** What the house counted in a month, in whole minor units of its own money. */
export interface MonthUse { month: string; minor: number }

/** The one account of a workspace's own ledger. */
export const CLIENT = 'house'
const MODES: readonly FundingMode[] = ['byok', 'prepaid_wallet', 'managed_cap']
const WHOLE = /^(?:0|[1-9]\d{0,17})$/, USE = /^(\d{4}-(?:0[1-9]|1[0-2]))(?:-(\d{2}))?:(byok|prepaid_wallet|managed_cap)$/, REFERENCE = /^[A-Za-z0-9._:@/-]{1,128}$/
const thing = (one: unknown): one is Record<string, unknown> => !!one && typeof one === 'object' && !Array.isArray(one)
const micro = (one: unknown): one is string => typeof one === 'string' && WHOLE.test(one)
const dayOk = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`))
const partsOf = (id: string) => { const [, month, day, mode] = USE.exec(id)!; return { month: month!, day: day ? `${month}-${day}` : null, mode: mode as FundingMode } }

export const EMPTY_BOOK: BillingBook = Object.freeze({ v: 1, mode: 'byok', topUps: [], used: [] })

/** Reads what is kept. Nothing kept is a house that pays its own provider. Anything that is not exactly a book is refused whole: a wrong line never becomes money. */
export function readBook(kept: unknown): ReadBook {
  if (kept === undefined || kept === null) return { ok: true, book: EMPTY_BOOK }
  const no = (why: string): ReadBook => ({ ok: false, why })
  if (!thing(kept) || kept.v !== 1) return no('version')
  if (!MODES.includes(kept.mode as FundingMode)) return no('mode')
  const { wallet, cap, topUps, used } = kept
  if (wallet !== undefined && !(thing(wallet) && [wallet.at, wallet.refill].every((one) => one === null || micro(one)))) return no('wallet')
  if (cap !== undefined && !(thing(cap) && micro(cap.month) && cap.month !== '0' && (cap.day === null || micro(cap.day)))) return no('cap')
  if (kept.mode === 'managed_cap' && !cap) return no('cap')
  if (!Array.isArray(topUps) || !topUps.every((one) => thing(one) && typeof one.id === 'string' && REFERENCE.test(one.id) && micro(one.micro) && one.micro !== '0' && Number.isSafeInteger(one.at) && (one.at as number) >= 0 && typeof one.by === 'string')) return no('top-up')
  if (!Array.isArray(used) || !used.every((one) => thing(one) && typeof one.id === 'string' && USE.test(one.id) && micro(one.micro) && Number.isSafeInteger(one.minor) && (one.minor as number) >= 0)) return no('use')
  for (const list of [topUps, used] as { id: string }[][]) if (new Set(list.map((one) => one.id)).size !== list.length) return no('twice')
  return { ok: true, book: kept as unknown as BillingBook }
}

function configOf(book: BillingBook): ClientBillingConfig {
  if (book.mode === 'managed_cap') return { mode: 'managed_cap', monthlyAllowanceMicroUsd: BigInt(book.cap!.month), dailyCapMicroUsd: book.cap!.day === null ? null : BigInt(book.cap!.day) }
  if (book.mode === 'prepaid_wallet') return { mode: 'prepaid_wallet', autoTopUpThresholdMicroUsd: book.wallet?.at == null ? null : BigInt(book.wallet.at), autoTopUpAmountMicroUsd: book.wallet?.refill == null ? null : BigInt(book.wallet.refill) }
  return { mode: 'byok', hasClientCredential: true, credentialRef: null, allowPlatformPoolFailover: false, dailyCapMicroUsd: null, monthlyCapMicroUsd: null }
}

/** Adds what the house counted since the last look, under the way it pays now. The same book when nothing is new, so looking twice counts once.
 *  `whole`: whoever asks has every job in hand (the server). Then a count that fell is a job somebody threw away: what it cost stays paid, and what
 *  comes next is counted from the lower figure, so throwing jobs away makes nothing free. */
export function meterBook(book: BillingBook, day: string, counted: readonly MonthUse[], microOf: (minor: number) => bigint, whole = false): BillingBook {
  const now = day.slice(0, 7), used = new Map(book.used.map((one) => [one.id, one]))
  let more = false
  for (const { month, minor } of counted) {
    const fresh = minor - book.used.reduce((sum, one) => (one.id.startsWith(month) ? sum + one.minor : sum), 0)
    if (fresh < 0 && whole) {
      let less = -fresh
      for (const one of used.values()) { if (!less || !one.id.startsWith(month)) continue; const take = Math.min(less, one.minor); if (take) { used.set(one.id, { ...one, minor: one.minor - take }); less -= take; more = true } }
    }
    if (!(fresh > 0)) continue
    const id = `${month === now ? day : month}:${book.mode}`, had = used.get(id)
    used.set(id, { id, micro: String(BigInt(had?.micro ?? '0') + microOf(fresh)), minor: (had?.minor ?? 0) + fresh }); more = true
  }
  if (!more) return book
  // The days of a month that is over become one line of that month: the sums stay, the record stays small.
  const out = new Map<string, BookUse>()
  for (const one of used.values()) {
    const { month, mode } = partsOf(one.id), id = month < now ? `${month}:${mode}` : one.id, had = out.get(id)
    out.set(id, had ? { id, micro: String(BigInt(had.micro) + BigInt(one.micro)), minor: had.minor + one.minor } : { ...one, id })
  }
  return { ...book, used: [...out.values()] }
}

export interface BookStand {
  state: BillingLedgerState
  proof: WalletConservationProof
  /** Used beyond the credit there was, by work that was already going. The next top-up pays it first. */
  owedMicroUsd: bigint
  topUpsMicroUsd: bigint
  availableMicroUsd: bigint
}

/** The ledger as it stands on that day. `kept`: put aside for work that goes now. Throws where the sums do not come out. */
export function standOf(book: BillingBook, day: string, kept = 0n): BookStand {
  if (!dayOk(day)) throw new AiBillingError('INVALID_CLOCK', 'day must be YYYY-MM-DD.')
  const at = noon(day)
  let state = registerClientAccount(emptyBillingLedger(), CLIENT, configOf(book))
  if (book.mode === 'prepaid_wallet') for (const one of book.topUps) state = topUpPrepaidWallet(state, { clientId: CLIENT, stripeEventId: one.id, amountMicroUsd: BigInt(one.micro), creditedAtMs: one.at }).state
  const account = state.accounts[CLIENT]!, prepaid = book.mode === 'prepaid_wallet'
  let room = account.totalTopUpsMicroUsd, owed = 0n, settled = 0n
  const reserves: Record<string, ReserveRecord> = {}, byDay: Record<string, bigint> = {}, byMonth: Record<string, bigint> = {}
  const line = (reserveId: string, cost: bigint, status: 'settled' | 'active', dayKey: string, monthKey: string): ReserveRecord =>
    ({ reserveId, clientId: CLIENT, mode: book.mode, model: 'workspace', estimatedCostMicroUsd: cost, settledCostMicroUsd: status === 'settled' ? cost : null, refundedMicroUsd: status === 'settled' ? 0n : null, status, createdAtMs: at, settledAtMs: status === 'settled' ? at : null, dayKey, monthKey })
  for (const one of book.used) {
    const { month, day: on, mode } = partsOf(one.id)
    // What was used under another way of paying was paid that way.
    if (mode !== book.mode) continue
    const whole = BigInt(one.micro), cost = prepaid && whole > room ? room : whole
    if (prepaid) { room -= cost; owed += whole - cost }
    settled += cost; byMonth[month] = (byMonth[month] ?? 0n) + cost
    if (on) byDay[on] = (byDay[on] ?? 0n) + cost
    reserves[one.id] = line(one.id, cost, 'settled', on ?? `${month}-01`, month)
  }
  const held = prepaid && kept > room ? room : kept, month = day.slice(0, 7)
  if (held > 0n) reserves['work-now'] = line('work-now', held, 'active', day, month)
  const next = { ...account, reserves, totalSettledMicroUsd: settled, totalActiveReservesMicroUsd: held, availableMicroUsd: prepaid ? room - held : 0n, settledByDayMicroUsd: byDay, settledByMonthMicroUsd: byMonth, activeReservesByDayMicroUsd: held > 0n ? { [day]: held } : {}, activeReservesByMonthMicroUsd: held > 0n ? { [month]: held } : {} }
  const proof = assertWalletConservation(next)
  return { state: { ...state, accounts: { [CLIENT]: next } }, proof, owedMicroUsd: owed, topUpsMicroUsd: next.totalTopUpsMicroUsd, availableMicroUsd: next.availableMicroUsd }
}
/** The ledger counts in UTC days, the house in its own: noon of the house's day falls on the same date in both. */
export const noon = (day: string) => Date.parse(`${day}T12:00:00Z`)

/** May this book take the place of that one? A payment that is written down keeps its amount, its day and its name, and nothing that cannot be read goes in. Taking a whole payment back is an owner's to do. */
export function mayReplace(was: unknown, now: unknown): boolean {
  if (JSON.stringify(was) === JSON.stringify(now)) return true
  const read = readBook(now); if (!read.ok) return false
  const had = readBook(was), before = new Map(had.ok ? had.book.topUps.map((one) => [one.id, one]) : [])
  return read.book.topUps.every((one) => { const old = before.get(one.id); return !old || (old.micro === one.micro && old.at === one.at && old.by === one.by) })
}

/** May a call of this size start? The ledger's own answer: 402 with its reason, and nothing changed, where it may not. */
export const mayStart = (book: BillingBook, day: string, needs: bigint, kept = 0n): AuthorizeReserveResult =>
  authorizeReserve(standOf(book, day, kept).state, { clientId: CLIENT, reserveId: 'next', model: 'workspace', estimatedCostMicroUsd: needs, nowMs: noon(day) })

/** Writes a payment down. The same reference with the same amount is the same payment; with another amount it is refused. */
export function topUpBook(book: BillingBook, one: { id: string; micro: bigint; at: number; by: string }): { book: BillingBook; again: boolean } {
  const day = new Date(one.at).toISOString().slice(0, 10)
  const got = topUpPrepaidWallet(standOf(book, day).state, { clientId: CLIENT, stripeEventId: one.id, amountMicroUsd: one.micro, creditedAtMs: one.at })
  return got.idempotentReplay ? { book, again: true } : { book: { ...book, topUps: [...book.topUps, { id: got.record.stripeEventId, micro: String(one.micro), at: one.at, by: one.by }] }, again: false }
}

export type WayToPay =
  | { mode: 'byok' }
  | { mode: 'prepaid_wallet'; at: bigint | null; refill: bigint | null }
  | { mode: 'managed_cap'; month: bigint; day: bigint | null }
/** Another way of paying from now on, or other limits on this one. Credit and use stay in the book: whoever comes back to the wallet finds what was left in it. */
export function payBy(book: BillingBook, way: WayToPay): BillingBook {
  const next: BillingBook = { ...book, mode: way.mode, ...(way.mode === 'prepaid_wallet' ? { wallet: { at: way.at === null ? null : String(way.at), refill: way.refill === null ? null : String(way.refill) } } : way.mode === 'managed_cap' ? { cap: { month: String(way.month), day: way.day === null ? null : String(way.day) } } : {}) }
  registerClientAccount(emptyBillingLedger(), CLIENT, configOf(next))
  return next
}
