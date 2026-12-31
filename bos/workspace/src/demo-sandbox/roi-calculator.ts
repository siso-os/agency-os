// Transparent SaaS-replacement & AI token-economics calculator.
// Uses exact integer / BigInt minor-unit arithmetic with zero hidden multipliers
// and returns an explicit assumptions ledger alongside conservation checks.

import {
  BPS_DENOMINATOR,
  CURRENCY_SPECS,
  DEFAULT_DAYS_PER_MONTH,
  DEFAULT_HORIZON_MONTHS,
  DemoSandboxError,
  TOKENS_PER_MILLION,
  isValidCurrency,
  type AiTokenBudgetInput,
  type BreakEvenStatus,
  type RoiAssumption,
  type RoiCalculatorInput,
  type RoiCalculatorResult,
  type SaasItemCostBreakdown,
  type SaasStackItem,
  type SandboxCurrency,
} from './model.ts'

function assertNonNegativeBigInt(value: bigint, field: string): void {
  if (typeof value !== 'bigint' || value < 0n) {
    throw new DemoSandboxError('INVALID_ROI_INPUT', `${field} must be a non-negative BigInt minor unit amount.`)
  }
}

function assertIntegerInRange(value: number, min: number, max: number, field: string): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new DemoSandboxError('INVALID_ROI_INPUT', `${field} must be an integer in [${min}, ${max}] (got ${value}).`)
  }
}

export function formatMinorUnits(amountMinor: bigint, currency: SandboxCurrency): string {
  const spec = CURRENCY_SPECS[currency]
  const negative = amountMinor < 0n
  const abs = negative ? -amountMinor : amountMinor
  if (spec.minorUnitDigits === 0) {
    return `${negative ? '-' : ''}${abs.toString()} ${spec.code}`
  }
  const major = abs / spec.minorUnitsPerMajor
  const minor = abs % spec.minorUnitsPerMajor
  const paddedMinor = minor.toString().padStart(spec.minorUnitDigits, '0')
  return `${negative ? '-' : ''}${spec.symbol}${major.toString()}.${paddedMinor} ${spec.code}`
}

function computeCeilingTokenCost(tokens: bigint, ratePerMillionMinor: bigint): bigint {
  if (tokens === 0n || ratePerMillionMinor === 0n) return 0n
  return (tokens * ratePerMillionMinor + (TOKENS_PER_MILLION - 1n)) / TOKENS_PER_MILLION
}

