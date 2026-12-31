// origin: siso build. The days of the made-up people, out of the shifts and the days off the sample already has, so what a page says of
// somebody's week fits what the clock says. Always the same ones for the same day. Nobody in it exists.
import { addDays, dayGap } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import type { ActiveDay, DaysSource, MyDays } from './days.ts'
import { KEPT, firstKept } from './days.ts'

const mix = (text: string) => { let n = 2166136261; for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619); return ((n >>> 0) % 1000) / 1000 }
export function sampleDays(box: Pick<Box, 'one' | 'all'>, who: string, now = Date.now()): ActiveDay[] {
  const person = box.one('person', who); if (!person || person.agent || person.left || person.access === 'guest') return []
  const zone = person.zone || zoneOf(box) || 'UTC', today = dayIn(now, zone), since = person.since && person.since.length === 10 ? person.since : firstKept(today), working = box.one('house', 'house')?.work?.days ?? [1, 2, 3, 4, 5]
  const off = box.all('leave').filter((one) => one.who === who && one.state === 'yes'), out: ActiveDay[] = [], begins = 7.6 + mix(`${who} from`) * 2, usual = 170 + mix(`${who} long`) * 190
  // The hour it is where they are, for a day that is not over.
  const clock = new Date(now), hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(clock)) + clock.getUTCMinutes() / 60
  for (let n = KEPT - 1; n >= 0; n--) {
    const day = addDays(today, -n), week = new Date(`${day}T00:00:00Z`).getUTCDay(), roll = mix(`${who} ${day}`)
    if (day < since || off.some((one) => one.from <= day && day <= one.until)) continue
    // A holiday in summer and one at the turn of the year, a day at home now and then, a weekend hardly ever.
    const turn = dayGap(`${day.slice(0, 4)}-08-${String(4 + Math.floor(mix(`${who} summer`) * 14)).padStart(2, '0')}`, day); if (turn >= 0 && turn < 12) continue
    if (!working.includes(week) ? roll < .93 : roll < .06) continue
    const long = !working.includes(week) ? 12 + roll * 40 : usual * (.62 + mix(`${day} ${who}`) * .62) * (week === 5 ? .8 : 1), start = begins + (roll - .5) * .9
    const minutes = Math.round(n ? long : Math.max(0, Math.min(long, (hour - start) * 60 * .62))); if (!minutes) continue
    const first = now - (hour - start) * 3_600_000 - n * 86_400_000; out.push({ day, minutes, first: Math.round(first), last: Math.round(n ? first + (minutes / .62) * 60_000 : now) })
  }
  return out
}
/** What the sample answers in place of a server. The switch works for as long as the page is open. */
export function sampleSource(box: Box): DaysSource {
  let shared: number | null = null; const mine = async (): Promise<MyDays> => ({ days: sampleDays(box, box.me), shared })
  return { beat() {}, mine, of: async () => null, async share(on) { shared = on ? Date.now() : null; return mine() } }
}
