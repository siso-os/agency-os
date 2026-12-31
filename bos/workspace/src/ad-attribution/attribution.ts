// Pure chat-inbox ad_id attribution join to settled retail invoices, ROAS/CPA calculation,
// and marketing-vs-sales commission split with returning-buyer policy and integer-exact bps math.
import {
  assertAdChannel,
  assertIdentifier,
  assertIsoCurrency,
  assertNonNegativeMinor,
  parseIsoTimestampMs,
  rollupAdSpend,
} from './ingestion.ts'
import {
  AdAttributionError,
  BPS_DENOMINATOR,
  INVOICE_STATUSES,
  MAX_BPS,
  MS_PER_DAY,
  type AdChannel,
  type AdPerformanceRow,
  type AdSpendLedgerState,
  type AttributedInvoiceRecord,
  type AttributionCategory,
  type AttributionPolicy,
  type AttributionReport,
  type ChatAdTouch,
  type CommissionRoundingMode,
  type CommissionSplitBps,
  type EvaluateAttributionInput,
  type ExcludedInvoiceRecord,
  type InvoiceStatus,
  type NormalizedAdSpendEntry,
  type RetailInvoiceInput,
} from './model.ts'

const STATUS_SET = new Set<string>(INVOICE_STATUSES)

interface ValidatedTouch {
  readonly touch: ChatAdTouch
  readonly touchedAtMs: number
}

interface ValidatedInvoice {
  readonly invoiceId: string
  readonly customerId: string
  readonly salesRepId: string
  readonly settledAtIso: string
  readonly settledAtMs: number
  readonly currency: string
  readonly status: InvoiceStatus
  readonly grossNetRevenueMinor: bigint
  readonly refundedMinor: bigint
  readonly effectiveRevenueMinor: bigint
}

interface ValidatedPolicy {
  readonly windowMs: number
  readonly reengagementWindowMs: number | null
  readonly commissionPoolBps: number
  readonly newCustomerMarketing: CommissionSplitBps
  readonly returningBuyerSales: CommissionSplitBps
  readonly returningBuyerReengaged: CommissionSplitBps | null
  readonly organicSales: CommissionSplitBps
  readonly roundingMode: CommissionRoundingMode
}

export function assertBps(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > MAX_BPS) {
    throw new AdAttributionError('INVALID_BPS', `${field} must be an integer in 0..${MAX_BPS}`)
  }
  return value
}

export function validateCommissionSplit(split: CommissionSplitBps, field: string): CommissionSplitBps {
  if (!split || typeof split !== 'object') {
    throw new AdAttributionError('INVALID_POLICY', `${field} split is required`)
  }
  const marketingBps = assertBps(split.marketingBps, `${field}.marketingBps`)
  const salesBps = assertBps(split.salesBps, `${field}.salesBps`)
  if (marketingBps + salesBps > MAX_BPS) {
    throw new AdAttributionError(
      'INVALID_BPS',
      `${field} marketingBps (${marketingBps}) + salesBps (${salesBps}) exceeds ${MAX_BPS}`,
    )
  }
  return Object.freeze({ marketingBps, salesBps })
}

export function validateAttributionPolicy(policy: AttributionPolicy): ValidatedPolicy {
  if (!policy || typeof policy !== 'object') {
    throw new AdAttributionError('INVALID_POLICY', 'policy is required')
  }
  if (!Number.isSafeInteger(policy.windowDays) || policy.windowDays <= 0 || policy.windowDays > 3650) {
    throw new AdAttributionError('INVALID_POLICY', 'policy.windowDays must be a positive integer (1..3650)')
  }
  let reengagementWindowMs: number | null = null
  if (policy.reengagementWindowDays !== undefined) {
    if (
      !Number.isSafeInteger(policy.reengagementWindowDays) ||
      policy.reengagementWindowDays <= 0 ||
      policy.reengagementWindowDays > 3650
    ) {
      throw new AdAttributionError(
        'INVALID_POLICY',
        'policy.reengagementWindowDays must be a positive integer (1..3650)',
      )
    }
    reengagementWindowMs = policy.reengagementWindowDays * MS_PER_DAY
  }
  const commissionPoolBps =
    policy.commissionPoolBps === undefined ? MAX_BPS : assertBps(policy.commissionPoolBps, 'policy.commissionPoolBps')
  const roundingMode: CommissionRoundingMode = policy.roundingMode ?? 'floor'
  if (roundingMode !== 'floor' && roundingMode !== 'largest_remainder') {
    throw new AdAttributionError('INVALID_POLICY', `unsupported roundingMode "${String(roundingMode)}"`)
  }

  return Object.freeze({
    windowMs: policy.windowDays * MS_PER_DAY,
    reengagementWindowMs,
    commissionPoolBps,
    newCustomerMarketing: validateCommissionSplit(policy.newCustomerMarketing, 'policy.newCustomerMarketing'),
    returningBuyerSales: validateCommissionSplit(policy.returningBuyerSales, 'policy.returningBuyerSales'),
    returningBuyerReengaged:
      policy.returningBuyerReengaged !== undefined
        ? validateCommissionSplit(policy.returningBuyerReengaged, 'policy.returningBuyerReengaged')
        : null,
    organicSales: validateCommissionSplit(policy.organicSales, 'policy.organicSales'),
    roundingMode,
  })
}