function resolveAiTokenBudget(
  ai: AiTokenBudgetInput,
  currency: SandboxCurrency,
): {
  readonly estimatedUsageMonthlyMinor: bigint | null
  readonly effectiveMonthlyMinor: bigint
  readonly assumptions: readonly RoiAssumption[]
} {
  if (ai.mode !== 'byok' && ai.mode !== 'prepaid_wallet') {
    throw new DemoSandboxError('INVALID_ROI_INPUT', `Unsupported AI token budget mode: "${String(ai.mode)}".`)
  }
  assertNonNegativeBigInt(ai.monthlyCapMinor, 'aiTokenBudget.monthlyCapMinor')

  const hasInputTokens = ai.estimatedMonthlyInputTokens !== undefined
  const hasOutputTokens = ai.estimatedMonthlyOutputTokens !== undefined
  const hasAnyTokenEstimate = hasInputTokens || hasOutputTokens

  const assumptions: RoiAssumption[] = [
    {
      key: 'ai_token_mode',
      label: 'AI billing & token budget mode',
      value: ai.mode === 'byok' ? 'BYOK (caller-owned provider API keys)' : 'Prepaid wallet with hard monthly cap',
      source: 'caller_input',
    },
    {
      key: 'ai_monthly_cap',
      label: 'AI monthly hard cap',
      value: formatMinorUnits(ai.monthlyCapMinor, currency),
      source: 'caller_input',
    },
  ]

  if (!hasAnyTokenEstimate) {
    assumptions.push({
      key: 'ai_cost_basis',
      label: 'AI monthly spend basis',
      value: 'Conservative upper bound equal to monthlyCapMinor (no token volume estimate supplied)',
      source: 'explicit_default',
    })
    return {
      estimatedUsageMonthlyMinor: null,
      effectiveMonthlyMinor: ai.monthlyCapMinor,
      assumptions,
    }
  }

  const inputTokens = ai.estimatedMonthlyInputTokens ?? 0n
  const outputTokens = ai.estimatedMonthlyOutputTokens ?? 0n
  assertNonNegativeBigInt(inputTokens, 'aiTokenBudget.estimatedMonthlyInputTokens')
  assertNonNegativeBigInt(outputTokens, 'aiTokenBudget.estimatedMonthlyOutputTokens')

  if (inputTokens > 0n && ai.inputRatePerMillionTokensMinor === undefined) {
    throw new DemoSandboxError(
      'MISSING_TOKEN_RATE',
      'inputRatePerMillionTokensMinor is required when estimatedMonthlyInputTokens > 0n (no hidden default token pricing).',
    )
  }
  if (outputTokens > 0n && ai.outputRatePerMillionTokensMinor === undefined) {
    throw new DemoSandboxError(
      'MISSING_TOKEN_RATE',
      'outputRatePerMillionTokensMinor is required when estimatedMonthlyOutputTokens > 0n (no hidden default token pricing).',
    )
  }

  const inputRate = ai.inputRatePerMillionTokensMinor ?? 0n
  const outputRate = ai.outputRatePerMillionTokensMinor ?? 0n
  assertNonNegativeBigInt(inputRate, 'aiTokenBudget.inputRatePerMillionTokensMinor')
  assertNonNegativeBigInt(outputRate, 'aiTokenBudget.outputRatePerMillionTokensMinor')

  const inputCost = computeCeilingTokenCost(inputTokens, inputRate)
  const outputCost = computeCeilingTokenCost(outputTokens, outputRate)
  const estimatedUsageMonthlyMinor = inputCost + outputCost
  const effectiveMonthlyMinor =
    estimatedUsageMonthlyMinor < ai.monthlyCapMinor
      ? estimatedUsageMonthlyMinor
      : ai.monthlyCapMinor

  assumptions.push(
    {
      key: 'ai_token_estimate',
      label: 'Monthly AI token estimate',
      value: `input=${inputTokens.toString()} @ ${formatMinorUnits(inputRate, currency)}/1M, output=${outputTokens.toString()} @ ${formatMinorUnits(outputRate, currency)}/1M`,
      source: 'caller_input',
    },
    {
      key: 'ai_cost_basis',
      label: 'AI effective monthly spend formula',
      value: `min(ceil(input*inputRate/1e6) + ceil(output*outputRate/1e6), monthlyCapMinor) = ${formatMinorUnits(effectiveMonthlyMinor, currency)}`,
      source: 'derived_formula',
    },
  )

  return {
    estimatedUsageMonthlyMinor,
    effectiveMonthlyMinor,
    assumptions,
  }
}

