// Pure domain state transitions for tokened public intake links saving into tables.
import {
  DEFAULT_HONEYPOT_FIELD,
  DEFAULT_MAX_PAYLOAD_BYTES,
  DEFAULT_RATE_LIMIT,
  HARD_MAX_PAYLOAD_BYTES,
  IntakeError,
  type CreateIntakeLinkInput,
  type IntakeAuditEvent,
  type IntakeAuditKind,
  type IntakeErrorCode,
  type IntakeFieldKind,
  type IntakeFieldSpec,
  type IntakeFieldValue,
  type IntakeLink,
  type IntakeState,
  type IntakeTableRow,
  type RateLimitDecision,
  type SubmitIntakeInput,
  type SubmitIntakeResult,
  type ToggleIntakeLinkInput,
} from './model.ts'
import { assertClockMs, evaluateSlidingWindow, pruneRateEvents, validateRateLimitPolicy } from './rate-limit.ts'

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
const FIELD_KEY_RE = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/
const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/
const CONTROL_CHAR_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const VALID_KINDS = new Set<IntakeFieldKind>([
  'text',
  'email',
  'number',
  'integer',
  'boolean',
  'select',
  'url',
  'date',
])
const TEXT_ENCODER = new TextEncoder()

export function emptyIntakeState(): IntakeState {
  return Object.freeze({
    links: Object.freeze({}),
    rows: Object.freeze([]),
    rateEvents: Object.freeze([]),
    audit: Object.freeze([]),
  })
}

function assertIdentifier(value: unknown, name: string): string {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw new IntakeError('INVALID_LINK_CONFIG', `${name} must match ${ID_RE.source}`)
  }
  return value
}

function assertNonEmptyLabel(value: unknown, name: string, maxLen = 160): string {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maxLen ||
    CONTROL_CHAR_RE.test(value)
  ) {
    throw new IntakeError('INVALID_LINK_CONFIG', `${name} must be a clean non-empty string (<= ${maxLen} chars)`)
  }
  return value.trim()
}

function assertFieldKey(value: unknown, name: string): string {
  if (typeof value !== 'string' || !FIELD_KEY_RE.test(value) || FORBIDDEN_KEYS.has(value)) {
    throw new IntakeError('INVALID_LINK_CONFIG', `${name} is not a safe field identifier`)
  }
  return value
}

/** Constant-time string comparison over equal-length strings to avoid token timing leaks. */
export function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < len; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0
    const cb = i < b.length ? b.charCodeAt(i) : 0
    diff |= ca ^ cb
  }
  return diff === 0
}

function utf8ByteLength(text: string): number {
  return TEXT_ENCODER.encode(text).byteLength
}

function isRealIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function validateFieldSpecs(fields: readonly IntakeFieldSpec[], honeypotField: string): readonly IntakeFieldSpec[] {
  if (!Array.isArray(fields) || fields.length === 0 || fields.length > 64) {
    throw new IntakeError('INVALID_LINK_CONFIG', 'fields must contain between 1 and 64 field specifications')
  }
  const seenKeys = new Set<string>()
  const seenColumns = new Set<string>()
  const normalized: IntakeFieldSpec[] = []

  for (const field of fields) {
    const key = assertFieldKey(field.key, 'field.key')
    if (key === honeypotField) {
      throw new IntakeError('INVALID_LINK_CONFIG', `field.key "${key}" collides with honeypotField`)
    }
    if (seenKeys.has(key)) {
      throw new IntakeError('INVALID_LINK_CONFIG', `duplicate field.key "${key}"`)
    }
    seenKeys.add(key)

    const targetColumn = field.targetColumn === undefined ? key : assertFieldKey(field.targetColumn, 'field.targetColumn')
    if (seenColumns.has(targetColumn)) {
      throw new IntakeError('INVALID_LINK_CONFIG', `duplicate targetColumn "${targetColumn}"`)
    }
    seenColumns.add(targetColumn)

    const label = assertNonEmptyLabel(field.label, `field.${key}.label`, 120)
    if (!VALID_KINDS.has(field.kind)) {
      throw new IntakeError('INVALID_LINK_CONFIG', `unsupported field.kind "${String(field.kind)}"`)
    }

    if (field.maxLength !== undefined && (!Number.isSafeInteger(field.maxLength) || field.maxLength <= 0 || field.maxLength > 10_000)) {
      throw new IntakeError('INVALID_LINK_CONFIG', `field.${key}.maxLength must be 1..10000`)
    }
    if (field.min !== undefined && (typeof field.min !== 'number' || !Number.isFinite(field.min))) {
      throw new IntakeError('INVALID_LINK_CONFIG', `field.${key}.min must be a finite number`)
    }
    if (field.max !== undefined && (typeof field.max !== 'number' || !Number.isFinite(field.max))) {
      throw new IntakeError('INVALID_LINK_CONFIG', `field.${key}.max must be a finite number`)
    }
    if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
      throw new IntakeError('INVALID_LINK_CONFIG', `field.${key}.min cannot exceed max`)
    }

    let options: readonly string[] | undefined
    if (field.kind === 'select') {
      if (!Array.isArray(field.options) || field.options.length === 0 || field.options.length > 200) {
        throw new IntakeError('INVALID_LINK_CONFIG', `select field "${key}" requires 1..200 options`)
      }
      const unique = new Set<string>()
      for (const opt of field.options) {
        const clean = assertNonEmptyLabel(opt, `field.${key}.option`, 120)
        unique.add(clean)
      }
      options = Object.freeze([...unique])
    }

    normalized.push(
      Object.freeze({
        key,
        label,
        kind: field.kind,
        required: Boolean(field.required),
        ...(field.maxLength !== undefined ? { maxLength: field.maxLength } : {}),
        ...(field.min !== undefined ? { min: field.min } : {}),
        ...(field.max !== undefined ? { max: field.max } : {}),
        ...(options !== undefined ? { options } : {}),
        targetColumn,
      }),
    )
  }

  return Object.freeze(normalized)
}

function appendAudit(
  state: IntakeState,
  entry: Omit<IntakeAuditEvent, 'seq'>,
): readonly IntakeAuditEvent[] {
  const next: IntakeAuditEvent = Object.freeze({
    seq: state.audit.length + 1,
    ...entry,
  })
  return Object.freeze([...state.audit, next])
}

