// origin: siso build. Fail-closed pre-delivery/pre-install site-readiness photo gate and owner-only audited dispatch override.
import { isOwner } from '../base/line.ts'
import { newId, type Change, type Person } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import type { SiteReadiness, SiteReadinessOverride, SiteReadinessPhoto } from './kinds.ts'

export type SiteReadyErrorCode =
  | 'invalid_order_id'
  | 'invalid_inspector'
  | 'invalid_site_address'
  | 'invalid_checklist'
  | 'invalid_photo'
  | 'override_forbidden_here'
  | 'owner_required'
  | 'override_reason_required'
  | 'approved_by_required'
  | 'approver_mismatch'
  | 'inspection_not_found'

export type SiteReadyFailure = { ok: false; status: number; error: SiteReadyErrorCode; why: string }

export type MissingReadinessReason =
  | 'invalid_order_id'
  | 'inspection_missing'
  | 'dimensions_not_verified'
  | 'access_not_clear'
  | 'utilities_not_ready'
  | 'customer_not_confirmed'
  | 'missing_site_photo'

export interface RecordSiteReadinessInput {
  orderId: string
  inspector: string
  siteAddress: string
  dimensionsVerified: boolean
  accessClear: boolean
  utilitiesReady: boolean
  customerConfirmed: boolean
  photos: unknown[]
  ownerOverride?: unknown
}

export interface OwnerOverrideInput {
  orderId: string
  overrideReason: string
  approvedBy?: string
}

export interface DispatchReadinessEvaluation {
  ready: boolean
  bypassedByOverride: boolean
  orderId: string
  inspectionId?: string
  validPhotoCount: number
  missingReasons: MissingReadinessReason[]
  ownerOverride?: SiteReadinessOverride
}

const SHA256_HEX_RE = /^[0-9a-f]{64}$/i
const ORDER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/

const fail = (status: number, error: SiteReadyErrorCode, why: string): SiteReadyFailure => ({
  ok: false,
  status,
  error,
  why,
})

function isValidPhotoUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (!trimmed || /\s/.test(trimmed)) return false
  if (trimmed.startsWith('/api/files/') && trimmed.length > '/api/files/'.length) return true
  if (trimmed.startsWith('kept:') && trimmed.length > 'kept:'.length) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

function normalizeTakenAt(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return new Date(raw).toISOString()
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return null
    const parsed = Date.parse(trimmed)
    if (!Number.isFinite(parsed) || parsed <= 0) return null
    return new Date(parsed).toISOString()
  }
  return null
}

/** Validates one site-readiness photo attachment (safe URL, strict 64-hex SHA-256, non-empty caption, valid takenAt). */
export function validateSitePhoto(raw: unknown): { ok: true; photo: SiteReadinessPhoto } | SiteReadyFailure {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fail(400, 'invalid_photo', 'Each site photo must be an object with url, sha256, caption, and takenAt.')
  }
  const obj = raw as Record<string, unknown>
  if (!isValidPhotoUrl(obj.url)) {
    return fail(400, 'invalid_photo', 'Site photo url must be a valid http(s) URL or internal file reference.')
  }
  if (typeof obj.sha256 !== 'string' || !SHA256_HEX_RE.test(obj.sha256.trim())) {
    return fail(400, 'invalid_photo', 'Site photo sha256 must be a valid 64-character hexadecimal digest.')
  }
  if (typeof obj.caption !== 'string' || !obj.caption.trim()) {
    return fail(400, 'invalid_photo', 'Site photo caption must be a non-empty string.')
  }
  const takenAt = normalizeTakenAt(obj.takenAt)
  if (!takenAt) {
    return fail(400, 'invalid_photo', 'Site photo takenAt must be a valid timestamp.')
  }
  return {
    ok: true,
    photo: {
      url: obj.url.trim(),
      sha256: obj.sha256.trim().toLowerCase(),
      caption: obj.caption.trim(),
      takenAt,
    },
  }
}

function isActiveOwner(person: Person | undefined): boolean {
  return Boolean(person && !person.left && !person.agent && isOwner(person))
}

export function findSiteReadiness(here: ServerHere, orderId: string): SiteReadiness | undefined {
  return here.all('siteReadiness').find((one) => one.orderId === orderId)
}

