// origin: siso build. What of the things made to order stands still until somebody does something: a wish nobody answered for a day, one that is due and not
// begun, a version they have not looked at for three days. Pure.
import type { Commission } from '../base/model.ts'
import { dayAfter } from '../calendar/times.ts'
import type { World } from '../base/line.ts'

const DAY = 86_400_000
export type WaitsFor = 'wish' | 'begin' | 'look'
export function waitsFor(one: Commission, now: number, today: string): WaitsFor | undefined {
  if (one.state === 'asked') return now - one.at >= DAY ? 'wish' : undefined
  if (one.state === 'agreed') return one.day && one.day <= dayAfter(today) ? 'begin' : undefined
  if (one.state === 'check') { const last = one.tries.at(-1); return last && !last.seen && !last.said && now - last.at >= 3 * DAY ? 'look' : undefined }
}
/** Whom it waits for: whoever makes it when it is to be begun, else whoever looks after it. Nobody named: the owners. */
export function keeperOf(world: World, one: Commission, is: WaitsFor): string[] {
  const stands = (id: string | undefined) => { const who = world.one('person', id); return who && !who.left && !who.agent ? [who.id] : [] }
  for (const id of is === 'begin' ? [one.maker, one.whose, one.by] : [one.whose, one.by]) { const found = stands(id); if (found.length) return found }
  return world.all('person').filter((who) => who.access === 'owner' && !who.left && !who.agent).map((who) => who.id)
}
