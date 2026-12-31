// origin: siso build. A call you are in: your microphone, camera and screen, and a line to everybody else in that room. The voices go
// from browser to browser; the server only says who is there and brings two browsers together (server/air.ts).
import type { Box } from '../base/box.ts'
import type { Between, Change, InCall, Message, Point, Word } from '../base/model.ts'
import type { Live } from '../live/live.ts'
import { Peer, peerLockOf, type Own, type PeerPolicy } from './peer.ts'
import { babble, seedOf } from './babble.ts'
import { IN, Meter, OUT, UP } from './sound.ts'

/** Why there is no microphone: refused, none there, taken by something else, or an address the browser gives none to. */
export type Why = 'refused' | 'none' | 'busy' | 'plain'
export interface Mate { who: string; tab: string; call: InCall; state: Peer['state']; face: MediaStream | null; screen: MediaStream | null }
interface Line extends Mate { peer: Peer | null; voice: HTMLAudioElement | null; gone: number; hears: MediaStream | null; /** What goes to them over the server, one after the other. */ sends: Promise<unknown> }
/** An agent in the call: what it said last, for as long as it takes to read. */
export interface Heard { who: string; words: string; until: number }
export type Leaves = 'full' | 'elsewhere' | 'closed'

/** So long somebody may be missing from the list before they are taken for gone: a server that starts again is not the end of a call. */
const MISSED = 9_000, LOOKS = 2_000, /** So often a word is tried: the server may not know yet that you are in. */ TRIES = 7, MIC = 'ws-mic', ALOUD = 'ws-aloud'
const kept = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* it lasts for this page then */ } }
/** Where this install's server says who helps two browsers find each other, and beside it the rules for a line between them. */
const ICE_AT = '/api/ice'
const RULES = ['zeroEgress', 'localOnly', 'disablePeer'] as const

/** Only a yes or a no of each rule is kept; anything else says none. */
function rulesOf(policy: unknown): PeerPolicy | undefined {
  if (!policy || typeof policy !== 'object') return undefined
  const said = policy as Record<string, unknown>, rules: PeerPolicy = {}
  for (const rule of RULES) { const one = said[rule]; if (typeof one === 'boolean') rules[rule] = one }
  return rules
}

/**
 * The peer rules this install's server says beside its ICE list (`server/egress.ts` `serverPeerPolicy`), asked of the server itself: for
 * a line that hands on the list alone (`iceConfigOf`). An older server, a refusal or no answer says none.
 */
export async function peerPolicyOf(ask: typeof fetch = (input, init) => globalThis.fetch(input, init), at = ICE_AT): Promise<PeerPolicy | undefined> {
  try {
    const answer = await ask(at, { headers: { accept: 'application/json' } })
    if (!answer.ok) return undefined
    return rulesOf(((await answer.json()) as { policy?: unknown }).policy)
  } catch { return undefined }
}

/**
 * The ICE list and the peer rules for a call. The server's own line gives both from one answer (`base/server.ts` `iceConfig`), so nothing
 * is asked twice; a line that gives the list alone, as one made up in memory does, has the rules asked of the server beside it.
 */
export async function iceConfigOf(between: Between): Promise<{ ice: RTCIceServer[]; policy: PeerPolicy | undefined }> {
  if (between.iceConfig) return between.iceConfig().then(({ ice, policy }) => ({ ice, policy: rulesOf(policy) }), () => ({ ice: [], policy: undefined }))
  const [ice, policy] = await Promise.all([between.ice().catch(() => []), peerPolicyOf()])
  return { ice, policy }
}
const whyOf = (error: unknown): Why => { const { name } = error as Error; return name === 'NotAllowedError' || name === 'SecurityError' ? 'refused' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'busy' }