export function listSiteReadiness(here: ServerHere, orderId?: string): SiteReadiness[] {
  const trimmed = orderId?.trim() || undefined
  return here
    .all('siteReadiness')
    .filter((one) => !trimmed || one.orderId === trimmed)
    .sort((a, b) => b.at - a.at || a.orderId.localeCompare(b.orderId))
}

/**
 * Records or updates a pre-delivery/pre-install site-readiness inspection linked to an order/job.
 * Rejects invalid checklist values, invalid photo digests/URLs, and any inline ownerOverride smuggling fail-closed.
 */
export function planRecordSiteReadiness(
  here: ServerHere,
  actorId: string,
  input: RecordSiteReadinessInput,
  now = Date.now(),
): { ok: true; created: boolean; inspection: SiteReadiness; evaluation: DispatchReadinessEvaluation; changes: Change[] } | SiteReadyFailure {
  if (input.ownerOverride !== undefined) {
    return fail(403, 'override_forbidden_here', 'Owner override must be recorded through the dedicated owner override endpoint.')
  }
  if (typeof input.orderId !== 'string' || !ORDER_ID_RE.test(input.orderId.trim())) {
    return fail(400, 'invalid_order_id', 'orderId must be a valid non-empty identifier.')
  }
  if (typeof input.inspector !== 'string' || !input.inspector.trim()) {
    return fail(400, 'invalid_inspector', 'inspector must be a non-empty string.')
  }
  if (typeof input.siteAddress !== 'string' || !input.siteAddress.trim()) {
    return fail(400, 'invalid_site_address', 'siteAddress must be a non-empty string.')
  }
  if (
    typeof input.dimensionsVerified !== 'boolean' ||
    typeof input.accessClear !== 'boolean' ||
    typeof input.utilitiesReady !== 'boolean' ||
    typeof input.customerConfirmed !== 'boolean'
  ) {
    return fail(400, 'invalid_checklist', 'All checklist fields (dimensionsVerified, accessClear, utilitiesReady, customerConfirmed) must be booleans.')
  }
  if (!Array.isArray(input.photos)) {
    return fail(400, 'invalid_photo', 'photos must be an array.')
  }

  const photos: SiteReadinessPhoto[] = []
  for (const rawPhoto of input.photos) {
    const checked = validateSitePhoto(rawPhoto)
    if (!checked.ok) return checked
    photos.push(checked.photo)
  }

  const orderId = input.orderId.trim()
  const existing = findSiteReadiness(here, orderId) ?? null
  // Recording/updating inspection facts clears any prior override so owners must re-authorize if still incomplete.
  const next: SiteReadiness = {
    id: existing?.id ?? newId(),
    orderId,
    inspector: input.inspector.trim(),
    siteAddress: input.siteAddress.trim(),
    dimensionsVerified: input.dimensionsVerified,
    accessClear: input.accessClear,
    utilitiesReady: input.utilitiesReady,
    customerConfirmed: input.customerConfirmed,
    photos,
    by: actorId,
    at: now,
  }

  const change: Change = { id: newId(), of: 'siteReadiness', item: next.id, was: existing, now: next, by: actorId, at: now }
  const evaluation = evaluateInspection(here, next)
  return { ok: true, created: !existing, inspection: next, evaluation, changes: [change] }
}

/**
 * Records an audited owner override on an existing site-readiness inspection.
 * Fail-closed: rejects non-owners, agents, empty reasons, and spoofed approver IDs.
 */
