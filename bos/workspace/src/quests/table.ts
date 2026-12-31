// origin: siso build. The table of a week: teams first, people under them. It ranks only what stands: what somebody still has to look at does
// not count, and what cannot be read is not known, never nought. Whoever has nothing has no place, and whoever wants out is not in it.
import { addDays, weekStart } from '@siso-blocks/bos'
import type { GameRules, House, Person } from '../base/model.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { worthOf as soldFor } from '../order-rules/order.ts'
import type { World } from '../base/line.ts'
import { teamsOf } from '../base/teams.ts'
import { limitsOf } from '../roles/rights.ts'
import { lotOf, PART } from '../roles/things.ts'
import { plays } from '../wins/work.ts'
import { manyIn } from './measures.ts'
import { alike, blurs, isDone, looksAfter, todayFor, VEIL } from './quests.ts'

export type By = NonNullable<GameRules['by']>
export const BYS: By[] = ['points', 'quests', 'tasks', 'answers']
export const byOf = (house: Pick<House, 'game'> | undefined): By => house?.game?.by ?? 'points'
export interface PersonRow { who: string; person?: Person; team: string; points: number | null; quests: number | null; tasks: number | null; answers: number | null; place: number | null; /** How many share it. */ shares: number }
export interface TeamRow { team: string; points: number; quests: number; tasks: number | null; answers: number | null; /** For each of those who play, so that a big team does not win by being big. */ each: number | null; place: number | null; shares: number; /** Only where an owner turned it on, for that team and whoever is above it. In cents of the house's money. */ sales?: number | null }
export interface Table { by: By; from: string; to: string; teams: TeamRow[]; people: PersonRow[]; /** What is ranked cannot be read by whoever looks. */ unknown: boolean }

/** Places by a figure, the highest first: the same figure is the same place, and the next one counts on after them. Nothing done, nothing known: no place. */
export function places<T>(all: T[], of: (one: T) => number | null): (T & { place: number | null; shares: number })[] {
  const has = all.map(of).filter((n): n is number => !!n)
  return all.map((one) => { const n = of(one); return { ...one, place: n ? 1 + has.filter((each) => each > n).length : null, shares: n ? has.filter((each) => each === n).length : 0 } })
}
const byPlace = <T extends { place: number | null }>(name: (one: T) => string) => (a: T, z: T) => (a.place ?? Infinity) - (z.place ?? Infinity) || name(a).localeCompare(name(z))
/** A column that counts everybody is only there for whoever sees all of it: half of a figure is a wrong one. */
const seesAll = (here: World, me: string, of: 'row' | 'turn' | 'order') => { const part = PART[of]; return limitsOf(here, here.one('person', me)).every(({ roles }) => part === null || part === 'rows' || roles.some((role) => lotOf(role, part).sees === 'all')) }