export class Call {
  readonly room: string
  readonly at = Date.now()
  readonly meter = new Meter()
  /** Who else is in it, whoever came first first. The same list until something about it changes. */
  mates: readonly Mate[] = []
  /** Agents that said something here since you came in. */
  helpers: readonly string[] = []
  heard: Heard | null = null
  why: Why | null = null
  hand = false
  /** Agents are read to you by your own computer. */
  aloud = kept(ALOUD) === 'yes'
  /** What of yours the others see. */
  face: MediaStream | null = null
  screen: MediaStream | null = null
  private mic: MediaStreamTrack | null = null
  private ear: MediaStreamTrack | null = null
  private open = false
  private asking = false
  private over = false
  private lines = new Map<string, Line>()
  private ice: RTCIceServer[] = []
  /** The rules this install keeps for a line between two browsers, as its server says them (`iceConfigOf`). */
  private policy: PeerPolicy | undefined
  private n = 0
  private hears = new Set<() => void>()
  private points = new Set<(tab: string, at: Point) => void>()
  private ends: (() => void)[] = []
  /** Who said goodbye, and from which call: the list is a moment behind. */
  private byes = new Map<string, number>()
  private looks: ReturnType<typeof setTimeout> | undefined
  private reads: ReturnType<typeof setTimeout> | undefined
  private box: Box
  readonly live: Live
  private out: (why: Leaves) => void
  constructor(box: Box, live: Live, room: string, out: (why: Leaves) => void) { this.box = box; this.live = live; this.room = room; this.out = out }

  /** For React: another number each time something about the call changed. */
  shot = () => this.n
  hear = (run: () => void) => { this.hears.add(run); return () => { this.hears.delete(run) } }
  private tell() { this.n++; for (const run of this.hears) run() }
  get mine(): InCall { return { room: this.room, at: this.at, mic: !!this.mic && this.open, face: !!this.face, screen: !!this.screen, hand: this.hand } }
  private say() { this.live.say({ call: this.mine }); this.tell() }
  private get own(): Own { return { mic: this.mic, face: this.face?.getVideoTracks()[0] ?? null, screen: this.screen?.getVideoTracks()[0] ?? null } }
  private give() { if (this.over) return; for (const { peer } of this.lines.values()) peer?.give(); this.say() }

  async come() {
    const { live } = this, { between, plays } = live
    if (between) ({ ice: this.ice, policy: this.policy } = await iceConfigOf(between))
    if (this.over) return
    // Where no line may be opened, each one stands as lost: no connection is made, and no offer, answer or address is said.
    if (peerLockOf(this.policy)) this.ice = []
    if (between) this.ends.push(between.hear((word) => this.word(word)))
    this.ends.push(live.hear(() => this.seen()), this.box.overhear((step) => this.listen(step)))
    if (plays) this.ends.push(plays.points((tab, at) => { for (const run of this.points) run(tab, at) }))
    const bye = () => { this.each({ bye: true }) }
    addEventListener('pagehide', bye); this.ends.push(() => removeEventListener('pagehide', bye))
    this.say(); this.seen()
    // You hear the others already while the browser still asks for the microphone. A made-up company has no use for it until you say so.
    if (!plays) await this.talk(true)
  }
  leave() {
    this.over = true; this.each({ bye: true })
    for (const end of this.ends.splice(0)) end()
    clearTimeout(this.looks); clearTimeout(this.reads); globalThis.speechSynthesis?.cancel()
    this.meter.tone(OUT)
    for (const track of [this.mic, this.ear, ...(this.face?.getTracks() ?? []), ...(this.screen?.getTracks() ?? [])]) track?.stop()
    const lines = [...this.lines.values()]
    for (const { voice } of lines) if (voice) voice.srcObject = null
    // The goodbye goes first.
    setTimeout(() => { for (const { peer } of lines) peer?.close() }, 250)
    this.lines.clear(); this.mates = []; this.meter.close(); this.live.say({ call: undefined }); this.tell()
  }

