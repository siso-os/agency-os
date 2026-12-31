// origin: siso build. One day of the past as something the pages can stand on: a box like any other, moved to and fro by the edits of
// that day. Nothing is written in it. Whoever did something then is seen where they did it.
import { Box, back } from '../base/box.ts'
import type { Air, Source, Spot, Stretch } from '../base/model.ts'
import type { DayKind } from '../base/model-source.ts'
import { dayStart } from '../base/words.ts'
import { placeOf } from '../hands/where.ts'
import { daysOn } from '../time/hours.ts'

const MINUTE = 60_000
/** How long somebody is still where they were last, and how long they are still at it. */
const STAYS = 25 * MINUTE, AT_IT = 4 * MINUTE
/** More than this in one go is a leap: nothing lights up. */
const LEAP = 40
/** So early in a day the one before has more to say. */
const EARLY = 6 * 60 * MINUTE, FEW = 4

export class Then {
  readonly live: Box
  box: Box
  stretch: Stretch
  /** The hour it stands at. */
  at: number
  /** It was opened to look around, so it runs back from now by itself. */
  runs: boolean
  turned: () => void = () => {}
  /** Somebody tried to change something. */
  tried: () => void = () => {}
  /** Counts every time the page has something new to show. */
  turns = 0
  private n: number
  private hears = new Set<() => void>()
  private told: ((all: Spot[]) => void) | null = null
  private constructor(live: Box, stretch: Stretch, at: number, runs: boolean) { this.live = live; this.stretch = stretch; this.at = at; this.runs = runs; this.n = 0; this.box = this.fresh() }

  static async open(live: Box, at?: number): Promise<Then> {
    const now = Date.now()
    if (at !== undefined) return new Then(live, await day(live.source, at, now), Math.min(at, now), false)
    let found = await day(live.source, now, now)
    for (let n = 1; n < 8 && !found.window && (found.steps.length < FEW || (n === 1 && now - found.from < EARLY)) && found.since < found.from; n++) found = await day(live.source, daysOn(dayStart(now), -n) + 1, now)
    return new Then(live, found, found.until, true)
  }
  /** Another day, at the same hour. */
  async go(at: number, kind: DayKind | '' = this.stretch.kind ?? '') { this.stretch = await day(this.live.source, at, Date.now(), kind || undefined); this.runs = false; this.at = Math.min(at, this.stretch.until); this.n = 0; this.box = this.fresh(); this.turned(); this.tell() }
  private fresh(): Box {
    const air: Air = { say: () => {}, hear: (run) => { this.told = run; run(this.spots()); return () => { if (this.told === run) this.told = null } } }
    const source: Source = { ...this.live.source, live: air, rules: true, write: async () => {} }
    delete source.follow
    const box = new Box(source, this.stretch.held)
    box.me = this.live.me; box.still = () => this.tried()
    this.box = box; this.n = 0; this.to(this.at)
    return box
  }
  now = () => this.at
  hear = (run: () => void) => { this.hears.add(run); return () => { this.hears.delete(run) } }
  private tell() { this.turns++; for (const run of [...this.hears]) run() }
  /** Everything as it stood at that hour. */
  to(clock: number) {
    const { steps } = this.stretch, was = this.n, minute = Math.floor(this.at / MINUTE)
    let n = was
    while (n < steps.length && steps[n]!.at <= clock) n++
    while (n > 0 && steps[n - 1]!.at > clock) n--
    this.n = n; this.at = clock
    if (n > was) this.box.hear(steps.slice(was, n), n - was > LEAP); else if (n < was) this.box.hear(back(steps.slice(n, was)), true)
    if (n !== was) this.told?.(this.spots())
    if (n !== was || Math.floor(clock / MINUTE) !== minute) this.tell()
  }
  /** Who was where. */
  private spots(): Spot[] {
    const { steps } = this.stretch, out = new Map<string, Spot>()
    for (let n = this.n - 1; n >= 0 && steps[n]!.at > this.at - STAYS; n--) {
      const step = steps[n]!, place = !out.has(step.by) && this.box.one('person', step.by) ? placeOf(this.box, step) : null
      if (place) { const { does: _does, ...at } = place; out.set(step.by, { who: step.by, tab: step.by, at: step.at, ...at, ...(this.at - step.at < AT_IT ? { does: 'writes' as const } : {}) }) }
    }
    return [...out.values()]
  }
}
const day = (source: Source, at: number, now: number, kind?: DayKind): Promise<Stretch> => { const from = dayStart(at); return source.stretch!(from, Math.min(daysOn(from, 1), now), kind) }
