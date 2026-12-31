// origin: siso build. What the server lets through on the shift desk. The page asks the same before it offers a button.
import type { CoverSlot, Desk, Handover, Person } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { isAbove, isOwner, manages, type World } from '../base/line.ts'
import { hand } from '../rota/word.ts'
import { slotId, unfit } from './fields.ts'
import { loose, missed } from './over.ts'
import { partsOf } from './shifts.ts'
import { LINK } from './whose.ts'

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/, ISO = /^\d{4}-\d\d-\d\d$/
/** Its lead, somebody above them, an owner; an agent as far as the person it works for. */
export const leads = (here: World, me: string, desk: Pick<Desk, 'lead'> | undefined): boolean => { const by = hand(here, me); return !!desk && (isOwner(here.one('person', by)) || desk.lead === by || isAbove(here, by, desk.lead)) }
/** Who writes down a new account: an owner, or whoever has people under them. */
export const mayMake = (here: World, me: string) => { const by = hand(here, me); return isOwner(here.one('person', by)) || manages(here, by) }
/** May they put people on accounts at all? */
export const leadsAny = (here: World, me: string) => here.all('desk').some((one) => leads(here, me, one)) || mayMake(here, me)

export function wrongDesk(here: World, me: Person, was: Desk | null, now: Desk | null) {
  if (!was) return !mayMake(here, me.id) ? 'lead' as const : now!.by !== me.id ? 'name' as const : sound(here, now!) ? undefined : 'unfilled' as const
  if (!leads(here, me.id, was)) return 'lead' as const
  return !now ? (here.all('thread').some((one) => one.desk === was.id) ? 'fixed' as const : undefined) : now.by !== was.by ? 'fixed' as const : sound(here, now) ? undefined : 'unfilled' as const
}
const sound = (here: World, one: Desk) => !!one.name.trim() && CLOCK.test(one.hours.from) && CLOCK.test(one.hours.until) && Number.isInteger(one.hours.soon) && one.hours.soon > 0 && one.hours.days.every((day) => day >= 1 && day <= 7) && !!here.one('person', one.lead) && !here.one('person', one.lead)!.agent
  && (!one.link || (LINK.test(one.link) && !here.all('desk').some((each) => each.id !== one.id && (each.link === one.link || each.id.toLowerCase() === one.link))))
  && (one.number === undefined || /^\d{7,15}$/.test(one.number)) && (one.words ?? []).every((each) => !!each.trim() && each.length <= 40) && (one.words?.length ?? 0) <= 20

export function wrongCover(here: World, me: Person, was: CoverSlot | null, now: CoverSlot | null) {
  const one = (now ?? was)!, desk = here.one('desk', one.desk)
  if (!desk && now) return 'gone' as const
  if (desk && !leads(here, me.id, desk)) return 'lead' as const
  if (!now) return
  if (now.id !== slotId(now.day, now.shift, now.desk) || !ISO.test(now.day)) return 'fixed' as const
  if (now.by !== me.id && now.by !== was?.by) return 'name' as const
  const at = partsOf(here, now.day).find((each) => each.shift === now.shift); if (!at) return 'fixed' as const
  // Which hours are an agent's, a person says.
  if (me.agent && now.who !== was?.who && here.one('person', now.who)?.agent) return 'agent' as const
  return now.who && now.who !== was?.who && unfit(here, now.who, desk!, at) ? 'unfit' as const : undefined
}
export function wrongHandover(here: World, me: Person, was: Handover | null, now: Handover | null) {
  if (was?.sent) { if (!now) return 'fixed' as const; const { read: _a, ...before } = was, { read: _z, ...after } = now, others = (one: Handover) => { const { [me.id]: _own, ...rest } = one.read ?? {}; return rest }; return !same(before, after) ? 'fixed' as const : same(others(was), others(now)) ? undefined : 'name' as const }
  if (was && was.from !== hand(here, me.id)) return 'theirs' as const
  if (!now) return
  if (now.from !== hand(here, me.id) || (now.by !== me.id && now.by !== was?.by)) return 'name' as const
  if (now.read && Object.keys(now.read).length) return 'name' as const
  if (!now.sent) return
  // A draft an agent may write. That it is right, the person whose shift it was says.
  return me.agent ? 'agent' as const : loose(here, now.open).length || missed(here, now).length ? 'promised' as const : undefined
}
