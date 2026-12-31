// origin: siso build. Bills that repeat, for a business somebody looks around in: since when each goes out, what it was worth on the way, the last few of its bills, and who is late with them.
import type { Bill, Held, House } from '../../base/model.ts'
import { nextNumber } from '../../money/sums.ts'
import { dayAfter, dayIn, fromWall, wallOf } from '../../calendar/times.ts'
import type { Every, Repeat, RepeatStep } from '../../repeats/kinds.ts'
import { monthly, nth, spanOf } from '../../repeats/terms.ts'

export interface Going {
  id: string; who: string; row?: string; email?: string; words: string; count?: number; every: Every
  /** What each one costs, and from how many months ago on. The first says when it began. */ price: [cents: number, ago: number][]
  /** The day of the month, or of the week (1 is Monday). */ on?: number
  late?: number; rests?: string; ended?: [ago: number, why: string]; draft?: true; behind?: true; tax?: string; once?: [words: string, cents: number]; until?: number; stopAt?: number
}
/** So many of the bills that went out are kept, the newest. */
const LAST = 4
const months = (day: string, n: number, on: number) => nth(`${day.slice(0, 8)}${String(Math.min(on, 28)).padStart(2, '0')}`, 'month', n)
export function repeating(all: Going[], { house, by, now, bill: had }: { house: Pick<House, 'currency' | 'zone'>; by: string; now: number; bill: Bill[] }): Required<Pick<Held, 'repeat' | 'bill'>> {
  const zone = house.zone ?? '', today = dayIn(now, zone), at = (day: string) => Math.min(now, fromWall(wallOf(day) + 9 * 3_600_000, zone)), bills: Bill[] = []
  const repeat = all.map((one): Repeat => {
    const { every } = one, line = (cents: number) => [{ id: `${one.id}-l`, words: one.words, count: one.count ?? 1, price: cents }], tax = one.tax ?? '20'
    let from = months(today, -one.price[0]![1], one.on ?? 1); if (every === 'week') while ((new Date(wallOf(from)).getUTCDay() || 7) !== (one.on ?? 1)) from = dayAfter(from)
    const ends = one.ended ? months(today, -one.ended[0], one.on ?? 1) : undefined, days: string[] = []
    for (let n = one.behind ? 1 : 0; nth(from, every, n) <= today && (!ends || nth(from, every, n) < ends); n += 1) days.push(nth(from, every, n))
    let next = nth(from, every, days.length + (one.behind ? 1 : 0)); while (next <= today) next = dayAfter(next, every === 'week' ? 7 : 1)
    const since = one.price.map(([cents, ago], n): [day: string, cents: number] => [n ? months(today, -ago, 3) : from, cents]), costs = (day: string) => since.filter(([since]) => since <= day).at(-1)![1], worth = (cents: number) => monthly({ lines: line(cents), tax, every })
    const steps: RepeatStep[] = since.map(([day, cents], n) => ({ to: n ? 'changed' : 'on', by, at: at(day), month: worth(cents) }))
    if (ends) steps.push({ to: 'end', by, at: at(ends), month: 0, why: one.ended![1] }); else if (one.rests) steps.push({ to: 'rest', by: 'server', at: at(dayAfter(days.at(-1)!, 20)), month: 0, why: one.rests })
    const kept = days.slice(-LAST), late = new Set(kept.slice(kept.length - (one.late ?? 0) - (one.late && dayAfter(kept.at(-1)!, 14) >= today ? 1 : 0)).slice(0, one.late ?? 0))
    for (const day of kept) {
      const due = dayAfter(day, 14), open = late.has(day) || (due >= today && day !== kept[0]), draft = one.draft && day === kept.at(-1)
      bills.push({ id: `${one.id}.${day}`, way: 'in', number: '', who: one.who, ...(one.row ? { row: one.row } : {}), ...(one.email ? { email: one.email } : {}), lines: line(costs(day)), tax, currency: house.currency, sent: day, due, state: draft ? 'draft' : open ? 'sent' : 'paid', ...(draft || open ? {} : { paid: dayAfter(day, Math.min(9, Math.max(0, Math.round((now - at(day)) / 86_400_000)))) }), repeat: one.id, span: spanOf({ from, every, ...(one.behind ? { behind: true as const } : {}) }, day), by, at: at(day) })
    }
    return { id: one.id, who: one.who, ...(one.row ? { row: one.row } : {}), ...(one.email ? { email: one.email } : {}), lines: line(since.at(-1)![1]), tax, currency: house.currency, every, from, next, ...(one.behind ? { behind: true } : {}), ...(one.until ? { until: months(today, one.until, 28) } : {}), ...(one.once ? { once: [{ id: `${one.id}-o`, words: one.once[0], count: 1, price: one.once[1] }] } : {}), due: 14, send: !one.draft, ...(one.stopAt === 0 ? {} : { stopAt: one.stopAt ?? 2 }), state: ends ? 'end' : one.rests ? 'rest' : 'on', steps, by, at: at(from) }
  })
  // Their numbers go on from the last one there is, in the order they went out.
  const counted = [...had]; for (const one of bills.sort((a, z) => a.sent.localeCompare(z.sent))) counted.push({ ...one, number: nextNumber(counted) })
  return { repeat, bill: counted.slice(had.length) }
}