export function createIntakeLink(state: IntakeState, input: CreateIntakeLinkInput): IntakeState {
  const id = assertIdentifier(input.id, 'id')
  if (state.links[id] !== undefined) {
    throw new IntakeError('INVALID_LINK_CONFIG', `intake link "${id}" already exists`)
  }
  if (typeof input.token !== 'string' || !TOKEN_RE.test(input.token)) {
    throw new IntakeError('INVALID_LINK_CONFIG', 'token must be 16..128 URL-safe characters')
  }
  const tableId = assertIdentifier(input.tableId, 'tableId')
  const title = assertNonEmptyLabel(input.title, 'title', 160)
  const createdBy = assertIdentifier(input.createdBy, 'createdBy')
  const createdAtMs = assertClockMs(input.createdAtMs, 'createdAtMs')

  if (input.expiresAtMs !== undefined) {
    const expiresAtMs = assertClockMs(input.expiresAtMs, 'expiresAtMs')
    if (expiresAtMs <= createdAtMs) {
      throw new IntakeError('INVALID_LINK_CONFIG', 'expiresAtMs must be strictly after createdAtMs')
    }
  }

  const honeypotField = assertFieldKey(input.honeypotField ?? DEFAULT_HONEYPOT_FIELD, 'honeypotField')
  const maxPayloadBytes = input.maxPayloadBytes ?? DEFAULT_MAX_PAYLOAD_BYTES
  if (!Number.isSafeInteger(maxPayloadBytes) || maxPayloadBytes < 64 || maxPayloadBytes > HARD_MAX_PAYLOAD_BYTES) {
    throw new IntakeError(
      'INVALID_LINK_CONFIG',
      `maxPayloadBytes must be between 64 and ${HARD_MAX_PAYLOAD_BYTES}`,
    )
  }

  const rateLimit = validateRateLimitPolicy({
    windowMs: input.rateLimit?.windowMs ?? DEFAULT_RATE_LIMIT.windowMs,
    maxPerSourcePerWindow: input.rateLimit?.maxPerSourcePerWindow ?? DEFAULT_RATE_LIMIT.maxPerSourcePerWindow,
    maxPerLinkPerWindow: input.rateLimit?.maxPerLinkPerWindow ?? DEFAULT_RATE_LIMIT.maxPerLinkPerWindow,
  })

  const fields = validateFieldSpecs(input.fields, honeypotField)

  const link: IntakeLink = Object.freeze({
    id,
    token: input.token,
    tableId,
    title,
    fields,
    honeypotField,
    maxPayloadBytes,
    rateLimit,
    status: 'active',
    createdAtMs,
    ...(input.expiresAtMs !== undefined ? { expiresAtMs: input.expiresAtMs } : {}),
  })

  return Object.freeze({
    ...state,
    links: Object.freeze({ ...state.links, [id]: link }),
    audit: appendAudit(state, {
      atMs: createdAtMs,
      kind: 'link_created',
      linkId: id,
      actorId: createdBy,
    }),
  })
}

export function disableIntakeLink(state: IntakeState, input: ToggleIntakeLinkInput): IntakeState {
  const nowMs = assertClockMs(input.nowMs)
  const actorId = assertIdentifier(input.actorId, 'actorId')
  const link = state.links[input.linkId]
  if (!link) throw new IntakeError('LINK_NOT_FOUND', `intake link "${input.linkId}" does not exist`)
  if (link.status === 'revoked') {
    throw new IntakeError('LINK_REVOKED', `intake link "${link.id}" is permanently revoked`)
  }
  const updated: IntakeLink = Object.freeze({ ...link, status: 'disabled' })
  return Object.freeze({
    ...state,
    links: Object.freeze({ ...state.links, [link.id]: updated }),
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: 'link_disabled',
      linkId: link.id,
      actorId,
      ...(input.reason ? { reason: input.reason.trim() } : {}),
    }),
  })
}

export function enableIntakeLink(state: IntakeState, input: ToggleIntakeLinkInput): IntakeState {
  const nowMs = assertClockMs(input.nowMs)
  const actorId = assertIdentifier(input.actorId, 'actorId')
  const link = state.links[input.linkId]
  if (!link) throw new IntakeError('LINK_NOT_FOUND', `intake link "${input.linkId}" does not exist`)
  if (link.status === 'revoked') {
    throw new IntakeError('LINK_REVOKED', `intake link "${link.id}" is permanently revoked and cannot be re-enabled`)
  }
  const updated: IntakeLink = Object.freeze({ ...link, status: 'active' })
  return Object.freeze({
    ...state,
    links: Object.freeze({ ...state.links, [link.id]: updated }),
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: 'link_enabled',
      linkId: link.id,
      actorId,
      ...(input.reason ? { reason: input.reason.trim() } : {}),
    }),
  })
}

export function revokeIntakeLink(state: IntakeState, input: ToggleIntakeLinkInput): IntakeState {
  const nowMs = assertClockMs(input.nowMs)
  const actorId = assertIdentifier(input.actorId, 'actorId')
  const link = state.links[input.linkId]
  if (!link) throw new IntakeError('LINK_NOT_FOUND', `intake link "${input.linkId}" does not exist`)
  if (link.status === 'revoked') {
    return state
  }
  const updated: IntakeLink = Object.freeze({
    ...link,
    status: 'revoked',
    revokedAtMs: nowMs,
    revokedBy: actorId,
    ...(input.reason ? { revokedReason: input.reason.trim() } : {}),
  })
  return Object.freeze({
    ...state,
    links: Object.freeze({ ...state.links, [link.id]: updated }),
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: 'link_revoked',
      linkId: link.id,
      actorId,
      ...(input.reason ? { reason: input.reason.trim() } : {}),
    }),
  })
}

