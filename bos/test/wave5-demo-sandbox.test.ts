// White-label proof suite for the 30-second URL-to-sandbox public demo generator
// and transparent SaaS-replacement + AI token-economics calculator.

import { performance } from 'node:perf_hooks'
import { describe, expect, it } from 'vitest'
import {
  DemoSandboxError,
  calculateSaasReplacementRoi,
  ensureWcagAaContrast,
  formatMinorUnits,
  generateDemoSandboxPackage,
  intakeBrandFromUrl,
  isSandboxSessionExpired,
  seedDemoSandbox,
  validatePublicUrl,
  verifySandboxLedgerConservation,
  wcagContrastRatio,
  type BusinessIndustry,
  type SandboxCurrency,
  type SandboxLocale,
} from '../workspace/src/demo-sandbox/index.ts'

describe('SSRF-safe URL intake validator (fail-closed)', () => {
  it('blocks loopback, RFC 1918 private, CGNAT, link-local/IMDS, and reserved IPv4 targets', () => {
    const cases: readonly [string, string][] = [
      ['http://169.254.169.254/latest/meta-data/', 'LINK_LOCAL_IPV4_BLOCKED'],
      ['https://169.254.0.1/metadata', 'LINK_LOCAL_IPV4_BLOCKED'],
      ['http://127.0.0.1/', 'LOOPBACK_IPV4_BLOCKED'],
      ['http://127.0.0.1:8080/internal', 'LOOPBACK_IPV4_BLOCKED'],
      ['http://127.255.255.254/', 'LOOPBACK_IPV4_BLOCKED'],
      ['http://10.0.0.1/admin', 'PRIVATE_IPV4_BLOCKED'],
      ['http://10.255.255.254/', 'PRIVATE_IPV4_BLOCKED'],
      ['http://172.16.0.1/', 'PRIVATE_IPV4_BLOCKED'],
      ['http://172.31.255.254/', 'PRIVATE_IPV4_BLOCKED'],
      ['http://192.168.0.1/', 'PRIVATE_IPV4_BLOCKED'],
      ['http://192.168.1.42:3000/', 'PRIVATE_IPV4_BLOCKED'],
      ['http://100.64.0.1/', 'PRIVATE_IPV4_BLOCKED'],
      ['http://0.0.0.0/', 'RESERVED_IPV4_BLOCKED'],
      ['http://224.0.0.1/', 'RESERVED_IPV4_BLOCKED'],
      ['http://255.255.255.255/', 'RESERVED_IPV4_BLOCKED'],
    ]

    for (const [url, expectedCode] of cases) {
      const res = validatePublicUrl(url)
      expect(res.ok, `expected refusal for ${url}`).toBe(false)
      if (!res.ok) {
        expect(res.code, `refusal code for ${url}`).toBe(expectedCode)
      }
    }
  })

  it('blocks IPv6 loopback, ULA (fc00::/7), link-local, unspecified, and IPv4-mapped/NAT64/6to4 private addresses', () => {
    const ipv6Targets = [
      'http://[::1]/',
      'http://[0:0:0:0:0:0:0:1]:8080/',
      'http://[::]/',
      'http://[fc00::1]/',
      'http://[fd12:3456:789a::1]/',
      'http://[fe80::1]/',
      'http://[ff02::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[::ffff:169.254.169.254]/',
      'http://[::ffff:10.0.0.5]/',
      'http://[64:ff9b::192.168.1.1]/',
      'http://[2002:7f00:0001::1]/',
    ]

    for (const url of ipv6Targets) {
      const res = validatePublicUrl(url)
      expect(res.ok, `expected IPv6 refusal for ${url}`).toBe(false)
      if (!res.ok) {
        expect(res.code).toBe('PRIVATE_OR_LOOPBACK_IPV6_BLOCKED')
      }
    }
  })

  it('blocks non-HTTP(S) schemes, internal hostnames, obfuscated numeric IPs, and embedded credentials', () => {
    const schemeCases = [
      'file:///etc/passwd',
      'file://localhost/etc/hosts',
      'gopher://127.0.0.1:6379/_INFO',
      'ftp://files.example.com/archive.zip',
      'javascript:alert(1)',
      'data:text/html,<h1>demo</h1>',
      'dict://127.0.0.1:11211/stat',
    ]
    for (const url of schemeCases) {
      const res = validatePublicUrl(url)
      expect(res.ok, `expected scheme refusal for ${url}`).toBe(false)
      if (!res.ok) {
        expect(res.code).toBe('DISALLOWED_SCHEME')
      }
    }

    const obfuscatedOrInternal = [
      'http://localhost/',
      'http://sub.localhost/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://printer.local/',
      'http://redis/',
      'http://2130706433/', // 127.0.0.1 as integer
      'http://0x7f000001/', // 127.0.0.1 as hex
      'http://0177.0.0.1/', // 127.0.0.1 as octal
      'http://127.1/', // shorthand loopback
      'http://0x5db8d822/', // obfuscated public IP (example.com) still blocked
      'https://admin:secret@northwind-atelier.example.com/',
      'https://northwind-atelier.example.com\\@127.0.0.1/',
      '',
      '   ',
    ]
    for (const url of obfuscatedOrInternal) {
      const res = validatePublicUrl(url)
      expect(res.ok, `expected refusal for ${url}`).toBe(false)
    }
  })

  it('accepts and normalizes valid public URLs including bare domains and non-private boundary IPv4s', () => {
    const res1 = validatePublicUrl('https://Cedar-Loom.example.com/catalog?ref=demo')
    expect(res1.ok).toBe(true)
    if (res1.ok) {
      expect(res1.hostname).toBe('cedar-loom.example.com')
      expect(res1.scheme).toBe('https')
      expect(res1.pathname).toBe('/catalog')
    }

    const res2 = validatePublicUrl('banyan-clinic.vn/dat-lich')
    expect(res2.ok).toBe(true)
    if (res2.ok) {
      expect(res2.normalizedUrl).toBe('https://banyan-clinic.vn/dat-lich')
      expect(res2.hostname).toBe('banyan-clinic.vn')
    }

    // 172.15.255.255 and 172.32.0.1 sit immediately outside 172.16.0.0/12
    expect(validatePublicUrl('https://172.15.255.255/').ok).toBe(true)
    expect(validatePublicUrl('https://172.32.0.1/').ok).toBe(true)
  })
})

