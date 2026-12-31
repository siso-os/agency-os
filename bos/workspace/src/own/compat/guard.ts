import { hasPrototypePollution, routeFor, type OwnCompatManifest } from './manifest.ts'

export { hasPrototypePollution }

export interface Identity {
  principalId: string
  sessionEpoch: number
  roles: readonly string[]
  origin: string
  cookieJar: string
  tenantId?: string
  revokedAt?: number
}

export interface LocalSession extends Identity {
  grants: readonly { role: string; capability: string; revokedAt?: number }[]
}

export interface OwnRequest {
  /** The raw app-relative target, after the workspace has removed its door prefix. */
  target: string
  method: string
  capability: string
  binding: Identity
  tenantId?: string
  body?: BodyInit
}

export interface OwnTableReadRequest {
  table: string
  kind?: string
  recordId?: string
  tenantId?: string
  capability: string
  binding: Identity
  filter?: Record<string, unknown>
}

export interface OwnTableWriteRequest {
  table: string
  kind?: string
  recordId?: string
  tenantId?: string
  capability: string
  binding: Identity
  values: Record<string, unknown>
}

export interface OwnCapabilityCall {
  primitive: string
  target?: string
  capability: string
  binding: Identity
  tenantId?: string
  args?: unknown
}

export type Denial =
  | 'DENY_ORIGIN_MISMATCH'
  | 'DENY_COOKIE_JAR_MISMATCH'
  | 'DENY_PRINCIPAL_MISMATCH'
  | 'DENY_ROLE_REVOKED'
  | 'DENY_ROUTE_NOT_ALLOWED'
  | 'DENY_CAPABILITY_FORBIDDEN'
  | 'DENY_PKCE'
  | 'DENY_TABLE_FORBIDDEN'
  | 'DENY_TENANT_MISMATCH'
  | 'DENY_WRITE_FORBIDDEN'
  | 'DENY_ESCAPE_ATTEMPT'
  | 'DENY_PROTOTYPE_POLLUTION'

export const deny = (reason: Denial) => ({ ok: false as const, reason })

const SAFE_TABLE = /^[a-z][a-z0-9_-]{0,63}$/
const SAFE_RECORD_ID = /^[a-zA-Z0-9][a-zA-Z0-9:._-]{0,127}$/
const ESCAPE_PRIMITIVE = /^(?:sql|raw[-_]?sql|sqlite|db|query|exec|eval|function|fs|file|read[-_]?file|write[-_]?file|unlink|rm|env|process|process\.env|child[-_]?process|shell|spawn|vm|worker|net|http|https|fetch[-_]?raw)$/i
const ESCAPE_STRING = /(?:^|[\s;/\\])(?:\.\.|etc\/passwd|etc\/shadow|proc\/self|file:\/\/|sqlite:\/\/|javascript:|data:text\/html|process\.env\b|child_process|node:fs|node:sqlite|node:child_process)|\b(?:union\s+select|drop\s+table|alter\s+table|delete\s+from|pragma\s+\w+|attach\s+database)\b|--\s|;\s*(?:select|drop|delete|insert|update|pragma|attach)\b|\0/i

function containsEscapeString(value: unknown, seen = new Set<object>()): boolean {
  if (typeof value === 'string') return ESCAPE_STRING.test(value)
  if (!value || typeof value !== 'object') return false
  if (seen.has(value)) return false
  seen.add(value)
  if (Array.isArray(value)) return value.some(item => containsEscapeString(item, seen))
  for (const key of Object.getOwnPropertyNames(value)) {
    if (ESCAPE_STRING.test(key)) return true
    const desc = Object.getOwnPropertyDescriptor(value, key)
    if (desc && 'value' in desc && containsEscapeString(desc.value, seen)) return true
  }
  return false
}

function hasActiveGrant(manifest: OwnCompatManifest, live: LocalSession, binding: Identity, capability: string): boolean {
  return typeof capability === 'string' &&
    manifest.allowedCapabilities.includes(capability) &&
    Array.isArray(live.grants) &&
    live.grants.some(grant => grant && grant.revokedAt === undefined &&
      grant.capability === capability && binding.roles.includes(grant.role))
}

