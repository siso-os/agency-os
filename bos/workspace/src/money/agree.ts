// origin: siso build. A bill to pay: whose yes it has, and whose job it is to pay it.
import { billSum } from '../base/bill-sum.ts'
import type { Box } from '../base/box.ts'
import { newId, type Bill } from '../base/model.ts'
import { inRun, isAlone, isOwner, namesAlone, standsFor, type World } from '../base/line.ts'

/** A bill to pay needs somebody's yes, unless whoever wrote it down is their own boss. Where the shop names who pays alone, that yes stands on the bill
 *  as well: what an AI writes down with an owner's sign-in has none. */
export const agreed = (box: World, bill: Bill) => !!bill.yes || (isOwner(box.one('person', bill.by)) && !namesAlone(box))
/** What whoever pays without a second person puts on the bill they send off: their own yes. Only their own screen may (`server/server.ts`). */
export const ownYes = (box: Box): Pick<Bill, 'yes'> => (isAlone(box, box.one('person', box.me)) ? { yes: { by: box.me, at: Date.now() } } : {})
/** What one question about a bill asks: all of its payment run that waits for the same yes, the soonest first. */
export const askedWith = (box: World, bill: Bill): Bill[] => { const all = inRun(box, bill).filter((one) => one.state === 'sent' && !agreed(box, one)); return all.length > 1 && all.some((one) => one.id === bill.id) ? all.sort((a, z) => a.due.localeCompare(z.due) || (a.id < z.id ? -1 : 1)) : [bill] }
/** What a yes to them lets go, in the one currency they are in (`inRun` takes no other). The title of the question, the page that explains it and its button all ask this. */
export const askedSum = (asked: readonly Bill[]): number => asked.reduce((n, one) => n + billSum(one).all, 0)
/** Whoever wrote it down pays it, or who covers for them. */
export const paysFor = (box: World, bill: Bill) => { const by = box.one('person', bill.by); return by && !by.left && !by.agent ? standsFor(box, by) ?? by.id : undefined }
/** A yes to one of a payment run is a yes to all of it. */
export const agreeBill = (box: Box, bill: Bill, words: string) => box.together(() => { const at = Date.now(); for (const one of inRun(box, bill)) if (one.state === 'sent' && !one.yes) box.patch('bill', one.id, { yes: { by: box.me, at } }); if (bill.by !== box.me && !box.one('person', bill.by)?.agent) box.put('notice', { id: newId(), to: bill.by, by: box.me, at, words }) })