function validateAndCoerceField(
  spec: IntakeFieldSpec,
  raw: unknown,
): { ok: true; value: IntakeFieldValue } | { ok: false; code: IntakeErrorCode; message: string } {
  const isMissing = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')
  if (isMissing) {
    if (spec.required) {
      return { ok: false, code: 'MISSING_REQUIRED_FIELD', message: `field "${spec.key}" is required` }
    }
    return { ok: true, value: null }
  }

  switch (spec.kind) {
    case 'text': {
      if (typeof raw !== 'string') {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be a string` }
      }
      if (CONTROL_CHAR_RE.test(raw)) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" contains disallowed control characters` }
      }
      const trimmed = raw.trim()
      const maxLen = spec.maxLength ?? 2000
      if (trimmed.length > maxLen) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" exceeds maxLength ${maxLen}` }
      }
      return { ok: true, value: trimmed }
    }

    case 'email': {
      if (typeof raw !== 'string') {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be an email string` }
      }
      const trimmed = raw.trim().toLowerCase()
      const maxLen = spec.maxLength ?? 254
      if (trimmed.length > maxLen || !EMAIL_RE.test(trimmed)) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be a valid email address` }
      }
      return { ok: true, value: trimmed }
    }

    case 'url': {
      if (typeof raw !== 'string') {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be a URL string` }
      }
      const trimmed = raw.trim()
      const maxLen = spec.maxLength ?? 2048
      if (trimmed.length > maxLen) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" exceeds maxLength ${maxLen}` }
      }
      let parsed: URL
      try {
        parsed = new URL(trimmed)
      } catch {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be a valid http(s) URL` }
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must use http or https` }
      }
      return { ok: true, value: parsed.toString() }
    }

    case 'date': {
      if (typeof raw !== 'string' || !isRealIsoDate(raw.trim())) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be a valid YYYY-MM-DD date` }
      }
      return { ok: true, value: raw.trim() }
    }

    case 'select': {
      if (typeof raw !== 'string') {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be one of the allowed options` }
      }
      const trimmed = raw.trim()
      if (!spec.options?.includes(trimmed)) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" has an unsupported option` }
      }
      return { ok: true, value: trimmed }
    }

    case 'boolean': {
      if (typeof raw !== 'boolean') {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be a boolean` }
      }
      return { ok: true, value: raw }
    }

    case 'number':
    case 'integer': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be a finite number` }
      }
      if (spec.kind === 'integer' && !Number.isSafeInteger(raw)) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be a safe integer` }
      }
      if (spec.min !== undefined && raw < spec.min) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be >= ${spec.min}` }
      }
      if (spec.max !== undefined && raw > spec.max) {
        return { ok: false, code: 'INVALID_FIELD', message: `field "${spec.key}" must be <= ${spec.max}` }
      }
      return { ok: true, value: raw }
    }
  }
}

function rejectSubmission(
  state: IntakeState,
  input: SubmitIntakeInput,
  code: IntakeErrorCode,
  message: string,
  extra?: { field?: string; retryAfterMs?: number; recordRateEvent?: boolean; retentionMs?: number },
): SubmitIntakeResult {
  let nextRateEvents = state.rateEvents
  if (extra?.recordRateEvent) {
    const pruned = pruneRateEvents(state.rateEvents, input.nowMs, extra.retentionMs ?? DEFAULT_RATE_LIMIT.windowMs)
    nextRateEvents = Object.freeze([
      ...pruned,
      Object.freeze({ atMs: input.nowMs, linkId: input.linkId, sourceKey: input.sourceKey }),
    ])
  }
  const nextState: IntakeState = Object.freeze({
    ...state,
    rateEvents: nextRateEvents,
    audit: appendAudit(state, {
      atMs: input.nowMs,
      kind: 'submission_rejected',
      linkId: input.linkId,
      sourceKey: input.sourceKey,
      submissionId: input.submissionId,
      code,
      reason: message,
    }),
  })
  return Object.freeze({
    ok: false,
    code,
    message,
    state: nextState,
    ...(extra?.field !== undefined ? { field: extra.field } : {}),
    ...(extra?.retryAfterMs !== undefined ? { retryAfterMs: extra.retryAfterMs } : {}),
  })
}

