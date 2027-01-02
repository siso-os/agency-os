// Candidate barcode & maker-code matching with mandatory source attribution
// and an explicit human-approval gate before any catalogue SKU write.

import {
  type BarcodeFormat,
  canonicalMakerKey,
  extractMakerCodes,
  validateBarcode,
  validateMakerCode,
} from './validate.ts'

export type CodeKind = 'barcode' | 'maker_code'

export type MatchSourceKind =
  | 'supplier_sheet'
  | 'manufacturer_catalog'
  | 'packaging_ocr'
  | 'marketplace_export'
  | 'manual_entry'

export interface MatchSource {
  readonly kind: MatchSourceKind
  /** Stable attribution pointer (e.g. sheet filename + row, catalog URL, document id). */
  readonly ref: string
  /** ISO-8601 timestamp when the code was observed. */
  readonly observedAt: string
}

export type EvidenceSignal =
  | 'valid_gtin_check_digit'
  | 'source_reliability'
  | 'exact_maker_code_match'
  | 'brand_match'
  | 'title_token_overlap'
  | 'labeled_code_extraction'
  | 'internal_prefix_penalty'
  | 'existing_sku_conflict_penalty'
  | 'duplicate_barcode_penalty'

export interface EvidenceItem {
  readonly signal: EvidenceSignal
  readonly weight: number
  readonly detail: string
}

export type ApprovalStatus = 'proposed' | 'approved' | 'rejected'

export interface HumanReviewDecision {
  readonly status: 'approved' | 'rejected'
  readonly reviewerId: string
  readonly reviewedAt: string
  readonly note?: string
}

export interface CatalogSku {
  readonly id: string
  readonly name: string
  readonly brand?: string
  readonly barcode?: string
  readonly makerCode?: string
}

export interface ExternalCodeObservation {
  readonly barcode?: string
  readonly makerCode?: string
  readonly title?: string
  readonly brand?: string
  readonly source: MatchSource
}

export interface CodeCandidate {
  readonly id: string
  readonly skuId: string
  readonly kind: CodeKind
  readonly value: string
  readonly canonicalKey: string
  readonly barcodeFormat?: BarcodeFormat
  readonly confidence: number
  readonly source: MatchSource
  readonly evidence: readonly EvidenceItem[]
  readonly status: ApprovalStatus
  readonly review?: HumanReviewDecision
  readonly conflicts: readonly string[]
}

export interface RejectedObservation {
  readonly kind: CodeKind | 'observation'
  readonly rawValue: string
  readonly sourceRef: string
  readonly reason: string
}

export interface CandidateSearchReport {
  readonly candidates: readonly CodeCandidate[]
  readonly rejected: readonly RejectedObservation[]
}

export interface CatalogWriteAudit {
  readonly skuId: string
  readonly kind: CodeKind
  readonly previousValue: string | undefined
  readonly nextValue: string
  readonly candidateId: string
  readonly reviewerId: string
  readonly reviewedAt: string
  readonly source: MatchSource
  readonly note?: string
}

export type CatalogWriteErrorCode =
  | 'NOT_APPROVED'
  | 'MISSING_HUMAN_REVIEW'
  | 'NON_HUMAN_REVIEWER'
  | 'MISSING_ATTRIBUTION'
  | 'INVALID_CODE_VALUE'
  | 'SKU_NOT_FOUND'
  | 'EXISTING_CODE_CONFLICT'
  | 'DUPLICATE_BARCODE_ON_OTHER_SKU'

export type CatalogWriteResult =
  | {
      readonly ok: true
      readonly catalog: readonly CatalogSku[]
      readonly audit: CatalogWriteAudit
    }
  | {
      readonly ok: false
      readonly code: CatalogWriteErrorCode
      readonly reason: string
    }

const SOURCE_BASE_WEIGHT: Readonly<Record<MatchSourceKind, number>> = {
  manufacturer_catalog: 0.45,
  supplier_sheet: 0.35,
  packaging_ocr: 0.3,
  marketplace_export: 0.25,
  manual_entry: 0.4,
}