  // Who is here.
  private seen() {
    const there = this.live.calls.filter((one) => one.call.room === this.room && this.byes.get(one.tab) !== one.call.at), now = Date.now(), on = this.live.between?.on() ?? true
    for (const one of there) { const line = this.lines.get(one.tab) ?? this.meet(one.who, one.tab, one.call); if (one.call.hand && !line.call.hand) this.meter.tone(UP); line.call = one.call; line.gone = 0 }
    let missing = false
    for (const line of this.lines.values()) {
      if (there.some((one) => one.tab === line.tab)) continue
      if (on) line.gone ||= now
      if (there.some((one) => one.who === line.who) || (on && now - line.gone > (line.state === 'in' && line.peer ? MISSED : LOOKS)) || !this.live.between) this.drop(line.tab); else missing = true
    }
    clearTimeout(this.looks); if (missing) this.looks = setTimeout(() => this.seen(), LOOKS)
    this.list()
  }
  private meet(who: string, tab: string, call: InCall): Line {
    const { between, plays } = this.live, line: Line = { who, tab, call, state: plays ? 'in' : 'coming', face: null, screen: null, peer: null, voice: null, gone: 0, hears: null, sends: Promise.resolve() }
    this.lines.set(tab, line)
    if (plays) this.meter.draw(tab, (now) => (line.call.mic ? plays.level(who, now) : 0))
    if (between) line.peer = new Peer(between.tab > tab, this.ice, { own: () => this.own, say: (data) => { this.send(line, data) }, changed: () => { this.changed(line) }, told: (data) => { this.told(line, data) } }, this.policy)
    if (this.n > 1) this.meter.tone(IN)
    return line
  }
  private drop(tab: string) {
    const line = this.lines.get(tab)
    if (!line) return
    this.lines.delete(tab); line.peer?.close(); if (line.voice) line.voice.srcObject = null
    this.meter.take(tab); this.meter.tone(OUT)
    for (const run of this.points) run(tab, { on: '', x: 0, y: 0, off: true })
  }
  private changed(line: Line) {
    const { peer } = line
    if (!peer || this.lines.get(line.tab) !== line) return
    Object.assign(line, { state: peer.state, face: peer.face, screen: peer.screen })
    if (peer.sound && peer.sound !== line.hears) {
      line.hears = peer.sound
      const voice = line.voice ??= new Audio()
      voice.srcObject = peer.sound; void voice.play().catch(() => undefined); this.meter.add(line.tab, peer.sound)
    }
    this.list()
  }
  private list() { this.mates = [...this.lines.values()].sort((a, z) => a.call.at - z.call.at).map(({ who, tab, call, state, face, screen }) => ({ who, tab, call, state, face, screen })); this.tell() }

  // Words between two windows.
  private send(line: Line, data: unknown) {
    const { between } = this.live, there = () => !this.over && this.lines.get(line.tab) === line
    line.sends = line.sends.then(async () => { for (let n = 1; n <= TRIES && there(); n++) try { await between!.send(line.tab, this.room, data); return } catch { await new Promise((go) => { setTimeout(go, n * 120) }) } })
  }
  private word({ tab, who, room, data }: Word) {
    if (room !== this.room) return
    const { out } = data as { out?: Leaves }
    if (!tab) { if (out) this.out(out); return }
    ;(this.lines.get(tab) ?? this.meet(who, tab, { room, at: Date.now() })).peer?.take(data)
  }
  private each(data: unknown) { for (const { peer } of this.lines.values()) peer?.tell(data) }
  private told(line: Line, data: unknown) {
    const { bye, point } = data as { bye?: boolean; point?: Point }
    if (bye) { this.byes.set(line.tab, line.call.at); this.drop(line.tab); this.list() }
    if (point && typeof point.x === 'number' && typeof point.y === 'number') for (const run of this.points) run(line.tab, point)
  }
  /** Where the others point. */
  onPoint(run: (tab: string, at: Point) => void) { this.points.add(run); return () => { this.points.delete(run) } }
  point(at: Point) { this.each({ point: at }) }