describe('Deterministic HTML brand extraction & WCAG AA contrast safety', () => {
  it('extracts brand name, industry, locale, currency, and auto-adjusts low-contrast primary colors', () => {
    const html = `<!doctype html>
      <html lang="vi">
        <head>
          <meta property="og:site_name" content="Nha Khoa Minh Châu" />
          <meta name="theme-color" content="#FDE047" />
          <meta name="description" content="Phòng khám nha khoa thẩm mỹ và đặt lịch bác sĩ trực tuyến." />
          <title>Nha Khoa Minh Châu | Phòng khám &amp; Điều trị</title>
        </head>
        <body>Bảng giá khám tổng quát từ 250.000₫ VND</body>
      </html>`

    const first = intakeBrandFromUrl('https://nhakhoa-minhchau.vn', { html })
    const second = intakeBrandFromUrl('https://nhakhoa-minhchau.vn', { html })
    expect(first).toEqual(second)
    expect(first.ok).toBe(true)
    if (!first.ok) return

    expect(first.brand.brandName).toBe('Nha Khoa Minh Châu')
    expect(first.brand.locale).toBe('vi')
    expect(first.brand.currency).toBe('VND')
    expect(first.brand.industry).toBe('clinic')
    expect(first.brand.industryConfidence).toBe('matched')
    expect(first.brand.extractionSource).toBe('html_metadata')
    expect(first.brand.contrast.originalHex).toBe('#FDE047')
    expect(first.brand.contrast.wasAdjusted).toBe(true)
    expect(first.brand.contrast.meetsWcagAa).toBe(true)
    expect(first.brand.contrast.adjustedRatio).toBeGreaterThanOrEqual(4.5)
    expect(wcagContrastRatio(first.brand.primaryHex, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
  })

  it('preserves already-accessible colors and lightens dark brand colors on dark surfaces', () => {
    const alreadyGood = ensureWcagAaContrast('#1E3A8A', '#FFFFFF', 4.5)
    expect(alreadyGood.wasAdjusted).toBe(false)
    expect(alreadyGood.adjustedHex).toBe('#1E3A8A')
    expect(alreadyGood.meetsWcagAa).toBe(true)

    const whiteOnWhite = ensureWcagAaContrast('#FFFFFF', '#FFFFFF', 4.5)
    expect(whiteOnWhite.wasAdjusted).toBe(true)
    expect(whiteOnWhite.meetsWcagAa).toBe(true)
    expect(wcagContrastRatio(whiteOnWhite.adjustedHex, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)

    const darkOnDark = ensureWcagAaContrast('#1E293B', '#0F172A', 4.5)
    expect(darkOnDark.wasAdjusted).toBe(true)
    expect(darkOnDark.meetsWcagAa).toBe(true)
    expect(wcagContrastRatio(darkOnDark.adjustedHex, '#0F172A')).toBeGreaterThanOrEqual(4.5)
  })

  it('deterministically classifies all 5 industries and falls back cleanly without HTML', () => {
    const fixtures: readonly {
      readonly url: string
      readonly html: string
      readonly industry: BusinessIndustry
      readonly currency: SandboxCurrency
      readonly locale: SandboxLocale
    }[] = [
      {
        url: 'https://northwind-goods.com',
        html: '<html lang="en"><head><title>Northwind Goods | Online Store</title></head><body>Shop apparel catalog, add to cart & checkout $48.00</body></html>',
        industry: 'retail_shop',
        currency: 'USD',
        locale: 'en',
      },
      {
        url: 'https://kestrel-creative.co.uk',
        html: '<html lang="en"><head><title>Kestrel Creative Studio</title></head><body>Branding, digital marketing agency and retainer campaigns £1,800</body></html>',
        industry: 'agency',
        currency: 'GBP',
        locale: 'en',
      },
      {
        url: 'https://harbor-dental.de',
        html: '<html lang="en"><head><title>Harbor Dental Clinic</title></head><body>Patient diagnostics, dentist consultations and therapy €120</body></html>',
        industry: 'clinic',
        currency: 'EUR',
        locale: 'en',
      },
      {
        url: 'https://cedar-roastery.example.com',
        html: '<html lang="en"><head><title>Cedar Roastery &amp; Bistro</title></head><body>Dining menu, coffee flights, and table reservations $24</body></html>',
        industry: 'hospitality',
        currency: 'USD',
        locale: 'en',
      },
      {
        url: 'https://apex-field-care.example.com',
        html: '<html lang="en"><head><title>Apex Field Care</title></head><body>Plumbing, electrical maintenance, and same-day repair services $145</body></html>',
        industry: 'services',
        currency: 'USD',
        locale: 'en',
      },
    ]

    for (const fx of fixtures) {
      const res = intakeBrandFromUrl(fx.url, { html: fx.html })
      expect(res.ok).toBe(true)
      if (!res.ok) continue
      expect(res.brand.industry).toBe(fx.industry)
      expect(res.brand.currency).toBe(fx.currency)
      expect(res.brand.locale).toBe(fx.locale)
      expect(res.brand.contrast.meetsWcagAa).toBe(true)
    }

    // URL-only deterministic fallback
    const fallback = intakeBrandFromUrl('https://www.alder-works.example.com')
    expect(fallback.ok).toBe(true)
    if (fallback.ok) {
      expect(fallback.brand.brandName).toBe('Alder Works')
      expect(fallback.brand.extractionSource).toBe('url_fallback')
      expect(fallback.brand.industry).toBe('services')
      expect(fallback.brand.industryConfidence).toBe('fallback')
      expect(fallback.brand.contrast.meetsWcagAa).toBe(true)
    }
  })
})

describe('Instant <100ms deterministic synthetic sandbox seeder & BigInt ledger conservation', () => {
  it('seeds deterministically in <100ms with balanced BigInt double-entry journal lines and outboundDisabled: true', () => {
    const intake = intakeBrandFromUrl('https://cedar-loom.co.uk', {
      html: `<html lang="en"><head>
        <meta property="og:site_name" content="Cedar &amp; Loom" />
        <meta name="theme-color" content="#0F766E" />
        <title>Cedar &amp; Loom | Apparel Boutique</title>
      </head><body>Shop canvas totes and apparel catalog £48.00</body></html>`,
    })
    expect(intake.ok).toBe(true)
    if (!intake.ok) return

    const nowMs = 1_760_000_000_000
    const t0 = performance.now()
    const first = seedDemoSandbox(intake.brand, { nowMs, ttlSeconds: 1800 })
    const elapsedMs = performance.now() - t0
    const second = seedDemoSandbox(intake.brand, { nowMs, ttlSeconds: 1800 })

    expect(elapsedMs).toBeLessThan(100)
    expect(first).toEqual(second)

    // Hard sandbox safety invariants
    expect(first.policy.outboundDisabled).toBe(true)
    expect(first.policy.outboundMessagingAllowed).toBe(false)
    expect(first.policy.webhookDeliveryAllowed).toBe(false)
    expect(first.policy.realPaymentsAllowed).toBe(false)
    expect(first.policy.readOnlyBanner).toBe(true)
    expect(first.policy.syntheticDataOnly).toBe(true)

    // Ephemeral expiry token behavior
    expect(first.session.expiresAtMs).toBe(nowMs + 1_800_000)
    expect(first.session.token.startsWith('sbx_sbx-')).toBe(true)
    expect(isSandboxSessionExpired(first.session, nowMs)).toBe(false)
    expect(isSandboxSessionExpired(first.session, nowMs + 1_799_999)).toBe(false)
    expect(isSandboxSessionExpired(first.session, nowMs + 1_800_000)).toBe(true)

    // All customer & staff handles use RFC 2606 .invalid sandbox domain
    expect(first.customers.every((c) => c.syntheticEmail.endsWith('.sandbox.invalid'))).toBe(true)
    expect(first.staff.every((s) => s.syntheticHandle.endsWith('.sandbox.invalid'))).toBe(true)
    expect(first.staff.every((s) => !s.permissions.some((p) => p.includes('outbound') || p.includes('send')))).toBe(true)

    // BigInt double-entry ledger conservation
    const proof = verifySandboxLedgerConservation(first)
    expect(proof.ok).toBe(true)
    expect(proof.unbalancedEntryIds).toEqual([])
    expect(proof.totalDebitsMinor).toBeGreaterThan(0n)
    expect(proof.totalDebitsMinor).toBe(proof.totalCreditsMinor)
    expect(proof.trialBalanceNetMinor).toBe(0n)
    expect(first.ledgerSummary.isBalanced).toBe(true)

    // Order totals equal sum of customer lifetime spends
    const orderTotalSum = first.orders.reduce((acc, o) => acc + o.totalMinor, 0n)
    const customerSpendSum = first.customers.reduce((acc, c) => acc + c.lifetimeSpendMinor, 0n)
    expect(customerSpendSum).toBe(orderTotalSum)
  })

  it('maintains <100ms total seeding time and exact ledger balance across all 5 industries and 4 currencies', () => {
    const combos: readonly { readonly industry: BusinessIndustry; readonly currency: SandboxCurrency; readonly locale: SandboxLocale }[] = [
      { industry: 'retail_shop', currency: 'VND', locale: 'vi' },
      { industry: 'agency', currency: 'USD', locale: 'en' },
      { industry: 'clinic', currency: 'GBP', locale: 'en' },
      { industry: 'hospitality', currency: 'EUR', locale: 'en' },
      { industry: 'services', currency: 'VND', locale: 'vi' },
    ]

    const start = performance.now()
    for (const combo of combos) {
      const hostSlug = combo.industry.replaceAll('_', '-')
      const intake = intakeBrandFromUrl(`https://demo-${hostSlug}.example.com`, {
        fallbackIndustry: combo.industry,
        fallbackCurrency: combo.currency,
        fallbackLocale: combo.locale,
      })
      expect(intake.ok).toBe(true)
      if (!intake.ok) continue

      const dataset = seedDemoSandbox(intake.brand, { nowMs: 1_760_000_000_000 })
      const proof = verifySandboxLedgerConservation(dataset)
      expect(proof.ok, `${combo.industry}/${combo.currency} ledger must balance`).toBe(true)
      expect(dataset.policy.outboundDisabled).toBe(true)
      expect(dataset.products.length).toBe(8)
      expect(dataset.customers.length).toBe(10)
      expect(dataset.orders.length).toBe(12)
    }
    expect(performance.now() - start).toBeLessThan(100)
  })
})

describe('Transparent SaaS-replacement & AI token-economics calculator (BigInt exact)', () => {
  it('computes exact monthly/3-year TCO delta, break-even days/months, 0 per-seat tax, and conservation checks', () => {
    const result = calculateSaasReplacementRoi({
      currency: 'USD',
      seatCount: 20,
      monthlyGmvMinor: 5_000_000n, // $50,000.00 monthly GMV
      horizonMonths: 36,
      daysPerMonth: 30,
      saasStack: [
        {
          id: 'pos_erp',
          name: 'Cloud POS & ERP',
          category: 'pos_erp',
          pricingModel: 'hybrid',
          baseMonthlyMinor: 9_900n, // $99.00 base
          perSeatMonthlyMinor: 3_000n, // $30.00/seat * 20 = $600.00 -> total $699.00
        },
        {
          id: 'crm',
          name: 'Team CRM',
          category: 'crm',
          pricingModel: 'per_seat',
          baseMonthlyMinor: 0n,
          perSeatMonthlyMinor: 4_500n, // $45.00/seat * 20 = $900.00
        },
        {
          id: 'invoicing',
          name: 'Invoicing Suite',
          category: 'invoicing',
          pricingModel: 'flat_monthly',
          baseMonthlyMinor: 6_500n, // $65.00 flat
          perSeatMonthlyMinor: 0n,
        },
        {
          id: 'helpdesk',
          name: 'Support Helpdesk',
          category: 'helpdesk',
          pricingModel: 'per_seat',
          baseMonthlyMinor: 0n,
          perSeatMonthlyMinor: 2_500n, // $25.00/seat * 10 activeSeats = $250.00
          activeSeats: 10,
        },
        {
          id: 'ecom_plugins',
          name: 'E-Commerce Checkout Plugins',
          category: 'ecommerce_plugins',
          pricingModel: 'flat_monthly',
          baseMonthlyMinor: 4_900n, // $49.00 + 1.00% of $50,000 ($500.00) = $549.00
          perSeatMonthlyMinor: 0n,
          revenueShareBps: 100,
        },
      ],
      ownedDeployment: {
        oneTimeSetupMinor: 450_000n, // $4,500.00 one-time setup
        monthlyHostingMinor: 6_000n, // $60.00/mo local-first/VPS hosting
        monthlySupportRetainerMinor: 10_000n, // $100.00/mo optional support
      },
      aiTokenBudget: {
        mode: 'prepaid_wallet',
        monthlyCapMinor: 15_000n, // $150.00/mo hard cap
        estimatedMonthlyInputTokens: 10_000_000n, // 10M input * $1.50/1M = $15.00 (1,500 cents)
        estimatedMonthlyOutputTokens: 5_000_000n, // 5M output * $6.00/1M = $30.00 (3,000 cents)
        inputRatePerMillionTokensMinor: 150n,
        outputRatePerMillionTokensMinor: 600n,
      },
    })

    // SaaS Monthly: 69,900 + 90,000 + 6,500 + 25,000 + 54,900 = 246,300 cents ($2,463.00/mo)
    expect(result.saasMonthlyTotalMinor).toBe(246_300n)
    expect(result.saasHorizonTotalMinor).toBe(246_300n * 36n) // 8,866,800 cents
    // Marginal per-seat SaaS tax across per-seat/hybrid tools: 3,000 + 4,500 + 2,500 = 10,000 cents/seat/mo
    expect(result.saasPerSeatMarginalMonthlyMinor).toBe(10_000n)

    // AI token cost: 1,500 + 3,000 = 4,500 cents (< 15,000 cap)
    expect(result.aiEstimatedUsageMonthlyMinor).toBe(4_500n)
    expect(result.aiEffectiveMonthlyMinor).toBe(4_500n)

    // Owned recurring: 6,000 + 10,000 + 4,500 + 0 = 20,500 cents ($205.00/mo)
    expect(result.ownedPerSeatMarginalMonthlyMinor).toBe(0n)
    expect(result.ownedMonthlySeatTaxMinor).toBe(0n)
    expect(result.ownedMonthlyInfraMinor).toBe(16_000n)
    expect(result.ownedMonthlyRecurringMinor).toBe(20_500n)
    // Owned 3-year TCO: 450,000 + 20,500 * 36 = 1,188,000 cents
    expect(result.ownedHorizonTotalMinor).toBe(1_188_000n)

    // Monthly & 3-year deltas
    expect(result.monthlyDeltaMinor).toBe(225_800n) // $2,258.00/mo saved
    expect(result.horizonDeltaMinor).toBe(7_678_800n) // $76,788.00 saved over 3 years
    expect(result.savingsPctBps).toBe(8660) // 86.60%

    // Break-even: ceil(450,000 * 30 / 225,800) = ceil(59.787...) = 60 days; ceil(450,000 * 10 / 225,800) / 10 = 2.0 months
    expect(result.breakEvenStatus).toBe('achievable')
    expect(result.breakEvenDays).toBe(60)
    expect(result.breakEvenMonths).toBe(2.0)

    // Conservation checks & transparent assumptions
    expect(result.conservationCheck).toEqual({
      saasItemsSumMatchesMonthlyTotal: true,
      ownedRecurringSumMatchesComponents: true,
      horizonDeltaMatchesExactDifference: true,
      perSeatDeltaMatchesExactDifference: true,
    })
    expect(result.assumptions.length).toBeGreaterThanOrEqual(10)
    expect(result.assumptions.some((a) => a.key === 'zero_hidden_multipliers')).toBe(true)
    expect(result.assumptions.some((a) => a.key === 'owned_per_seat_tax')).toBe(true)
  })

  it('clamps AI usage at monthlyCapMinor, supports BYOK worst-case cap, immediate/unreachable break-even, and VND minor units', () => {
    // 1. Estimated token usage exceeds cap -> clamped at monthlyCapMinor
    const clamped = calculateSaasReplacementRoi({
      currency: 'VND',
      seatCount: 12,
      saasStack: [
        {
          id: 'pos',
          name: 'Retail POS SaaS',
          category: 'pos_erp',
          pricingModel: 'per_seat',
          baseMonthlyMinor: 0n,
          perSeatMonthlyMinor: 450_000n, // 5,400,000 VND/mo
        },
      ],
      ownedDeployment: {
        oneTimeSetupMinor: 0n,
        monthlyHostingMinor: 1_200_000n,
      },
      aiTokenBudget: {
        mode: 'byok',
        monthlyCapMinor: 1_000_000n,
        estimatedMonthlyInputTokens: 50_000_000n,
        estimatedMonthlyOutputTokens: 20_000_000n,
        inputRatePerMillionTokensMinor: 35_000n, // 1,750,000
        outputRatePerMillionTokensMinor: 140_000n, // 2,800,000 -> total 4,550,000 > cap 1,000,000
      },
    })
    expect(clamped.aiEstimatedUsageMonthlyMinor).toBe(4_550_000n)
    expect(clamped.aiEffectiveMonthlyMinor).toBe(1_000_000n)
    expect(clamped.breakEvenStatus).toBe('immediate')
    expect(clamped.breakEvenDays).toBe(0)
    expect(clamped.breakEvenMonths).toBe(0)
    expect(formatMinorUnits(clamped.monthlyDeltaMinor, 'VND')).toBe('3200000 VND')

    // 2. Unreachable break-even when owned monthly cost >= current SaaS spend
    const noSavings = calculateSaasReplacementRoi({
      currency: 'EUR',
      seatCount: 2,
      saasStack: [
        {
          id: 'tiny',
          name: 'Basic Tool',
          category: 'other',
          pricingModel: 'flat_monthly',
          baseMonthlyMinor: 2_000n,
          perSeatMonthlyMinor: 0n,
        },
      ],
      ownedDeployment: {
        oneTimeSetupMinor: 100_000n,
        monthlyHostingMinor: 3_000n,
      },
      aiTokenBudget: {
        mode: 'prepaid_wallet',
        monthlyCapMinor: 5_000n,
      },
    })
    expect(noSavings.aiEstimatedUsageMonthlyMinor).toBeNull()
    expect(noSavings.aiEffectiveMonthlyMinor).toBe(5_000n)
    expect(noSavings.monthlyDeltaMinor).toBe(-6_000n)
    expect(noSavings.breakEvenStatus).toBe('never_at_current_inputs')
    expect(noSavings.breakEvenDays).toBeNull()
    expect(noSavings.breakEvenMonths).toBeNull()
  })

  it('refuses token estimates without explicit per-million rates (no hidden token pricing)', () => {
    expect(() =>
      calculateSaasReplacementRoi({
        currency: 'USD',
        seatCount: 5,
        saasStack: [],
        ownedDeployment: {
          oneTimeSetupMinor: 0n,
          monthlyHostingMinor: 2_000n,
        },
        aiTokenBudget: {
          mode: 'byok',
          monthlyCapMinor: 10_000n,
          estimatedMonthlyInputTokens: 1_000_000n,
        },
      }),
    ).toThrow(DemoSandboxError)
  })
})

describe('End-to-end 30-second URL-to-sandbox package orchestrator', () => {
  it('refuses SSRF targets before seeding and produces a full verified package for public URLs', () => {
    const blocked = generateDemoSandboxPackage({
      url: 'http://169.254.169.254/latest/meta-data/iam/security-credentials/',
    })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) {
      expect(blocked.url.code).toBe('LINK_LOCAL_IPV4_BLOCKED')
    }

    const ok = generateDemoSandboxPackage({
      url: 'https://harbor-roasters.co.uk',
      intake: {
        html: '<html lang="en"><head><title>Harbor Roasters | Coffee &amp; Bakery</title><meta name="theme-color" content="#FBBF24" /></head><body>Cafe menu, dining and table reservations £22</body></html>',
      },
      seed: { nowMs: 1_760_000_000_000, ttlSeconds: 900 },
      roi: {
        seatCount: 10,
        saasStack: [
          {
            id: 'pos',
            name: 'Hospitality POS',
            category: 'pos_erp',
            pricingModel: 'per_seat',
            baseMonthlyMinor: 0n,
            perSeatMonthlyMinor: 4_000n,
          },
        ],
        ownedDeployment: {
          oneTimeSetupMinor: 120_000n,
          monthlyHostingMinor: 4_000n,
        },
        aiTokenBudget: {
          mode: 'prepaid_wallet',
          monthlyCapMinor: 6_000n,
        },
      },
    })

    expect(ok.ok).toBe(true)
    if (!ok.ok) return

    expect(ok.brand.currency).toBe('GBP')
    expect(ok.brand.industry).toBe('hospitality')
    expect(ok.brand.contrast.meetsWcagAa).toBe(true)
    expect(ok.sandbox.policy.outboundDisabled).toBe(true)
    expect(verifySandboxLedgerConservation(ok.sandbox).ok).toBe(true)
    expect(ok.roi?.currency).toBe('GBP')
    expect(ok.roi?.ownedPerSeatMarginalMonthlyMinor).toBe(0n)
    expect(ok.roi?.monthlyDeltaMinor).toBe(30_000n)
    expect(ok.roi?.breakEvenMonths).toBe(4)
  })
})