const DISALLOWED_REVIEWER_RE = /^(?:auto|automatic|system|bot|agent|cron|worker|script|importer|unknown)$/i

function isValidIsoTimestamp(value: string): boolean {
  if (!value || typeof value !== 'string') return false
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return false
  return Number.isFinite(Date.parse(value))
}

function hasValidSource(source: MatchSource | undefined): boolean {
  return Boolean(
    source &&
      typeof source.ref === 'string' &&
      source.ref.trim().length > 0 &&
      source.kind in SOURCE_BASE_WEIGHT &&
      isValidIsoTimestamp(source.observedAt),
  )
}

function tokenize(text: string | undefined): Set<string> {
  if (!text) return new Set()
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\p{L}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length >= 2)
  return new Set(tokens)
}

function tokenOverlapRatio(a: string | undefined, b: string | undefined): number {
  const left = tokenize(a)
  const right = tokenize(b)
  if (left.size === 0 || right.size === 0) return 0
  let common = 0
  for (const token of left) {
    if (right.has(token)) common += 1
  }
  const denom = Math.min(left.size, right.size)
  return denom === 0 ? 0 : common / denom
}

function clampConfidence(raw: number): number {
  const clamped = Math.max(0, Math.min(0.99, raw))
  return Math.round(clamped * 10_000) / 10_000
}

function buildBarcodeOwnershipIndex(catalog: readonly CatalogSku[]): Map<string, string> {
  const index = new Map<string, string>()
  for (const item of catalog) {
    if (!item.barcode) continue
    const checked = validateBarcode(item.barcode)
    if (checked.ok) {
      index.set(checked.gtin14, item.id)
    }
  }
  return index
}

function scoreSharedContext(
  sku: CatalogSku,
  obs: ExternalCodeObservation,
  evidence: EvidenceItem[],
): number {
  let score = 0
  const baseWeight = SOURCE_BASE_WEIGHT[obs.source.kind]
  score += baseWeight
  evidence.push({
    signal: 'source_reliability',
    weight: baseWeight,
    detail: `Source ${obs.source.kind} (${obs.source.ref})`,
  })

  if (sku.brand && obs.brand) {
    const skuBrand = sku.brand.trim().toLowerCase()
    const obsBrand = obs.brand.trim().toLowerCase()
    if (skuBrand.length > 0 && skuBrand === obsBrand) {
      score += 0.15
      evidence.push({
        signal: 'brand_match',
        weight: 0.15,
        detail: `Brand matches "${sku.brand.trim()}"`,
      })
    }
  }

  const overlap = tokenOverlapRatio(sku.name, obs.title)
  if (overlap > 0) {
    const titleWeight = Math.round(overlap * 0.25 * 10_000) / 10_000
    score += titleWeight
    evidence.push({
      signal: 'title_token_overlap',
      weight: titleWeight,
      detail: `Title token overlap ${(overlap * 100).toFixed(0)}%`,
    })
  }

  return score
}

/**
 * Find scored barcode and maker-code candidates for a catalogue SKU from external observations.
 * Every candidate starts in `status: 'proposed'` and carries mandatory source attribution and evidence.
 */
