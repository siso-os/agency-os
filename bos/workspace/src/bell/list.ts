// origin: siso build. What stands behind the bell, as one list: danger and loss for as long as they are so, then what came since this person last
// looked, whether it wants an answer or only tells them something, then what still waits, then the news they have read. Pure but for what this device remembers; ./panel.tsx draws it.
import type { Box } from '../base/box.ts'
import type { Notice } from '../base/model.ts'
import { byNeed, type Rank } from '../base/need.ts'
import { hrefOf } from '../base/links.ts'
import type { Need } from '../needs.ts'

export type Entry = { id: string; at: number; need: Need; note?: undefined } | { id: string; at: number; note: Notice; need?: undefined }
export interface Heard { /** Harm to a person and all of the business at stake: above what is new, for as long as it is so. */ first: Entry[]; fresh: Entry[]; waits: Entry[]; read: Entry[]; /** So many more wait than are shown. */ more: number }
/** Wiped with all else that is remembered of a person when they sign out (`ws-seen-`, base/server.ts). */
const KEEP = 'ws-seen-bell-', MOST = 200, WORST: ReadonlySet<Rank> = new Set(['harm', 'loss'])
/** What they have had before their eyes here. Nothing kept yet: nothing is called new, or a first look would shout all of it. */
export function lookedAt(me: string): ReadonlySet<string> | null { try { const had = localStorage.getItem(KEEP + me); return had ? new Set(JSON.parse(had) as string[]) : null } catch { return null } }
export function keepLook(me: string, ids: readonly string[]) { try { localStorage.setItem(KEEP + me, JSON.stringify(ids.slice(0, MOST))) } catch { /* this browser keeps nothing: then nothing is ever called new */ } }

/** News that only says "I asked you this" and the question itself are one row: the first that whoever asks sent of it, by the note, as long as the question waits.
 *  Whatever they say of it later is news of its own, and an alarm always stands by itself; only the one about the backup is the question itself. */
export function toldBy(box: Box, needs: readonly Need[], notes: readonly Notice[]): Map<string, Need> {
  const out = new Map<string, Need>(), taken = new Set<string>()
  for (const one of [...notes].sort((a, z) => a.at - z.at)) {
    if (one.backup) { const it = needs.find((each) => each.id === 'copies'); if (it) out.set(one.id, it); continue }
    if (!one.on || one.alarm || one.followUp) continue
    const id = one.on.id.split('~')[0]!, href = hrefOf(box, one.on), whole = href.split('/').length > 2
    const it = needs.find((each) => !taken.has(each.id) && (!each.by || each.by === one.by) && (each.id.split(/[ ~]/).includes(id) || (whole && each.href === href)))
    if (it) { out.set(one.id, it); taken.add(it.id) }
  }
  return out
}
const need = (one: Need): Entry => ({ id: one.id, at: one.at, need: one }), note = (one: Notice): Entry => ({ id: `note ${one.id}`, at: one.at, note: one })
/** `told`: the questions somebody has sent word of that was not read yet when the bell was opened. */
export function heard(box: Box, needs: readonly Need[], notes: readonly Notice[], seen: ReadonlySet<string> | null, now: number, { waits: few = 5, read: many = 20, told = new Set<string>() as ReadonlySet<string> } = {}): Heard {
  // The order of Home's first line and of My day: what the page calls first is first here.
  const order = byNeed(now, box.me), same = toldBy(box, needs, notes), young = (a: Entry, z: Entry) => z.at - a.at
  const news = notes.filter((one) => !same.has(one.id)).map(note).sort(young), asked = [...needs].sort(order).map(need), isNew = (one: Entry) => told.has(one.id) || (!!seen && !seen.has(one.id))
  // An answer first: somebody waits for it. What only tells them something comes after, the youngest on top.
  const first = asked.filter((one) => WORST.has(one.need!.rank)), after = asked.filter((one) => !first.includes(one)), rest = after.filter((one) => !isNew(one))
  return { first, fresh: [...after.filter(isNew), ...news.filter((one) => !one.note!.read)], waits: rest.slice(0, few), read: news.filter((one) => one.note!.read).slice(0, many), more: Math.max(0, rest.length - few) }
}