/**
 * Computes integer-exact marketing and sales commission from `commissionPoolMinor` using basis points.
 * Guarantees:
 *   `marketingCommissionMinor + salesCommissionMinor + unallocatedPoolMinor === commissionPoolMinor`
 *   and `marketingCommissionMinor + salesCommissionMinor <= commissionPoolMinor`.
 */
export function allocateCommissionMinor(
  commissionPoolMinor: bigint,
  split: CommissionSplitBps,
  roundingMode: CommissionRoundingMode = 'floor',
): {
  readonly marketingCommissionMinor: bigint
  readonly salesCommissionMinor: bigint
  readonly unallocatedPoolMinor: bigint
} {
  assertNonNegativeMinor(commissionPoolMinor, 'commissionPoolMinor')
  const validSplit = validateCommissionSplit(split, 'split')

  const mktNum = commissionPoolMinor * BigInt(validSplit.marketingBps)
  const salesNum = commissionPoolMinor * BigInt(validSplit.salesBps)

  let marketing = mktNum / BPS_DENOMINATOR
  let sales = salesNum / BPS_DENOMINATOR

  if (roundingMode === 'largest_remainder') {
    const totalBps = BigInt(validSplit.marketingBps + validSplit.salesBps)
    const targetAllocated = (commissionPoolMinor * totalBps) / BPS_DENOMINATOR
    let leftover = targetAllocated - (marketing + sales)
    if (leftover > 0n) {
      const mktRem = mktNum % BPS_DENOMINATOR
      const salesRem = salesNum % BPS_DENOMINATOR
      // Deterministic tie-break: higher remainder first, then sales rep on exact tie.
      if (mktRem > salesRem) {
        marketing += 1n
        leftover -= 1n
      } else if (salesRem > 0n) {
        sales += 1n
        leftover -= 1n
      }
      if (leftover > 0n && mktRem > 0n && mktRem <= salesRem) {
        marketing += 1n
      }
    }
  }

  const unallocatedPoolMinor = commissionPoolMinor - marketing - sales
  return Object.freeze({
    marketingCommissionMinor: marketing,
    salesCommissionMinor: sales,
    unallocatedPoolMinor,
  })
}

function validateTouch(raw: ChatAdTouch, index: number): ValidatedTouch {
  if (!raw || typeof raw !== 'object') {
    throw new AdAttributionError('INVALID_INPUT', `touches[${index}] must be an object`)
  }
  const customerId = assertIdentifier(raw.customerId, `touches[${index}].customerId`)
  const adId = assertIdentifier(raw.adId, `touches[${index}].adId`)
  const channel = assertAdChannel(raw.channel, `touches[${index}].channel`)
  const { iso: touchedAtIso, ms: touchedAtMs } = parseIsoTimestampMs(
    raw.touchedAtIso,
    `touches[${index}].touchedAtIso`,
  )
  const campaignId =
    raw.campaignId !== undefined ? assertIdentifier(raw.campaignId, `touches[${index}].campaignId`) : undefined
  const touchId =
    raw.touchId !== undefined ? assertIdentifier(raw.touchId, `touches[${index}].touchId`) : undefined

  return Object.freeze({
    touch: Object.freeze({
      ...(touchId !== undefined ? { touchId } : {}),
      customerId,
      adId,
      channel,
      ...(campaignId !== undefined ? { campaignId } : {}),
      touchedAtIso,
    }),
    touchedAtMs,
  })
}

