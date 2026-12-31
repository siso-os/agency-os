// origin: siso build. All that needs one person now, once: what the modules ask, and their own tasks for today and before. The bell, the menu, the first
// page, My day and the figure on a phone's icon all count this list, so no two of them say another number. What an agent has in hand stands apart.
import type { ReactNode } from 'react'
import { answeringBeat, goingOf } from './answering.ts'
import { asksCame, asksStand, extraNow } from './asks-late.ts'
import { byNeed, once, rankOf, type Rank } from './base/need.ts'
import type { Box } from './base/box.ts'
import { OWN } from './own/find.ts'
import { pageOfHref, pageOn } from './roles/pages.ts'
import type { Ask, Module } from './modules.tsx'

export interface Need extends Ask { icon: ReactNode; /** The module that asks; a task is of `day`. */ of: string; rank: Rank }
/** Something an agent is on, for this person. */
export interface Busy { id: string; agent: string; title: string; at: number; href: string }
export interface Needs {
  yours: Need[]; agents: Busy[]
  /** The modules that broke when they were asked: what waits there nobody knows. */
  unread: string[]
  /** `coming`: a part is on its way. `lost`: a part did not come. Only `here`, with nothing unread, may be told as "all clear". */
  is: 'here' | 'coming' | 'lost'
  /** Changes when something of it does. */ said: string
}
type Asks = Pick<Module, 'id' | 'icon' | 'asks'>
export function askAll(box: Box, modules: readonly Asks[], now = Date.now()): Needs {
  const unread: string[] = [], safely = <T,>(id: string, work: () => T[]): T[] => { try { return work() } catch (error) { if (error instanceof Promise) throw error; console.error(error); unread.push(id); return [] } }
  const open = new Set(modules.map((one) => one.id)), can = (href: string | undefined) => { const id = pageOfHref(href); return !id || (open.has(id) && pageOn(box, id, undefined, OWN)) }
  const { tasks, agents } = extraNow(), day = modules.find((one) => one.id === 'day'), extra = safely('day', () => tasks(box, now)), busy = safely('agents', () => agents(box)).filter((one) => can(one.href))
  const all = [...modules.flatMap((one) => safely(one.id, () => one.asks?.(box) ?? []).map((ask) => ({ ...ask, icon: one.icon, of: one.id }))), ...extra.map((ask) => ({ ...ask, icon: day?.icon ?? null, of: 'day' }))].filter((one) => can(one.href))
  const yours = once(all).sort(byNeed(now, box.me)).map((one): Need => ({ ...one, rank: rankOf(one, now, box.me) }))
  const { is } = asksStand(), said = [is, unread.join(), ...yours.map((one) => `${one.id} ${one.title} ${one.line} ${one.unless} ${one.rank}`), ...busy.map((one) => `${one.id} ${one.title}`)].join('\n')
  return { yours, agents: busy, unread, is, said }
}
const kept = new WeakMap<Box, { modules: readonly Asks[]; key: string; needs: Needs }>()
/** The same, worked out once for everybody who asks between two changes, and without what was answered here a moment ago (`answering.ts`). */
export function needsOf(box: Box, modules: readonly Asks[], now = Date.now()): Needs {
  const key = `${box.beat} ${answeringBeat()} ${asksCame()} ${Math.floor(now / 60_000)} ${box.me}`, had = kept.get(box)
  if (had?.modules === modules && had.key === key) return had.needs
  const all = askAll(box, modules, now), gone = goingOf(box), needs = gone.size ? { ...all, yours: all.yours.filter((one) => !gone.has(one.id) || one[gone.get(one.id)!]?.now), said: `${all.said}\n− ${[...gone.keys()].join()}` } : all
  kept.set(box, { modules, key, needs })
  return needs
}
/** Everything was asked and everything answered: only then does an empty list mean that nothing waits. */
export const isWhole = (needs: Pick<Needs, 'is' | 'unread'>, since: number | null = null) => needs.is === 'here' && !needs.unread.length && since === null
/** The figure each place of the menu has: what waits stands in one place only, so together they come to the whole. A yes stands where every yes is
 *  gathered, where a business has that place. A module's list of its own (`waits`) is its own figure, and no part of the sum. */
export function placed(needs: Pick<Needs, 'yours'>, modules: readonly Pick<Module, 'id' | 'gathers'>[]): Map<string, number> {
  const out = new Map<string, number>(), yes = modules.find((one) => one.gathers)?.id
  for (const one of needs.yours) { const at = yes && one.yes && !one.yes.now && !one.task ? yes : one.of; out.set(at, (out.get(at) ?? 0) + 1) }
  return out
}
