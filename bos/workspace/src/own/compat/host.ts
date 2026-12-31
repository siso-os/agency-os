import { hereOf, placeOf, thereOf, type Claims } from '../where.ts'
import {
  deny,
  guard,
  guardCapabilityCall,
  guardTableRead,
  guardTableWrite,
  hasPrototypePollution,
  type Denial,
  type Identity,
  type LocalSession,
  type OwnCapabilityCall,
  type OwnRequest,
  type OwnTableReadRequest,
  type OwnTableWriteRequest,
} from './guard.ts'
import { verifyManifest, type OwnCompatManifest } from './manifest.ts'

export interface Destination {
  appId: string
  capability: string
  place: string
  here: string
  there: string
}

export interface CheckedTableRead {
  readonly appId: string
  readonly table: string
  readonly kind?: string
  readonly recordId?: string
  readonly tenantId?: string
  readonly filter?: Record<string, unknown>
}

export interface CheckedTableWrite {
  readonly appId: string
  readonly table: string
  readonly kind?: string
  readonly recordId?: string
  readonly tenantId?: string
  readonly values: Record<string, unknown>
}

type Adapter = (request: Request, who: Identity, destination: Destination) => Response | Promise<Response>
export interface OwnAdapters {
  running?: Adapter
  through?: Adapter
  /** In-process Layer 5 `own/<name>/server.ts` door adapter. */
  door?: Adapter
  /** Optional checked table-read adapter. */
  readTable?: (query: CheckedTableRead, who: Identity) => unknown | Promise<unknown>
  /** Optional checked table-write adapter. */
  writeTable?: (mutation: CheckedTableWrite, who: Identity) => unknown | Promise<unknown>
  /** Bound to the authenticated workspace context. Read anew for every dispatch. */
  current(): LocalSession | null
  /** Consume the local transaction for this exact principal, epoch, origin, jar, path and state, once. */
  consumePkce?(who: Identity, path: string, state: string): { verifier: string; challenge: string } | null
}

export type OwnDispatchResult =
  | { ok: true; response: Response }
  | { ok: false; reason: Denial }

export type OwnDataResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; reason: Denial }

export interface OwnCompatHost {
  (kind: 'running' | 'through' | 'door', request: OwnRequest): Promise<OwnDispatchResult>
  readonly manifest: Readonly<OwnCompatManifest>
  readTable<T = unknown>(request: OwnTableReadRequest): Promise<OwnDataResult<T>>
  writeTable<T = unknown>(request: OwnTableWriteRequest): Promise<OwnDataResult<T>>
  invoke(call: OwnCapabilityCall): Promise<{ ok: false; reason: Denial }>
}

async function verifiedPkce(adapters: OwnAdapters, binding: Identity, path: string, url: URL) {
  const states = url.searchParams.getAll('state')
  if (states.length !== 1 || !states[0]) return false
  const proof = adapters.consumePkce?.(binding, path, states[0])
  if (!proof || typeof proof.verifier !== 'string' || !/^[\w.~-]{43,128}$/.test(proof.verifier)) return false
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof.verifier))
  const challenge = btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  return challenge === proof.challenge
}

function stripIdentity(raw: Identity): Identity {
  const { principalId, sessionEpoch, roles, origin, cookieJar, tenantId } = raw
  return { principalId, sessionEpoch, roles: [...roles], origin, cookieJar, ...(tenantId !== undefined ? { tenantId } : {}) }
}

function cloneBinding(binding: Identity | undefined): Identity | undefined {
  if (!binding || typeof binding !== 'object') return binding
  return structuredClone(binding)
}

