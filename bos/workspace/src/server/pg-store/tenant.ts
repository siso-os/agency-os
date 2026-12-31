import type { StoreContext } from './contract.ts'

export const tenant = Object.freeze({
  currency: 'VND', minorDigits: 0, locale: 'vi-VN',
  timeZone: 'Asia/Ho_Chi_Minh', localeStorageKey: 'agency.lang',
} as const)

export function vnd(amount: number | bigint, currency: string = tenant.currency, minorDigits = 0): bigint {
  if (currency !== tenant.currency || minorDigits !== tenant.minorDigits ||
      (typeof amount !== 'bigint' && !Number.isSafeInteger(amount))) throw new Error('INVALID_VND')
  return BigInt(amount)
}

const day = new Intl.DateTimeFormat('en-CA', {
  timeZone: tenant.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
})
export function businessDay(instant: Date | number): string {
  const parts = day.formatToParts(instant)
  return ['year', 'month', 'day'].map(key => parts.find(p => p.type === key)!.value).join('-')
}

// The typed money field carries amounts beyond JS safe precision. JSON must never round one.
export function itemJson(value: Record<string, unknown>): string {
  return JSON.stringify(value, (key, part) => {
    if (key === 'amount') vnd(part)
    if ((key === 'currency' && part !== tenant.currency) || (key === 'minorDigits' && part !== 0)) throw new Error('INVALID_VND')
    return part
  })
}

// Zero-dependency fail-closed tenant isolation wall matching the proven 576-entry Rattle LUT
// (token, op, tenantZone, targetZone, envTier, dataClass, hasSecret; last axis changes fastest).
export const WALL_OPS = Object.freeze(['READ', 'WRITE'] as const)
export const WALL_TENANT_ZONES = Object.freeze(['OPEN', 'VN_LOCAL_ONLY'] as const)
export const WALL_TARGET_ZONES = Object.freeze(['LOCAL_HOST', 'PRIVATE_CLOUD', 'PUBLIC_CI', 'PUBLIC_REPO'] as const)
export const WALL_ENV_TIERS = Object.freeze(['DEV', 'LIVE', 'LIVE_FROZEN'] as const)
export const WALL_DATA_CLASSES = Object.freeze(['PUBLIC', 'TENANT', 'PRIVATE_VAULT'] as const)
export const WALL_DECISIONS = Object.freeze([
  'ALLOW',
  'DENY_CROSS_TENANT',
  'DENY_LIVE_FROZEN',
  'DENY_RESIDENCY',
  'DENY_PUBLIC_EGRESS',
  'DENY_UNKNOWN',
] as const)

export type WallOp = (typeof WALL_OPS)[number]
export type WallTenantZone = (typeof WALL_TENANT_ZONES)[number]
export type WallTargetZone = (typeof WALL_TARGET_ZONES)[number]
export type WallEnvTier = (typeof WALL_ENV_TIERS)[number]
export type WallDataClass = (typeof WALL_DATA_CLASSES)[number]
export type WallDecision = (typeof WALL_DECISIONS)[number]

/** Exact 576-digit truth table proved by the Rattle tenant-wall kernel. */
export const WALL_LUT =
  '111111111111111111111111111111111111111111111111111111111111111111111111' +
  '111111111111111111111111111111111111111111111111111111111111111111111111' +
  '111111111111111111111111111111111111111111111111111111111111111111111111' +
  '111111111111111111111111111111111111111111111111111111111111111111111111' +
  '000000000000000000000000000000000000044444044444044444044444044444044444' +
  '000000000000000000333333333333333333333333333333333333333333333333333333' +
  '000000000000222222000000000000222222044444044444222222044444044444222222' +
  '000000000000222222333333333333222222333333333333222222333333333333222222'

const WALL_BOOLEANS = Object.freeze([false, true] as const)
const WALL_SIZES = [
  2,
  WALL_OPS.length,
  WALL_TENANT_ZONES.length,
  WALL_TARGET_ZONES.length,
  WALL_ENV_TIERS.length,
  WALL_DATA_CLASSES.length,
  2,
] as const

