// origin: siso build. The line to one other browser in a call. One of the two calls, always the same one, so they never talk across each
// other; and there is a place for a voice, a face and a screen from the start, so switching one on later needs no new agreement.
import { newId } from '../base/model.ts'

export interface Own { mic: MediaStreamTrack | null; face: MediaStreamTrack | null; screen: MediaStreamTrack | null }
/** What goes over the server until the line stands. `id` is the try it belongs to. */
interface Said { id: string; offer?: string; answer?: string; ice?: RTCIceCandidateInit; again?: boolean }
export interface PeerHears { own(): Own; say(data: unknown): void; changed(): void; told(data: unknown): void }
const ORDER = ['mic', 'face', 'screen'] as const, MOST = { mic: 40_000, face: 450_000, screen: 2_500_000 }
/** So long a try may take; after so many, it is said that there is no way through, and tried more slowly. */
const TAKES = 12_000, TRIES = 3, SLOW = 30_000
const isSaid = (one: unknown): one is Said => !!one && typeof one === 'object' && typeof (one as Said).id === 'string'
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
  return /^(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):/i.test(lower)
}

/** True only when a STUN/TURN URL points at loopback or RFC 1918 / IPv6 ULA/link-local addresses (never Cloudflare/Google STUN). */
export function isLocalIceUrl(raw: string): boolean {
  const match = ICE_URL.exec(raw.trim())
  if (!match) return false
  const [, rawHost = '', rawPort] = match
  if (rawPort !== undefined) {
    const port = Number(rawPort)
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false
  }
  const host = (rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost).toLowerCase()
  if (!host) return false
  return host === 'localhost' || isLocalIpv4(host) || (host.includes(':') && isLocalIpv6(host))
}

/** `disablePeer`: no peer line at all here, whatever else is set; the same as DISABLE_WEBRTC=1. */
export interface PeerPolicy { zeroEgress?: boolean; localOnly?: boolean; disablePeer?: boolean }

