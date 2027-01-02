// origin: siso build. Operational resource stock & vendor credit watch across multi-tenant client boxes.
// Tracks three operational resource classes without leaking secrets, keys, emails, or IP addresses:
//   1. `pool`    clean unallocated resources (e.g. proxy/exit IPs, dedicated slots) minus waiting demand.
//   2. `balance` prepaid vendor credit balance minus renewals due within a rolling window (integer minor units only).
//   3. `quota`   metered API credits (e.g. KYC, SMS, WhatsApp) with optional monthly tries fallback and fail-loud `unverified`.
// Pure TypeScript, zero external dependencies, strict per-tenant isolation, bilingual (`Two` `[en, vi]`).
import type { Two } from '../keys/services.ts'
import { clean } from './clean.ts'
import type { Alarm, Level } from './level.ts'

export const DEFAULT_REPEAT_MS = 6 * 3_600_000
export const DEFAULT_WINDOW_DAYS = 7

export type StockKind = 'pool' | 'balance' | 'quota'
export type StockStatus = 'ok' | 'short' | 'unread' | 'unverified'

interface StockBase {
  readonly id: string
  readonly tenantId: string
  readonly label: Two
  readonly page?: string
  readonly actionHint?: Two
}

/** Clean pool stock (e.g. exit IPs, clean phone numbers, dedicated slots). Reserved & test-only items never count as clean. */
export interface ResourcePoolReading extends StockBase {
  readonly kind: 'pool'
  /** Singular/plural unit name, e.g. `['address', 'địa chỉ']`. */
  readonly unit: Two
  /** Resources ready for a new live assignment (excluding reserved and test-only items). */
  readonly clean: number
  /** Total unretired resources in the pool (for context only). */
  readonly total: number
  /** Live assignments currently waiting for a resource. */
  readonly waiting: number
  /** Optional reserve headroom above `0` (`clean - waiting < minSpare` triggers alert). Defaults to `0`. */
  readonly minSpare?: number
  /** Informational count excluded from `clean`. */
  readonly reserved?: number
  /** Informational count excluded from `clean`. */
  readonly testOnly?: number
}

/** Prepaid vendor credit balance compared against renewals due within `windowDays`. Integer minor units only. */
export interface VendorBalanceReading extends StockBase {
  readonly kind: 'balance'
  readonly currencySymbol?: string
  /** Current balance in integer minor units (e.g. cents). */
  readonly balanceCents: number
  /** Total renewals due inside `windowDays` in integer minor units. */
  readonly dueWithinWindowCents: number
  /** Rolling renewal horizon in days. Defaults to `7`. */
  readonly windowDays?: number
  /** Soonest renewal date inside the window (`YYYY-MM-DD`). */
  readonly dueOn?: string | null
  /** Soonest renewal date overall (`YYYY-MM-DD`). */
  readonly nextRenewalOn?: string | null
  /** Optional reserve margin left after paying due renewals. Defaults to `0`. */
  readonly minLeftCents?: number
}

/** Metered credit / quota balance (e.g. KYC checks, SMS/WhatsApp credits) with optional fallback usage count. */
export interface MeteredQuotaReading extends StockBase {
  readonly kind: 'quota'
  readonly unit: Two
  /** Live remaining credit in integer minor units, when the vendor balance API answered. */
  readonly balanceCents?: number
  /** Alert threshold in integer minor units (required when using `balanceCents`). */
  readonly minBalanceCents?: number
  /** Optional per-unit cost in integer minor units to estimate remaining checks. */
  readonly unitCostCents?: number
  readonly currencySymbol?: string
  /** Fallback monthly usage counter when the live balance endpoint is unavailable. */
  readonly triesThisMonth?: number
  /** Alert when `triesThisMonth > maxTries`. */
  readonly maxTries?: number
  /** Safe reason why the fallback counter or unverified state was used. */
  readonly fallbackReason?: string
}

/** Reader failure: a watch that cannot read MUST alert rather than stay silent. */
export interface UnreadStockReading extends StockBase {
  readonly kind: StockKind
  readonly error: string
}