  // Yours.
  async talk(on: boolean) {
    if (!on || this.mic) { this.open = on; if (this.mic) this.mic.enabled = on; this.say(); return }
    if (this.asking) return
    this.asking = true
    try { await this.takeMic(kept(MIC)); this.open = true } catch (error) { this.why = whyOf(error); this.open = false }
    this.asking = false
    this.give()
  }
  private async takeMic(device: string) {
    const { mediaDevices } = navigator as Partial<Navigator>
    if (!mediaDevices?.getUserMedia) { this.why = 'plain'; throw Object.assign(new Error('No microphone at this address'), { name: 'SecurityError' }) }
    const how = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    // The one you chose last time can be unplugged today.
    const stream = await mediaDevices.getUserMedia({ audio: device ? { ...how, deviceId: { exact: device } } : how }).catch((error: Error) => { if (device && error.name === 'OverconstrainedError') return mediaDevices.getUserMedia({ audio: how }); throw error })
    const track = stream.getAudioTracks()[0]!
    // You left while the browser still asked.
    if (this.over) { track.stop(); return }
    this.mic?.stop(); this.ear?.stop(); this.mic = track; this.why = null; track.contentHint = 'speech'
    track.onended = () => { if (this.mic !== track) return; this.mic = null; void this.takeMic('').then(() => { if (this.mic) this.mic.enabled = this.open }, (error: unknown) => { this.why = whyOf(error); this.open = false }).then(() => this.give()) }
    // A copy listens on while the microphone is off, so it can say so when you talk to nobody. It goes nowhere.
    this.meter.add('me', new MediaStream([this.ear = track.clone()]))
  }
  async microphones(): Promise<{ id: string; name: string; on: boolean }[]> {
    const all = await navigator.mediaDevices?.enumerateDevices().catch(() => []) ?? [], now = this.mic?.getSettings().deviceId
    return all.filter((one) => one.kind === 'audioinput' && one.label && one.deviceId !== 'communications').map((one) => ({ id: one.deviceId, name: one.label, on: one.deviceId === now }))
  }
  async useMicrophone(id: string) { keep(MIC, id); try { await this.takeMic(id); this.open = true } catch (error) { this.why = whyOf(error) } this.give() }
  async show(kind: 'face' | 'screen', on: boolean): Promise<Why | null> {
    const stop = () => { for (const track of this[kind]?.getTracks() ?? []) track.stop(); this[kind] = null; this.give() }
    if (!on) { stop(); return null }
    try {
      const { mediaDevices } = navigator
      const stream = kind === 'face' ? await mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24 } } }) : await mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } } }), track = stream.getVideoTracks()[0]!
      if (this.over) { track.stop(); return null }
      if (kind === 'screen') track.contentHint = 'detail'
      track.onended = () => { if (this[kind] === stream) stop() }
      this[kind] = stream; this.give(); return null
    } catch (error) {
      // Closing the browser's own list of screens says "refused" too, and needs no answer.
      return kind === 'screen' && whyOf(error) === 'refused' && !/system/i.test((error as Error).message) ? null : whyOf(error)
    }
  }
  raise(on: boolean) { this.hand = on; if (on) this.meter.tone(UP); this.say() }

  // Agents have no voice of their own: what they write here is read, by you or to you.
  private listen(step: Change[]) {
    for (const { of, was, now } of step) {
      const said = of === 'message' && !was ? (now as Message | null) : null
      if (!said || said.room !== this.room || said.talked || !said.words || !this.box.one('person', said.by)?.agent) continue
      const { by: who } = said, words = said.words.replace(/@\[\w+:[^\]]+\]|https?:\/\/\S+|[*`#>]/g, ' ').replace(/\s+/g, ' ').trim(), takes = Math.min(14_000, 1_800 + words.length * 62), key = `agent ${who}`
      if (!this.helpers.includes(who)) this.helpers = [...this.helpers, who]
      this.heard = { who, words, until: Date.now() + takes }
      this.meter.draw(key, (now) => (this.heard?.who === who ? babble(now, seedOf(who)) : 0))
      clearTimeout(this.reads); this.reads = setTimeout(() => this.quiet(), takes)
      if (this.aloud && globalThis.speechSynthesis) { const read = new SpeechSynthesisUtterance(words.slice(0, 600)); read.lang = this.box.one('house', 'house')?.lang === 'vi' ? 'vi-VN' : 'en-GB'; read.onstart = () => { clearTimeout(this.reads) }; read.onend = () => this.quiet(); speechSynthesis.cancel(); speechSynthesis.speak(read) }
    }
    if (this.heard) this.tell()
  }
  private quiet() { this.heard = null; this.tell() }
  readAloud(on: boolean) { this.aloud = on; keep(ALOUD, on ? 'yes' : ''); if (!on) globalThis.speechSynthesis?.cancel(); this.tell() }
}
