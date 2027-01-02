import { describe, expect, it } from 'vitest'
import {
  applyApprovedCodeToCatalog,
  type CatalogSku,
  type CodeCandidate,
  type ExternalCodeObservation,
  findCodeCandidates,
  findCodeCandidatesWithReport,
  reviewCodeCandidate,
} from './finder.ts'
import {
  canonicalMakerKey,
  computeGs1CheckDigit,
  extractMakerCodes,
  normalizeMakerCode,
  validateBarcode,
  validateMakerCode,
  verifyGs1CheckDigit,
} from './validate.ts'

describe('barcode validation (GTIN-8 / UPC-A / EAN-13 / GTIN-14)', () => {
  it('accepts valid GTIN-8, UPC-A, EAN-13, and GTIN-14 barcodes and normalizes scanner prefixes', () => {
    const gtin8 = validateBarcode('96385074')
    expect(gtin8).toEqual({
      ok: true,
      format: 'GTIN-8',
      digits: '96385074',
      gtin14: '00000096385074',
      checkDigit: 4,
      internalOnly: false,
    })

    const upca = validateBarcode('036000291452')
    expect(upca).toEqual({
      ok: true,
      format: 'UPC-A',
      digits: '036000291452',
      gtin14: '00036000291452',
      checkDigit: 2,
      internalOnly: false,
    })

    const ean13 = validateBarcode(']E0 4006381-333931')
    expect(ean13).toEqual({
      ok: true,
      format: 'EAN-13',
      digits: '4006381333931',
      gtin14: '04006381333931',
      checkDigit: 1,
      internalOnly: false,
    })

    const gtin14 = validateBarcode('10012345678902')
    expect(gtin14).toEqual({
      ok: true,
      format: 'GTIN-14',
      digits: '10012345678902',
      gtin14: '10012345678902',
      checkDigit: 2,
      internalOnly: false,
    })

    // In-store restricted prefix 200-299 is valid GS1 but flagged internalOnly
    const internalBody = '200000000001'
    const internal = validateBarcode(`${internalBody}${computeGs1CheckDigit(internalBody)}`)
    expect(internal.ok).toBe(true)
    if (internal.ok) {
      expect(internal.internalOnly).toBe(true)
    }
  })

  it('planted fault: rejects corrupted check digits on every supported GTIN length', () => {
    const validSamples = ['96385074', '036000291452', '4006381333931', '10012345678902']
    for (const valid of validSamples) {
      expect(verifyGs1CheckDigit(valid)).toBe(true)
      const wrongLast = (Number(valid.at(-1)) + 1) % 10
      const corrupted = `${valid.slice(0, -1)}${wrongLast}`
      const res = validateBarcode(corrupted)
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.reason).toBe('invalid_check_digit')
        expect(res.expectedCheckDigit).toBe(Number(valid.at(-1)))
        expect(res.actualCheckDigit).toBe(wrongLast)
      }
    }
  })

  it('planted fault: rejects empty, non-numeric, wrong-length, and all-zero barcodes', () => {
    expect(validateBarcode('   ')).toMatchObject({ ok: false, reason: 'empty' })
    expect(validateBarcode('ABC1234567890')).toMatchObject({ ok: false, reason: 'non_numeric' })
    expect(validateBarcode('1234567890')).toMatchObject({ ok: false, reason: 'unsupported_length' })
    expect(validateBarcode('0000000000000')).toMatchObject({ ok: false, reason: 'all_zeros' })
  })
})

describe('maker-code normalization and extraction', () => {
  it('extracts labeled and bare maker codes while ignoring pure measurements and barcodes', () => {
    const text = 'LED Ceiling Lamp 50W 220V Model: kx-500/a (EAN 4006381333931) spare ZX-90B 500ML'
    const extracted = extractMakerCodes(text)
    expect(extracted.map((e) => e.normalized)).toEqual(['KX-500/A', 'ZX-90B'])
    expect(extracted[0]?.sourceHint).toBe('labeled')
    expect(extracted[1]?.sourceHint).toBe('token')
    expect(canonicalMakerKey('kx 500 / a')).toBe('KX500A')
    expect(normalizeMakerCode('  ab--120  ')).toBe('AB-120')
  })

  it('rejects unit-like, numeric-only, and too-short maker codes', () => {
    expect(validateMakerCode('220V')).toMatchObject({ ok: false, reason: 'unit_like' })
    expect(validateMakerCode('500ML')).toMatchObject({ ok: false, reason: 'unit_like' })
    expect(validateMakerCode('123456')).toMatchObject({ ok: false, reason: 'numeric_only' })
    expect(validateMakerCode('A1')).toMatchObject({ ok: false, reason: 'too_short' })
  })
})

