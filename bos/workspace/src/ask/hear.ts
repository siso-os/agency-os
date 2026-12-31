// origin: siso build. A question that is spoken: it listens while something is held, says the words as they come and hands them on when it is let go. The words are
// made on the device where the browser can do that. Where it would send the sound to its maker, it asks once first, and never does it for a business that keeps all
// at home. What stands in the way is always one sentence, never a button that is missing.

interface Heard { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }
interface Ear { lang: string; interimResults: boolean; continuous: boolean; processLocally?: boolean; onresult: ((event: Heard) => void) | null; onend: (() => void) | null; onerror: ((event: { error: string }) => void) | null; onstart?: (() => void) | null; onspeechstart?: (() => void) | null; onspeechend?: (() => void) | null; start(track?: MediaStreamTrack): void; stop(): void; abort(): void }
export interface Makes { new (): Ear; available?: (what: { langs: string[]; processLocally: boolean }) => Promise<string> }
export type Lang = 'en' | 'vi'
/** `refused`: this page may not use the microphone. `cannot`: this browser has no hearing. `home`: it would send the sound outside, and nothing leaves this business. */
export type Why = /** An owner has switched it off for everybody. */ 'off' | 'refused' | 'none' | 'busy' | 'cannot' | /** The page is not on a secure address, and there no browser gives a microphone. */ 'open' | 'home' | 'line' | 'nothing'
export type Ears = 'quiet' | /** It says where the sound goes and waits for a yes. */ 'asks' | 'opens' | 'hears' | /** Let go; the last words are still on their way. */ 'ends'
export interface World {
  makes: Makes | undefined
  /** Nobody in this business speaks to it: an owner said so. */
  off?: () => boolean
  /** Nothing leaves this business. It fails when nobody can say. */
  home: () => Promise<boolean>
  allowed: () => boolean; allow: (yes: boolean) => void
  /** The sound itself, for the line that moves with it. Nothing where the browser can hear or measure, not both: a phone. */
  sound?: () => Promise<{ track?: MediaStreamTrack; level: () => number; close: () => void }>
}
/** Shorter than this was a press, not a hold: it goes on listening until the next press. */
export const PRESS = 320
/** So long it waits for the last words once it is let go, and so long it listens at the most. */
const LAST = 1_600, MOST = 90_000
const TAGS: Record<Lang, string> = { en: 'en-US', vi: 'vi-VN' }
const whyOf = (error: string): Why | undefined => (error === 'not-allowed' ? 'refused' : error === 'audio-capture' ? 'none' : error === 'network' ? 'line' : error === 'service-not-allowed' || error === 'language-not-supported' ? 'cannot' : undefined)
const whyOpen = (error: unknown): Why => { const name = (error as Error | undefined)?.name; return name === 'NotSecure' ? 'open' : name === 'NotAllowedError' || name === 'SecurityError' ? 'refused' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'busy' }

export class Hearing {
  state: Ears = 'quiet'
  why: Why | undefined
  words = ''
  /** It was pressed, not held: it listens until the next press. */
  free = false
  lang: Lang = 'en'
  onDone: (words: string) => void = () => undefined
  private runs = new Set<() => void>()
  private beat = 0
  private ear: Ear | null = null
  private sound: Awaited<ReturnType<NonNullable<World['sound']>>> | null = null
  private at = 0
  /** Each time it opens is its own: what comes late from the one before is not heard. */
  private turn = 0
  private had = ''
  private speaks = false
  private clock: ReturnType<typeof setTimeout> | undefined
  private world: World
  constructor(world: World) { this.world = world }
  subscribe = (run: () => void) => { this.runs.add(run); return () => { this.runs.delete(run) } }
  now = () => this.beat
  private tell(next: Partial<Pick<Hearing, 'state' | 'why' | 'words' | 'free'>>) { Object.assign(this, next); this.beat += 1; for (const run of this.runs) run() }
  /** How loud it is now, 0 to 1. Where the sound cannot be measured it only knows that somebody speaks. */
  level = () => this.sound?.level() ?? (this.speaks ? .4 : 0)
  get measures() { return !!this.sound }
  get on() { return this.state === 'opens' || this.state === 'hears' }

