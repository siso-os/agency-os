// origin: siso build. Who may write what on the thread of somebody new: nobody says the system saw it, nobody ticks for somebody else, and what was done stays
// written. The page asks before it offers a press, and the server before it writes.
import { same } from '../base/merge.ts'
import type { Stay, StayDeed } from '../base/model.ts'
import { isAbove, isOwner, type World } from '../base/line.ts'
import { linkState, stillOpens } from './asking.ts'
import { standOf, whoseOf } from './stay.ts'
import { wrongWent } from '../ways/course.ts'

type Here = Pick<World, 'all' | 'one'>
export type Wrong = 'above' | 'name' | 'server' | 'fixed' | 'held' | 'done' | 'why' | 'own' | 'gone' | 'last' | 'learn'
const HOUR = 3_600_000
const over = (here: Here, me: string, who: string) => me !== who && (isOwner(here.one('person', me)) || isAbove(here, me, who))
/** An owner looks after their own; everybody else has somebody above them for that. */
export const runs = (here: Here, me: string, who: string) => over(here, me, who) || (me === who && isOwner(here.one('person', me)))
/** Why this cannot be ticked, or opened again, by this person as it stands. */
export function wrongTick(here: Here, stay: Stay, deed: StayDeed, me: string): Wrong | undefined {
  const at = standOf(stay).find((one) => one.step.id === deed.step)
  if (deed.by !== me) return 'name'
  if (deed.did === 'saw') return 'server'
  if (!at) return 'gone'
  if (deed.did === 'again') return !runs(here, me, stay.id) ? 'above' : at.is !== 'done' ? 'done' : deed.why?.trim() ? undefined : 'why'
  if (at.is === 'held') return 'held'
  // What the system would see by itself is not for them to say of themselves.
  return runs(here, me, stay.id) ? undefined : me !== stay.id ? 'above' : whoseOf(at.step) !== 'them' || at.step.sees ? 'own' : undefined
}
const keysOf = (was: object, now: object) => [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((key) => !same((was as Record<string, unknown>)[key], (now as Record<string, unknown>)[key]))
/** `pays`: whoever may read what somebody is paid, and with it where that goes. */
export function wrongStay(here: Here, was: Stay | null, now: Stay | null, me: string, pays: boolean, at = Date.now()): Wrong | undefined {
  const id = (now ?? was)!.id, far = now ? wrongWent(here, me, was, now) : undefined; if (far) return far
  // Whoever begins a course and has no first days here opens their own page for it, with nothing else on it.
  if (!was && now && me === id && here.one('person', id) && now.went && now.by === me && !now.steps.length && !now.trail.length && Object.keys(now).every((key) => ['id', 'steps', 'trail', 'went', 'by', 'at'].includes(key))) return undefined
  const boss = runs(here, me, id), owner = isOwner(here.one('person', me))
  // An invitation that still opens is called back first, or it would open without anybody seeing it.
  if (!now && here.one('person', id) && stillOpens(linkState(was!.link, at))) return owner ? 'server' : 'above'
  if (!now) return !owner ? 'above' : was!.asks || !was!.trail.some((one) => one.did === 'saw') ? undefined : 'fixed'
  if (!was) return !boss || !here.one('person', id) ? 'above' : now.by !== me ? 'name' : now.link || now.asks || now.trail.some((one) => one.did === 'saw') ? 'server' : now.leaves ? wrongLeave(here, now, me) : undefined
  // An invitation is the server's to write. What opens nothing any more an owner takes out for good.
  const link = linkState(was.link, at)
  if ((!same(was.link, now.link) && !(owner && !now.link && (link === 'over' || link === 'off'))) || (now.asks && !same(was.asks, now.asks))) return 'server'
  if (was.asks && !now.asks && (!owner || !here.one('person', id))) return 'above'
  if (!boss && (me !== id || keysOf(was, now).some((key) => !['trail', 'answers', 'went', 'at', 'by'].includes(key)))) return 'above'
  // Taken back within the hour by whoever did it: that is undo.
  const next = new Map(now.trail.map((one) => [one.id, one])), had = new Set(was.trail.map((one) => one.id))
  if (was.trail.some((one) => { const left = next.get(one.id); return left ? !same(left, one) : one.by !== me || at - one.at > HOUR })) return 'fixed'
  let stood: Stay = { ...now, trail: now.trail.filter((one) => had.has(one.id)) }
  for (const deed of now.trail) { if (had.has(deed.id)) continue; const wrong = wrongTick(here, stood, deed, me); if (wrong) return wrong; stood = { ...stood, trail: [...stood.trail, deed] } }
  // A step that is done stays as it was when it was done.
  for (const { step, is } of standOf(was)) if (is === 'done' && !same(now.steps.find((one) => one.id === step.id), step) && standOf(now).find((one) => one.step.id === step.id)?.is !== 'next') return 'fixed'
  const hidden = (one: Stay) => one.steps.flatMap((step) => (step.fill ?? []).filter((each) => each.hush).map((each) => each.id)), hush = new Set([...hidden(was), ...hidden(now)])
  // Whoever may not read it does not take the cover off either.
  if (!pays && hidden(was).some((key) => !hidden(now).includes(key))) return 'own'
  for (const key of keysOf(was.answers ?? {}, now.answers ?? {})) { if (now.answers?.[key] && now.answers[key].by !== me) return 'name'; if (hush.has(key) && me !== id && !pays) return 'own' }
  return same(was.leaves, now.leaves) || !now.leaves ? undefined : wrongLeave(here, now, me)
}
const wrongLeave = (here: Here, { id, leaves }: Stay, me: string): Wrong | undefined => (leaves!.by !== me ? 'name' : !/^\d{4}-\d{2}-\d{2}$/.test(leaves!.on) ? 'fixed' : isOwner(here.one('person', id)) && !here.all('person').some((one) => one.id !== id && isOwner(one)) ? 'last' : undefined)