/** Neither live balance nor fallback counter could be verified. */
export interface UnverifiedStockReading extends StockBase {
  readonly kind: StockKind
  readonly unverified: string
}

export type StockReading =
  | ResourcePoolReading
  | VendorBalanceReading
  | MeteredQuotaReading
  | UnreadStockReading
  | UnverifiedStockReading

export interface StockProblem {
  readonly key: string
  readonly tenantId: string
  readonly itemId: string
  readonly status: 'short' | 'unread' | 'unverified'
  readonly level: Level
  readonly alarm: Alarm
  readonly title: Two
  readonly message: Two
  readonly page: string
}

export interface StockEvaluation {
  readonly key: string
  readonly tenantId: string
  readonly itemId: string
  readonly kind: StockKind
  readonly status: StockStatus
  readonly label: Two
  readonly summary: Two
  readonly page: string
  readonly problem?: StockProblem
}

export interface StockPage {
  readonly key: string
  readonly tenantId: string
  readonly itemId: string
  readonly title: Two
  readonly message: Two
  readonly level: Level
  readonly priority: number
  readonly page: string
}

export interface StockAlertState {
  readonly paged: Record<string, number>
}

export interface StockReader {
  readonly id: string
  readonly tenantId: string
  readonly kind: StockKind
  readonly label: Two
  readonly page?: string
  readonly read: (now: number) => Promise<StockReading>
}

export interface StockWatchResult {
  readonly ranAt: number
  readonly evaluations: StockEvaluation[]
  readonly pages: StockPage[]
  readonly sentKeys: string[]
  readonly failedKeys: string[]
  readonly state: StockAlertState
}

export interface StockRaisingEntry {
  readonly kind: Alarm
  readonly name: Two
  readonly line: Two
  readonly page: string
  readonly since: number
}

const VALID_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/i
const IPV4_RE = /\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g
const LONG_TOKEN_RE = /\b[A-Za-z0-9_-]{24,}\b/g
const MAX_TEXT = 200

function assertId(value: string, label: string): string {
  const trimmed = value.trim()
  if (!trimmed || !VALID_ID.test(trimmed)) {
    throw new Error(`Invalid ${label}: must be 1-64 characters [a-zA-Z0-9._-]`)
  }
  return trimmed
}

function assertInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value)) throw new Error(`${label} must be a safe integer`)
  return value
}

/** Unique composite key scoped to tenant + item so tenants never collide or suppress each other's alerts. */
export function stockKey(tenantId: string, itemId: string): string {
  return `${assertId(tenantId, 'tenantId')}:${assertId(itemId, 'itemId')}`
}

