// origin: siso build. A business that is set up in one act is looked at before anybody says yes to it: here it stands as it would be, whole,
// and nothing that is done in there goes anywhere.
import type { Box } from '../base/box.ts'
import type { Change, Deed, House, Kind } from '../base/model.ts'
import { trial } from './trial.ts'

const isNew = (one: Change) => !one.was && !!one.now
/** Whether these edits set a business up: tables that were not there, with more beside them. */
export const setsUp = (changes: Change[]) => { const tables = changes.filter((one) => one.of === 'table' && isNew(one)).length; return tables > 1 || (tables === 1 && changes.some((one) => one.of === 'house')) }
/** The business as it would look, when that is all that changes: its logo, its colour, its letters, the frame, its icons or the picture. */
export const dressedIn = (changes: Change[]): House | undefined => { const [one] = changes, was = one?.was as House | null, now = one?.now as House | null; return changes.length === 1 && one!.of === 'house' && was && now && (['look', 'logo', 'letters', 'frame', 'icons', 'ground'] as const).some((part) => JSON.stringify(was[part]) !== JSON.stringify(now[part])) ? now : undefined }
/** What it is to be called, when that is part of it. */
export const calledIn = (changes: Change[]) => { const one = changes.find((each) => each.of === 'house'); return one ? (one.now as House | null)?.name : undefined }
export const MADE = ['table', 'room', 'list', 'row'] as const
/** How many of each it makes, the most telling first. */
export const madeIn = (changes: Change[]): [(typeof MADE)[number], number][] => MADE.map((of): [(typeof MADE)[number], number] => [of, changes.filter((one) => one.of === of && isNew(one)).length]).filter(([, many]) => many)

const seen = new WeakMap<Deed, Box>()
export function foresee(box: Box, deed: Deed): Box {
  let on = seen.get(deed)
  if (!on) { on = trial(box, box.me).on; on.take(deed.changes); seen.set(deed, on) }
  return on
}
/** The deed that would make this, if it still waits. */
export const wouldMake = (box: Box, of: Kind, id: string | undefined) => (id ? box.all('deed').find((deed) => deed.state === 'asks' && deed.changes.some((one) => one.of === of && one.item === id && isNew(one))) : undefined)