export function findCodeCandidatesWithReport(
  sku: CatalogSku,
  observations: readonly ExternalCodeObservation[],
  catalog: readonly CatalogSku[] = [sku],
): CandidateSearchReport {
  const barcodeOwners = buildBarcodeOwnershipIndex(catalog)
  const existingBarcode = sku.barcode ? validateBarcode(sku.barcode) : undefined
  const existingMakerKey = sku.makerCode ? canonicalMakerKey(sku.makerCode) : undefined

  const bestByKey = new Map<string, CodeCandidate>()
  const rejected: RejectedObservation[] = []

  const upsert = (candidate: CodeCandidate) => {
    const mapKey = `${candidate.kind}:${candidate.canonicalKey}`
    const prev = bestByKey.get(mapKey)
    if (!prev || candidate.confidence > prev.confidence) {
      bestByKey.set(mapKey, candidate)
    }
  }

  for (const obs of observations) {
    if (!hasValidSource(obs.source)) {
      rejected.push({
        kind: 'observation',
        rawValue: obs.barcode ?? obs.makerCode ?? obs.title ?? '',
        sourceRef: obs.source?.ref ?? '',
        reason: 'Missing or invalid mandatory source attribution (kind, ref, ISO observedAt)',
      })
      continue
    }

    if (obs.barcode !== undefined && obs.barcode.trim().length > 0) {
      const checked = validateBarcode(obs.barcode)
      if (!checked.ok) {
        rejected.push({
          kind: 'barcode',
          rawValue: obs.barcode,
          sourceRef: obs.source.ref,
          reason:
            checked.reason === 'invalid_check_digit'
              ? `Invalid GS1 check digit: expected ${checked.expectedCheckDigit}, got ${checked.actualCheckDigit}`
              : `Invalid barcode (${checked.reason})`,
        })
      } else {
        const evidence: EvidenceItem[] = []
        const conflicts: string[] = []
        let score = scoreSharedContext(sku, obs, evidence)

        score += 0.2
        evidence.push({
          signal: 'valid_gtin_check_digit',
          weight: 0.2,
          detail: `Valid ${checked.format} check digit (${checked.checkDigit})`,
        })

        if (checked.internalOnly) {
          score -= 0.15
          evidence.push({
            signal: 'internal_prefix_penalty',
            weight: -0.15,
            detail: 'Restricted in-store prefix (not a manufacturer GS1 prefix)',
          })
        }

        const ownerSkuId = barcodeOwners.get(checked.gtin14)
        if (ownerSkuId && ownerSkuId !== sku.id) {
          score -= 0.35
          const msg = `Barcode ${checked.digits} is already assigned to SKU ${ownerSkuId}`
          conflicts.push(msg)
          evidence.push({
            signal: 'duplicate_barcode_penalty',
            weight: -0.35,
            detail: msg,
          })
        }

        if (existingBarcode?.ok && existingBarcode.gtin14 !== checked.gtin14) {
          score -= 0.1
          const msg = `SKU ${sku.id} already has barcode ${existingBarcode.digits}`
          conflicts.push(msg)
          evidence.push({
            signal: 'existing_sku_conflict_penalty',
            weight: -0.1,
            detail: msg,
          })
        }

        upsert({
          id: `${sku.id}:barcode:${checked.gtin14}`,
          skuId: sku.id,
          kind: 'barcode',
          value: checked.digits,
          canonicalKey: checked.gtin14,
          barcodeFormat: checked.format,
          confidence: clampConfidence(score),
          source: obs.source,
          evidence,
          status: 'proposed',
          conflicts,
        })
      }
    }

    const makerInputs: Array<{ raw: string; labeled: boolean }> = []
    if (obs.makerCode !== undefined && obs.makerCode.trim().length > 0) {
      makerInputs.push({ raw: obs.makerCode, labeled: true })
    } else if (obs.title) {
      for (const extracted of extractMakerCodes(obs.title)) {
        makerInputs.push({ raw: extracted.raw, labeled: extracted.sourceHint === 'labeled' })
      }
    }

    for (const entry of makerInputs) {
      const checked = validateMakerCode(entry.raw)
      if (!checked.ok) {
        rejected.push({
          kind: 'maker_code',
          rawValue: entry.raw,
          sourceRef: obs.source.ref,
          reason: `Invalid maker code (${checked.reason})`,
        })
        continue
      }

      const evidence: EvidenceItem[] = []
      const conflicts: string[] = []
      let score = scoreSharedContext(sku, obs, evidence)

      if (entry.labeled) {
        score += 0.15
        evidence.push({
          signal: 'labeled_code_extraction',
          weight: 0.15,
          detail: `Explicitly labeled maker code "${checked.normalized}"`,
        })
      }

      if (existingMakerKey && existingMakerKey === checked.canonicalKey) {
        score += 0.15
        evidence.push({
          signal: 'exact_maker_code_match',
          weight: 0.15,
          detail: `Matches existing SKU maker code "${sku.makerCode}"`,
        })
      } else if (existingMakerKey && existingMakerKey !== checked.canonicalKey) {
        score -= 0.1
        const msg = `SKU ${sku.id} already has maker code ${sku.makerCode}`
        conflicts.push(msg)
        evidence.push({
          signal: 'existing_sku_conflict_penalty',
          weight: -0.1,
          detail: msg,
        })
      }

      upsert({
        id: `${sku.id}:maker_code:${checked.canonicalKey}`,
        skuId: sku.id,
        kind: 'maker_code',
        value: checked.normalized,
        canonicalKey: checked.canonicalKey,
        confidence: clampConfidence(score),
        source: obs.source,
        evidence,
        status: 'proposed',
        conflicts,
      })
    }
  }

  const candidates = [...bestByKey.values()].sort(
    (a, b) => b.confidence - a.confidence || a.value.localeCompare(b.value),
  )
  return { candidates, rejected }
}