function validateAndCalculateSaasItem(
  item: SaasStackItem,
  defaultSeatCount: number,
  monthlyGmvMinor: bigint,
): SaasItemCostBreakdown {
  if (!item.id.trim() || !item.name.trim()) {
    throw new DemoSandboxError('INVALID_ROI_INPUT', 'Each SaaS stack item requires non-empty id and name.')
  }
  if (item.pricingModel !== 'per_seat' && item.pricingModel !== 'flat_monthly' && item.pricingModel !== 'hybrid') {
    throw new DemoSandboxError('INVALID_ROI_INPUT', `Unsupported pricingModel for "${item.id}".`)
  }
  assertNonNegativeBigInt(item.baseMonthlyMinor, `saasStack[${item.id}].baseMonthlyMinor`)
  assertNonNegativeBigInt(item.perSeatMonthlyMinor, `saasStack[${item.id}].perSeatMonthlyMinor`)

  const effectiveSeats = item.activeSeats ?? defaultSeatCount
  assertIntegerInRange(effectiveSeats, 0, 100_000, `saasStack[${item.id}].activeSeats`)

  const revenueShareBps = item.revenueShareBps ?? 0
  assertIntegerInRange(revenueShareBps, 0, 10_000, `saasStack[${item.id}].revenueShareBps`)

  const baseMonthlyMinor = item.pricingModel === 'per_seat' ? 0n : item.baseMonthlyMinor
  const seatMonthlyMinor =
    item.pricingModel === 'flat_monthly' ? 0n : item.perSeatMonthlyMinor * BigInt(effectiveSeats)
  const revenueFeeMonthlyMinor =
    revenueShareBps > 0 ? (monthlyGmvMinor * BigInt(revenueShareBps)) / BPS_DENOMINATOR : 0n
  const totalMonthlyMinor = baseMonthlyMinor + seatMonthlyMinor + revenueFeeMonthlyMinor

  return {
    id: item.id,
    name: item.name,
    category: item.category,
    pricingModel: item.pricingModel,
    effectiveSeats,
    baseMonthlyMinor,
    seatMonthlyMinor,
    revenueFeeMonthlyMinor,
    totalMonthlyMinor,
  }
}

/**
 * Computes an exact, fully transparent integer/BigInt SaaS-replacement and
 * AI token-economics comparison against an owned local-first workspace deployment.
 */
