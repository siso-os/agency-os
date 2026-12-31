/// <reference types="node" />
// origin: siso build. Data-residency & zero-egress guards (PDPL 2026 / client-residency mode):
// ensures local-only / zero-egress deployments never fall back to external STUN/TURN helpers, fail closed when an
// external ICE server is configured under ZERO_EGRESS=1, and strip external https: origins from CSP headers. Under ZERO_EGRESS=1 or
// DISABLE_WEBRTC=1 no browser peer line is opened at all; the one local model an install may run is in `local-model.ts`.
import type { Ice } from '../base/model.ts'
import { isAllowedManagedLocalUrl, localModelFetch, resolveManagedLocalModel } from './local-model.ts'

export type EnvReader = (name: string) => string | undefined

const ICE_URL = /^(?:stuns?|turns?):(?:\/\/)?(?:[^@/?#]+@)?(\[[^\]]+\]|[^:/?#]+)(?::(\d{1,5}))?(?:\?.*)?$/i

function isLocalIpv4(host: string): boolean {
  const parts = host.split('.')
  if (parts.length !== 4) return false
  const octets = parts.map((one) => (/^\d{1,3}$/.test(one) ? Number(one) : -1))
  if (octets.some((n) => n < 0 || n > 255)) return false
  const [a, b] = octets as [number, number, number, number]
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

function isLocalIpv6(host: string): boolean {
  const lower = host.toLowerCase()
  if (lower === '::1' || lower === '0:0:0:0:0:0:0:1') return true
  if (lower.startsWith('::ffff:')) return isLocalIpv4(lower.slice(7))
  // IPv6 Unique Local Addresses (fc00::/7) and Link-Local (fe80::/10)
  return /^(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/i.test(lower)
}

/** True only when a STUN/TURN URL resolves strictly to loopback or RFC 1918 / IPv6 ULA/link-local addresses. */
export function isLocalIceUrl(raw: string): boolean {
  const trimmed = raw.trim()
  const match = ICE_URL.exec(trimmed)
  if (!match) return false
  const [, rawHost = '', rawPort] = match
  if (rawPort !== undefined) {
    const port = Number(rawPort)
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false
  }
  const host = rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost
  const lower = host.toLowerCase()
  if (!lower) return false
  if (lower === 'localhost') return true
  if (isLocalIpv4(lower)) return true
  if (lower.includes(':') && isLocalIpv6(lower)) return true
  return false
}

function urlsOf(entry: Ice): string[] {
  return Array.isArray(entry.urls) ? entry.urls : [entry.urls]
}

/** External (non-local) STUN/TURN URLs in an ICE server list. */
export function externalIceUrls(ice: readonly Ice[]): string[] {
  const bad: string[] = []
  for (const entry of ice) {
    for (const url of urlsOf(entry)) {
      if (typeof url !== 'string' || !isLocalIceUrl(url)) bad.push(String(url))
    }
  }
  return bad
}

/** Fail closed if any configured ICE server points outside loopback / private LAN. */
export function assertZeroEgressIce(ice: readonly Ice[]): void {
  const bad = externalIceUrls(ice)
  if (bad.length) {
    throw new Error(`ZERO_EGRESS=1 forbids external ICE server(s): ${bad.join(', ')}. Use ICE='[]' or a local LAN TURN/STUN address.`)
  }
}

/** Keep only strictly local ICE server entries (used when LOCAL_ONLY=1 without ZERO_EGRESS=1). */
export function filterLocalIce(ice: readonly Ice[]): Ice[] {
  const kept: Ice[] = []
  for (const entry of ice) {
    if (Array.isArray(entry.urls)) {
      const local = entry.urls.filter((u) => typeof u === 'string' && isLocalIceUrl(u))
      if (local.length) kept.push({ ...entry, urls: local })
    } else if (typeof entry.urls === 'string' && isLocalIceUrl(entry.urls)) {
      kept.push(entry)
    }
  }
  return kept
}

export const isZeroEgress = (read: EnvReader = (name) => process.env[name]): boolean => read('ZERO_EGRESS')?.trim() === '1'
export const isLocalOnly = (read: EnvReader = (name) => process.env[name]): boolean => read('LOCAL_ONLY')?.trim() === '1'
/** WebRTC switched off for this install by whoever runs it (`DISABLE_WEBRTC=1`), whatever else is set. */
export const isWebRtcDisabled = (read: EnvReader = (name) => process.env[name]): boolean => read('DISABLE_WEBRTC')?.trim() === '1'

/** The rules a browser's peer line keeps on this install, shaped like `voice/peer.ts` `PeerPolicy`. */
export interface PeerRules { zeroEgress: boolean; localOnly: boolean; disablePeer: boolean }

/** Under ZERO_EGRESS=1 or DISABLE_WEBRTC=1 no peer line is opened at all: even with no ICE server a browser would still gather and send its own LAN addresses. */
export function serverPeerPolicy(read: EnvReader = (name) => process.env[name]): PeerRules {
  const zeroEgress = isZeroEgress(read)
  return { zeroEgress, localOnly: isLocalOnly(read), disablePeer: zeroEgress || isWebRtcDisabled(read) }
}

/** Resolve the server's ICE server list with fail-closed zero-egress & local-only enforcement. */
export function resolveServerIce(given: Ice[] | undefined, fallback: Ice[], read: EnvReader = (name) => process.env[name]): Ice[] {
  const zero = isZeroEgress(read)
  const local = isLocalOnly(read)
  if (zero) {
    if (given === undefined) return []
    assertZeroEgressIce(given)
    return given
  }
  if (local) {
    if (given === undefined) return []
    return filterLocalIce(given)
  }
  return given ?? fallback
}

const fromProcess: EnvReader = (name) => process.env[name]

/** What a way out says under ZERO_EGRESS=1 when it is asked for anything but the pinned local model. It never names the address: that can carry a key. */
export class EgressBlockedError extends Error {
  constructor() { super('ZERO_EGRESS=1: nothing leaves this install. Only its own local model, at the one address pinned for it (LOCAL_MODEL_URL), is reached.'); this.name = 'EgressBlockedError' }
}

const addressOf = (input: unknown): string | null =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : typeof (input as { url?: unknown } | null)?.url === 'string' ? (input as Request).url : null

/**
 * The one `fetch` out of the server: `serve()` wraps whatever it was given with this once, so everything it hands a way out to has this one.
 * ZERO_EGRESS=1 is read at every call. Without it, `inner` is called exactly as asked. With it, only the pinned local model is reached
 * (`local-model.ts`: its exact loopback literal, port and base path, never a name, a user, `..` or a redirect away), and anything else
 * fails before `inner` is called at all.
 */
export function zeroEgressFetch(inner: typeof fetch, read: EnvReader = fromProcess): typeof fetch {
  const way = async (...asked: Parameters<typeof fetch>): Promise<Response> => {
    if (!isZeroEgress(read)) return inner(...asked)
    const [input, init] = asked, local = resolveManagedLocalModel(read)
    if (!local || !isAllowedManagedLocalUrl(addressOf(input), local)) throw new EgressBlockedError()
    return localModelFetch(local, inner)(input, init)
  }
  return way as typeof fetch
}

/**
 * Every other way out of the server (`reach.ts`: a page of a website, a message to a hook). None of them is the local model, so under
 * ZERO_EGRESS=1, read at every call, none is called: it fails before `inner` is.
 */
export function zeroEgressReach<A extends unknown[], R>(inner: (...asked: A) => Promise<R>, read: EnvReader = fromProcess): (...asked: A) => Promise<R> {
  return async (...asked) => { if (isZeroEgress(read)) throw new EgressBlockedError(); return inner(...asked) }
}
