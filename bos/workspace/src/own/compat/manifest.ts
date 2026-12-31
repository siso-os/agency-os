import { placeOf } from '../where.ts'

export interface Route {
  path: string
  method: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  capability: string
  /** The whole-app screen is only a view, never a general proxy. */
  readOnlyView?: true
  deny?: string[]
}

export interface DataCapabilities {
  /** Optional tenant/house identifier this manifest is pinned to. */
  tenantId?: string
  /** Tables this Layer 5 block is allowed to read. Default: none (fail-closed). */
  readTables?: readonly string[]
  /** Tables this Layer 5 block is allowed to write. Default: none (fail-closed). */
  writeTables?: readonly string[]
  /** Record kinds this Layer 5 block is allowed to read. Default: none (fail-closed). */
  readKinds?: readonly string[]
  /** Record kinds this Layer 5 block is allowed to write. Default: none (fail-closed). */
  writeKinds?: readonly string[]
}

export declare namespace OwnCompatManifest {
  type v1 = OwnCompatManifest
}

export interface OwnCompatManifest {
  schema: 'agency-os.own-compat/1'
  appId: string
  origin: string
  /** An isolated jar handle, scoped further by the local principal. */
  cookieJar: string
  allowedRoutes: Route[]
  allowedCapabilities: string[]
  /** Exact paths, also declared with their method and grant in allowedRoutes. */
  legacyAuthRoutes: string[]
  oidcCallbacks: string[]
  /** Optional declared table/kind & tenant capabilities for Layer 5 data access. */
  data?: DataCapabilities
}

export type ManifestError = 'DENY_INVALID_MANIFEST' | 'DENY_OVERBROAD_WILDCARD' | 'DENY_ROUTE_NOT_ALLOWED'
  | 'DENY_COOKIE_JAR_MISMATCH' | 'DENY_ORIGIN_MISMATCH' | 'DENY_CAPABILITY_FORBIDDEN'

const deny = (reason: ManifestError) => ({ ok: false as const, reason })
const list = (items: unknown): items is string[] => Array.isArray(items) &&
  items.every(item => typeof item === 'string') && new Set(items).size === items.length
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const SAFE_DATA_ID = /^[a-z][a-z0-9_-]{0,63}$/
const SAFE_TENANT_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/

/** Detects own prototype-pollution keys (`__proto__`, `constructor`, `prototype`) recursively. */
export function hasPrototypePollution(value: unknown, seen = new Set<object>()): boolean {
  if (!value || typeof value !== 'object') return false
  if (seen.has(value)) return false
  seen.add(value)
  if (Array.isArray(value)) return value.some(item => hasPrototypePollution(item, seen))
  const proto = Object.getPrototypeOf(value)
  if (proto !== null && proto !== Object.prototype) {
    // Allow built-in Web / typed payloads like URLSearchParams, ArrayBuffer, Uint8Array, Blob, FormData.
    if (value instanceof Uint8Array || value instanceof ArrayBuffer || value instanceof URLSearchParams ||
      (typeof Blob !== 'undefined' && value instanceof Blob) ||
      (typeof FormData !== 'undefined' && value instanceof FormData)) return false
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) return true
    const desc = Object.getOwnPropertyDescriptor(value, key)
    if (desc && 'value' in desc && hasPrototypePollution(desc.value, seen)) return true
  }
  return false
}

const only = (value: object, fields: string[]) => {
  const keys = Object.getOwnPropertyNames(value)
  return keys.every(name => !FORBIDDEN_KEYS.has(name) && fields.includes(name))
}
const privileged = /\/(?:admin|auth|oauth2?|oidc|login|sign-?in|callback|session|settings|internal|privileged|roles|permissions|tokens?|secrets?)(?:[./_-]|$)/i

// Check the raw path before URL can collapse dot segments or reinterpret a slash.
const literal = (path: string) => /^\/[a-zA-Z0-9._~/-]*$/.test(path) &&
  !path.includes('//') && !path.includes('..') && !/(?:^|\/)\.(?:\/|$)/.test(path)
const exact = (path: string) => literal(path) && (path === '/' || !path.endsWith('/'))
const under = (path: string, base: string) => base === '/' || path === base || path.startsWith(base + '/')

