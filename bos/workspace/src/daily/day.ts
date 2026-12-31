// origin: a partner's rules, taken over and told again. The report at the end of a day: what the system saw somebody do, beside two lines of their own. Whoever
// keeps the book writes what was seen and whether it was late, never the sender. Pure.
import type { Daily, Seen, SeenIs } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { dayAfter, dayIn, zoneOf } from '../calendar/times.ts'
import { isDone, list } from '../fields/values.ts'
import { heapOf } from '../inbox/threads.ts'
import { soldBy, soldOn } from '../pay/sold.ts'
import { minutesOf } from '../time/hours.ts'
import { after, beganAt, shutsAt } from './asked.ts'
export { beganAt, dailyId, isAsked, LEAST, maySend, MOST, owedBy, shutsAt, standOf, teamOn, USUAL_UNTIL, type Cannot, type DailyRule, type Stand } from './asked.ts'

type Here = Pick<World, 'all' | 'one'>
/** What somebody did that day, out of what is here already. Only what there was any of, in this order. */
export function seenOf(here: Here, who: string, day: string, now = Date.now()): Seen[] {
  const zone = zoneOf(here), from = beganAt(here, day), until = after(here, day, 24 * 60), on = (at: number | undefined) => at !== undefined && at >= from && at < until, out: Seen[] = [], put = (is: SeenIs, n: number) => { if (n) out.push({ is, n }) }
  put('minutes', minutesOf(here.all('shift').filter((one) => one.who === who), from, until, now))
  // The same sum as on the page of their pay, by the same rule. A day on which something only came back is told too.
  const { sales, sold, back } = soldOn(soldBy(here)(who), day); if (sales || back) out.push({ is: 'sold', n: sales, cents: sold, back })
  // The first answer of ours after something of theirs: ten lines in a row are one.
  const last = new Map<string, string>(); let answers = 0; for (const one of [...here.all('turn')].sort((a, z) => a.at - z.at)) { if (one.way === 'note') continue; if (one.way === 'out' && one.by === who && on(one.at) && last.get(one.thread) === 'in') answers++; last.set(one.thread, one.way) }
  put('answers', answers); put('calls', here.all('call').filter((one) => one.by === who && on(one.at) && one.how !== 'skip').length)
  put('lists', here.all('round').filter((one) => (one.who ?? one.by) === who && on(one.done)).length)
  put('steps', here.all('case').reduce((n, one) => n + one.trail.filter((each) => each.by === who && on(each.at) && (each.did === 'done' || each.did === 'yes' || each.did === 'no')).length, 0))
  const tables = new Map(here.all('table').map((one) => [one.id, one])); put('rows', here.all('row').filter((row) => { const table = tables.get(row.table); if (!table || row.bin || !on(row.done) || !isDone(table, row)) return false; const field = table.fields.find((one) => one.type === 'person'); return (field ? list(row.values[field.id]) : [row.by]).includes(who) }).length)
  // Customers of theirs who still wait: of the day it is now, for nobody knows any more who waited then.
  if (dayIn(now, zone) <= dayAfter(day)) put('waits', here.all('thread').filter((one) => one.whose === who && heapOf(one, now) === 'open' && one.since !== undefined && one.since < until).length)
  return out
}
/** As it goes into the book: what was seen, when it came, and whether it was late. */
export function sealed(here: Here, one: Daily, now = Date.now()): Daily { const { late: _late, ...left } = one; return { ...left, saw: seenOf(here, one.who, one.day, now), at: now, ...(now >= shutsAt(here, one.day) ? { late: true as const } : {}) } }