function validateInvoice(raw: RetailInvoiceInput, index: number): ValidatedInvoice {
  if (!raw || typeof raw !== 'object') {
    throw new AdAttributionError('INVALID_INPUT', `invoices[${index}] must be an object`)
  }
  const invoiceId = assertIdentifier(raw.invoiceId, `invoices[${index}].invoiceId`)
  const customerId = assertIdentifier(raw.customerId, `invoices[${index}].customerId`)
  const salesRepId = assertIdentifier(raw.salesRepId, `invoices[${index}].salesRepId`)
  const { iso: settledAtIso, ms: settledAtMs } = parseIsoTimestampMs(
    raw.settledAtIso,
    `invoices[${index}].settledAtIso`,
  )
  const currency = assertIsoCurrency(raw.currency, `invoices[${index}].currency`)
  if (typeof raw.status !== 'string' || !STATUS_SET.has(raw.status)) {
    throw new AdAttributionError(
      'INVALID_INPUT',
      `invoices[${index}].status "${String(raw.status)}" must be one of: ${INVOICE_STATUSES.join(', ')}`,
    )
  }
  const grossNetRevenueMinor = assertNonNegativeMinor(raw.netRevenueMinor, `invoices[${index}].netRevenueMinor`)
  const refundedMinor =
    raw.refundedMinor === undefined
      ? 0n
      : assertNonNegativeMinor(raw.refundedMinor, `invoices[${index}].refundedMinor`)
  if (refundedMinor > grossNetRevenueMinor) {
    throw new AdAttributionError(
      'INVALID_REFUND',
      `invoice "${invoiceId}" refundedMinor (${refundedMinor.toString()}) exceeds netRevenueMinor (${grossNetRevenueMinor.toString()})`,
    )
  }

  return Object.freeze({
    invoiceId,
    customerId,
    salesRepId,
    settledAtIso,
    settledAtMs,
    currency,
    status: raw.status,
    grossNetRevenueMinor,
    refundedMinor,
    effectiveRevenueMinor: grossNetRevenueMinor - refundedMinor,
  })
}

function selectLastTouch(
  touches: readonly ValidatedTouch[],
  settledAtMs: number,
  windowMs: number,
): ValidatedTouch | null {
  let best: ValidatedTouch | null = null
  for (const candidate of touches) {
    // Strictly before settlement: a touch at or after settledAtMs is NEVER attributed.
    if (candidate.touchedAtMs >= settledAtMs) continue
    const ageMs = settledAtMs - candidate.touchedAtMs
    if (ageMs > windowMs) continue
    if (!best) {
      best = candidate
      continue
    }
    if (candidate.touchedAtMs > best.touchedAtMs) {
      best = candidate
    } else if (candidate.touchedAtMs === best.touchedAtMs) {
      // Deterministic lexical tie-break on identical millisecond timestamps.
      const cmp =
        candidate.touch.adId.localeCompare(best.touch.adId) ||
        candidate.touch.channel.localeCompare(best.touch.channel) ||
        (candidate.touch.touchId ?? '').localeCompare(best.touch.touchId ?? '')
      if (cmp > 0) best = candidate
    }
  }
  return best
}

function buildAdCampaignLookup(entries: readonly NormalizedAdSpendEntry[]): ReadonlyMap<string, string> {
  const byChannelAd = new Map<string, Set<string>>()
  for (const entry of entries) {
    const key = `${entry.channel}|${entry.adId}`
    let set = byChannelAd.get(key)
    if (!set) {
      set = new Set<string>()
      byChannelAd.set(key, set)
    }
    set.add(entry.campaignId)
  }
  const resolved = new Map<string, string>()
  for (const [key, campaigns] of byChannelAd.entries()) {
    const sorted = [...campaigns].sort()
    if (sorted.length > 0) resolved.set(key, sorted[0]!)
  }
  return resolved
}

/**
 * Computes ROAS and CPA safely: returns explicit `null` when `spendMinor === 0n`
 * (or `attributedConversions === 0` for CPA), never `Infinity` or `NaN`.
 */