describe('candidate matching and human-approval gate', () => {
  const catalog: readonly CatalogSku[] = [
    { id: 'sku-1', name: 'Cordless Drill Compact', brand: 'Helios' },
    { id: 'sku-2', name: 'Impact Driver Kit', brand: 'Helios', barcode: '4006381333931' },
  ]

  const baseSource = {
    kind: 'manufacturer_catalog' as const,
    ref: 'catalog://helios/2026-q4#row-18',
    observedAt: '2026-12-30T10:00:00Z',
  }

  it('scores valid attributed candidates as proposed and quarantines bad check digits and unattributed inputs', () => {
    const observations: ExternalCodeObservation[] = [
      {
        barcode: '036000291452',
        makerCode: 'hd-200x',
        brand: 'Helios',
        title: 'Cordless Drill Compact Model: HD-200X',
        source: baseSource,
      },
      {
        // Bad check digit must be rejected, never proposed
        barcode: '036000291459',
        brand: 'Helios',
        title: 'Cordless Drill Compact',
        source: baseSource,
      },
      {
        // Missing attribution ref must be rejected
        barcode: '96385074',
        brand: 'Helios',
        source: { kind: 'supplier_sheet', ref: '   ', observedAt: '2026-12-30T10:00:00Z' },
      },
    ]

    const report = findCodeCandidatesWithReport(catalog[0]!, observations, catalog)
    expect(report.rejected).toHaveLength(2)
    expect(report.rejected[0]?.reason).toContain('Invalid GS1 check digit')
    expect(report.rejected[1]?.reason).toContain('source attribution')

    expect(report.candidates).toHaveLength(2)
    for (const candidate of report.candidates) {
      expect(candidate.status).toBe('proposed')
      expect(candidate.source).toEqual(baseSource)
      expect(candidate.evidence.length).toBeGreaterThan(0)
      expect(candidate.confidence).toBeGreaterThan(0.5)
    }
    expect(report.candidates.find((c) => c.kind === 'barcode')?.value).toBe('036000291452')
    expect(report.candidates.find((c) => c.kind === 'maker_code')?.value).toBe('HD-200X')
  })

  it('planted fault: refuses catalog write for unapproved, rejected, bot-reviewed, or tampered candidates', () => {
    const [proposed] = findCodeCandidates(
      catalog[0]!,
      [{ barcode: '036000291452', brand: 'Helios', title: 'Cordless Drill Compact', source: baseSource }],
      catalog,
    )
    expect(proposed).toBeDefined()

    // 1. Proposed (unapproved) match MUST be refused
    const unapprovedWrite = applyApprovedCodeToCatalog(catalog, proposed!)
    expect(unapprovedWrite).toMatchObject({ ok: false, code: 'NOT_APPROVED' })

    // 2. Rejected match MUST be refused
    const rejected = reviewCodeCandidate(proposed!, {
      status: 'rejected',
      reviewerId: 'user-merchandiser-1',
      reviewedAt: '2026-12-30T10:05:00Z',
      note: 'Wrong packaging variant',
    })
    expect(applyApprovedCodeToCatalog(catalog, rejected)).toMatchObject({
      ok: false,
      code: 'NOT_APPROVED',
    })

    // 3. Spoofed status='approved' without review metadata MUST be refused
    const spoofedNoReview: CodeCandidate = { ...proposed!, status: 'approved' }
    expect(applyApprovedCodeToCatalog(catalog, spoofedNoReview)).toMatchObject({
      ok: false,
      code: 'MISSING_HUMAN_REVIEW',
    })

    // 4. Bot / automated reviewer MUST be refused both in reviewCodeCandidate and applyApprovedCodeToCatalog
    expect(() =>
      reviewCodeCandidate(proposed!, {
        status: 'approved',
        reviewerId: 'auto',
        reviewedAt: '2026-12-30T10:05:00Z',
      }),
    ).toThrow(/not a human actor/)

    const spoofedBot: CodeCandidate = {
      ...proposed!,
      status: 'approved',
      review: { status: 'approved', reviewerId: 'bot', reviewedAt: '2026-12-30T10:05:00Z' },
    }
    expect(applyApprovedCodeToCatalog(catalog, spoofedBot)).toMatchObject({
      ok: false,
      code: 'NON_HUMAN_REVIEWER',
    })

    // 5. Tampered approved candidate with corrupted check digit MUST be refused
    const tamperedBadDigit: CodeCandidate = {
      ...proposed!,
      value: '036000291459',
      status: 'approved',
      review: { status: 'approved', reviewerId: 'user-merchandiser-1', reviewedAt: '2026-12-30T10:05:00Z' },
    }
    expect(applyApprovedCodeToCatalog(catalog, tamperedBadDigit)).toMatchObject({
      ok: false,
      code: 'INVALID_CODE_VALUE',
    })

    // Original catalog must remain completely untouched
    expect(catalog[0]?.barcode).toBeUndefined()
  })

  it('refuses duplicate barcode collisions and silent overwrites, and succeeds with human approval', () => {
    // Duplicate barcode already owned by sku-2
    const [dupCandidate] = findCodeCandidates(
      catalog[0]!,
      [{ barcode: '4006381333931', brand: 'Helios', title: 'Cordless Drill Compact', source: baseSource }],
      catalog,
    )
    expect(dupCandidate?.conflicts.length).toBe(1)
    const approvedDup = reviewCodeCandidate(dupCandidate!, {
      status: 'approved',
      reviewerId: 'user-merchandiser-1',
      reviewedAt: '2026-12-30T10:10:00Z',
    })
    expect(applyApprovedCodeToCatalog(catalog, approvedDup)).toMatchObject({
      ok: false,
      code: 'DUPLICATE_BARCODE_ON_OTHER_SKU',
    })

    // Happy path: human approves clean barcode for sku-1
    const [cleanCandidate] = findCodeCandidates(
      catalog[0]!,
      [{ barcode: '036000291452', brand: 'Helios', title: 'Cordless Drill Compact', source: baseSource }],
      catalog,
    )
    const approved = reviewCodeCandidate(cleanCandidate!, {
      status: 'approved',
      reviewerId: 'user-merchandiser-1',
      reviewedAt: '2026-12-30T10:12:00Z',
    })
    const applied = applyApprovedCodeToCatalog(catalog, approved)
    expect(applied.ok).toBe(true)
    if (!applied.ok) return

    expect(applied.catalog[0]?.barcode).toBe('036000291452')
    expect(applied.audit).toMatchObject({
      skuId: 'sku-1',
      kind: 'barcode',
      previousValue: undefined,
      nextValue: '036000291452',
      reviewerId: 'user-merchandiser-1',
    })

    // Attempt to silently overwrite sku-1's barcode without allowReplace + note MUST fail
    const [replacement] = findCodeCandidates(
      applied.catalog[0]!,
      [{ barcode: '96385074', brand: 'Helios', title: 'Cordless Drill Compact', source: baseSource }],
      applied.catalog,
    )
    const approvedNoNote = reviewCodeCandidate(replacement!, {
      status: 'approved',
      reviewerId: 'user-merchandiser-1',
      reviewedAt: '2026-12-30T10:20:00Z',
    })
    expect(applyApprovedCodeToCatalog(applied.catalog, approvedNoNote)).toMatchObject({
      ok: false,
      code: 'EXISTING_CODE_CONFLICT',
    })

    // With explicit allowReplace + review note, overwrite succeeds cleanly
    const approvedWithNote = reviewCodeCandidate(replacement!, {
      status: 'approved',
      reviewerId: 'user-merchandiser-1',
      reviewedAt: '2026-12-30T10:25:00Z',
      note: 'Supplier re-packed with new GTIN-8 box code',
    })
    const replaced = applyApprovedCodeToCatalog(applied.catalog, approvedWithNote, { allowReplace: true })
    expect(replaced.ok).toBe(true)
    if (replaced.ok) {
      expect(replaced.catalog[0]?.barcode).toBe('96385074')
      expect(replaced.audit.previousValue).toBe('036000291452')
    }
  })
})