function runtimeEnv(): Record<string, string | undefined> | undefined {
  return (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
}

/** Why no peer line may be opened here. */
export type PeerLock = 'zero-egress' | 'disabled'

/**
 * Even with no ICE server at all a browser gathers and sends its own host, mDNS and LAN addresses, so a zero-egress or restricted
 * install opens no peer line. Switching it off cannot be undone by a policy: `disablePeer: false` does not reopen DISABLE_WEBRTC=1.
 */
export function peerLockOf(policy?: PeerPolicy): PeerLock | null {
  const env = runtimeEnv()
  if (policy?.disablePeer === true || env?.DISABLE_WEBRTC?.trim() === '1') return 'disabled'
  if (policy?.zeroEgress ?? env?.ZERO_EGRESS?.trim() === '1') return 'zero-egress'
  return null
}

export const isPeerAllowed = (policy?: PeerPolicy): boolean => peerLockOf(policy) === null

/** Thrown where a peer line is asked for on an install that opens none. */
export class PeerLockedError extends Error {
  readonly code = 'peer-locked'
  readonly why: PeerLock
  constructor(why: PeerLock) {
    super(why === 'zero-egress' ? 'ZERO_EGRESS=1 forbids opening a WebRTC peer line on this install.' : 'DISABLE_WEBRTC=1 forbids opening a WebRTC peer line on this install.')
    this.name = 'PeerLockedError'
    this.why = why
  }
}

export function assertPeerAllowed(policy?: PeerPolicy): void {
  const why = peerLockOf(policy)
  if (why) throw new PeerLockedError(why)
}

/** Enforces local-only / zero-egress ICE rules on Peer connections. Fails closed under zeroEgress if any external URL is present. */
export function resolvePeerIce(ice: readonly RTCIceServer[], policy?: PeerPolicy): RTCIceServer[] {
  const env = runtimeEnv()
  const zeroEgress = policy?.zeroEgress ?? env?.ZERO_EGRESS?.trim() === '1'
  const localOnly = policy?.localOnly ?? env?.LOCAL_ONLY?.trim() === '1'
  if (zeroEgress) {
    const bad: string[] = []
    for (const entry of ice) {
      const urls = Array.isArray(entry.urls) ? entry.urls : [entry.urls]
      for (const url of urls) if (typeof url !== 'string' || !isLocalIceUrl(url)) bad.push(String(url))
    }
    if (bad.length) throw new Error(`ZERO_EGRESS=1 forbids external ICE server(s) in Peer: ${bad.join(', ')}`)
    return [...ice]
  }
  if (localOnly) {
    const kept: RTCIceServer[] = []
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
  return [...ice]
}

export class Peer {
  state: 'coming' | 'in' | 'lost' = 'coming'
  sound: MediaStream | null = null
  face: MediaStream | null = null
  screen: MediaStream | null = null
  private pc: RTCPeerConnection | null = null
  private way: RTCDataChannel | null = null
  private id = ''
  private stood = false
  private tries = 0
  private waits: RTCIceCandidateInit[] = []
  private turn: Promise<unknown> = Promise.resolve()
  private timer: ReturnType<typeof setTimeout> | undefined
  private hosts: boolean
  private ice: RTCIceServer[]
  private to: PeerHears
  /** Set where this install opens no peer line: it then never makes a connection, nor says an offer, an answer or an address. */
  readonly locked: PeerLock | null
  constructor(hosts: boolean, ice: RTCIceServer[], to: PeerHears, policy?: PeerPolicy) {
    this.hosts = hosts; this.ice = resolvePeerIce(ice, policy); this.to = to; this.locked = peerLockOf(policy)
    // Locked, it says once, after it stands in its place, that there is no way through.
    if (this.locked) { this.state = 'lost'; this.next(async () => { this.to.changed() }); return }
    if (hosts) this.next(() => this.call())
  }

  /** One thing after the other: an answer is not laid over an offer that is still being made. */
  private next(run: () => Promise<void>) { this.turn = this.turn.then(run).catch((error: unknown) => { if (this.pc && this.pc.signalingState !== 'closed') console.warn('call', error) }) }
  private make(id: string): RTCPeerConnection {
    if (this.locked) throw new PeerLockedError(this.locked)
    this.close(); this.id = id; this.stood = false
    const pc = this.pc = new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: 'max-bundle' }), way = this.way = pc.createDataChannel('w', { negotiated: true, id: 0 })
    way.onmessage = (event: MessageEvent<unknown>) => { try { this.to.told(JSON.parse(String(event.data))) } catch { /* not a word of ours */ } }
    pc.onicecandidate = ({ candidate }) => { if (candidate) this.to.say({ id, ice: candidate.toJSON() } satisfies Said) }
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return
      const { connectionState: now } = pc
      if (now === 'connected') { this.state = 'in'; this.stood = true; this.tries = 0; clearTimeout(this.timer) }
      else if (now === 'disconnected') { this.state = 'coming'; this.watch() }
      else if (now === 'failed') this.again()
      this.to.changed()
    }
    return pc
  }
  private async call() {
    const pc = this.make(newId())
    for (const kind of ORDER) pc.addTransceiver(kind === 'mic' ? 'audio' : 'video', { direction: 'sendrecv' })
    this.hear(); await this.lay(); await this.offer()
  }
  private async offer(iceRestart = false) {
    const pc = this.pc!
    await pc.setLocalDescription(await pc.createOffer({ iceRestart }))
    this.to.say({ id: this.id, offer: pc.localDescription!.sdp } satisfies Said); this.watch()
  }
  private watch() { clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.state !== 'in') this.again() }, this.tries > TRIES ? SLOW : TAKES) }
  /** It did not come about, or it broke. */
  private again() {
    if (this.locked) return
    if (++this.tries > TRIES && this.state !== 'lost') { this.state = 'lost'; this.to.changed() }
    if (!this.hosts) { this.to.say({ id: this.id, again: true } satisfies Said); this.watch(); return }
    this.next(() => (this.stood && this.pc?.signalingState === 'stable' ? this.offer(true) : this.call()))
  }
  /** What the server brought from the other side. */
  take(data: unknown) { if (!this.locked && isSaid(data)) this.next(() => this.took(data)) }
  private async took({ id, offer, answer, ice, again }: Said) {
    if (offer) {
      if (this.hosts) return
      const pc = this.pc && id === this.id ? this.pc : this.make(id)
      await pc.setRemoteDescription({ type: 'offer', sdp: offer })
      for (const one of pc.getTransceivers()) one.direction = 'sendrecv'
      this.hear(); await this.lay(); await pc.setLocalDescription(await pc.createAnswer())
      this.to.say({ id, answer: pc.localDescription!.sdp } satisfies Said); await this.found(pc); if (this.state !== 'in') this.watch()
      return
    }
    const { pc } = this
    if (again && this.hosts) { if (!pc || id !== this.id || pc.connectionState !== 'connected') this.again(); return }
    if (!pc || id !== this.id) return
    if (answer) { await pc.setRemoteDescription({ type: 'answer', sdp: answer }); await this.found(pc) }
    else if (ice) { if (pc.remoteDescription) await pc.addIceCandidate(ice).catch(() => undefined); else this.waits.push(ice) }
  }
  private async found(pc: RTCPeerConnection) { for (const one of this.waits.splice(0)) await pc.addIceCandidate(one).catch(() => undefined) }
  private hear() {
    const [sound, face, screen] = this.pc!.getTransceivers().map((one) => new MediaStream([one.receiver.track]))
    this.sound = sound ?? null; this.face = face ?? null; this.screen = screen ?? null; this.to.changed()
  }
  /** Sends what is on now: a track is put in its place or taken out of it. */
  give() { if (!this.locked) this.next(() => this.lay()) }
  private async lay() {
    const own = this.to.own()
    await Promise.all((this.pc?.getTransceivers() ?? []).map(async ({ sender }, n) => {
      const kind = ORDER[n]
      if (!kind) return
      const track = own[kind]
      if (sender.track !== track) await sender.replaceTrack(track)
      if (!track) return
      const how = sender.getParameters()
      for (const one of how.encodings ?? []) one.maxBitrate = MOST[kind]
      // A shared screen that is late can still be read; one that is blurred cannot.
      if (kind === 'screen') (how as { degradationPreference?: string }).degradationPreference = 'maintain-resolution'
      await sender.setParameters(how).catch(() => undefined)
    }))
  }
  /** Straight to the other browser. False while the line is not there. */
  tell(data: unknown): boolean { if (this.way?.readyState !== 'open') return false; this.way.send(JSON.stringify(data)); return true }
  close() { clearTimeout(this.timer); this.way?.close(); this.pc?.close(); this.pc = null; this.way = null; this.waits = [] }
}
