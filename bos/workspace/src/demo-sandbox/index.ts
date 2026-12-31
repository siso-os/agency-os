// Public domain entry for the white-label 30-second URL-to-sandbox public demo
// generator and transparent SaaS-replacement + AI token-economics calculator.

import { intakeBrandFromUrl } from './intake.ts'
import type { DemoSandboxPackageInput, DemoSandboxPackageResult } from './model.ts'
import { calculateSaasReplacementRoi } from './roi-calculator.ts'
import { seedDemoSandbox } from './seeder.ts'

export {
  BPS_DENOMINATOR,
  BUSINESS_INDUSTRIES,
  CURRENCY_SPECS,
  DEFAULT_DAYS_PER_MONTH,
  DEFAULT_HORIZON_MONTHS,
  DEFAULT_MIN_CONTRAST_RATIO,
  DEFAULT_SANDBOX_EPOCH_MS,
  DEFAULT_SANDBOX_TTL_SECONDS,
  DEFAULT_SURFACE_HEX,
  DemoSandboxError,
  LEDGER_ACCOUNT_NAMES,
  MAX_HTML_SCAN_BYTES,
  MAX_SANDBOX_TTL_SECONDS,
  MAX_URL_LENGTH,
  MIN_SANDBOX_TTL_SECONDS,
  SANDBOX_SCHEMA_VERSION,
  TOKENS_PER_MILLION,
  isValidCurrency,
  isValidIndustry,
  type AiTokenBudgetInput,
  type AiTokenBudgetMode,
  type BrandIntakeOptions,
  type BrandIntakeResult,
  type BrandProfile,
  type BreakEvenStatus,
  type BusinessIndustry,
  type ContrastAdjustment,
  type CurrencySpec,
  type CustomerSegment,
  type DemoSandboxErrorCode,
  type DemoSandboxPackageInput,
  type DemoSandboxPackageResult,
  type JournalEntry,
  type JournalLine,
  type LedgerAccountCode,
  type LedgerSummary,
  type OwnedDeploymentCostInput,
  type RefusedUrl,
  type RoiAssumption,
  type RoiCalculatorInput,
  type RoiCalculatorResult,
  type RoiConservationCheck,
  type SaasItemCostBreakdown,
  type SaasStackItem,
  type SaasToolCategory,
  type SaasToolPricingModel,
  type SandboxCurrency,
  type SandboxCustomer,
  type SandboxDataset,
  type SandboxExpiryToken,
  type SandboxLocale,
  type SandboxMetrics,
  type SandboxOrder,
  type SandboxOrderLine,
  type SandboxOrderStatus,
  type SandboxProduct,
  type SandboxSafetyPolicy,
  type SandboxSeedOptions,
  type SandboxStaffMember,
  type SandboxStaffRole,
  type UrlRefusalCode,
  type UrlValidationResult,
  type ValidatedUrl,
} from './model.ts'

export {
  ensureWcagAaContrast,
  intakeBrandFromUrl,
  normalizeHexColor,
  relativeLuminance,
  validatePublicUrl,
  wcagContrastRatio,
} from './intake.ts'

export {
  isSandboxSessionExpired,
  seedDemoSandbox,
  summarizeSandboxLedger,
  verifySandboxLedgerConservation,
} from './seeder.ts'

export {
  calculateSaasReplacementRoi,
  formatMinorUnits,
} from './roi-calculator.ts'

/**
 * End-to-end 30-second public demo pipeline:
 * 1) Validates URL with fail-closed SSRF protection and extracts WCAG-safe brand profile.
 * 2) Generates a deterministic synthetic sandbox dataset with balanced BigInt ledger & expiry token.
 * 3) Optionally evaluates transparent SaaS-replacement + AI token-economics TCO.
 */
export function generateDemoSandboxPackage(
  input: DemoSandboxPackageInput,
): DemoSandboxPackageResult {
  const intakeResult = intakeBrandFromUrl(input.url, input.intake)
  if (!intakeResult.ok) {
    return { ok: false, url: intakeResult.url }
  }

  const sandbox = seedDemoSandbox(intakeResult.brand, input.seed)
  const roi = input.roi
    ? calculateSaasReplacementRoi({
        ...input.roi,
        currency: input.roi.currency ?? intakeResult.brand.currency,
      })
    : null

  return {
    ok: true,
    url: intakeResult.url,
    brand: intakeResult.brand,
    sandbox,
    roi,
  }
}
