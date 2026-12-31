// origin: a partner’s first look round, adapted to each person’s open places.
import type { Doc, Drawer, Person } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { forThem, isAnswer, isDraft, readingOf, waysOf } from '../ways/ways.ts'

/** So long somebody is new. Whoever was here before is not met by it, and still finds it under the guides. */
const NEW_DAYS = 14
/** What there is to show at most: a first day has enough in it. */
export const MOST = 10
/** Whose first day it is: once, kept on their own row and so on every device, and never for an agent or a guest. */
export function isNew(me: Person, now: number): boolean {
  if (me.toured || me.agent || me.left || me.access === 'guest') return false
  return !me.since || me.since.slice(0, 10) >= dayKey(now - NEW_DAYS * 86_400_000)
}

/** What somebody does, by the places their roles open: the first that is there says it best. Without a role everything is open and says nothing: then it is
 *  the counter where their team stands at it, and else what everybody needs. */
const TRADE = ['till', 'money', 'buying', 'inbox', 'orders', 'customers', 'calls', 'flow', 'files'], RUNS = ['yes', 'numbers', 'people'], COUNTER = ['till', 'customers'], ANYBODY = ['calendar', 'talk']
const doesHere = (me: Person, sells: boolean) => (me.access === 'owner' ? RUNS : me.roles?.length ? TRADE : [...(sells ? COUNTER : []), ...ANYBODY])
/** Has somebody of their team, or they themselves, opened a drawer? */
export const sellsHere = (drawers: Pick<Drawer, 'by'>[], people: Person[], me: Person) => { const team = new Set(people.filter((one) => one.id === me.id || (!!me.team && one.team === me.team)).map((one) => one.id)); return drawers.some((one) => team.has(one.by)) }
const COMMON = ['orders', 'customers', 'goods', 'inbox', 'calendar', 'money', 'talk', 'files', 'stock', 'cash', 'debts', 'shop', 'paper', 'docs', 'tables', 'training', 'agents']
export const PLACES = [...new Set(['home', 'day', ...RUNS, ...TRADE, ...COMMON, 'ways', 'daily'])]
export interface Asked { has: (id: string) => boolean; toRead: number; report: boolean; sells?: boolean; front?: string[] }
/** Lead with the work this person does and the places the business pinned. Never invent a stop to fill the count. */
export function wantedBy(me: Person, { has, toRead, report, sells = false, front = [] }: Asked): string[] {
  const job = doesHere(me, sells).filter(has)
  const owner = me.access === 'owner'
  const priority = owner
    ? ['home', has('yes') ? 'yes' : 'day', 'inbox', 'orders', 'customers', 'goods', 'calendar', has('money') ? 'money' : 'day', 'people', 'numbers', ...front, 'ways', 'daily', ...COMMON, ...TRADE]
    : ['home', 'day', ...job.slice(0, 2), 'ways', 'daily', ...front, ...job.slice(2), ...COMMON, ...RUNS, ...TRADE]
  return [...new Set(priority)].filter(id => PLACES.includes(id) && has(id) && (id !== 'ways' || toRead > 0) && (id !== 'daily' || report))
}
export const toReadOf = (docs: Doc[], me: Person) => waysOf(docs).filter((one) => !isDraft(one) && !isAnswer(one) && !one.course && forThem(one, me) && readingOf(one, me.id) !== 'read').length

/** A place can be open even when its link lives inside a closed drawer. */
export const stopsOf = (wanted: string[]) => [...new Set(wanted)].filter(id => PLACES.includes(id)).slice(0, MOST)
export const resumeAt = (stops: string[], saved?: string) => Math.max(0, stops.indexOf(saved ?? ''))

export type Walk = { key: string; origin: string; ids: string[]; index: number }
export type Move = 'back' | 'next' | 'skip'
export function advance(walk: Walk, move: Move) {
  const done = move === 'next' && walk.index === walk.ids.length - 1
  const index = Math.max(0, walk.index + (move === 'next' ? 1 : -1))
  return { walk: done || move === 'skip' ? null : { ...walk, index }, done }
}
