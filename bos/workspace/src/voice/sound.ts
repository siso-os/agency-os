// origin: siso build. How loud everybody is, sixty times a second, without drawing the page again: a level goes straight to the elements
// that show it (`--loud`, 0 to 1), and only who talks and who stopped is told to the page.
export type Key = string
/** Louder than this is talking, and so long after the last word somebody still talks. */
const TALKS = .14, RESTS = 420
interface Ear { source: MediaStreamAudioSourceNode; node: AnalyserNode; heard: Float32Array<ArrayBuffer> }

export class Meter {
  /** Who talks now. The same list until somebody starts or stops. */
  talks: readonly Key[] = []
  readonly levels = new Map<Key, number>()
  private ears = new Map<Key, Ear>()
  private drawn = new Map<Key, (now: number) => number>()
  private shows = new Map<Element, Key>()
  private last = new Map<Key, number>()
  private runs = new Set<(now: number) => void>()
  private hears = new Set<() => void>()
  private frame = 0
  private ctx: AudioContext | null = null

  private get context() { return (this.ctx ??= new AudioContext({ latencyHint: 'interactive' })) }
  add(key: Key, stream: MediaStream) {
    this.take(key)
    const { context } = this, source = context.createMediaStreamSource(stream), node = context.createAnalyser()
    node.fftSize = 1024; source.connect(node)
    this.ears.set(key, { source, node, heard: new Float32Array(node.fftSize) })
    void context.resume().catch(() => undefined); this.go()
  }
  /** A level that is made up. */
  draw(key: Key, level: (now: number) => number) { this.drawn.set(key, level); this.go() }
  take(key: Key) { this.ears.get(key)?.source.disconnect(); this.ears.delete(key); this.drawn.delete(key); this.levels.delete(key); this.last.delete(key) }
  /** This element shows how loud they are. */
  show(element: Element, key: Key) { this.shows.set(element, key); return () => { this.shows.delete(element) } }
  /** Runs at every frame while there is anybody to hear. */
  each(run: (now: number) => void) { this.runs.add(run); return () => { this.runs.delete(run) } }
  hear = (run: () => void) => { this.hears.add(run); return () => { this.hears.delete(run) } }

  private go() { if (!this.frame) this.frame = requestAnimationFrame(this.tick) }
  private tick = (now: number) => {
    this.frame = 0
    const set = (key: Key, heard: number) => {
      const was = this.levels.get(key) ?? 0, next = was + (heard - was) * (heard > was ? .55 : .14)
      this.levels.set(key, next < .004 ? 0 : next)
      if (next > TALKS) this.last.set(key, now)
    }
    for (const [key, { node, heard }] of this.ears) {
      node.getFloatTimeDomainData(heard)
      let sum = 0
      for (const one of heard) sum += one * one
      set(key, Math.min(1, Math.max(0, (Math.sqrt(sum / heard.length) - .006) / .14) ** .6))
    }
    for (const [key, level] of this.drawn) if (!this.ears.has(key)) set(key, level(now))
    for (const [element, key] of this.shows) {
      const next = (this.levels.get(key) ?? 0).toFixed(2), style = (element as HTMLElement).style
      if (style.getPropertyValue('--loud') !== next) style.setProperty('--loud', next)
    }
    const talks = [...this.last].filter(([, at]) => now - at < RESTS).map(([key]) => key)
    if (talks.join() !== this.talks.join()) { this.talks = talks; for (const run of this.hears) run() }
    for (const run of this.runs) run(now)
    if (this.ears.size || this.drawn.size) this.go()
  }

  /** Two soft notes: up when somebody comes in, down when somebody goes, and a third kind for a hand and for a call that comes. */
  tone(notes: readonly number[], loud = .045) {
    try {
      const { context } = this
      if (context.state !== 'running') return
      notes.forEach((hertz, n) => {
        const at = context.currentTime + n * .11, voice = context.createOscillator(), gain = context.createGain()
        voice.frequency.value = hertz; voice.type = 'sine'
        gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(loud, at + .015); gain.gain.exponentialRampToValueAtTime(.0001, at + .32)
        voice.connect(gain).connect(context.destination); voice.start(at); voice.stop(at + .34)
      })
    } catch { /* a computer without a loudspeaker */ }
  }
  close() {
    cancelAnimationFrame(this.frame); this.frame = 0
    for (const key of [...this.ears.keys(), ...this.drawn.keys()]) this.take(key)
    const { ctx } = this
    this.ctx = null; if (this.talks.length) { this.talks = []; for (const run of this.hears) run() }
    if (ctx) setTimeout(() => { void ctx.close().catch(() => undefined) }, 600)
  }
}
export const IN = [523, 784], OUT = [659, 440], UP = [880, 1175]