/** Verify the caller binding against the live local session and manifest tenant boundary. */
export function guardIdentity(
  manifest: OwnCompatManifest,
  binding: Identity | undefined,
  live: LocalSession | null,
  requestTenantId?: string,
) {
  if (!binding || !live || typeof live.principalId !== 'string' || !live.principalId.trim() ||
    binding.principalId !== live.principalId) return deny('DENY_PRINCIPAL_MISMATCH')
  if (binding.origin !== manifest.origin || live.origin !== manifest.origin) return deny('DENY_ORIGIN_MISMATCH')
  if (binding.cookieJar !== manifest.cookieJar || live.cookieJar !== manifest.cookieJar) return deny('DENY_COOKIE_JAR_MISMATCH')
  if (binding.revokedAt !== undefined || live.revokedAt !== undefined || !Number.isSafeInteger(live.sessionEpoch) ||
    live.sessionEpoch < 0 || live.sessionEpoch !== binding.sessionEpoch || !Array.isArray(live.roles) ||
    !Array.isArray(binding.roles) || !binding.roles.length ||
    !binding.roles.every(role => typeof role === 'string' && role.trim() && live.roles.includes(role)))
    return deny('DENY_ROLE_REVOKED')

  const pinnedTenant = manifest.data?.tenantId ?? live.tenantId
  if (pinnedTenant !== undefined) {
    if (live.tenantId !== undefined && live.tenantId !== pinnedTenant) return deny('DENY_TENANT_MISMATCH')
    if (binding.tenantId !== undefined && binding.tenantId !== pinnedTenant) return deny('DENY_TENANT_MISMATCH')
    if (manifest.data?.tenantId !== undefined && binding.tenantId !== manifest.data.tenantId) return deny('DENY_TENANT_MISMATCH')
    if (requestTenantId !== undefined && requestTenantId !== pinnedTenant) return deny('DENY_TENANT_MISMATCH')
  } else if (requestTenantId !== undefined && binding.tenantId !== undefined && requestTenantId !== binding.tenantId) {
    return deny('DENY_TENANT_MISMATCH')
  }
  return { ok: true as const, tenantId: pinnedTenant }
}

/** Check whether a recordId attempts cross-tenant access (e.g. `other-tenant:row-1` or `tenant-b/row-1`). */
function crossesTenant(recordId: string | undefined, pinnedTenant: string | undefined): boolean {
  if (!recordId || !pinnedTenant) return false
  const colon = recordId.indexOf(':')
  if (colon > 0) {
    const prefix = recordId.slice(0, colon)
    if (prefix !== pinnedTenant) return true
  }
  return false
}

/** Compare the binding with an independent, live local session, never with request headers. */
export function guard(manifest: OwnCompatManifest, request: OwnRequest, live: LocalSession | null) {
  if (!request || typeof request !== 'object') return deny('DENY_PRINCIPAL_MISMATCH')
  if (hasPrototypePollution(request)) return deny('DENY_PROTOTYPE_POLLUTION')
  const { binding, target, method, capability, tenantId } = request
  const idCheck = guardIdentity(manifest, binding, live, tenantId)
  if (!idCheck.ok) return idCheck

  const route = routeFor(manifest, target, method)
  if (!route) return deny('DENY_ROUTE_NOT_ALLOWED')
  if (capability !== route.capability || !hasActiveGrant(manifest, live!, binding, capability))
    return deny('DENY_CAPABILITY_FORBIDDEN')
  return { ok: true as const, ...route }
}

/** Fail-closed guard for Layer 5 table/kind reads. Default-deny when `manifest.data` does not declare the table/kind. */
export function guardTableRead(manifest: OwnCompatManifest, request: OwnTableReadRequest, live: LocalSession | null) {
  if (!request || typeof request !== 'object') return deny('DENY_PRINCIPAL_MISMATCH')
  if (hasPrototypePollution(request)) return deny('DENY_PROTOTYPE_POLLUTION')
  const idCheck = guardIdentity(manifest, request.binding, live, request.tenantId)
  if (!idCheck.ok) return idCheck

  if (typeof request.table !== 'string' || containsEscapeString(request.table) ||
    (request.recordId !== undefined && containsEscapeString(request.recordId)) ||
    (request.kind !== undefined && containsEscapeString(request.kind)) ||
    (request.filter !== undefined && containsEscapeString(request.filter))) {
    return deny('DENY_ESCAPE_ATTEMPT')
  }
  if (!SAFE_TABLE.test(request.table)) return deny('DENY_ESCAPE_ATTEMPT')
  if (request.recordId !== undefined && !SAFE_RECORD_ID.test(request.recordId)) return deny('DENY_ESCAPE_ATTEMPT')
  if (crossesTenant(request.recordId, idCheck.tenantId)) return deny('DENY_TENANT_MISMATCH')
  if (!hasActiveGrant(manifest, live!, request.binding, request.capability)) return deny('DENY_CAPABILITY_FORBIDDEN')

  const allowedTables = manifest.data?.readTables ?? []
  if (!allowedTables.includes(request.table)) return deny('DENY_TABLE_FORBIDDEN')
  if (request.kind !== undefined) {
    const allowedKinds = manifest.data?.readKinds ?? []
    if (!allowedKinds.includes(request.kind)) return deny('DENY_TABLE_FORBIDDEN')
  }
  return { ok: true as const, table: request.table, kind: request.kind, recordId: request.recordId, tenantId: idCheck.tenantId }
}