/** Convenience helper returning only the sorted `proposed` candidates. */
export function findCodeCandidates(
  sku: CatalogSku,
  observations: readonly ExternalCodeObservation[],
  catalog: readonly CatalogSku[] = [sku],
): readonly CodeCandidate[] {
  return findCodeCandidatesWithReport(sku, observations, catalog).candidates
}

/**
 * Record an explicit human approval or rejection on a candidate.
 * Refuses automated/bot reviewer IDs, invalid timestamps, or approving invalid codes.
 */
export function reviewCodeCandidate(
  candidate: CodeCandidate,
  decision: HumanReviewDecision,
): CodeCandidate {
  const reviewerId = decision.reviewerId.trim()
  if (!reviewerId) {
    throw new Error('Human review requires a non-empty reviewerId')
  }
  if (DISALLOWED_REVIEWER_RE.test(reviewerId)) {
    throw new Error(`Reviewer "${reviewerId}" is not a human actor`)
  }
  if (!isValidIsoTimestamp(decision.reviewedAt)) {
    throw new Error(`Invalid review timestamp: ${decision.reviewedAt}`)
  }
  if (decision.status === 'approved') {
    if (candidate.kind === 'barcode') {
      const checked = validateBarcode(candidate.value)
      if (!checked.ok) {
        throw new Error(`Cannot approve invalid barcode "${candidate.value}" (${checked.reason})`)
      }
    } else {
      const checked = validateMakerCode(candidate.value)
      if (!checked.ok) {
        throw new Error(`Cannot approve invalid maker code "${candidate.value}" (${checked.reason})`)
      }
    }
  }

  return {
    ...candidate,
    status: decision.status,
    review: {
      status: decision.status,
      reviewerId,
      reviewedAt: decision.reviewedAt,
      ...(decision.note?.trim() ? { note: decision.note.trim() } : {}),
    },
  }
}

export interface ApplyApprovedCodeOptions {
  /** Must be explicitly true (with a non-empty review note) to overwrite an existing SKU code. */
  readonly allowReplace?: boolean
}

/**
 * Apply an explicitly human-approved code candidate to the catalogue.
 * Fails closed on any unapproved, unattributed, unreviewed, bot-reviewed, invalid,
 * conflicting, or duplicate-barcode candidate.
 */
