// origin: siso build. Who may read a sealed list and who may see a case, and what of them may be written. The server and the page ask the same. Few on purpose.
import { called } from '../base/called.ts'
import { same } from '../base/merge.ts'
import type { Guard, Incident, Person } from '../base/model.ts'
import { isOwner, works, type World } from '../base/line.ts'
import { isEveryday } from '../masks/words.ts'
import { ORDINARY } from './ordinary.ts'
import { SORTS, thingsOf, tryOn, type Refused } from './private.ts'
import { keepsHouse, leadsOf, keeperOf, seesIncident } from './who.ts'

/** The names people and accounts go by here: they stay free, or nobody could sign a message. */
export const namesHere = (here: World): string[] => [...new Set([here.one('house', 'house')?.name, ...here.all('person').filter((one) => !one.left).flatMap((one) => [one.name, one.name.split(' ')[0]!, called(one)]), ...here.all('desk').map((one) => one.name)].flatMap((one) => (one && one.trim().length > 1 ? [one] : [])))]
/** Their own whole name may be kept in, though it stands here too: their first name stays free. */
export const mayTake = (here: World, sort: (typeof SORTS)[number], text: string, whose: string): ReturnType<typeof tryOn> => tryOn(sort, text, namesHere(here).filter((one) => sort !== 'name' || one !== here.one('person', whose)?.name || one !== text.trim()), ORDINARY, isEveryday)
export type { Refused }

export function wrongGuard(here: World, me: Person, was: Guard | null, now: Guard | null) {
  const id = (now ?? was)!.id
  if (me.agent) return 'agent' as const
  if (!(id === me.id && works(me)) && !(id === 'house' ? keepsHouse(here, me) : keeperOf(here) === me.id)) return 'sealed' as const
  if (!now) return
  if (id !== 'house' && !here.one('person', id)) return 'gone' as const
  if (!was && now.by !== me.id) return 'name' as const
  try { thingsOf(now) } catch { return 'fixed' as const }
  const had = new Map((was?.things ?? []).map((one) => [one.id, one]))
  for (const one of now.things) { if (same(had.get(one.id), one)) continue; if (one.by !== me.id) return 'name' as const; const got = mayTake(here, one.sort, one.text, id); if ('no' in got) return 'everyday' as const; if (!!got.thing.whole !== !!one.whole) return 'fixed' as const }
}

/** What happened stays as it was told. It only grows, each says it for themselves, and whoever called for help does not close it: others do. */
export function wrongIncident(here: World, me: Person, was: Incident | null, now: Incident | null) {
  if (me.agent) return 'agent' as const
  if (!now) return 'fixed' as const
  const fresh = now.steps.slice(was?.steps.length ?? 0)
  if (new Set(now.steps.map((one) => one.id)).size !== now.steps.length || fresh.some((one) => one.by !== me.id)) return 'name' as const
  if (now.called.some((id) => !here.one('person', id))) return 'gone' as const
  if (!was) return !works(me) ? 'theirs' as const : now.by !== me.id || (now.how === 'button' && now.who !== me.id) ? 'name' as const : !now.steps.length || now.closed || !here.one('person', now.who) ? 'fixed' as const : undefined
  if (!seesIncident(here, me, was)) return 'gone' as const
  if (was.closed) return 'fixed' as const
  const { steps: _a, called: hadCalled, proof: hadProof = [], signs: _s, closed: _c, ...before } = was, { steps: _z, called, proof = [], signs: _t, closed, ...after } = now
  if (!same(before, after) || !was.steps.every((one, n) => same(one, now.steps[n])) || !hadCalled.every((id) => called.includes(id)) || !hadProof.every((one, n) => same(one, proof[n]))) return 'fixed' as const
  const shut = fresh.find((one) => one.did === 'closed')
  if (!!closed !== !!shut) return 'fixed' as const
  if (shut) return !shut.words?.trim() ? 'unfilled' as const : me.id === was.who && leadsOf(here).some((one) => one.id !== me.id) ? 'closing' as const : undefined
}