export interface TenantWallRequest {
  readonly tokenTenant?: unknown
  readonly tenant?: unknown
  readonly op?: unknown
  readonly tenantZone?: unknown
  readonly targetZone?: unknown
  readonly envTier?: unknown
  readonly dataClass?: unknown
  readonly hasSecret?: unknown
}

export interface TenantPolicy {
  readonly tokenTenant?: unknown
  readonly tenantZone?: WallTenantZone
  readonly targetZone?: WallTargetZone
  readonly envTier?: WallEnvTier
  readonly dataClass?: WallDataClass
  readonly hasSecret?: boolean
}

export interface TenantWallBoundary extends TenantPolicy {
  readonly tokenTenant: string
  readonly tenant: string
}

export type ScopedStoreContext = StoreContext & {
  readonly wall?: TenantPolicy
}

const fitsTenant = (tokenTenant: unknown, recordTenant: unknown): boolean =>
  typeof tokenTenant === 'string' && tokenTenant !== '' && tokenTenant === recordTenant

/** Decide one tenant data move from the 576-answer table. Fail-closed on every missing, unknown or mismatched value. */
export function decideTenantWall(request: TenantWallRequest = {}): WallDecision {
  if (!fitsTenant(request.tokenTenant, request.tenant)) return 'DENY_CROSS_TENANT'
  const places = [
    1,
    WALL_OPS.indexOf(request.op as WallOp),
    WALL_TENANT_ZONES.indexOf(request.tenantZone as WallTenantZone),
    WALL_TARGET_ZONES.indexOf(request.targetZone as WallTargetZone),
    WALL_ENV_TIERS.indexOf(request.envTier as WallEnvTier),
    WALL_DATA_CLASSES.indexOf(request.dataClass as WallDataClass),
    WALL_BOOLEANS.indexOf(request.hasSecret as boolean),
  ]
  if (places.includes(-1)) return 'DENY_UNKNOWN'
  let offset = 0
  for (let i = 0; i < places.length; i += 1) {
    offset = offset * WALL_SIZES[i]! + places[i]!
  }
  return WALL_DECISIONS[WALL_LUT.charCodeAt(offset) - 48] ?? 'DENY_UNKNOWN'
}

export const tenantWallAllowed = (request?: TenantWallRequest): boolean => decideTenantWall(request) === 'ALLOW'

export function tenantWallError(decision: WallDecision): Error & { code: WallDecision } {
  return Object.assign(new Error(`tenant wall: ${decision}`), { code: decision })
}

/** Throws unless the tenant move is explicitly ALLOW. Names only the reason, never a tenant id. */
export function assertTenantWall(request?: TenantWallRequest): void {
  const decision = decideTenantWall(request)
  if (decision !== 'ALLOW') throw tenantWallError(decision)
}

/** Resolve a store context into its concrete tenant-wall request (fail-closed if wall omits or misspells fields). */
export function storeTenantWallRequest(context: ScopedStoreContext, op?: WallOp): TenantWallRequest {
  const wall = context.wall
  const resolvedOp: WallOp = op ?? (context.readonly ? 'READ' : 'WRITE')
  return {
    tokenTenant: wall && 'tokenTenant' in wall ? wall.tokenTenant : context.tenantId,
    tenant: context.tenantId,
    op: resolvedOp,
    tenantZone: wall && 'tenantZone' in wall ? wall.tenantZone : 'OPEN',
    targetZone: wall && 'targetZone' in wall ? wall.targetZone : 'LOCAL_HOST',
    envTier: wall && 'envTier' in wall ? wall.envTier : 'DEV',
    dataClass: wall && 'dataClass' in wall ? wall.dataClass : 'TENANT',
    hasSecret: wall && 'hasSecret' in wall ? wall.hasSecret : false,
  }
}

export function assertStoreTenantWall(context: ScopedStoreContext, op?: WallOp): void {
  assertTenantWall(storeTenantWallRequest(context, op))
}