export function tableOf(here: World, me: string, now = Date.now()): Table {
  const house = here.one('house', 'house'), by = byOf(house), today = todayFor(here, now), from = weekStart(today), to = addDays(from, 6), viewer = here.one('person', me), all = here.all('person').filter(plays)
  const tasks = seesAll(here, me, 'row') ? manyIn(here, 'task', from, to) : null, answers = seesAll(here, me, 'turn') ? manyIn(here, 'answer', from, to) : null, playing = new Set(all.map((one) => one.id))
  const done = here.all('questdone').filter((one) => isDone(one) && one.on >= from && one.on <= to && (one.who.startsWith(VEIL) || playing.has(one.who))), points = (some: typeof done) => some.reduce((n, one) => n + one.points, 0), own = (who: string) => done.filter((one) => one.who === who)
  const hidden = (one: Person) => !!viewer && blurs(here, viewer, one.id), named = all.filter((one) => !hidden(one)), quests = by === 'points' || by === 'quests'
  const rows: Omit<PersonRow, 'place' | 'shares'>[] = [
    ...named.map((person) => ({ who: person.id, person, team: person.team, points: points(own(person.id)), quests: own(person.id).length, tasks: tasks && (tasks.get(person.id) ?? 0), answers: answers && (answers.get(person.id) ?? 0) })),
    // Without a name there is only the figure that is ranked: two of them side by side would say who it is.
    ...(quests ? [...new Set(done.filter((one) => one.who.startsWith(VEIL)).map((one) => one.who))].map((who) => ({ who, team: own(who).at(-1)!.team ?? '', points: points(own(who)), quests: own(who).length, tasks: null, answers: null }))
      : all.filter(hidden).map((one, n) => ({ who: `${VEIL}${n}`, team: one.team, points: null, quests: null, tasks: by === 'tasks' && tasks ? tasks.get(one.id) ?? 0 : null, answers: by === 'answers' && answers ? answers.get(one.id) ?? 0 : null }))),
  ]
  const people = places(rows, (one) => one[by]).sort(byPlace((one) => one.person?.name ?? `\uffff${one.who}`))
  const teams = teamsOf(here).flatMap((team) => {
    const those = all.filter((one) => alike(one.team, team.name)); if (!those.length) return []
    const mine = done.filter((one) => alike(one.team, team.name)), many = (some: Map<string, number> | null) => some && those.reduce((n, one) => n + (some.get(one.id) ?? 0), 0), sums = { points: points(mine), quests: mine.length, tasks: many(tasks), answers: many(answers) }, whole = sums[by]
    return [{ team: team.name, ...sums, each: whole === null ? null : Math.round((whole / those.length) * 10) / 10, ...(saysSales(here, me, team.name) ? { sales: salesOf(here, me, team.name, from, to) } : {}) }]
  })
  return { by, from, to, teams: places(teams, (one) => one.each).sort(byPlace((one) => one.team)), people, unknown: people.length > 0 && people.every((one) => one[by] === null) }
}

/** What a team sold is for that team and those above it, and only where an owner said so. */
export const saysSales = (here: World, me: string, team: string) => !!here.one('house', 'house')?.game?.sales?.some((one) => alike(one, team)) && (alike(here.one('person', me)?.team, team) || here.all('person').some((one) => alike(one.team, team) && looksAfter(here, me, one.id)))
/** Nothing where it cannot be read: hidden from whoever looks, or in more than one money. */
export function salesOf(here: World, me: string, team: string, from: string, to: string): number | null {
  if (!seesAll(here, me, 'order')) return null
  const zone = zoneOf(here) || 'UTC', currency = here.one('house', 'house')?.currency, own = here.all('order').filter((one) => { const step = one.steps.find((each) => each.to === 'confirmed'), day = step && dayIn(step.at, zone); return one.state !== 'draft' && one.state !== 'cancelled' && !!step && !!day && day >= from && day <= to && alike(here.one('person', one.whose ?? step.by)?.team, team) })
  return own.some((one) => one.currency !== currency) ? null : own.reduce((n, one) => n + soldFor(one), 0)
}

// In what order it is looked at. The place never moves with it.
export type Column = By | 'name'
export interface Sort { by: Column; way: 'down' | 'up' }
/** Once the most first, twice the least first, three times as it was. */
export const nextSort = (was: Sort | null, by: Column): Sort | null => (was?.by !== by ? { by, way: 'down' } : was.way === 'down' ? { by, way: 'up' } : null)
export function sorted(rows: PersonRow[], sort: Sort | null): PersonRow[] {
  if (!sort) return rows
  const turn = sort.way === 'down' ? 1 : -1
  return [...rows].sort((a, z) => { if (sort.by === 'name') return turn * (a.person?.name ?? '').localeCompare(z.person?.name ?? ''); const x = a[sort.by], y = z[sort.by]; return x === null || y === null ? Number(x === null) - Number(y === null) : turn * (y - x) })
}
/** The first three stand apart, unless a tie makes them more than three; the rest is the list, whole rows only, and "you" stays in sight. */
export function shape(rows: PersonRow[], me: string, most: number): { stand: PersonRow[]; list: PersonRow[]; more: number; you?: PersonRow } {
  const has = rows.filter((one) => one.place !== null), top = has.filter((one) => one.place! <= 3), stand = top.length <= 3 && has.length > 3 ? top : [], left = has.slice(stand.length), list = left.slice(0, most), you = has.find((one) => one.who === me)
  return { stand, list, more: left.length - list.length, ...(you && !stand.includes(you) && !list.includes(you) ? { you } : {}) }
}
