// origin: siso build. Who plans for whom, and how much of a plan somebody sees: whoever plans sees it as it stands, everybody else as they
// were told it. No page here, so the pages and the server ask the same.
import { same } from '../base/merge.ts'
import type { Duty, Give, Told } from '../base/model.ts'
import { isAbove, isOwner, manages, type World } from '../base/line.ts'
import { hand } from './word.ts'

/** An owner for everybody, a manager for themselves and those under them. A shift nobody has is for whoever plans at all. */
export function mayPlan(box: World, me: string, who?: string): boolean { const by = hand(box, me); return isOwner(box.one('person', by)) || (manages(box, by) && (!who || who === by || isAbove(box, by, who))) }
export const seesDraft = (box: World, me: string, one: Duty) => mayPlan(box, me, one.who) || (!!one.told && mayPlan(box, me, one.told.who))

const BLANK = { who: undefined, post: undefined, place: undefined, note: undefined, off: undefined, for: undefined }
export const asTold = (one: Duty): Duty | undefined => one.told && { ...one, ...BLANK, ...one.told }
/** The plan as this one sees it. */
export const dutiesFor = (box: World, me: string): Duty[] => box.all('duty').flatMap((one) => (seesDraft(box, me, one) ? (one.off ? [] : [one]) : asTold(one) ?? []))
/** What everybody knows, whoever asks. */
export const known = (box: World): Duty[] => box.all('duty').flatMap((one) => asTold(one) ?? [])
export const PARTS = ['who', 'start', 'end', 'post', 'place', 'note'] as const
export const toldNow = (one: Duty): Told => ({ ...Object.fromEntries(PARTS.filter((key) => one[key] !== undefined).map((key) => [key, one[key]])), at: Date.now() }) as Told

/** What somebody who does not plan may do with a shift: give away their own, take one that is given or open, and take that back. */
export function mayGive(me: string, one: Duty, now: Give | undefined): boolean {
  const was = one.give, whose = one.told?.who, but = (give: Give | undefined, keys: (keyof Give)[]) => same({ ...give, ...Object.fromEntries(keys.map((key) => [key, undefined])) }, { ...now, ...Object.fromEntries(keys.map((key) => [key, undefined])) })
  if (!one.told) return false
  if (!now) return !!was && (was.by === me || was.to === me || (!was.by && was.taker === me))
  if (whose === me && now.by === me) return !now.taker || now.taker === was?.taker
  const free = was ? !was.taker && whose !== me && (!was.to || was.to === me) : !whose
  return (free && now.taker === me && (was ? but(was, ['taker', 'wrong']) : !now.by)) || (was?.taker === me && !now.taker && but(was, ['taker', 'wrong']))
}