/** An opt-in boundary for an app's existing doors. Only the checked target and local identity reach a door. */
export function createOwnCompatHost(input: OwnCompatManifest, adapters: OwnAdapters, places?: Claims[]): OwnCompatHost {
  const checked = verifyManifest(input)
  if (!checked.ok) throw new Error(checked.reason)
  const m = checked.manifest
  const frozenManifest = Object.freeze(structuredClone(m))
  const claims = structuredClone(places ?? [{ id: m.appId, behind: '/*', runs: true }])

  const dispatch = async (kind: 'running' | 'through' | 'door', request: OwnRequest): Promise<OwnDispatchResult> => {
    const adapter = kind === 'running' ? adapters.running : kind === 'through' ? adapters.through : kind === 'door' ? adapters.door : undefined
    if (!adapter) return deny('DENY_ROUTE_NOT_ALLOWED')
    if (!request || typeof request !== 'object') return deny('DENY_PRINCIPAL_MISMATCH')
    if (hasPrototypePollution(request)) return deny('DENY_PROTOTYPE_POLLUTION')
    const call: OwnRequest = { ...request, binding: cloneBinding(request.binding) as Identity }
    const allowed = guard(m, call, adapters.current())
    if (!allowed.ok) return allowed
    const { target, method, body } = call
    if ((method === 'GET' || method === 'HEAD') && body != null) return deny('DENY_ROUTE_NOT_ALLOWED')
    if (typeof body === 'string' && body.length > 0 && /"(?:__proto__|constructor|prototype)"\s*:/.test(body)) {
      try {
        if (hasPrototypePollution(JSON.parse(body))) return deny('DENY_PROTOTYPE_POLLUTION')
      } catch { /* non-JSON body */ }
    }
    // Never promote extra fields on a caller's binding to trusted adapter context.
    const binding = stripIdentity(call.binding)
    const url = new URL(target, m.origin)
    if (url.origin !== m.origin) return deny('DENY_ORIGIN_MISMATCH')

    let destination: Destination
    if (kind === 'door') {
      const place = placeOf(allowed.path, claims)
      const here = hereOf(target, claims) ?? `#/${m.appId}${allowed.path}`
      destination = { appId: m.appId, capability: allowed.capability, place: place?.one.id ?? m.appId, here, there: target }
    } else {
      const place = placeOf(allowed.path, claims)
      const here = hereOf(target, claims)
      const there = here && thereOf(here, claims)
      if (!place || !here || there !== target) return deny('DENY_ROUTE_NOT_ALLOWED')
      destination = { appId: m.appId, capability: allowed.capability, place: place.one.id, here, there }
    }

    if (allowed.needsPkce) {
      if (!await verifiedPkce(adapters, binding, allowed.path, url)) return deny('DENY_PKCE')
      // The session can change while the digest is in flight.
      const current = guard(m, call, adapters.current())
      if (!current.ok) return current
    }
    const outbound = new Request(url, { method, body, credentials: 'omit', redirect: 'manual' })
    return { ok: true as const, response: await adapter(outbound, binding, destination) }
  }

  const readTable = async <T = unknown>(request: OwnTableReadRequest): Promise<OwnDataResult<T>> => {
    if (!request || typeof request !== 'object') return deny('DENY_PRINCIPAL_MISMATCH')
    if (hasPrototypePollution(request)) return deny('DENY_PROTOTYPE_POLLUTION')
    const checkedRead = guardTableRead(m, request, adapters.current())
    if (!checkedRead.ok) return checkedRead
    if (!adapters.readTable) return deny('DENY_TABLE_FORBIDDEN')
    const binding = stripIdentity(request.binding)
    const query: CheckedTableRead = {
      appId: m.appId,
      table: checkedRead.table,
      ...(checkedRead.kind !== undefined ? { kind: checkedRead.kind } : {}),
      ...(checkedRead.recordId !== undefined ? { recordId: checkedRead.recordId } : {}),
      ...(checkedRead.tenantId !== undefined ? { tenantId: checkedRead.tenantId } : {}),
      ...(request.filter !== undefined ? { filter: structuredClone(request.filter) } : {}),
    }
    const data = await adapters.readTable(query, binding)
    return { ok: true as const, data: data as T }
  }

  const writeTable = async <T = unknown>(request: OwnTableWriteRequest): Promise<OwnDataResult<T>> => {
    if (!request || typeof request !== 'object') return deny('DENY_PRINCIPAL_MISMATCH')
    if (hasPrototypePollution(request)) return deny('DENY_PROTOTYPE_POLLUTION')
    const checkedWrite = guardTableWrite(m, request, adapters.current())
    if (!checkedWrite.ok) return checkedWrite
    if (!adapters.writeTable) return deny('DENY_WRITE_FORBIDDEN')
    const binding = stripIdentity(request.binding)
    const mutation: CheckedTableWrite = {
      appId: m.appId,
      table: checkedWrite.table,
      ...(checkedWrite.kind !== undefined ? { kind: checkedWrite.kind } : {}),
      ...(checkedWrite.recordId !== undefined ? { recordId: checkedWrite.recordId } : {}),
      ...(checkedWrite.tenantId !== undefined ? { tenantId: checkedWrite.tenantId } : {}),
      values: structuredClone(request.values),
    }
    const data = await adapters.writeTable(mutation, binding)
    return { ok: true as const, data: data as T }
  }

  const invoke = async (call: OwnCapabilityCall): Promise<{ ok: false; reason: Denial }> => {
    const checkedCall = guardCapabilityCall(m, call, adapters.current())
    return checkedCall
  }

  return Object.assign(dispatch, {
    manifest: frozenManifest,
    readTable,
    writeTable,
    invoke,
  })
}