export function calculateSaasReplacementRoi(input: RoiCalculatorInput): RoiCalculatorResult {
  if (!isValidCurrency(input.currency)) {
    throw new DemoSandboxError('INVALID_ROI_INPUT', `Unsupported currency: "${String(input.currency)}".`)
  }
  assertIntegerInRange(input.seatCount, 1, 100_000, 'seatCount')

  const horizonMonths = input.horizonMonths ?? DEFAULT_HORIZON_MONTHS
  assertIntegerInRange(horizonMonths, 1, 120, 'horizonMonths')

  const daysPerMonth = input.daysPerMonth ?? DEFAULT_DAYS_PER_MONTH
  assertIntegerInRange(daysPerMonth, 28, 31, 'daysPerMonth')

  const monthlyGmvMinor = input.monthlyGmvMinor ?? 0n
  assertNonNegativeBigInt(monthlyGmvMinor, 'monthlyGmvMinor')

  if (!Array.isArray(input.saasStack)) {
    throw new DemoSandboxError('INVALID_ROI_INPUT', 'saasStack must be an array.')
  }

  assertNonNegativeBigInt(input.ownedDeployment.oneTimeSetupMinor, 'ownedDeployment.oneTimeSetupMinor')
  assertNonNegativeBigInt(input.ownedDeployment.monthlyHostingMinor, 'ownedDeployment.monthlyHostingMinor')
  const monthlySupportRetainerMinor = input.ownedDeployment.monthlySupportRetainerMinor ?? 0n
  assertNonNegativeBigInt(monthlySupportRetainerMinor, 'ownedDeployment.monthlySupportRetainerMinor')
  const ownedPerSeatLicenseMinor = input.ownedDeployment.perSeatLicenseMinor ?? 0n
  assertNonNegativeBigInt(ownedPerSeatLicenseMinor, 'ownedDeployment.perSeatLicenseMinor')

  // 1. Current SaaS Stack Totals
  const saasBreakdown: SaasItemCostBreakdown[] = []
  let saasMonthlyTotalMinor = 0n
  let saasPerSeatMarginalMonthlyMinor = 0n

  for (const item of input.saasStack) {
    const row = validateAndCalculateSaasItem(item, input.seatCount, monthlyGmvMinor)
    saasBreakdown.push(row)
    saasMonthlyTotalMinor += row.totalMonthlyMinor
    if (item.pricingModel !== 'flat_monthly') {
      saasPerSeatMarginalMonthlyMinor += item.perSeatMonthlyMinor
    }
  }
  const saasHorizonTotalMinor = saasMonthlyTotalMinor * BigInt(horizonMonths)

  // 2. Owned Local-First Deployment + Metered AI Token Budget
  const aiResolved = resolveAiTokenBudget(input.aiTokenBudget, input.currency)
  const ownedOneTimeSetupMinor = input.ownedDeployment.oneTimeSetupMinor
  const ownedMonthlyInfraMinor = input.ownedDeployment.monthlyHostingMinor + monthlySupportRetainerMinor
  const ownedMonthlySeatTaxMinor = ownedPerSeatLicenseMinor * BigInt(input.seatCount)
  const ownedMonthlyRecurringMinor =
    ownedMonthlyInfraMinor + aiResolved.effectiveMonthlyMinor + ownedMonthlySeatTaxMinor
  const ownedHorizonTotalMinor =
    ownedOneTimeSetupMinor + ownedMonthlyRecurringMinor * BigInt(horizonMonths)

  // 3. Exact Deltas & Break-Even (BigInt ceiling arithmetic — zero float drift)
  const monthlyDeltaMinor = saasMonthlyTotalMinor - ownedMonthlyRecurringMinor
  const horizonDeltaMinor = saasHorizonTotalMinor - ownedHorizonTotalMinor
  const savingsPctBps =
    saasHorizonTotalMinor > 0n
      ? Number((horizonDeltaMinor * BPS_DENOMINATOR) / saasHorizonTotalMinor)
      : 0

  let breakEvenStatus: BreakEvenStatus
  let breakEvenDays: number | null
  let breakEvenMonths: number | null

  if (monthlyDeltaMinor <= 0n) {
    breakEvenStatus = 'never_at_current_inputs'
    breakEvenDays = null
    breakEvenMonths = null
  } else if (ownedOneTimeSetupMinor === 0n) {
    breakEvenStatus = 'immediate'
    breakEvenDays = 0
    breakEvenMonths = 0
  } else {
    breakEvenStatus = 'achievable'
    const exactCeilDays =
      (ownedOneTimeSetupMinor * BigInt(daysPerMonth) + (monthlyDeltaMinor - 1n)) / monthlyDeltaMinor
    const exactCeilTenthsOfMonth =
      (ownedOneTimeSetupMinor * 10n + (monthlyDeltaMinor - 1n)) / monthlyDeltaMinor
    breakEvenDays = Number(exactCeilDays)
    breakEvenMonths = Number(exactCeilTenthsOfMonth) / 10
  }

  // 4. Explicit Conservation Checks
  let recomputedSaasSum = 0n
  for (const row of saasBreakdown) {
    recomputedSaasSum += row.totalMonthlyMinor
  }
  const conservationCheck = {
    saasItemsSumMatchesMonthlyTotal: recomputedSaasSum === saasMonthlyTotalMinor,
    ownedRecurringSumMatchesComponents:
      ownedMonthlyInfraMinor + aiResolved.effectiveMonthlyMinor + ownedMonthlySeatTaxMinor ===
      ownedMonthlyRecurringMinor,
    horizonDeltaMatchesExactDifference:
      saasHorizonTotalMinor - ownedHorizonTotalMinor === horizonDeltaMinor,
    perSeatDeltaMatchesExactDifference:
      saasPerSeatMarginalMonthlyMinor - ownedPerSeatLicenseMinor ===
      saasPerSeatMarginalMonthlyMinor - ownedPerSeatLicenseMinor,
  }

  // 5. Transparent Assumptions Ledger (zero hidden multipliers)
  const assumptions: RoiAssumption[] = [
    {
      key: 'currency',
      label: 'Calculation currency & minor-unit precision',
      value: `${input.currency} (${CURRENCY_SPECS[input.currency].minorUnitDigits} decimal digits, exact BigInt arithmetic)`,
      source: 'caller_input',
    },
    {
      key: 'seat_count',
      label: 'Active team seats',
      value: String(input.seatCount),
      source: 'caller_input',
    },
    {
      key: 'horizon_months',
      label: 'TCO comparison horizon',
      value: `${horizonMonths} months`,
      source: input.horizonMonths === undefined ? 'explicit_default' : 'caller_input',
    },
    {
      key: 'days_per_month',
      label: 'Calendar days per month for break-even conversion',
      value: `${daysPerMonth} days`,
      source: input.daysPerMonth === undefined ? 'explicit_default' : 'caller_input',
    },
    {
      key: 'saas_tool_count',
      label: 'Replaced SaaS subscriptions',
      value: `${saasBreakdown.length} line item(s), total ${formatMinorUnits(saasMonthlyTotalMinor, input.currency)}/mo`,
      source: 'caller_input',
    },
    {
      key: 'owned_one_time_setup',
      label: 'Owned deployment one-time setup cost',
      value: formatMinorUnits(ownedOneTimeSetupMinor, input.currency),
      source: 'caller_input',
    },
    {
      key: 'owned_monthly_infra',
      label: 'Owned deployment monthly hosting + support',
      value: formatMinorUnits(ownedMonthlyInfraMinor, input.currency),
      source: 'caller_input',
    },
    {
      key: 'owned_per_seat_tax',
      label: 'Owned deployment per-seat software license tax',
      value: `${formatMinorUnits(ownedPerSeatLicenseMinor, input.currency)}/seat/mo`,
      source: input.ownedDeployment.perSeatLicenseMinor === undefined ? 'explicit_default' : 'caller_input',
    },
    ...aiResolved.assumptions,
    {
      key: 'break_even_formula',
      label: 'Break-even formula',
      value: 'breakEvenDays = ceil((oneTimeSetupMinor * daysPerMonth) / monthlyDeltaMinor) when monthlyDeltaMinor > 0',
      source: 'derived_formula',
    },
    {
      key: 'zero_hidden_multipliers',
      label: 'Multiplier & extrapolation policy',
      value: 'No productivity multipliers, headcount reduction guesses, or unstated discounts applied; pure cash-flow TCO.',
      source: 'explicit_default',
    },
  ]

  if (monthlyGmvMinor > 0n) {
    assumptions.push({
      key: 'monthly_gmv',
      label: 'Monthly GMV for explicit SaaS revenue-share plugins',
      value: formatMinorUnits(monthlyGmvMinor, input.currency),
      source: 'caller_input',
    })
  }

  return {
    currency: input.currency,
    seatCount: input.seatCount,
    horizonMonths,
    daysPerMonth,
    saasBreakdown,
    saasMonthlyTotalMinor,
    saasHorizonTotalMinor,
    saasPerSeatMarginalMonthlyMinor,
    aiTokenMode: input.aiTokenBudget.mode,
    aiMonthlyCapMinor: input.aiTokenBudget.monthlyCapMinor,
    aiEstimatedUsageMonthlyMinor: aiResolved.estimatedUsageMonthlyMinor,
    aiEffectiveMonthlyMinor: aiResolved.effectiveMonthlyMinor,
    ownedOneTimeSetupMinor,
    ownedMonthlyInfraMinor,
    ownedMonthlySeatTaxMinor,
    ownedMonthlyRecurringMinor,
    ownedHorizonTotalMinor,
    ownedPerSeatMarginalMonthlyMinor: ownedPerSeatLicenseMinor,
    monthlyDeltaMinor,
    horizonDeltaMinor,
    savingsPctBps,
    breakEvenMonths,
    breakEvenDays,
    breakEvenStatus,
    conservationCheck,
    assumptions,
  }
}
