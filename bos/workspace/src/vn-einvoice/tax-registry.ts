// Pure Vietnam Enterprise Tax Code (MST) validator and cacheable tax-registry coordinator.
// Enforces Vietnam Circular 105/2020/TT-BTC format (10 digits or 10-3 branch suffix)
// and the official weighted modulo-11 check digit on the 10th digit.

import {
  VnEinvoiceError,
  type InvalidMstInfo,
  type MstValidationResult,
  type TaxRegistryCacheEntry,
  type TaxRegistryCachePolicy,
  type TaxRegistryLookupResult,
  type TaxRegistryRecord,
  type TaxRegistryStatus,
  type TaxRegistryTransport,
  type ValidMstInfo,
} from './model.ts'

/** Official Vietnam General Department of Taxation weights for digits 1..9 of a 10-digit MST. */
export const MST_CHECK_WEIGHTS = [31, 29, 23, 19, 17, 13, 7, 5, 3] as const

const MST_PATTERN = /^(\d{10})(?:-(\d{3}))?$/

const STATUS_MAP: Readonly<Record<string, TaxRegistryStatus>> = {
  active: 'active',
  operating: 'active',
  '00': 'active',
  dang_hoat_dong: 'active',
  'đang hoạt động': 'active',
  suspended: 'suspended',
  paused: 'suspended',
  '03': 'suspended',
  '06': 'suspended',
  tam_ngung: 'suspended',
  'tạm ngừng': 'suspended',
  closed: 'closed',
  dissolved: 'closed',
  terminated: 'closed',
  '01': 'closed',
  '02': 'closed',
  '05': 'closed',
  giai_the: 'closed',
  'giải thể': 'closed',
  ngung_hoat_dong_da_dong_mst: 'closed',
  not_found: 'not_found',
  '404': 'not_found',
  khong_ton_tai: 'not_found',
  'không tồn tại': 'not_found',
}

