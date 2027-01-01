// origin: siso build. Who is there on which day in the made-up shop: when each of them came and left, the weekday they have off, and when they are away with
// a yes. The receipts, drawers, lists, hours, pay and rota all ask here, so nobody sells or signs on a day they were not in.
import type { Lang, Leave } from '../../base/model.ts'
import { say, type Both } from './words.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
export const midnight = (at: number, days = 0): number => { const day = new Date(at); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + days); return day.getTime() }
export const dayOf = (at: number): string => { const day = new Date(at); return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}` }

export const TILLS = ['lena', 'tomas', 'ayla', 'duc'], PACKERS = ['finn', 'rosa', 'mai']
/** The weekdays each of them has off, 0 is Sunday. The owner has none: she is there when somebody has to be. */
const OFF: Record<string, readonly number[]> = { lena: [0, 1], tomas: [0, 2], ayla: [0, 1], duc: [0, 3], jory: [0, 2], idris: [0, 1], finn: [0, 6], rosa: [0, 6], mai: [0, 6], kofi: [0, 6], owen: [0, 6], petra: [0, 6], suki: [0, 6], bram: [0, 6] }
/** How many months ago each of them came, and how many days from today that day comes round. */
const MONTHS: Record<string, [months: number, days: number]> = { nora: [96, 40], idris: [61, 9], mai: [48, 120], petra: [36, 20], owen: [36, -6], suki: [24, 75], bram: [29, 3], lena: [12, 11], tomas: [24, 160], ayla: [5, 24], duc: [3, 6], finn: [14, 50], rosa: [6, 13], kofi: [12, 200] }

/** The next Monday that is still to come, when somebody new begins, and the 18th of the month before this one, when somebody left. */
export function comingDays(now: number): { first: string; left: string } {
  const day = new Date(now), ahead = ((8 - day.getDay()) % 7) || 7, before = new Date(day.getFullYear(), day.getMonth() - 1, 18, 12)
  return { first: dayOf(midnight(now, ahead)), left: dayOf(before.getTime()) }
}
export function cameOn(who: string, now: number): string | undefined {
  if (who === 'jory') return `${new Date(now).getFullYear() - 1}-02-10`; if (who === 'nell') return comingDays(now).first
  const at = MONTHS[who]; if (!at) return undefined
  const day = new Date(midnight(now, at[1])); day.setMonth(day.getMonth() - at[0]); return dayOf(day.getTime())
}

/** Where somebody stands in a shop: at the first till of either, or at the second one of a busy day. */
export interface Tills { mill?: string; quay?: string; mill2?: string; quay2?: string }
export interface Calendar {
  here(who: string, at: number): boolean
  tills(at: number): Tills
  /** Who drives that day, who packs, who sells to the trade, who answers the web shop, and who takes in what comes. */ van(at: number): string; gets(at: number): string; packs(at: number): string[]; sells(at: number): string; answers(at: number): string
  /** That person when they are in, else whoever does their work that day. */ stands(who: string, at: number): string
  /** That day, or the next one the back store is open. */ workday(at: number): number
  /** The Saturday somebody has free and nobody stands in for them yet. */ wedding: { who: string; day: number }
  leave(lang: Lang): Leave[]
}
export function calendarOf(now: number): Calendar {
  const monday = midnight(now, -((new Date(now).getDay() + 6) % 7)), on = (week: number, day: number) => midnight(monday, week * 7 + day), left = comingDays(now).left, back = (from: number, long: number) => [midnight(now, from), midnight(now, from + long - 1)] as const
  const away: { who: string; from: string; until: string; kind: Leave['kind']; note?: Both }[] = ([
    ['nora', back(-139, 7), 'holiday', ['A week by the sea', 'Một tuần ở biển']], ['idris', back(-120, 8), 'holiday'], ['lena', back(-95, 6), 'holiday'], ['tomas', back(-70, 5), 'holiday'], ['kofi', back(-140, 12), 'holiday'], ['duc', back(-30, 4), 'holiday'], ['bram', back(-160, 7), 'holiday'], ['finn', back(-200, 6), 'holiday'], ['suki', back(-2, 4), 'sick'],
    ['bram', [on(5, 0), on(5, 4)], 'holiday'], ['mai', [on(7, 3), on(7, 4)], 'other', ['Moving house', 'Chuyển nhà']],
  ] as [string, readonly [number, number], Leave['kind'], Both?][]).map(([who, [from, until], kind, note]) => ({ who, from: dayOf(from), until: dayOf(until), kind, ...(note ? { note } : {}) }))
  const came = new Map([...Object.keys(MONTHS), 'jory', 'nell'].map((who) => [who, cameOn(who, now)!])), known = new Map<string, boolean>()
  const here = (who: string, at: number): boolean => {
    const day = dayOf(at), key = `${who} ${day}`, had = known.get(key); if (had !== undefined) return had
    const is = (came.get(who) ?? '') <= day && !(who === 'jory' && day > left) && !OFF[who]?.includes(new Date(at).getDay()) && !away.some((one) => one.who === who && one.from <= day && one.until >= day); known.set(key, is); return is
  }
  const some = (who: readonly string[], at: number) => who.filter((one) => here(one, at)), stand = new Map<string, Tills>()
  const tills = (at: number): Tills => {
    const day = dayOf(at), had = stand.get(day); if (had) return had
    const week = new Date(at).getDay(), own = some(TILLS, at), pool = own.length < 3 ? [...own, ...some(['jory'], at)] : own, turn = Math.floor((midnight(at) + 12 * HOUR) / DAY) % (pool.length || 1), crew = [...pool.slice(turn), ...pool.slice(0, turn)], all = [...crew, ...some(['idris', 'nora'], at)]
    // Whoever has left since stood in where the four of them were too few. Quayside is shut on a Monday. The second till opens on the days it is busy, when there is somebody for it.
    const is: Tills = !week ? {} : week === 1 ? { mill: all[0] } : { mill: all[0], quay: all[1], ...(week !== 3 && crew[2] ? { mill2: crew[2] } : {}), ...(week > 4 && crew[3] ? { quay2: crew[3] } : {}) }; stand.set(day, is); return is
  }
  const gets = (at: number) => some(['mai', 'rosa', 'finn'], at)[0] ?? 'nora', answers = (at: number) => some(['suki', 'idris'], at)[0] ?? 'nora'
  const van = (at: number) => some(['kofi', 'finn', 'mai'], at)[0] ?? 'nora', packs = (at: number) => { const driver = van(at), all = some(PACKERS, at).filter((one) => one !== driver); return all.length ? all : ['nora'] }
  // Worked out before the day itself is taken off them, so the place they leave open is the one they had.
  const free = on(1, 5), wedding = { who: tills(free).quay2!, day: free }; away.push({ who: wedding.who, from: dayOf(free), until: dayOf(free), kind: 'holiday', note: ['My sister gets married', 'Em gái tôi cưới'] }); known.clear(); stand.clear()
  return {
    here, tills, van, packs, wedding, gets, answers, stands: (who, at) => (!MONTHS[who] || here(who, at) ? who : who === 'kofi' ? van(at) : ['mai', 'finn', 'rosa'].includes(who) ? gets(at) : answers(at)), sells: (at) => some(['bram', 'nora'], at)[0] ?? 'idris',
    workday: (at) => { let day = midnight(at); while (!(new Date(day).getDay() % 6)) day = midnight(day, 1); return day },
    leave: (lang) => [
      ...away.map((one, n): Leave => ({ id: `off-${n + 1}`, who: one.who, from: one.from, until: one.until, kind: one.kind, state: 'yes', at: one.kind === 'sick' ? new Date(`${one.from}T00:00`).getTime() + 7.5 * HOUR : Math.min(now - (n + 2) * HOUR, midnight(new Date(`${one.from}T00:00`).getTime(), -24) + 10 * HOUR), by: ['lena', 'tomas', 'ayla', 'duc'].includes(one.who) ? 'idris' : 'nora', ...(one.note ? { note: say(lang, one.note) } : {}) })),
      { id: 'off-asked', who: 'petra', from: dayOf(on(2, 2)), until: dayOf(on(2, 4)), kind: 'holiday', state: 'asked', at: now - 4 * HOUR, note: say(lang, ['Three days in the hills. Mai looks after what comes in.', 'Ba ngày lên núi. Mai lo phần hàng về.']) },
    ],
  }
}