export function computeRoasAndCpa(
  spendMinor: bigint,
  attributedRevenueMinor: bigint,
  attributedConversions: number,
): {
  readonly roas: number | null
  readonly roasBps: bigint | null
  readonly cpaMinor: bigint | null
} {
  assertNonNegativeMinor(spendMinor, 'spendMinor')
  assertNonNegativeMinor(attributedRevenueMinor, 'attributedRevenueMinor')
  if (!Number.isSafeInteger(attributedConversions) || attributedConversions < 0) {
    throw new AdAttributionError('INVALID_INPUT', 'attributedConversions must be a non-negative integer')
  }

  if (spendMinor === 0n) {
    return Object.freeze({ roas: null, roasBps: null, cpaMinor: null })
  }

  const roasBps = (attributedRevenueMinor * BPS_DENOMINATOR) / spendMinor
  // Scale via integer micro-ratio (6 decimal places) for deterministic finite ratio without overflow.
  const scaledMicro = (attributedRevenueMinor * 1_000_000n) / spendMinor
  const roas = Number(scaledMicro) / 1_000_000
  const cpaMinor = attributedConversions === 0 ? null : spendMinor / BigInt(attributedConversions)

  return Object.freeze({ roas, roasBps, cpaMinor })
}

/**
 * Joins chat-inbox `ad_id` touches to settled retail invoices, computes marketing-vs-sales
 * commissions with returning-buyer policy, and outputs per-ad ROAS & CPA metrics.
 */