function validOrigin(origin: unknown): boolean {
  if (typeof origin !== 'string' || !URL.canParse(origin)) return false
  const url = new URL(origin)
  return url.origin === origin && !url.hostname.includes('*') &&
    (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
}

function validDataCapabilities(data: unknown): boolean {
  if (data === undefined) return true
  if (!data || typeof data !== 'object' || Array.isArray(data) || hasPrototypePollution(data)) return false
  if (!only(data, ['tenantId', 'readTables', 'writeTables', 'readKinds', 'writeKinds'])) return false
  const d = data as DataCapabilities
  if (d.tenantId !== undefined && (typeof d.tenantId !== 'string' || !SAFE_TENANT_ID.test(d.tenantId))) return false
  for (const field of [d.readTables, d.writeTables, d.readKinds, d.writeKinds]) {
    if (field === undefined) continue
    if (!list(field) || !field.every(id => SAFE_DATA_ID.test(id))) return false
  }
  return true
}

export function verifyManifest(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || hasPrototypePollution(input) || !only(input, [
    'schema', 'appId', 'origin', 'cookieJar', 'allowedRoutes', 'allowedCapabilities', 'legacyAuthRoutes', 'oidcCallbacks', 'data',
  ])) return deny('DENY_INVALID_MANIFEST')
  const m = input as OwnCompatManifest
  if (m.schema !== 'agency-os.own-compat/1' || typeof m.appId !== 'string' || !/^[a-z][a-z0-9-]*$/.test(m.appId) ||
    !Array.isArray(m.allowedRoutes) || !m.allowedRoutes.length || !list(m.allowedCapabilities) ||
    !m.allowedCapabilities.every(cap => /^[a-z][a-z0-9.:-]*$/.test(cap)) ||
    !list(m.legacyAuthRoutes) || !list(m.oidcCallbacks) || !validDataCapabilities(m.data)) return deny('DENY_INVALID_MANIFEST')
  if (!validOrigin(m.origin)) return deny('DENY_ORIGIN_MISMATCH')
  if (m.cookieJar !== `own.${m.appId}.`) return deny('DENY_COOKIE_JAR_MISMATCH')

  const auth = [...m.legacyAuthRoutes, ...m.oidcCallbacks]
  if (!list(auth) || !auth.every(exact)) return deny('DENY_ROUTE_NOT_ALLOWED')
  const seen = new Set<string>()
  for (const route of m.allowedRoutes) {
    if (!route || typeof route !== 'object' || Array.isArray(route) || hasPrototypePollution(route) ||
      !only(route, ['path', 'method', 'capability', 'readOnlyView', 'deny']) ||
      typeof route.path !== 'string' || typeof route.method !== 'string' || !/^(GET|HEAD|POST|PUT|PATCH|DELETE)$/.test(route.method) ||
      (route.readOnlyView !== undefined && (route.readOnlyView !== true || route.method !== 'GET' || route.capability !== 'view.read')))
      return deny('DENY_INVALID_MANIFEST')
    const { path, capability, method, deny: excluded } = route
    if (!m.allowedCapabilities.includes(capability)) return deny('DENY_CAPABILITY_FORBIDDEN')
    const prefix = path.endsWith('/*')
    const base = prefix ? path.slice(0, -2) : path
    if (path.includes('*') && (!prefix || base.includes('*') || privileged.test(base) || base.toLowerCase() === '/api' ||
      (!base && !(route.readOnlyView && excluded?.length))))
      return deny('DENY_OVERBROAD_WILDCARD')
    if (path !== '/*' && (!exact(base) || (prefix && base === '/'))) return deny('DENY_ROUTE_NOT_ALLOWED')
    if (excluded !== undefined && (!list(excluded) || !excluded.every(exact))) return deny('DENY_INVALID_MANIFEST')
    if (seen.has(method + path)) return deny('DENY_INVALID_MANIFEST')
    seen.add(method + path)
  }
  if (!auth.every(path => m.allowedRoutes.some(route => route.path === path))) return deny('DENY_ROUTE_NOT_ALLOWED')
  return { ok: true as const, manifest: structuredClone(m) }
}

/** Select the most specific path before checking its method. A narrower rule cannot fall through to a broader grant. */
export function routeFor(m: OwnCompatManifest, target: string, method: string) {
  if (typeof target !== 'string' || /[\s\\#\p{Cc}]/u.test(target)) return null
  const path = target.split('?', 1)[0]!
  if (!literal(path)) return null
  const found = placeOf(path, m.allowedRoutes.map(({ path }) => ({ id: path, behind: path })))
  const rule = m.allowedRoutes.find(rule => rule.path === found?.one.id && rule.method === method)
  if (!rule) return null
  const lower = path.toLowerCase()
  if (rule.deny?.some(base => under(lower, base.toLowerCase()))) return null
  if (rule.path.endsWith('/*') && (privileged.test(path) || (rule.path === '/*' && under(lower, '/api')))) return null
  const auth = [...m.legacyAuthRoutes, ...m.oidcCallbacks]
  const needsPkce = auth.includes(path)
  if (!needsPkce && auth.some(base => base === '/' ? lower === '/' : under(lower, base.toLowerCase()))) return null
  return { path, needsPkce, capability: rule.capability }
}