export function applyApprovedCodeToCatalog(
  catalog: readonly CatalogSku[],
  candidate: CodeCandidate,
  options: ApplyApprovedCodeOptions = {},
): CatalogWriteResult {
  if (candidate.status !== 'approved') {
    return {
      ok: false,
      code: 'NOT_APPROVED',
      reason: `Candidate ${candidate.id} has status "${candidate.status}"; explicit human approval is required before writing to catalogue`,
    }
  }

  if (
    !candidate.review ||
    candidate.review.status !== 'approved' ||
    !candidate.review.reviewerId.trim() ||
    !isValidIsoTimestamp(candidate.review.reviewedAt)
  ) {
    return {
      ok: false,
      code: 'MISSING_HUMAN_REVIEW',
      reason: `Candidate ${candidate.id} lacks a valid human review record`,
    }
  }

  if (DISALLOWED_REVIEWER_RE.test(candidate.review.reviewerId.trim())) {
    return {
      ok: false,
      code: 'NON_HUMAN_REVIEWER',
      reason: `Candidate ${candidate.id} was reviewed by disallowed non-human actor "${candidate.review.reviewerId}"`,
    }
  }

  if (!hasValidSource(candidate.source) || candidate.evidence.length === 0) {
    return {
      ok: false,
      code: 'MISSING_ATTRIBUTION',
      reason: `Candidate ${candidate.id} requires valid source attribution and non-empty evidence`,
    }
  }

  let normalizedValue = candidate.value
  let candidateGtin14: string | undefined

  if (candidate.kind === 'barcode') {
    const checked = validateBarcode(candidate.value)
    if (!checked.ok) {
      return {
        ok: false,
        code: 'INVALID_CODE_VALUE',
        reason: `Refusing to write invalid barcode "${candidate.value}" (${checked.reason})`,
      }
    }
    normalizedValue = checked.digits
    candidateGtin14 = checked.gtin14
  } else {
    const checked = validateMakerCode(candidate.value)
    if (!checked.ok) {
      return {
        ok: false,
        code: 'INVALID_CODE_VALUE',
        reason: `Refusing to write invalid maker code "${candidate.value}" (${checked.reason})`,
      }
    }
    normalizedValue = checked.normalized
  }

  const targetIndex = catalog.findIndex((item) => item.id === candidate.skuId)
  if (targetIndex < 0) {
    return {
      ok: false,
      code: 'SKU_NOT_FOUND',
      reason: `Catalogue SKU "${candidate.skuId}" not found`,
    }
  }

  const target = catalog[targetIndex]!

  if (candidate.kind === 'barcode' && candidateGtin14) {
    for (const item of catalog) {
      if (item.id === target.id || !item.barcode) continue
      const other = validateBarcode(item.barcode)
      if (other.ok && other.gtin14 === candidateGtin14) {
        return {
          ok: false,
          code: 'DUPLICATE_BARCODE_ON_OTHER_SKU',
          reason: `Barcode ${normalizedValue} already belongs to SKU "${item.id}"`,
        }
      }
    }
  }

  const previousValue = candidate.kind === 'barcode' ? target.barcode : target.makerCode
  const isDifferentExisting =
    previousValue !== undefined &&
    previousValue.trim().length > 0 &&
    (candidate.kind === 'barcode'
      ? validateBarcode(previousValue).ok &&
        (validateBarcode(previousValue) as { ok: true; gtin14: string }).gtin14 !== candidateGtin14
      : canonicalMakerKey(previousValue) !== canonicalMakerKey(normalizedValue))

  if (isDifferentExisting && (!options.allowReplace || !candidate.review.note?.trim())) {
    return {
      ok: false,
      code: 'EXISTING_CODE_CONFLICT',
      reason: `SKU "${target.id}" already has ${candidate.kind} "${previousValue}"; overwriting requires allowReplace=true and a human review note`,
    }
  }

  const updatedSku: CatalogSku =
    candidate.kind === 'barcode'
      ? { ...target, barcode: normalizedValue }
      : { ...target, makerCode: normalizedValue }

  const nextCatalog = catalog.map((item, idx) => (idx === targetIndex ? updatedSku : item))

  return {
    ok: true,
    catalog: nextCatalog,
    audit: {
      skuId: target.id,
      kind: candidate.kind,
      previousValue,
      nextValue: normalizedValue,
      candidateId: candidate.id,
      reviewerId: candidate.review.reviewerId.trim(),
      reviewedAt: candidate.review.reviewedAt,
      source: candidate.source,
      ...(candidate.review.note ? { note: candidate.review.note } : {}),
    },
  }
}