function assertClockMs(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new VnEinvoiceError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch ms.`)
  }
}

/**
 * Computes the official Vietnam MST 10th check digit for a 9-digit prefix.
 * Returns `null` when `sum % 11 === 0` (check value 10 cannot be represented as a single digit).
 */
export function computeVietnamMstCheckDigit(nineDigits: string): number | null {
  if (!/^\d{9}$/.test(nineDigits)) return null
  let sum = 0
  for (let i = 0; i < 9; i += 1) {
    sum += Number(nineDigits[i]) * MST_CHECK_WEIGHTS[i]!
  }
  const remainder = sum % 11
  if (remainder === 0) return null
  return 10 - remainder
}

export const MST_REASONS: Record<InvalidMstInfo['code'], readonly [string, string]> = {
  INVALID_MST_FORMAT: ['Enter 10 digits. For a branch, add a hyphen and three digits.', 'Nhập mã số thuế gồm 10 chữ số. Với chi nhánh, thêm dấu gạch ngang và 3 chữ số.'],
  INVALID_MST_BRANCH: ['Enter a branch code from 001 to 999 after the hyphen.', 'Nhập mã chi nhánh từ 001 đến 999 sau dấu gạch ngang.'],
  INVALID_MST_CHECK_DIGIT: ['The check digit is incorrect. Check all 10 digits against the tax registration.', 'Chữ số kiểm tra không đúng. Hãy đối chiếu cả 10 chữ số với giấy đăng ký thuế.'],
}

/**
 * Validates a Vietnam Enterprise Tax Code (MST) without throwing.
 * Accepts canonical 10-digit enterprise MST (`NNNNNNNNNN`) or 13-digit dependent branch MST (`NNNNNNNNNN-BBB` where `BBB` is `001..999`).
 */
export function validateVietnamMst(raw: string): MstValidationResult {
  if (typeof raw !== 'string') {
    return {
      valid: false,
      code: 'INVALID_MST_FORMAT',
      reason: MST_REASONS.INVALID_MST_FORMAT[0],
    }
  }
  const trimmed = raw.trim()
  const match = MST_PATTERN.exec(trimmed)
  if (!match) {
    return {
      valid: false,
      code: 'INVALID_MST_FORMAT',
      reason: MST_REASONS.INVALID_MST_FORMAT[0],
    }
  }
  const baseMst = match[1]!
  const branchCode = match[2] ?? null

  if (branchCode !== null && branchCode === '000') {
    return {
      valid: false,
      code: 'INVALID_MST_BRANCH',
      reason: MST_REASONS.INVALID_MST_BRANCH[0],
    }
  }

  const expected = computeVietnamMstCheckDigit(baseMst.slice(0, 9))
  const actual = Number(baseMst[9])
  if (expected === null || actual !== expected) {
    return {
      valid: false,
      code: 'INVALID_MST_CHECK_DIGIT',
      reason: MST_REASONS.INVALID_MST_CHECK_DIGIT[0],
    }
  }

  const normalized = branchCode !== null ? `${baseMst}-${branchCode}` : baseMst
  return {
    valid: true,
    normalized,
    baseMst,
    branchCode,
    isBranch: branchCode !== null,
    checkDigit: actual,
  }
}

/** Validates a Vietnam MST and returns its normalized components, throwing `VnEinvoiceError` on failure. */
export function assertValidVietnamMst(raw: string): ValidMstInfo {
  const result = validateVietnamMst(raw)
  if (!result.valid) {
    throw new VnEinvoiceError(result.code, result.reason)
  }
  return result
}

/** Normalizes an upstream tax registry status string into a closed four-state union. Fails closed on unknown values. */
export function normalizeTaxRegistryStatus(rawStatus: string | null | undefined): TaxRegistryStatus {
  if (rawStatus === null || rawStatus === undefined) {
    return 'not_found'
  }
  if (typeof rawStatus !== 'string') {
    throw new VnEinvoiceError('REGISTRY_TRANSPORT_ERROR', 'Registry status must be a string or null.')
  }
  const key = rawStatus.trim().toLowerCase().replace(/\s+/g, ' ')
  if (key === '') return 'not_found'
  const mapped = STATUS_MAP[key]
  if (!mapped) {
    throw new VnEinvoiceError('REGISTRY_TRANSPORT_ERROR', `Unrecognized tax registry status: ${JSON.stringify(rawStatus)}.`)
  }
  return mapped
}

export interface TaxRegistryCoordinator {
  lookup(rawMst: string, nowMs: number): Promise<TaxRegistryLookupResult>
  inspectCache(rawMst: string): TaxRegistryCacheEntry | null
  clearCache(): void
  cacheSize(): number
}

function validateCachePolicy(policy: TaxRegistryCachePolicy): {
  ttlMs: number
  staleIfErrorMs: number
  cacheNotFound: boolean
} {
  if (!policy || typeof policy !== 'object') {
    throw new VnEinvoiceError('INVALID_CACHE_POLICY', 'Cache policy is required.')
  }
  if (typeof policy.ttlMs !== 'number' || !Number.isSafeInteger(policy.ttlMs) || policy.ttlMs <= 0) {
    throw new VnEinvoiceError('INVALID_CACHE_POLICY', 'ttlMs must be a positive safe integer.')
  }
  const staleIfErrorMs = policy.staleIfErrorMs ?? 0
  if (typeof staleIfErrorMs !== 'number' || !Number.isSafeInteger(staleIfErrorMs) || staleIfErrorMs < 0) {
    throw new VnEinvoiceError('INVALID_CACHE_POLICY', 'staleIfErrorMs must be a non-negative safe integer.')
  }
  const cacheNotFound = policy.cacheNotFound ?? true
  if (typeof cacheNotFound !== 'boolean') {
    throw new VnEinvoiceError('INVALID_CACHE_POLICY', 'cacheNotFound must be a boolean.')
  }
  return { ttlMs: policy.ttlMs, staleIfErrorMs, cacheNotFound }
}

/**
 * Pure cacheable tax-registry lookup coordinator accepting an injected async `TaxRegistryTransport`.
 * Refuses invalid MST values fail-closed before ever touching cache or invoking the transport.
 */
export function createTaxRegistryCoordinator(
  transport: TaxRegistryTransport,
  policy: TaxRegistryCachePolicy,
): TaxRegistryCoordinator {
  if (!transport || typeof transport.lookup !== 'function') {
    throw new VnEinvoiceError('INVALID_INPUT', 'A TaxRegistryTransport with lookup() is required.')
  }
  const normalizedPolicy = validateCachePolicy(policy)
  const cache = new Map<string, TaxRegistryCacheEntry>()

  async function lookup(rawMst: string, nowMs: number): Promise<TaxRegistryLookupResult> {
    assertClockMs(nowMs, 'nowMs')
    // Fail-closed MST validation BEFORE hitting cache or transport.
    const valid = assertValidVietnamMst(rawMst)
    const key = valid.normalized

    const existing = cache.get(key)
    if (existing && nowMs < existing.expiresAtMs) {
      return {
        record: existing.record,
        source: 'cache',
        cacheAgeMs: Math.max(0, nowMs - existing.record.fetchedAtMs),
      }
    }

    try {
      const raw = await transport.lookup(key)
      const status: TaxRegistryStatus = raw === null ? 'not_found' : normalizeTaxRegistryStatus(raw.status)
      const record: TaxRegistryRecord = {
        mst: key,
        status,
        legalName: raw?.legalName?.trim() ? raw.legalName.trim() : null,
        address: raw?.address?.trim() ? raw.address.trim() : null,
        taxOffice: raw?.taxOffice?.trim() ? raw.taxOffice.trim() : null,
        fetchedAtMs: nowMs,
      }
      if (status !== 'not_found' || normalizedPolicy.cacheNotFound) {
        cache.set(key, {
          record,
          expiresAtMs: nowMs + normalizedPolicy.ttlMs,
        })
      } else {
        cache.delete(key)
      }
      return {
        record,
        source: 'live',
        cacheAgeMs: 0,
      }
    } catch (error) {
      if (
        existing &&
        normalizedPolicy.staleIfErrorMs > 0 &&
        nowMs >= existing.expiresAtMs &&
        nowMs - existing.expiresAtMs <= normalizedPolicy.staleIfErrorMs
      ) {
        return {
          record: existing.record,
          source: 'stale_cache',
          cacheAgeMs: Math.max(0, nowMs - existing.record.fetchedAtMs),
        }
      }
      if (error instanceof VnEinvoiceError) {
        throw error
      }
      const message = error instanceof Error ? error.message : String(error)
      throw new VnEinvoiceError('REGISTRY_TRANSPORT_ERROR', `Tax registry lookup failed for ${key}: ${message}`)
    }
  }

  function inspectCache(rawMst: string): TaxRegistryCacheEntry | null {
    const res = validateVietnamMst(rawMst)
    if (!res.valid) return null
    return cache.get(res.normalized) ?? null
  }

  return {
    lookup,
    inspectCache,
    clearCache: () => cache.clear(),
    cacheSize: () => cache.size,
  }
}
