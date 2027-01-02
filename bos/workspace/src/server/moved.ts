// origin: siso build. What somebody may do has changed while they are in. Their page is sent anew at once (`turnsSight`); here stands the rest: a
// request that began before is not finished with what they were then, and an answer that goes on and on ends.
import { same } from '../base/merge.ts'
import type { Kind, Person, Role } from '../base/model.ts'
import type { Here } from './sight.ts'
import { principals } from '../roles/exceptions.ts'

interface Step { of: Kind; item: string; was: unknown; now: unknown }
const RIGHTS = ['access', 'roles', 'left', 'agent', 'boss', 'exception', 'may'] as const satisfies (keyof Person)[], LOT = ['opens', 'parts', 'tables', 'rest', 'builds', 'gives', 'cuts', 'onOrders', 'keepsAccounts', 'noSaleBuys'] as const satisfies (keyof Role)[]
const turned = <T extends object>(keys: readonly (keyof T)[], was: unknown, now: unknown) => !was || !now || keys.some((key) => !same((was as T)[key], (now as T)[key]))
/** Was somebody given other rights than they had? Whoever leaves is another matter. */
export const turnsRights = (was: Person, now: Person) => !now.agent && !now.left && !was.left && (was.access !== now.access || !same(was.roles ?? [], now.roles ?? []))
/** Whose rights these steps change. */
export function whoseRights(here: Here, steps: Step[]): Set<string> {
  const whose = new Set<string>()
  for (const { of, item, was, now } of steps) {
    if (of === 'person' && turned<Person>(RIGHTS, was, now)) whose.add(item)
    if (of === 'role' && turned<Role>(LOT, was, now)) for (const one of here.all('person')) if (one.roles?.includes(item)) whose.add(one.id)
  }
  // An agent works with what whoever it answers to may do.
  if (whose.size) for (const one of here.all('person')) if (one.agent && principals(here, one).some(p => whose.has(p.id))) whose.add(one.id)
  return whose
}

export function openMoved() {
  const times = new Map<string, number>(), going = new Map<string, Set<() => void>>()
  return {
    /** How often it changed for them: another number later is another right. */
    of: (who: string) => times.get(who) ?? 0,
    now(whose: Iterable<string>) { for (const who of whose) { times.set(who, (times.get(who) ?? 0) + 1); for (const end of going.get(who) ?? []) end(); going.delete(who) } },
    /** An answer that ends the moment what they may do changes. */
    until(who: string, body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
      const reader = body.getReader(), all = going.get(who) ?? new Set(), end = () => { all.delete(end); void reader.cancel().catch(() => {}) }
      going.set(who, all); all.add(end)
      return new ReadableStream({ async pull(to) { const { done, value } = await reader.read(); if (done) { all.delete(end); to.close() } else to.enqueue(value) }, cancel: (why) => { all.delete(end); return reader.cancel(why) } })
    },
  }
}