function maxRetentionMs(state: IntakeState, fallbackMs: number): number {
  let maxMs = fallbackMs
  for (const link of Object.values(state.links)) {
    if (link.rateLimit.windowMs > maxMs) maxMs = link.rateLimit.windowMs
  }
  return maxMs
}

/**
 * Validates token, link status/expiry, per-hour rate limits, honeypot, payload byte bounds,
 * and strict field schema before atomically appending a row to the target table.
 */
export function submitIntake(state: IntakeState, input: SubmitIntakeInput): SubmitIntakeResult {
  const nowMs = assertClockMs(input.nowMs)
  if (typeof input.sourceKey !== 'string' || input.sourceKey.trim().length === 0 || input.sourceKey.length > 128) {
    return rejectSubmission(state, input, 'INVALID_FIELD', 'sourceKey must be a non-empty string (<= 128 chars)', {
      field: 'sourceKey',
    })
  }
  if (typeof input.submissionId !== 'string' || !ID_RE.test(input.submissionId)) {
    return rejectSubmission(state, input, 'INVALID_FIELD', 'submissionId must be a valid identifier', {
      field: 'submissionId',
    })
  }

  const link = state.links[input.linkId]
  if (!link) {
    return rejectSubmission(state, input, 'LINK_NOT_FOUND', `intake link "${input.linkId}" does not exist`)
  }
  if (typeof input.token !== 'string' || !constantTimeEqual(input.token, link.token)) {
    return rejectSubmission(state, input, 'INVALID_TOKEN', 'invalid intake link token')
  }
  if (link.status === 'revoked') {
    return rejectSubmission(state, input, 'LINK_REVOKED', `intake link "${link.id}" has been revoked`)
  }
  if (link.status === 'disabled') {
    return rejectSubmission(state, input, 'LINK_DISABLED', `intake link "${link.id}" is currently disabled`)
  }
  if (link.expiresAtMs !== undefined && nowMs >= link.expiresAtMs) {
    return rejectSubmission(state, input, 'LINK_EXPIRED', `intake link "${link.id}" has expired`)
  }

  const decision = evaluateSlidingWindow(state.rateEvents, link.id, input.sourceKey, link.rateLimit, nowMs)
  if (!decision.allowed) {
    const scopeLabel = decision.scope === 'source' ? 'source' : 'link'
    return rejectSubmission(
      state,
      input,
      'RATE_LIMITED',
      `per-hour ${scopeLabel} rate limit exceeded (${decision.count}/${decision.limit})`,
      { retryAfterMs: decision.retryAfterMs },
    )
  }

  const retentionMs = maxRetentionMs(state, link.rateLimit.windowMs)

  // Check duplicate submission id before mutating rows.
  if (state.rows.some((row) => row.id === input.submissionId)) {
    return rejectSubmission(
      state,
      input,
      'DUPLICATE_SUBMISSION_ID',
      `submission "${input.submissionId}" was already recorded`,
    )
  }

  if (input.payload === null || typeof input.payload !== 'object' || Array.isArray(input.payload)) {
    return rejectSubmission(state, input, 'INVALID_FIELD', 'payload must be a plain object', {
      recordRateEvent: true,
      retentionMs,
    })
  }

  // Honeypot trap: bots filling the hidden field consume their source quota and insert zero rows.
  const embeddedHp = Object.prototype.hasOwnProperty.call(input.payload, link.honeypotField)
    ? input.payload[link.honeypotField]
    : undefined
  const hpTriggered =
    (input.honeypotValue !== undefined && input.honeypotValue !== null && input.honeypotValue !== '') ||
    (embeddedHp !== undefined && embeddedHp !== null && embeddedHp !== '')
  if (hpTriggered) {
    return rejectSubmission(state, input, 'HONEYPOT_TRIGGERED', 'submission rejected by honeypot trap', {
      recordRateEvent: true,
      retentionMs,
    })
  }

  // Payload byte-size guard.
  let serialized: string
  try {
    serialized = JSON.stringify(input.payload)
  } catch {
    return rejectSubmission(state, input, 'INVALID_FIELD', 'payload is not JSON-serializable', {
      recordRateEvent: true,
      retentionMs,
    })
  }
  if (utf8ByteLength(serialized) > link.maxPayloadBytes) {
    return rejectSubmission(
      state,
      input,
      'PAYLOAD_TOO_LARGE',
      `payload exceeds maximum size of ${link.maxPayloadBytes} bytes`,
      { recordRateEvent: true, retentionMs },
    )
  }

  // Reject prototype-pollution keys and any unknown field keys.
  const specByKey = new Map(link.fields.map((spec) => [spec.key, spec]))
  for (const key of Object.keys(input.payload)) {
    if (key === link.honeypotField) continue
    if (FORBIDDEN_KEYS.has(key) || !specByKey.has(key)) {
      return rejectSubmission(state, input, 'UNKNOWN_FIELD', `unexpected field "${key}"`, {
        field: key,
        recordRateEvent: true,
        retentionMs,
      })
    }
  }

  // Validate and map all schema fields into target table columns.
  const values: Record<string, IntakeFieldValue> = Object.create(null) as Record<string, IntakeFieldValue>
  for (const spec of link.fields) {
    const raw = Object.prototype.hasOwnProperty.call(input.payload, spec.key)
      ? input.payload[spec.key]
      : undefined
    const checked = validateAndCoerceField(spec, raw)
    if (!checked.ok) {
      return rejectSubmission(state, input, checked.code, checked.message, {
        field: spec.key,
        recordRateEvent: true,
        retentionMs,
      })
    }
    values[spec.targetColumn ?? spec.key] = checked.value
  }

  const row: IntakeTableRow = Object.freeze({
    id: input.submissionId,
    tableId: link.tableId,
    linkId: link.id,
    submittedAtMs: nowMs,
    sourceKey: input.sourceKey,
    values: Object.freeze({ ...values }),
  })

  const pruned = pruneRateEvents(state.rateEvents, nowMs, retentionMs)
  const nextRateEvents = Object.freeze([
    ...pruned,
    Object.freeze({ atMs: nowMs, linkId: link.id, sourceKey: input.sourceKey }),
  ])

  const nextState: IntakeState = Object.freeze({
    links: state.links,
    rows: Object.freeze([...state.rows, row]),
    rateEvents: nextRateEvents,
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: 'submission_accepted',
      linkId: link.id,
      sourceKey: input.sourceKey,
      submissionId: input.submissionId,
    }),
  })

  return Object.freeze({
    ok: true,
    state: nextState,
    row,
    rateLimit: decision,
  })
}

export function listTableRows(state: IntakeState, tableId: string): readonly IntakeTableRow[] {
  return Object.freeze(state.rows.filter((row) => row.tableId === tableId))
}

export function inspectLinkRateLimit(
  state: IntakeState,
  linkId: string,
  sourceKey: string,
  nowMs: number,
): RateLimitDecision {
  const link = state.links[linkId]
  if (!link) throw new IntakeError('LINK_NOT_FOUND', `intake link "${linkId}" does not exist`)
  return evaluateSlidingWindow(state.rateEvents, link.id, sourceKey, link.rateLimit, nowMs)
}