  /** Held down, or pressed. */
  async hold(lang: Lang): Promise<void> {
    if (this.on) { if (this.free) this.end(); return }
    if (this.state === 'ends') return
    const turn = ++this.turn, { makes } = this.world; this.lang = lang; this.at = Date.now(); this.had = ''; this.speaks = false
    if (this.world.off?.()) return this.tell({ state: 'quiet', why: 'off', words: '' })
    if (!makes) return this.tell({ state: 'quiet', why: globalThis.isSecureContext === false ? 'open' : 'cannot', words: '' })
    this.tell({ state: 'opens', why: undefined, words: '', free: false })
    const here = await this.onDevice(makes, lang); if (turn !== this.turn) return
    if (!here) {
      const home = await this.world.home().catch(() => undefined); if (turn !== this.turn) return
      if (home !== false) return this.shut({ why: home ? 'home' : 'line' })
      if (!this.world.allowed()) return this.tell({ state: 'asks' })
    }
    if (this.world.sound) {
      try { const sound = await this.world.sound(); if (turn !== this.turn || !this.on) { sound.close(); return } this.sound = sound } catch (error) { if (turn === this.turn) this.shut({ why: whyOpen(error) }); return }
    }
    try { this.open(makes, here, turn) } catch { return this.shut({ why: 'cannot' }) }
    this.clock = setTimeout(() => { if (turn === this.turn) this.end() }, MOST)
  }
  /** Let go. A short press goes on; a hold ends, and its words go. Whoever had to let go to answer the browser's own question is heard from there. */
  release(held = false): void { if (!this.on || this.free) return; if (held) return this.end(); if (this.state === 'opens' || Date.now() - this.at < PRESS) this.tell({ free: true }); else this.end() }
  stop(): void { if (this.on) this.end() }
  /** One press that is a whole one, as a screen reader makes it. */
  press(lang: Lang): void { const was = this.on; void this.hold(lang); if (!was && this.on) this.tell({ free: true }) }
  /** Taken back: nothing is asked. What was heard is handed back, to be written on with. */
  drop(): string { const { words } = this; if (this.state === 'quiet') return ''; this.turn += 1; this.ear?.abort(); this.shut({ words: '' }); return words }
  /** What they say to "your browser sends the sound to its maker". */
  answer(yes: boolean): void { this.world.allow(yes); if (this.state === 'asks') this.tell({ state: 'quiet' }) }
  hush(): void { if (this.why) this.tell({ why: undefined, words: '' }) }

  private async onDevice(makes: Makes, lang: Lang): Promise<boolean> { try { return (await makes.available?.({ langs: [TAGS[lang]], processLocally: true })) === 'available' } catch { return false } }
  private open(makes: Makes, here: boolean, turn: number) {
    const one = this.ear = new makes(); one.lang = TAGS[this.lang]; one.interimResults = true; one.continuous = !!this.sound; if (here) one.processLocally = true
    let wrong: Why | undefined, said = ''
    const begun = () => { if (turn === this.turn && this.state === 'opens') this.tell({ state: 'hears' }) }
    one.onstart = begun; one.onresult = ({ results }) => { if (turn !== this.turn) return; begun(); said = Array.from(results, (each) => (each[0]?.transcript ?? '').trim()).join(' ').trim(); this.tell({ words: [this.had, said].filter(Boolean).join(' ') }) }
    one.onspeechstart = () => { this.speaks = true }; one.onspeechend = () => { this.speaks = false }
    one.onerror = ({ error }) => { wrong ??= whyOf(error) }
    one.onend = () => {
      if (turn !== this.turn || this.ear !== one) return
      this.speaks = false
      if (wrong) return this.shut({ why: wrong, words: this.words })
      // Some browsers end it at the first breath. Whoever still holds is still talking.
      if (this.on) { this.had = this.words; try { this.open(makes, here, turn) } catch { this.finish() } return }
      this.finish()
    }
    this.start(one)
  }
  /** Where the browser can hear the very sound that is measured, it does, so the microphone is opened once. */
  private start(one: Ear) { const track = this.sound?.track; if (track) { try { one.start(track); return } catch { this.sound?.close(); this.sound = null; one.continuous = false } } one.start() }
  private end() {
    clearTimeout(this.clock); const { turn } = this
    if (this.state === 'opens') { this.turn += 1; this.ear?.abort(); return this.shut({}) }
    this.tell({ state: 'ends' }); this.clock = setTimeout(() => { if (turn === this.turn) this.finish() }, LAST); this.ear?.stop()
  }
  private finish() { const words = this.words.trim(); this.turn += 1; this.ear?.abort(); this.shut(words ? {} : { why: 'nothing' }); if (words) this.onDone(words) }
  private shut(next: { why?: Why; words?: string }) { clearTimeout(this.clock); this.ear = null; this.sound?.close(); this.sound = null; this.speaks = false; this.tell({ state: 'quiet', free: false, words: '', why: undefined, ...next }) }
}

/** The microphone as this browser gives it: how loud it is, measured from the sound itself. Talking is about .05 to .3 of full, so it is drawn on a curve. */
export async function openSound(): Promise<{ track?: MediaStreamTrack; level: () => number; close: () => void }> {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no microphone'), { name: globalThis.isSecureContext === false ? 'NotSecure' : 'NotFoundError' })
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  const track = stream.getAudioTracks()[0], close = () => { for (const one of stream.getTracks()) one.stop() }
  try {
    const context = new AudioContext(), node = context.createAnalyser(), heard = new Float32Array(1024); node.fftSize = 1024; context.createMediaStreamSource(stream).connect(node); void context.resume().catch(() => undefined)
    return { ...(track ? { track } : {}), close: () => { close(); void context.close().catch(() => undefined) }, level: () => { node.getFloatTimeDomainData(heard); let sum = 0; for (const one of heard) sum += one * one; return Math.min(1, Math.sqrt(Math.sqrt(sum / heard.length) * 3.2)) } }
  } catch (error) { close(); throw error }
}
export const earsOf = (): Makes | undefined => { const all = globalThis as unknown as { SpeechRecognition?: Makes; webkitSpeechRecognition?: Makes }; return all.SpeechRecognition ?? all.webkitSpeechRecognition }