export function evaluateAdAttribution(input: EvaluateAttributionInput): AttributionReport {
  if (!input || typeof input !== 'object') {
    throw new AdAttributionError('INVALID_INPUT', 'input is required')
  }
  const { iso: evaluatedAtIso } = parseIsoTimestampMs(input.evaluatedAtIso, 'evaluatedAtIso')
  const policy = validateAttributionPolicy(input.policy)

  if (!Array.isArray(input.touches)) {
    throw new AdAttributionError('INVALID_INPUT', 'touches must be an array')
  }
  if (!Array.isArray(input.invoices)) {
    throw new AdAttributionError('INVALID_INPUT', 'invoices must be an array')
  }

  const spendSummary = rollupAdSpend(input.ledger, input.spendDateRange ?? {})
  const spendEntries: readonly NormalizedAdSpendEntry[] = Array.isArray(input.ledger)
    ? input.ledger
    : (input.ledger as AdSpendLedgerState).entries
  const campaignLookup = buildAdCampaignLookup(spendEntries)

  const touchesByCustomer = new Map<string, ValidatedTouch[]>()
  for (let i = 0; i < input.touches.length; i += 1) {
    const validated = validateTouch(input.touches[i]!, i)
    let list = touchesByCustomer.get(validated.touch.customerId)
    if (!list) {
      list = []
      touchesByCustomer.set(validated.touch.customerId, list)
    }
    list.push(validated)
  }

  const seenInvoiceIds = new Set<string>()
  const validatedInvoices: ValidatedInvoice[] = []
  for (let i = 0; i < input.invoices.length; i += 1) {
    const inv = validateInvoice(input.invoices[i]!, i)
    if (seenInvoiceIds.has(inv.invoiceId)) {
      throw new AdAttributionError('DUPLICATE_INVOICE_ID', `duplicate invoiceId "${inv.invoiceId}"`)
    }
    seenInvoiceIds.add(inv.invoiceId)
    validatedInvoices.push(inv)
  }

  const priorSettled = new Set<string>()
  if (input.priorSettledCustomerIds !== undefined) {
    if (!Array.isArray(input.priorSettledCustomerIds)) {
      throw new AdAttributionError('INVALID_INPUT', 'priorSettledCustomerIds must be an array')
    }
    for (let i = 0; i < input.priorSettledCustomerIds.length; i += 1) {
      priorSettled.add(assertIdentifier(input.priorSettledCustomerIds[i], `priorSettledCustomerIds[${i}]`))
    }
  }

  // Deterministic chronological processing so first-vs-returning buyer classification is order-independent.
  const orderedInvoices = [...validatedInvoices].sort(
    (a, b) => a.settledAtMs - b.settledAtMs || a.invoiceId.localeCompare(b.invoiceId),
  )

  const excludedInvoices: ExcludedInvoiceRecord[] = []
  const qualifyingInvoices: ValidatedInvoice[] = []
  for (const inv of orderedInvoices) {
    if (inv.status !== 'settled') {
      excludedInvoices.push(
        Object.freeze({
          invoiceId: inv.invoiceId,
          customerId: inv.customerId,
          status: inv.status,
          reason: 'not_settled',
        }),
      )
      continue
    }
    if (inv.effectiveRevenueMinor === 0n && inv.refundedMinor > 0n) {
      excludedInvoices.push(
        Object.freeze({
          invoiceId: inv.invoiceId,
          customerId: inv.customerId,
          status: inv.status,
          reason: 'fully_refunded',
        }),
      )
      continue
    }
    qualifyingInvoices.push(inv)
  }

  // Verify currency homogeneity across qualifying settled invoices and spend ledger.
  const currencies = new Set<string>()
  if (spendSummary.currency) currencies.add(spendSummary.currency)
  for (const inv of qualifyingInvoices) currencies.add(inv.currency)
  if (currencies.size > 1) {
    throw new AdAttributionError(
      'MIXED_CURRENCY_SUM',
      `cannot evaluate attribution across mixed currencies (${[...currencies].sort().join(', ')})`,
    )
  }
  const currency = currencies.size === 1 ? [...currencies][0]! : null

  const seenSettledCustomers = new Set<string>(priorSettled)
  const attributedInvoices: AttributedInvoiceRecord[] = []

  // Track attributed revenue & conversions per (channel, campaignId, adId).
  const perfMap = new Map<
    string,
    {
      channel: AdChannel
      campaignId: string
      adId: string
      spendMinor: bigint
      attributedRevenueMinor: bigint
      attributedConversions: number
    }
  >()

  for (const spendRow of spendSummary.byAd) {
    const key = `${spendRow.channel}|${spendRow.campaignId}|${spendRow.adId}`
    perfMap.set(key, {
      channel: spendRow.channel,
      campaignId: spendRow.campaignId,
      adId: spendRow.adId,
      spendMinor: spendRow.totalSpendMinor,
      attributedRevenueMinor: 0n,
      attributedConversions: 0,
    })
  }

  let totalEffectiveRevenueMinor = 0n
  let attributedRevenueMinor = 0n
  let unattributedRevenueMinor = 0n
  let totalCommissionPoolMinor = 0n
  let totalMarketingCommissionMinor = 0n
  let totalSalesCommissionMinor = 0n
  let totalUnallocatedPoolMinor = 0n

  for (const inv of qualifyingInvoices) {
    const customerTouches = touchesByCustomer.get(inv.customerId) ?? []
    const isReturningBuyer = seenSettledCustomers.has(inv.customerId)
    seenSettledCustomers.add(inv.customerId)

    const preSettlementTouches = customerTouches.filter((t) => t.touchedAtMs < inv.settledAtMs)
    const primaryTouch = selectLastTouch(preSettlementTouches, inv.settledAtMs, policy.windowMs)

    let category: AttributionCategory
    let matched: ValidatedTouch | null = null
    let reengaged = false
    let appliedSplit: CommissionSplitBps

    if (!isReturningBuyer && primaryTouch) {
      category = 'new_customer_marketing'
      matched = primaryTouch
      appliedSplit = policy.newCustomerMarketing
    } else if (isReturningBuyer) {
      category = 'returning_buyer_sales'
      if (policy.reengagementWindowMs !== null) {
        const reTouch = selectLastTouch(preSettlementTouches, inv.settledAtMs, policy.reengagementWindowMs)
        if (reTouch) {
          matched = reTouch
          reengaged = true
          appliedSplit = policy.returningBuyerReengaged ?? policy.returningBuyerSales
        } else {
          appliedSplit = policy.returningBuyerSales
        }
      } else {
        appliedSplit = policy.returningBuyerSales
      }
    } else if (preSettlementTouches.length > 0) {
      // First settled order with an ad touch strictly outside the attribution window.
      category = 'returning_buyer_sales'
      appliedSplit = policy.returningBuyerSales
    } else {
      category = 'organic_sales'
      appliedSplit = policy.organicSales
    }

    const matchedCampaignId = matched
      ? matched.touch.campaignId ??
        campaignLookup.get(`${matched.touch.channel}|${matched.touch.adId}`) ??
        'unassigned'
      : null

    const commissionPoolMinor =
      (inv.effectiveRevenueMinor * BigInt(policy.commissionPoolBps)) / BPS_DENOMINATOR
    const allocated = allocateCommissionMinor(commissionPoolMinor, appliedSplit, policy.roundingMode)

    totalEffectiveRevenueMinor += inv.effectiveRevenueMinor
    totalCommissionPoolMinor += commissionPoolMinor
    totalMarketingCommissionMinor += allocated.marketingCommissionMinor
    totalSalesCommissionMinor += allocated.salesCommissionMinor
    totalUnallocatedPoolMinor += allocated.unallocatedPoolMinor

    if (matched && matchedCampaignId) {
      attributedRevenueMinor += inv.effectiveRevenueMinor
      const perfKey = `${matched.touch.channel}|${matchedCampaignId}|${matched.touch.adId}`
      let bucket = perfMap.get(perfKey)
      if (!bucket) {
        bucket = {
          channel: matched.touch.channel,
          campaignId: matchedCampaignId,
          adId: matched.touch.adId,
          spendMinor: 0n,
          attributedRevenueMinor: 0n,
          attributedConversions: 0,
        }
        perfMap.set(perfKey, bucket)
      }
      bucket.attributedRevenueMinor += inv.effectiveRevenueMinor
      bucket.attributedConversions += 1
    } else {
      unattributedRevenueMinor += inv.effectiveRevenueMinor
    }

    attributedInvoices.push(
      Object.freeze({
        invoiceId: inv.invoiceId,
        customerId: inv.customerId,
        salesRepId: inv.salesRepId,
        settledAtIso: inv.settledAtIso,
        currency: inv.currency,
        grossNetRevenueMinor: inv.grossNetRevenueMinor,
        refundedMinor: inv.refundedMinor,
        effectiveRevenueMinor: inv.effectiveRevenueMinor,
        category,
        isReturningBuyer,
        reengaged,
        matchedTouch: matched ? matched.touch : null,
        matchedCampaignId,
        touchAgeMs: matched ? inv.settledAtMs - matched.touchedAtMs : null,
        commissionPoolMinor,
        marketingBps: appliedSplit.marketingBps,
        salesBps: appliedSplit.salesBps,
        marketingCommissionMinor: allocated.marketingCommissionMinor,
        salesCommissionMinor: allocated.salesCommissionMinor,
        unallocatedPoolMinor: allocated.unallocatedPoolMinor,
      }),
    )
  }

  const performanceByAd: AdPerformanceRow[] = [...perfMap.values()]
    .sort(
      (a, b) =>
        a.channel.localeCompare(b.channel) ||
        a.campaignId.localeCompare(b.campaignId) ||
        a.adId.localeCompare(b.adId),
    )
    .map((row) => {
      const metrics = computeRoasAndCpa(row.spendMinor, row.attributedRevenueMinor, row.attributedConversions)
      return Object.freeze({
        channel: row.channel,
        campaignId: row.campaignId,
        adId: row.adId,
        currency: currency!,
        spendMinor: row.spendMinor,
        attributedRevenueMinor: row.attributedRevenueMinor,
        attributedConversions: row.attributedConversions,
        roas: metrics.roas,
        roasBps: metrics.roasBps,
        cpaMinor: metrics.cpaMinor,
      })
    })

  return Object.freeze({
    evaluatedAtIso,
    currency,
    attributedInvoices: Object.freeze(attributedInvoices),
    excludedInvoices: Object.freeze(excludedInvoices),
    performanceByAd: Object.freeze(performanceByAd),
    totals: Object.freeze({
      settledInvoiceCount: attributedInvoices.length,
      excludedInvoiceCount: excludedInvoices.length,
      totalEffectiveRevenueMinor,
      attributedRevenueMinor,
      unattributedRevenueMinor,
      totalSpendMinor: spendSummary.totalSpendMinor,
      totalCommissionPoolMinor,
      totalMarketingCommissionMinor,
      totalSalesCommissionMinor,
      totalUnallocatedPoolMinor,
    }),
  })
}