/** Fail-closed guard for Layer 5 table/kind writes. Default-deny unless explicitly declared in `writeTables` / `writeKinds`. */
export function guardTableWrite(manifest: OwnCompatManifest, request: OwnTableWriteRequest, live: LocalSession | null) {
  if (!request || typeof request !== 'object') return deny('DENY_PRINCIPAL_MISMATCH')
  if (hasPrototypePollution(request)) return deny('DENY_PROTOTYPE_POLLUTION')
  const idCheck = guardIdentity(manifest, request.binding, live, request.tenantId)
  if (!idCheck.ok) return idCheck

  if (typeof request.table !== 'string' || !request.values || typeof request.values !== 'object' || Array.isArray(request.values) ||
    containsEscapeString(request.table) ||
    (request.recordId !== undefined && containsEscapeString(request.recordId)) ||
    (request.kind !== undefined && containsEscapeString(request.kind)) ||
    containsEscapeString(request.values)) {
    return deny('DENY_ESCAPE_ATTEMPT')
  }
  if (!SAFE_TABLE.test(request.table)) return deny('DENY_ESCAPE_ATTEMPT')
  if (request.recordId !== undefined && !SAFE_RECORD_ID.test(request.recordId)) return deny('DENY_ESCAPE_ATTEMPT')
  if (crossesTenant(request.recordId, idCheck.tenantId)) return deny('DENY_TENANT_MISMATCH')
  if (typeof request.values.tenantId === 'string' && idCheck.tenantId && request.values.tenantId !== idCheck.tenantId) {
    return deny('DENY_TENANT_MISMATCH')
  }
  if (!hasActiveGrant(manifest, live!, request.binding, request.capability)) return deny('DENY_CAPABILITY_FORBIDDEN')

  const allowedTables = manifest.data?.writeTables ?? []
  if (!allowedTables.includes(request.table)) return deny('DENY_WRITE_FORBIDDEN')
  if (request.kind !== undefined) {
    const allowedKinds = manifest.data?.writeKinds ?? []
    if (!allowedKinds.includes(request.kind)) return deny('DENY_WRITE_FORBIDDEN')
  }
  return { ok: true as const, table: request.table, kind: request.kind, recordId: request.recordId, tenantId: idCheck.tenantId }
}

/** Fail-closed guard for arbitrary capability invocations: blocks raw SQL, fs, env, process, and shell escapes unconditionally. */
export function guardCapabilityCall(manifest: OwnCompatManifest, call: OwnCapabilityCall, live: LocalSession | null) {
  if (!call || typeof call !== 'object') return deny('DENY_PRINCIPAL_MISMATCH')
  if (hasPrototypePollution(call)) return deny('DENY_PROTOTYPE_POLLUTION')
  const idCheck = guardIdentity(manifest, call.binding, live, call.tenantId)
  if (!idCheck.ok) return idCheck

  if (typeof call.primitive !== 'string' || !call.primitive.trim() || ESCAPE_PRIMITIVE.test(call.primitive.trim()) ||
    containsEscapeString(call.primitive) || containsEscapeString(call.target) || containsEscapeString(call.args)) {
    return deny('DENY_ESCAPE_ATTEMPT')
  }
  if (!hasActiveGrant(manifest, live!, call.binding, call.capability)) return deny('DENY_CAPABILITY_FORBIDDEN')
  // Default-deny: only explicitly wired host capabilities (route dispatch, readTable, writeTable) exist.
  return deny('DENY_CAPABILITY_FORBIDDEN')
}
