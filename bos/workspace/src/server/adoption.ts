// origin: siso build. Is what we built used? For each feature: since when it is out, on which days somebody used it, and how often that was a person or an
// agent. Nothing else can get in here: a feature is one of a fixed list, whoever did it is one of two words, and a time is kept as its day.
// So there is no name, no customer, no text and no record in it, and an owner may show it to us.
import type { Keep } from './sql.ts'

/** `released`: out, and nobody has used it. `used`: now and then. `adopted`: on several days of the last four weeks.
 *  `blind`: nothing counts it, so nobody can say. It is never called unused. */
export type Stage = 'released' | 'used' | 'adopted' | 'blind'
export type Hand = 'person' | 'agent'
export interface Feature { id: string; /** False: nothing tells us when it is used. */ measured?: boolean }
export interface FeatureUse { feature: string; stage: Stage; released: string; firstUsed?: string; lastUsed?: string; /** Of the last four weeks. */ activeDays: number; people: number; agents: number; /** From 0 to 1. Null while nobody did anything. */ agentShare: number | null }
export interface AdoptionSummary { since: string; windowDays: number; features: FeatureUse[]; stages: Record<Stage, number>; people: number; agents: number; agentShare: number | null }

const KEY = 'adoption', DAY = 86_400_000, WINDOW = 28
/** So many different days within the window make a habit. */
export const ADOPTED_DAYS = 3
const ID = /^[a-z][a-zA-Z0-9-]{0,47}$/
interface Kept { /** The day it was first there. */ r: number; a?: number; z?: number; p: number; g: number; /** The days it was used, of the window. */ d: number[] }
interface Book { v: 1; since: number; f: Record<string, Kept> }
const dayOf = (at: number) => Math.floor(at / DAY), iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)
const share = (people: number, agents: number) => (people + agents ? Math.round((agents / (people + agents)) * 1000) / 1000 : null)
const within = (days: number[], today: number) => days.filter((one) => one > today - WINDOW && one <= today)

export async function openAdoption({ keep, features, now = Date.now, wait = 30_000 }: { keep: Pick<Keep, 'beside'> & { writersOpen?: () => boolean }; features: readonly Feature[]; now?: () => number; /** So long what was counted may stand in memory only. */ wait?: number }) {
  const known = new Map(features.map((one) => [one.id, one]))
  for (const id of known.keys()) if (!ID.test(id)) throw new Error(`Not the name of a feature: ${JSON.stringify(id.slice(0, 48))}`)
  let book: Book = { v: 1, since: dayOf(now()), f: {} }, pending = new Map<string, { day: number; p: number; g: number }>(), timer: ReturnType<typeof setTimeout> | undefined
  /** Adds what was counted here to what is kept, in one go: another server may have added its own in between. */
  const fold = (some: readonly { id: string; day: number; p: number; g: number }[], write = keep.writersOpen?.() !== false) => keep.beside((run) => {
    let kept: Book | undefined
    for (const { value } of run('SELECT value FROM about WHERE key = ?', KEY)) { const was = JSON.parse(String(value)) as Book; if (was.v === 1) kept = was }
    const today = dayOf(now()), next: Book = kept ?? { v: 1, since: today, f: {} }, before = JSON.stringify(kept)
    for (const id of known.keys()) next.f[id] ??= { r: today, p: 0, g: 0, d: [] }
    for (const { id, day, p, g } of some) {
      const one = next.f[id]!
      one.p += p; one.g += g; one.a = Math.min(one.a ?? day, day); one.z = Math.max(one.z ?? day, day)
      one.d = [...new Set([...one.d, day])].filter((each) => each > today - WINDOW).sort((a, b) => a - b)
    }
    const after = JSON.stringify(next)
    if (write && after !== before && keep.writersOpen?.() !== false) run('INSERT OR REPLACE INTO about (key, value) VALUES (?, ?)', KEY, after)
    return next
  })
  book = await fold([])
  const waiting = () => [...pending].map(([key, one]) => ({ id: key.slice(0, key.lastIndexOf('/')), ...one }))
  async function flush() {
    clearTimeout(timer); timer = undefined
    if (!pending.size) return
    if (keep.writersOpen?.() === false) {
      book = await fold(waiting(), false)
      return
    }
    const mine = pending, some = waiting(); pending = new Map()
    try { book = await fold(some, true) } catch (error) {
      // Nothing was written. It is counted with what came since.
      for (const [key, one] of mine) { const now = pending.get(key); pending.set(key, now ? { day: one.day, p: now.p + one.p, g: now.g + one.g } : one) }
      throw error
    }
  }
  return {
    /** Somebody used these, once each. What is on no list is not counted, and not kept either. */
    used(ids: Iterable<string>, by: Hand, at = now()) {
      const day = dayOf(at); let counted = 0
      for (const id of new Set(ids)) {
        if (known.get(id) === undefined || known.get(id)!.measured === false) continue
        const key = `${id}/${day}`, one = pending.get(key) ?? { day, p: 0, g: 0 }
        if (by === 'person') one.p += 1; else one.g += 1
        pending.set(key, one); counted += 1
      }
      if (counted && !timer) { timer = setTimeout(() => { void flush().catch((error) => { console.error('adoption:', error) }) }, wait); (timer as { unref?: () => void }).unref?.() }
      return counted
    },
    flush,
    async summary(at = now()): Promise<AdoptionSummary> {
      await flush()
      const today = dayOf(at), stages: Record<Stage, number> = { released: 0, used: 0, adopted: 0, blind: 0 }
      const list = [...known.values()].map(({ id, measured }): FeatureUse => {
        const one = book.f[id]!, active = within(one.d, today).length, stage: Stage = measured === false ? 'blind' : !one.p && !one.g ? 'released' : active >= ADOPTED_DAYS ? 'adopted' : 'used'
        stages[stage] += 1
        return { feature: id, stage, released: iso(one.r), ...(one.a === undefined ? {} : { firstUsed: iso(one.a), lastUsed: iso(one.z!) }), activeDays: active, people: one.p, agents: one.g, agentShare: share(one.p, one.g) }
      }).sort((a, b) => b.people + b.agents - (a.people + a.agents) || (a.feature < b.feature ? -1 : 1))
      const people = list.reduce((n, one) => n + one.people, 0), agents = list.reduce((n, one) => n + one.agents, 0)
      return { since: iso(book.since), windowDays: WINDOW, features: list, stages, people, agents, agentShare: share(people, agents) }
    },
    stop: flush,
  }
}
export type Adoption = Awaited<ReturnType<typeof openAdoption>>
