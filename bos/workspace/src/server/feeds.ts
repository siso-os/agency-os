// origin: siso build. Other calendars, read every so often: whoever has one elsewhere is busy here when they are busy there. Only that they are
// busy is kept, never with what, and only what anybody on the internet could open is read (`reach.ts`).
import type { Box } from '../base/box.ts'
import type { Day, Feed } from '../base/model.ts'
import { zoneOf } from '../calendar/times.ts'
import { FED, fedDays } from '../booking/feeds.ts'
import { NotThere, type Reach } from './reach.ts'

const EVERY = 15 * 60_000, BIG = 4_000_000
interface Feeds { box: Box; reach: Reach | undefined; inTurn: <T>(run: () => Promise<T>) => Promise<T> }
export function openFeeds({ box, reach, inTurn }: Feeds) {
  const last = new Map<string, number>(); let busy = false
  const read = async (feed: Feed, one: Feed['from'][number], now: number) => {
    let days: Day[] | undefined, went: { at: number; many?: number; wrong?: string }
    try {
      const text = new TextDecoder().decode((await reach!(one.url.trim().replace(/^webcals?:/i, 'https:'), BIG)).bytes)
      if (!/BEGIN:VCALENDAR/.test(text.slice(0, 4000))) throw new NotThere('address')
      days = fedDays(text, { who: feed.id, from: one.id, words: box.one('house', 'house')!.lang === 'vi' ? 'Bận' : 'Busy', zone: box.one('person', feed.id)?.zone || zoneOf(box) }, now); went = { at: now, many: days.length }
    } catch (error) { went = { at: now, wrong: error instanceof NotThere ? error.why : 'address' } }
    await inTurn(async () => {
      const still = box.one('feed', feed.id); if (!still?.from.some((each) => each.id === one.id && each.url === one.url)) return
      box.together(() => {
        // Could not be read: what we knew of it stays, so an hour that was busy is not given away.
        if (days) { const next = new Map(days.map((day) => [day.id, day])), begins = `${FED}${feed.id}.${one.id}.`; for (const day of box.all('day')) if (day.id.startsWith(begins)) { if (next.has(day.id)) next.delete(day.id); else box.drop('day', day.id) } for (const day of next.values()) box.put('day', day) }
        box.patch('feed', still.id, { went: { ...still.went, [one.id]: went } })
      })
      await box.settled()
    })
  }
  /** Reads those whose time has come. What came from an address that was taken away goes with it. */
  return async function look(now = Date.now()): Promise<number> {
    if (busy) return 0
    let many = 0
    busy = true
    try {
      const known = new Set(box.all('feed').flatMap((feed) => feed.from.map((one) => `${FED}${feed.id}.${one.id}.`))), gone = box.all('day').filter((day) => day.id.startsWith(FED) && ![...known].some((begins) => day.id.startsWith(begins)))
      if (gone.length) await inTurn(async () => { box.together(() => { for (const day of gone) box.drop('day', day.id) }); await box.settled() })
      if (!reach) return 0
      for (const feed of box.all('feed')) if (!box.one('person', feed.id)?.left) for (const one of feed.from) { const key = `${feed.id} ${one.url}`; if (now - (last.get(key) ?? 0) < EVERY) continue; last.set(key, now); await read(feed, one, now); many += 1 }
      return many
    } finally { busy = false }
  }
}
