// origin: siso build. Whom help calls, who keeps the sealed lists, and who may see a case. No words and no page here: a box asks it for every list it gives.
import type { Guard, Incident, Person } from '../base/model.ts'
import { isOwner, works, type World } from '../base/line.ts'

type Some = Pick<World, 'one'>
export const keeperOf = (here: Some) => here.one('house', 'house')?.guard?.keeper
/** In the order they are called. Nobody was chosen, or all of them have left: then the owners. */
export function leadsOf(here: World): Person[] {
  const own = (here.one('house', 'house')?.guard?.leads ?? []).flatMap((id) => { const one = here.one('person', id); return one && works(one) ? [one] : [] })
  return own.length ? own : here.all('person').filter(isOwner)
}
export const keepsHouse = (here: Some, me: Person) => (keeperOf(here) ? keeperOf(here) === me.id : isOwner(me))
export const readsGuard = (here: Some, me: Person | undefined, one: Pick<Guard, 'id'>): boolean => !!me && works(me) && (one.id === 'house' ? keepsHouse(here, me) : one.id === me.id || keeperOf(here) === me.id)
/** Whom it is about, who wrote it down, who was called, and those who lead it. An owner who is none of them does not see it. */
export function seesIncident(here: Some, me: Person | undefined, one: Incident): boolean {
  if (!me || !works(me)) return false
  return one.who === me.id || one.by === me.id || one.called.includes(me.id) || !!here.one('house', 'house')?.guard?.leads.includes(me.id)
}
