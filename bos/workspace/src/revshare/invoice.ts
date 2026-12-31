// Pure period revenue-share invoice calculator with strict integer money and FX freshness.
import {
  assertClockMs,
  assertCurrency,
  assertNonNegativeMinor,
  convertAmountMinor,
  divideRoundBigInt,
  resolveFxRate,
  validateFxPolicy,
  validateFxQuote,
} from './fx.ts'
import {
  BPS_DENOMINATOR,
  MAX_SHARE_BPS,
  RevshareError,
  type AppliedFxRate,
  type InvoicePeriod,
  type IssueRevshareInvoiceInput,
  type RevshareCurrencySummary,
  type RevshareInvoice,
  type RevshareInvoiceLine,
  type SettledSaleInput,
} from './model.ts'

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/

function assertIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw new RevshareError('INVALID_INPUT', `${field} must be a valid identifier`)
  }
  return value
}

function validatePeriod(period: InvoicePeriod): InvoicePeriod {
  if (!period || typeof period !== 'object') {
    throw new RevshareError('INVALID_PERIOD', 'period is required')
  }
  const startMs = assertClockMs(period.startMs, 'period.startMs')
  const endMs = assertClockMs(period.endMs, 'period.endMs')
  if (startMs >= endMs) {
    throw new RevshareError('INVALID_PERIOD', 'period.startMs must be strictly less than period.endMs')
  }
  return Object.freeze({ startMs, endMs })
}

export function assertShareBps(shareBps: unknown): number {
  if (typeof shareBps !== 'number' || !Number.isSafeInteger(shareBps) || shareBps < 0 || shareBps > MAX_SHARE_BPS) {
    throw new RevshareError('INVALID_SHARE_BPS', `shareBps must be an integer in 0..${MAX_SHARE_BPS}`)
  }
  return shareBps
}

/**
 * Convenience helper to filter a raw ledger of sales down to settled sales inside `[startMs, endMs)`.
 */
export function selectSettledPeriodSales(
  sales: readonly SettledSaleInput[],
  period: InvoicePeriod,
): readonly SettledSaleInput[] {
  const validPeriod = validatePeriod(period)
  return Object.freeze(
    sales.filter(
      (sale) =>
        sale.status === 'settled' &&
        sale.settledAtMs >= validPeriod.startMs &&
        sale.settledAtMs < validPeriod.endMs,
    ),
  )
}

interface PendingLine {
  readonly saleId: string
  readonly settledAtMs: number
  readonly sourceCurrency: string
  readonly sourceAmountMinor: bigint
  readonly convertedGrossMinor: bigint
  readonly fx: AppliedFxRate
  readonly description?: string
}

/**
 * Allocates `totalShareMinor` across lines using exact largest-remainder allocation with
 * deterministic lexical `saleId` tie-breaking so line sums ALWAYS equal `totalShareMinor`.
 */
function allocateLineShares(
  pending: readonly PendingLine[],
  shareBpsBig: bigint,
  totalShareMinor: bigint,
): readonly bigint[] {
  if (pending.length === 0) return []
  if (shareBpsBig === 0n || totalShareMinor === 0n) {
    return pending.map(() => 0n)
  }

  const shares: bigint[] = []
  const remainders: { readonly index: number; readonly saleId: string; readonly remainder: bigint }[] = []
  let floorSum = 0n

  for (let i = 0; i < pending.length; i += 1) {
    const line = pending[i]!
    const exactNum = line.convertedGrossMinor * shareBpsBig
    const base = exactNum / BPS_DENOMINATOR
    const rem = exactNum % BPS_DENOMINATOR
    shares.push(base)
    floorSum += base
    remainders.push({ index: i, saleId: line.saleId, remainder: rem })
  }

  let left = totalShareMinor - floorSum
  if (left > 0n) {
    remainders.sort((a, b) => {
      if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1
      return a.saleId.localeCompare(b.saleId)
    })
    for (const item of remainders) {
      if (left <= 0n) break
      shares[item.index] = shares[item.index]! + 1n
      left -= 1n
    }
  }

  return shares
}

/**
 * Calculates and issues an immutable period revenue-share invoice in `invoiceCurrency`.
 *
 * Fails closed when:
 * - any sale is unsettled or outside `[period.startMs, period.endMs)`,
 * - any money amount is negative or not a safe integer `bigint`,
 * - `shareBps` is outside `0..10000`,
 * - any required FX quote is missing, currency-mismatched, non-positive, future-dated,
 *   ambiguous, or strictly older than `fxPolicy.maxAgeMs`.
 */
