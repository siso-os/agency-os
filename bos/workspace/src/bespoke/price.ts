// origin: siso build. What a sort of piece costs and by when it can be done. Dearer by the size and by speed; the day comes from how many each maker
// finishes in a day and what they have in hand already. Whole cents, and a part of a sum is never a cent too few. Pure.
import type { Commission, House, Made, MadeSort } from '../base/model.ts'
import { weekdayOf } from '@siso-blocks/bos'
import { dayAfter } from '../calendar/times.ts'
import { offOn, workOf } from '../calendar/free.ts'
import type { World } from '../base/line.ts'
import { isWork } from './piece.ts'

/** So many percent of a sum, rounded up to the cent. */
export const partOfCents = (cents: number, percent: number): number => Number((BigInt(Math.max(0, cents)) * BigInt(Math.round(percent * 100)) + 9_999n) / 10_000n)
export interface Pick_ { sort?: string; size?: string; fast?: boolean }
export const sortOf = (made: Made | undefined, id: string | undefined): MadeSort | undefined => made?.sorts.find((one) => one.id === id)
/** What it comes to and how many working days it takes. A size costs so much more than the smallest; faster is half the days. */
export function priceOf(made: Made | undefined, { sort, size, fast }: Pick_): { cents: number; days: number } | undefined {
  const one = sortOf(made, sort); if (!made || !one) return
  const plain = one.cents + (one.sizes?.find((each) => each.id === size)?.cents ?? 0)
  return { cents: fast ? plain + partOfCents(plain, made.fast) : plain, days: fast ? Math.ceil(one.days / 2) : one.days }
}
const opens = (house: House | undefined, day: string) => workOf(house).days.includes(weekdayOf(day)) && house?.hours?.other?.[day] !== null
/** So many working days after this one; with 0 it is today, or the next day anybody works. */
export function workDay(house: House | undefined, from: string, days: number): string {
  let day = from; for (let n = 0; n < 400 && !opens(house, day); n++) day = dayAfter(day)
  for (let left = days, n = 0; left > 0 && n < 800; n++) { day = dayAfter(day); if (opens(house, day)) left -= 1 }
  return day
}
export interface Promise_ { day: string; maker?: string }
/** The first day on which a maker still has room, and who that is. With a maker named only they are asked. */
export function dayFor(world: World, { days, from, maker, not }: { days: number; from: string; maker?: string; /** This one itself does not stand in its own way. */ not?: string }): Promise_ {
  const house = world.one('house', 'house'), rooms = Object.entries(house?.made?.makers ?? {}).filter(([id, many]) => many > 0 && (!maker || id === maker) && !!world.one('person', id) && !world.one('person', id)!.left), first = workDay(house, from, days)
  if (!rooms.length) return { day: first, ...(maker ? { maker } : {}) }
  const load = new Map<string, number>(); for (const one of world.all('commission')) if (isWork(one) && one.day && one.maker && one.id !== not) { const key = `${one.maker} ${one.day}`; load.set(key, (load.get(key) ?? 0) + 1) }
  const all = (id: string) => [...load].reduce((sum, [key, many]) => (key.startsWith(`${id} `) ? sum + many : sum), 0)
  for (let day = first, n = 0; n < 250; n++, day = workDay(house, dayAfter(day), 0)) {
    const free = rooms.filter(([id, many]) => (load.get(`${id} ${day}`) ?? 0) < many && !offOn(world, world.one('person', id)!, day, from)).sort((a, z) => all(a[0]) - all(z[0]) || (a[0] < z[0] ? -1 : 1))
    if (free.length) return { day, maker: free[0]![0] }
  }
  return { day: first, ...(maker ? { maker } : {}) }
}
/** How full a maker's day is by what is promised on it. */
export const fullOn = (all: readonly Commission[], maker: string, day: string) => all.filter((one) => isWork(one) && one.maker === maker && one.day === day).length
export const emptyMade = (key: string): Made => ({ key, first: 50, fast: 25, makers: {}, sorts: [] })
/** What does not stand to reason in a price list, by the place it is in. */
export function wrongMade(made: Made): 'percent' | 'name' | 'price' | 'days' | 'makers' | undefined {
  const cents = (n: number) => Number.isSafeInteger(n) && n >= 0
  if (!(made.first >= 0 && made.first <= 100) || !(made.fast >= 0 && made.fast <= 500)) return 'percent'
  if (made.sorts.some((one) => !one.name.trim() || one.sizes?.some((each) => !each.name.trim()))) return 'name'
  if (made.sorts.some((one) => !cents(one.cents) || one.sizes?.some((each) => !cents(each.cents)))) return 'price'
  if (made.sorts.some((one) => !Number.isInteger(one.days) || one.days < 0 || one.days > 365)) return 'days'
  return Object.values(made.makers).some((n) => !Number.isInteger(n) || n < 0 || n > 99) ? 'makers' : undefined
}