/** Scrubs secrets, emails, IPv4 addresses (with optional ports), and long machine tokens from stock messages. */
export function safeStockText(raw: unknown): string {
  return clean(raw)
    .replace(IPV4_RE, '<address>')
    .replace(LONG_TOKEN_RE, '<token>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEXT)
}

/** Parses a decimal currency string into whole integer minor units, rounded DOWN so a balance is never overstated. */
export function parseMinorUnits(text: string): number {
  const match = /^(\d{1,9})(?:\.(\d+))?$/.exec(String(text).trim())
  if (!match) throw new Error('Amount must be a non-negative decimal string')
  const whole = Number(match[1])
  const frac = (match[2] ?? '').padEnd(2, '0').slice(0, 2)
  return whole * 100 + Number(frac)
}

/** Formats integer minor units as a display string (e.g. `10` -> `"$0.10"`, `-525` -> `"-$5.25"`). */
export function formatMinorUnits(cents: number, symbol = '$'): string {
  const whole = assertInteger(cents, 'minorUnits')
  const abs = Math.abs(whole)
  const major = Math.floor(abs / 100)
  const minor = String(abs % 100).padStart(2, '0')
  return `${whole < 0 ? '-' : ''}${symbol}${major}.${minor}`
}

function formatDay(iso: string | null | undefined): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]}`
}

function pluralEn(count: number, word: string): string {
  if (count === 1) return `1 ${word}`
  if (word.endsWith('s') || word.endsWith('x') || word.endsWith('ch') || word.endsWith('sh')) return `${count} ${word}es`
  return `${count} ${word}s`
}

function isUnread(reading: StockReading): reading is UnreadStockReading {
  return 'error' in reading
}

function isUnverified(reading: StockReading): reading is UnverifiedStockReading {
  return 'unverified' in reading
}

function makeProblem(
  reading: StockBase,
  status: 'short' | 'unread' | 'unverified',
  level: Level,
  alarm: Alarm,
  title: Two,
  message: Two,
): StockProblem {
  const page = reading.page ?? 'settings/runs'
  return {
    key: stockKey(reading.tenantId, reading.id),
    tenantId: reading.tenantId,
    itemId: reading.id,
    status,
    level,
    alarm,
    title,
    message,
    page,
  }
}

function evaluatePool(reading: ResourcePoolReading): StockEvaluation {
  const key = stockKey(reading.tenantId, reading.id)
  const page = reading.page ?? 'settings/runs'
  const cleanCount = assertInteger(reading.clean, 'clean')
  const totalCount = assertInteger(reading.total, 'total')
  const waitingCount = assertInteger(reading.waiting, 'waiting')
  const minSpare = assertInteger(reading.minSpare ?? 0, 'minSpare')
  if (cleanCount < 0 || totalCount < 0 || waitingCount < 0 || minSpare < 0) {
    throw new Error('Pool counts must be non-negative integers')
  }
  const spare = cleanCount - waitingCount
  const summary: Two = [
    `${spare} spare after ${waitingCount} waiting (${cleanCount} clean of ${totalCount} ${reading.unit[0]}; alerts under ${minSpare})`,
    `Còn dư ${spare} sau ${waitingCount} đang chờ (${cleanCount} sạch trên ${totalCount} ${reading.unit[1]}; cảnh báo dưới ${minSpare})`,
  ]
  if (spare >= minSpare) {
    return { key, tenantId: reading.tenantId, itemId: reading.id, kind: 'pool', status: 'ok', label: reading.label, summary, page }
  }
  const short = minSpare - spare
  const hint: Two = reading.actionHint ?? ['Add capacity or retire unused items.', 'Thêm tài nguyên hoặc thu hồi mục không dùng.']
  const title: Two = spare >= 0
    ? [
      `${reading.label[0]}: ${pluralEn(cleanCount, reading.unit[0])} clean, ${spare} spare under ${minSpare}`,
      `${reading.label[1]}: còn ${cleanCount} ${reading.unit[1]} sạch, dư ${spare} dưới mức ${minSpare}`,
    ]
    : [
      `${reading.label[0]}: ${waitingCount} waiting, ${pluralEn(cleanCount, reading.unit[0])} clean`,
      `${reading.label[1]}: ${waitingCount} đang chờ, chỉ có ${cleanCount} ${reading.unit[1]} sạch`,
    ]
  const message: Two = spare >= 0
    ? [
      `${cleanCount} of ${totalCount} unretired ${reading.unit[0]} are clean and ${waitingCount} are waiting, leaving ${spare} spare under the ${minSpare} target (short by ${short}). ${hint[0]}`,
      `${cleanCount} trên ${totalCount} ${reading.unit[1]} đang sạch và ${waitingCount} đang chờ, còn dư ${spare} dưới mục tiêu ${minSpare} (thiếu ${short}). ${hint[1]}`,
    ]
    : [
      `${waitingCount} waiting for a clean ${reading.unit[0]} and only ${cleanCount} of ${totalCount} are clean, so ${short} cannot be assigned. ${hint[0]}`,
      `${waitingCount} đang chờ ${reading.unit[1]} sạch nhưng chỉ có ${cleanCount} trên ${totalCount} sạch, nên thiếu ${short}. ${hint[1]}`,
    ]
  return {
    key,
    tenantId: reading.tenantId,
    itemId: reading.id,
    kind: 'pool',
    status: 'short',
    label: reading.label,
    summary,
    page,
    problem: makeProblem(reading, 'short', spare < 0 ? 'now' : 'morning', 'jobs', title, message),
  }
}

function evaluateBalance(reading: VendorBalanceReading): StockEvaluation {
  const key = stockKey(reading.tenantId, reading.id)
  const page = reading.page ?? 'settings/runs'
  const symbol = reading.currencySymbol ?? '$'
  const balance = assertInteger(reading.balanceCents, 'balanceCents')
  const due = assertInteger(reading.dueWithinWindowCents, 'dueWithinWindowCents')
  const minLeft = assertInteger(reading.minLeftCents ?? 0, 'minLeftCents')
  const windowDays = assertInteger(reading.windowDays ?? DEFAULT_WINDOW_DAYS, 'windowDays')
  if (due < 0 || minLeft < 0 || windowDays < 1) {
    throw new Error('Renewal due amount and margin must be non-negative and windowDays >= 1')
  }
  const left = balance - due
  const nextText = formatDay(reading.nextRenewalOn)
  const dueText = formatDay(reading.dueOn) ?? `within ${windowDays} days`
  const summary: Two = [
    `${formatMinorUnits(left, symbol)} left after ${formatMinorUnits(due, symbol)} due in ${windowDays}d (balance ${formatMinorUnits(balance, symbol)}${nextText ? `; next ${nextText}` : ''}; alerts under ${formatMinorUnits(minLeft, symbol)})`,
    `Còn lại ${formatMinorUnits(left, symbol)} sau ${formatMinorUnits(due, symbol)} đến hạn trong ${windowDays} ngày (số dư ${formatMinorUnits(balance, symbol)}; cảnh báo dưới ${formatMinorUnits(minLeft, symbol)})`,
  ]
  if (left >= minLeft) {
    return { key, tenantId: reading.tenantId, itemId: reading.id, kind: 'balance', status: 'ok', label: reading.label, summary, page }
  }
  const hint: Two = reading.actionHint ?? ['Top up the vendor balance.', 'Nạp thêm số dư nhà cung cấp.']
  const title: Two = left >= 0
    ? [
      `${reading.label[0]}: ${formatMinorUnits(left, symbol)} left after renewals, under ${formatMinorUnits(minLeft, symbol)}`,
      `${reading.label[1]}: còn ${formatMinorUnits(left, symbol)} sau gia hạn, dưới mức ${formatMinorUnits(minLeft, symbol)}`,
    ]
    : [
      `${reading.label[0]}: ${formatMinorUnits(-left, symbol)} short for renewals by ${dueText}`,
      `${reading.label[1]}: thiếu ${formatMinorUnits(-left, symbol)} cho gia hạn đến ${dueText}`,
    ]
  const needed = minLeft - left
  const message: Two = left >= 0
    ? [
      `Balance ${formatMinorUnits(balance, symbol)} covers ${formatMinorUnits(due, symbol)} due within ${windowDays} days and leaves ${formatMinorUnits(left, symbol)}, under the ${formatMinorUnits(minLeft, symbol)} margin. Top up by at least ${formatMinorUnits(needed, symbol)}. ${hint[0]}`,
      `Số dư ${formatMinorUnits(balance, symbol)} đủ trả ${formatMinorUnits(due, symbol)} trong ${windowDays} ngày nhưng chỉ còn ${formatMinorUnits(left, symbol)}, dưới mức dự phòng ${formatMinorUnits(minLeft, symbol)}. Cần nạp ít nhất ${formatMinorUnits(needed, symbol)}. ${hint[1]}`,
    ]
    : [
      `Balance ${formatMinorUnits(balance, symbol)} cannot cover ${formatMinorUnits(due, symbol)} due within ${windowDays} days (first on ${dueText}): ${formatMinorUnits(-left, symbol)} short. Top up by at least ${formatMinorUnits(-left, symbol)}. ${hint[0]}`,
      `Số dư ${formatMinorUnits(balance, symbol)} không đủ trả ${formatMinorUnits(due, symbol)} trong ${windowDays} ngày (đầu tiên ngày ${dueText}): thiếu ${formatMinorUnits(-left, symbol)}. Cần nạp ít nhất ${formatMinorUnits(-left, symbol)}. ${hint[1]}`,
    ]
  return {
    key,
    tenantId: reading.tenantId,
    itemId: reading.id,
    kind: 'balance',
    status: 'short',
    label: reading.label,
    summary,
    page,
    problem: makeProblem(reading, 'short', left < 0 ? 'now' : 'morning', 'jobs', title, message),
  }
}

function evaluateQuota(reading: MeteredQuotaReading): StockEvaluation {
  const key = stockKey(reading.tenantId, reading.id)
  const page = reading.page ?? 'settings/runs'
  const symbol = reading.currencySymbol ?? '$'
  const hint: Two = reading.actionHint ?? ['Top up the vendor credit balance.', 'Nạp thêm tín dụng nhà cung cấp.']

  if (reading.balanceCents !== undefined) {
    const balance = assertInteger(reading.balanceCents, 'balanceCents')
    const minBalance = assertInteger(reading.minBalanceCents ?? 0, 'minBalanceCents')
    const unitCost = reading.unitCostCents !== undefined ? assertInteger(reading.unitCostCents, 'unitCostCents') : undefined
    const est = unitCost && unitCost > 0 ? Math.max(0, Math.floor(balance / unitCost)) : undefined
    const estText = est !== undefined ? ` (about ${pluralEn(est, reading.unit[0])} left)` : ''
    const summary: Two = [
      `${formatMinorUnits(balance, symbol)} credit remaining${est !== undefined ? ` (~${pluralEn(est, reading.unit[0])})` : ''} (alerts under ${formatMinorUnits(minBalance, symbol)})`,
      `Còn ${formatMinorUnits(balance, symbol)} tín dụng${est !== undefined ? ` (~${est} ${reading.unit[1]})` : ''} (cảnh báo dưới ${formatMinorUnits(minBalance, symbol)})`,
    ]
    if (balance >= minBalance) {
      return { key, tenantId: reading.tenantId, itemId: reading.id, kind: 'quota', status: 'ok', label: reading.label, summary, page }
    }
    const title: Two = [
      `${reading.label[0]}: credit low (${formatMinorUnits(balance, symbol)})`,
      `${reading.label[1]}: tín dụng thấp (${formatMinorUnits(balance, symbol)})`,
    ]
    const message: Two = [
      `Credit is ${formatMinorUnits(balance, symbol)}, under ${formatMinorUnits(minBalance, symbol)}${estText}. ${hint[0]}`,
      `Tín dụng còn ${formatMinorUnits(balance, symbol)}, dưới mức ${formatMinorUnits(minBalance, symbol)}${est !== undefined ? ` (khoảng ${est} ${reading.unit[1]})` : ''}. ${hint[1]}`,
    ]
    return {
      key,
      tenantId: reading.tenantId,
      itemId: reading.id,
      kind: 'quota',
      status: 'short',
      label: reading.label,
      summary,
      page,
      problem: makeProblem(reading, 'short', balance <= 0 ? 'now' : 'morning', 'jobs', title, message),
    }
  }

  if (reading.triesThisMonth !== undefined && reading.maxTries !== undefined) {
    const tries = assertInteger(reading.triesThisMonth, 'triesThisMonth')
    const maxTries = assertInteger(reading.maxTries, 'maxTries')
    const why = reading.fallbackReason ? safeStockText(reading.fallbackReason) : 'balance API unavailable'
    const summary: Two = [
      `${pluralEn(tries, reading.unit[0])} used this month (fallback: ${why}; alerts past ${maxTries})`,
      `Đã dùng ${tries} ${reading.unit[1]} trong tháng (dự phòng: ${why}; cảnh báo trên ${maxTries})`,
    ]
    if (tries <= maxTries) {
      return { key, tenantId: reading.tenantId, itemId: reading.id, kind: 'quota', status: 'ok', label: reading.label, summary, page }
    }
    const title: Two = [
      `${reading.label[0]}: ${pluralEn(tries, reading.unit[0])} used this month`,
      `${reading.label[1]}: đã dùng ${tries} ${reading.unit[1]} tháng này`,
    ]
    const message: Two = [
      `Usage reached ${tries}, past the ${maxTries} monthly limit (${why}). ${hint[0]}`,
      `Đã dùng ${tries}, vượt ngưỡng ${maxTries}/tháng (${why}). ${hint[1]}`,
    ]
    return {
      key,
      tenantId: reading.tenantId,
      itemId: reading.id,
      kind: 'quota',
      status: 'short',
      label: reading.label,
      summary,
      page,
      problem: makeProblem(reading, 'short', 'morning', 'jobs', title, message),
    }
  }

  const reason = reading.fallbackReason ? safeStockText(reading.fallbackReason) : 'no balance or fallback counter available'
  const summary: Two = [
    `UNVERIFIED (${reason})`,
    `CHƯA XÁC MINH (${reason})`,
  ]
  return {
    key,
    tenantId: reading.tenantId,
    itemId: reading.id,
    kind: 'quota',
    status: 'unverified',
    label: reading.label,
    summary,
    page,
    problem: makeProblem(
      reading,
      'unverified',
      'morning',
      'arrive',
      [`Cannot verify ${reading.label[0]}`, `Không xác minh được ${reading.label[1]}`],
      [`${reason}. Until it reads, this credit is not watched.`, `${reason}. Khi chưa đọc được, hạn mức này không được giám sát.`],
    ),
  }
}

/** Evaluates one tenant-scoped stock reading. Unread and unverified readings always produce an actionable problem. */
export function evaluateStockItem(reading: StockReading): StockEvaluation {
  const key = stockKey(reading.tenantId, reading.id)
  const page = reading.page ?? 'settings/runs'
  if (isUnread(reading)) {
    const error = safeStockText(reading.error) || 'reader failed'
    return {
      key,
      tenantId: reading.tenantId,
      itemId: reading.id,
      kind: reading.kind,
      status: 'unread',
      label: reading.label,
      summary: [`UNREAD (${error})`, `KHÔNG ĐỌC ĐƯỢC (${error})`],
      page,
      problem: makeProblem(
        reading,
        'unread',
        'morning',
        'arrive',
        [`Cannot read ${reading.label[0]}`, `Không đọc được ${reading.label[1]}`],
        [`${error}. Until it reads, this stock is not watched.`, `${error}. Khi chưa đọc được, tồn kho này không được giám sát.`],
      ),
    }
  }
  if (isUnverified(reading)) {
    const reason = safeStockText(reading.unverified) || 'source unverified'
    return {
      key,
      tenantId: reading.tenantId,
      itemId: reading.id,
      kind: reading.kind,
      status: 'unverified',
      label: reading.label,
      summary: [`UNVERIFIED (${reason})`, `CHƯA XÁC MINH (${reason})`],
      page,
      problem: makeProblem(
        reading,
        'unverified',
        'morning',
        'arrive',
        [`Cannot verify ${reading.label[0]}`, `Không xác minh được ${reading.label[1]}`],
        [`${reason}. Until it reads, this stock is not watched.`, `${reason}. Khi chưa đọc được, tồn kho này không được giám sát.`],
      ),
    }
  }
  if (reading.kind === 'pool') return evaluatePool(reading)
  if (reading.kind === 'balance') return evaluateBalance(reading)
  return evaluateQuota(reading)
}

/** Returns pages due now under per-`(tenantId, itemId)` cooldown throttling. Does not mutate `state`. */
export function decideStockPages(
  state: StockAlertState,
  evaluations: readonly StockEvaluation[],
  now: number,
  repeatEveryMs = DEFAULT_REPEAT_MS,
): StockPage[] {
  const pages: StockPage[] = []
  for (const evaluation of evaluations) {
    const problem = evaluation.problem
    if (!problem) continue
    const lastPaged = state.paged[problem.key]
    if (lastPaged !== undefined && now - lastPaged < repeatEveryMs) continue
    pages.push({
      key: problem.key,
      tenantId: problem.tenantId,
      itemId: problem.itemId,
      title: problem.title,
      message: [
        `${problem.message[0]} Paged at most every ${Math.round(repeatEveryMs / 3_600_000)} h while it lasts.`,
        `${problem.message[1]} Chỉ cảnh báo tối đa ${Math.round(repeatEveryMs / 3_600_000)} giờ một lần khi còn thiếu.`,
      ],
      level: problem.level,
      priority: problem.level === 'now' ? 5 : 4,
      page: problem.page,
    })
  }
  return pages
}

/** Records a delivered page timestamp. Call ONLY after delivery succeeds so undelivered alerts retry on the next run. */
export function markStockPageSent(state: StockAlertState, key: string, now: number): StockAlertState {
  return { paged: { ...state.paged, [key]: now } }
}

/** Returns only evaluations belonging to `tenantId` so callers cannot leak state across tenants. */
export function filterTenantEvaluations(evaluations: readonly StockEvaluation[], tenantId: string): StockEvaluation[] {
  const id = assertId(tenantId, 'tenantId')
  return evaluations.filter((entry) => entry.tenantId === id)
}

/** Converts active stock problems into `openWatch({ quiet })` entries under the `feed.stock.` prefix. */
export function stockToWatchRaisings(
  evaluations: readonly StockEvaluation[],
  now: number,
): Map<string, StockRaisingEntry> {
  const out = new Map<string, StockRaisingEntry>()
  for (const evaluation of evaluations) {
    const problem = evaluation.problem
    if (!problem) continue
    out.set(`feed.stock.${problem.tenantId}.${problem.itemId}`, {
      kind: problem.alarm,
      name: problem.title,
      line: problem.message,
      page: problem.page,
      since: now,
    })
  }
  return out
}

/**
 * Runs all configured tenant-scoped readers in isolation, evaluates every item, dispatches throttled pages,
 * and updates cooldown marks ONLY for pages whose delivery returned `true`.
 */
export async function runStockWatch(opts: {
  readonly readers: readonly StockReader[]
  readonly state?: StockAlertState
  readonly now?: number
  readonly repeatEveryMs?: number
  readonly send: (page: StockPage) => Promise<boolean>
}): Promise<StockWatchResult> {
  const now = opts.now ?? Date.now()
  const repeatEveryMs = opts.repeatEveryMs ?? DEFAULT_REPEAT_MS
  const evaluations: StockEvaluation[] = []

  for (const reader of opts.readers) {
    let reading: StockReading
    try {
      const candidate = await reader.read(now)
      if (candidate.tenantId !== reader.tenantId || candidate.id !== reader.id) {
        reading = {
          id: reader.id,
          tenantId: reader.tenantId,
          kind: reader.kind,
          label: reader.label,
          page: reader.page,
          error: 'reader returned mismatched tenant or item id',
        }
      } else {
        reading = candidate
      }
    } catch (error) {
      reading = {
        id: reader.id,
        tenantId: reader.tenantId,
        kind: reader.kind,
        label: reader.label,
        page: reader.page,
        error: safeStockText(error),
      }
    }
    evaluations.push(evaluateStockItem(reading))
  }

  let nextState: StockAlertState = { paged: { ...(opts.state?.paged ?? {}) } }
  const pages = decideStockPages(nextState, evaluations, now, repeatEveryMs)
  const sentKeys: string[] = []
  const failedKeys: string[] = []

  for (const page of pages) {
    let ok = false
    try {
      ok = (await opts.send(page)) === true
    } catch {
      ok = false
    }
    if (ok) {
      nextState = markStockPageSent(nextState, page.key, now)
      sentKeys.push(page.key)
    } else {
      failedKeys.push(page.key)
    }
  }

  return { ranAt: now, evaluations, pages, sentKeys, failedKeys, state: nextState }
}