export function issueRevshareInvoice(input: IssueRevshareInvoiceInput): RevshareInvoice {
  const invoiceId = assertIdentifier(input.invoiceId, 'invoiceId')
  const partnerId = assertIdentifier(input.partnerId, 'partnerId')
  const period = validatePeriod(input.period)
  const issuedAtMs = assertClockMs(input.issuedAtMs, 'issuedAtMs')
  const invoiceCurrency = assertCurrency(input.invoiceCurrency, 'invoiceCurrency')
  const shareBps = assertShareBps(input.shareBps)
  const { maxAgeMs, roundingMode } = validateFxPolicy(input.fxPolicy)

  if (!Array.isArray(input.sales)) {
    throw new RevshareError('INVALID_INPUT', 'sales must be an array')
  }
  if (!Array.isArray(input.fxQuotes)) {
    throw new RevshareError('FX_RATE_MISSING', 'fxQuotes must be an array')
  }

  // Validate every supplied FX quote structurally so malformed/non-positive quotes never slip past.
  const validatedQuotes = input.fxQuotes.map((q) => validateFxQuote(q))

  const seenSaleIds = new Set<string>()
  const fxCache = new Map<string, AppliedFxRate>()
  const pending: PendingLine[] = []
  let totalConvertedGrossMinor = 0n

  for (const sale of input.sales) {
    const saleId = assertIdentifier(sale?.saleId, 'sale.saleId')
    if (seenSaleIds.has(saleId)) {
      throw new RevshareError('DUPLICATE_SALE_ID', `duplicate saleId "${saleId}" in invoice`)
    }
    seenSaleIds.add(saleId)

    if (sale.status !== 'settled') {
      throw new RevshareError(
        'UNSETTLED_SALE',
        `sale "${saleId}" has status "${String(sale.status)}" and cannot be invoiced`,
      )
    }

    const settledAtMs = assertClockMs(sale.settledAtMs, `sale.${saleId}.settledAtMs`)
    if (settledAtMs < period.startMs || settledAtMs >= period.endMs) {
      throw new RevshareError(
        'SALE_OUTSIDE_PERIOD',
        `sale "${saleId}" settledAtMs (${settledAtMs}) falls outside [${period.startMs}, ${period.endMs})`,
      )
    }

    const sourceCurrency = assertCurrency(sale.currency, `sale.${saleId}.currency`)
    const sourceAmountMinor = assertNonNegativeMinor(sale.netAmountMinor, `sale.${saleId}.netAmountMinor`)

    let description: string | undefined
    if (sale.description !== undefined) {
      if (typeof sale.description !== 'string' || sale.description.length > 300 || CONTROL_CHAR_RE.test(sale.description)) {
        throw new RevshareError('INVALID_INPUT', `sale "${saleId}" description is invalid`)
      }
      description = sale.description.trim()
    }

    let fx = fxCache.get(sourceCurrency)
    if (!fx) {
      fx = resolveFxRate(validatedQuotes, sourceCurrency, invoiceCurrency, issuedAtMs, maxAgeMs)
      fxCache.set(sourceCurrency, fx)
    }

    const convertedGrossMinor = convertAmountMinor(sourceAmountMinor, fx, roundingMode)
    totalConvertedGrossMinor += convertedGrossMinor

    pending.push({
      saleId,
      settledAtMs,
      sourceCurrency,
      sourceAmountMinor,
      convertedGrossMinor,
      fx,
      ...(description !== undefined ? { description } : {}),
    })
  }

  const shareBpsBig = BigInt(shareBps)
  const totalShareMinor = divideRoundBigInt(
    totalConvertedGrossMinor * shareBpsBig,
    BPS_DENOMINATOR,
    roundingMode,
  )

  const lineShares = allocateLineShares(pending, shareBpsBig, totalShareMinor)
  const lines: RevshareInvoiceLine[] = pending.map((item, idx) =>
    Object.freeze({
      saleId: item.saleId,
      settledAtMs: item.settledAtMs,
      sourceCurrency: item.sourceCurrency,
      sourceAmountMinor: item.sourceAmountMinor,
      invoiceCurrency,
      convertedGrossMinor: item.convertedGrossMinor,
      shareBps,
      shareAmountMinor: lineShares[idx]!,
      fx: item.fx,
      ...(item.description !== undefined ? { description: item.description } : {}),
    }),
  )

  const summaryMap = new Map<
    string,
    {
      saleCount: number
      sourceGrossMinor: bigint
      convertedGrossMinor: bigint
      shareAmountMinor: bigint
      fx: AppliedFxRate
    }
  >()
  for (const line of lines) {
    let bucket = summaryMap.get(line.sourceCurrency)
    if (!bucket) {
      bucket = {
        saleCount: 0,
        sourceGrossMinor: 0n,
        convertedGrossMinor: 0n,
        shareAmountMinor: 0n,
        fx: line.fx,
      }
      summaryMap.set(line.sourceCurrency, bucket)
    }
    bucket.saleCount += 1
    bucket.sourceGrossMinor += line.sourceAmountMinor
    bucket.convertedGrossMinor += line.convertedGrossMinor
    bucket.shareAmountMinor += line.shareAmountMinor
  }

  const byCurrency: readonly RevshareCurrencySummary[] = Object.freeze(
    [...summaryMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([sourceCurrency, bucket]) => Object.freeze({ sourceCurrency, ...bucket })),
  )

  return Object.freeze({
    invoiceId,
    partnerId,
    period,
    issuedAtMs,
    invoiceCurrency,
    shareBps,
    roundingMode,
    maxFxAgeMs: maxAgeMs,
    saleCount: lines.length,
    totalConvertedGrossMinor,
    totalShareMinor,
    lines: Object.freeze(lines),
    byCurrency,
  })
}