export function planOwnerOverride(
  here: ServerHere,
  actor: Person | undefined,
  input: OwnerOverrideInput,
  now = Date.now(),
): { ok: true; inspection: SiteReadiness; evaluation: DispatchReadinessEvaluation; changes: Change[] } | SiteReadyFailure {
  if (!isActiveOwner(actor)) {
    return fail(403, 'owner_required', 'Only an active business owner may record a dispatch readiness override.')
  }
  if (typeof input.orderId !== 'string' || !ORDER_ID_RE.test(input.orderId.trim())) {
    return fail(400, 'invalid_order_id', 'orderId must be a valid non-empty identifier.')
  }
  if (typeof input.overrideReason !== 'string' || !input.overrideReason.trim()) {
    return fail(400, 'override_reason_required', 'overrideReason must be a non-empty audit reason.')
  }
  let approvedBy = actor!.id
  if (input.approvedBy !== undefined) {
    if (typeof input.approvedBy !== 'string' || !input.approvedBy.trim()) {
      return fail(400, 'approved_by_required', 'approvedBy must be a non-empty owner identifier.')
    }
    const given = input.approvedBy.trim()
    if (given !== actor!.id) {
      return fail(403, 'approver_mismatch', 'approvedBy must match the authenticated owner recording the override.')
    }
    approvedBy = given
  }

  const orderId = input.orderId.trim()
  const existing = findSiteReadiness(here, orderId)
  if (!existing) {
    return fail(404, 'inspection_not_found', `No site-readiness inspection recorded for order ${orderId}.`)
  }

  const ownerOverride: SiteReadinessOverride = {
    overrideReason: input.overrideReason.trim(),
    approvedBy,
    approvedAt: now,
  }
  const next: SiteReadiness = {
    ...existing,
    ownerOverride,
    by: actor!.id,
    at: now,
  }
  const change: Change = { id: newId(), of: 'siteReadiness', item: next.id, was: existing, now: next, by: actor!.id, at: now }
  const evaluation = evaluateInspection(here, next)
  return { ok: true, inspection: next, evaluation, changes: [change] }
}

function validOwnerOverride(here: ServerHere, override: SiteReadinessOverride | undefined): boolean {
  if (!override) return false
  if (typeof override.overrideReason !== 'string' || !override.overrideReason.trim()) return false
  if (typeof override.approvedBy !== 'string' || !override.approvedBy.trim()) return false
  const approver = here.one('person', override.approvedBy.trim())
  return isActiveOwner(approver)
}

function evaluateInspection(here: ServerHere, inspection: SiteReadiness): DispatchReadinessEvaluation {
  const missingReasons: MissingReadinessReason[] = []
  if (inspection.dimensionsVerified !== true) missingReasons.push('dimensions_not_verified')
  if (inspection.accessClear !== true) missingReasons.push('access_not_clear')
  if (inspection.utilitiesReady !== true) missingReasons.push('utilities_not_ready')
  if (inspection.customerConfirmed !== true) missingReasons.push('customer_not_confirmed')

  const validPhotos = (Array.isArray(inspection.photos) ? inspection.photos : []).filter(
    (photo) => validateSitePhoto(photo).ok,
  )
  if (validPhotos.length < 1) missingReasons.push('missing_site_photo')

  if (missingReasons.length === 0) {
    return {
      ready: true,
      bypassedByOverride: false,
      orderId: inspection.orderId,
      inspectionId: inspection.id,
      validPhotoCount: validPhotos.length,
      missingReasons: [],
      ...(inspection.ownerOverride ? { ownerOverride: inspection.ownerOverride } : {}),
    }
  }

  if (validOwnerOverride(here, inspection.ownerOverride)) {
    return {
      ready: true,
      bypassedByOverride: true,
      orderId: inspection.orderId,
      inspectionId: inspection.id,
      validPhotoCount: validPhotos.length,
      missingReasons,
      ownerOverride: inspection.ownerOverride,
    }
  }

  return {
    ready: false,
    bypassedByOverride: false,
    orderId: inspection.orderId,
    inspectionId: inspection.id,
    validPhotoCount: validPhotos.length,
    missingReasons,
  }
}

/**
 * Fail-closed dispatch readiness gate: blocks dispatch (`ready: false`, explicit `missingReasons[]`)
 * whenever any checklist item is false or fewer than 1 valid photo is attached, unless an active owner
 * recorded an explicit audited `ownerOverride`.
 */
export function evaluateDispatchReadiness(here: ServerHere, orderId: string): DispatchReadinessEvaluation {
  const trimmed = typeof orderId === 'string' ? orderId.trim() : ''
  if (!trimmed || !ORDER_ID_RE.test(trimmed)) {
    return {
      ready: false,
      bypassedByOverride: false,
      orderId: trimmed,
      validPhotoCount: 0,
      missingReasons: ['invalid_order_id'],
    }
  }
  const inspection = findSiteReadiness(here, trimmed)
  if (!inspection) {
    return {
      ready: false,
      bypassedByOverride: false,
      orderId: trimmed,
      validPhotoCount: 0,
      missingReasons: ['inspection_missing'],
    }
  }
  return evaluateInspection(here, inspection)
}
