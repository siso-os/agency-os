// origin: siso build. Which account somebody writes to, when several answer on one channel. What they came by says it: the link they pressed, the number
// they wrote to, a word in how they begin. Else it is the account they wrote to last. When two are as likely, nobody guesses: a lead says it.
import { fold } from '../base/fold.ts'
import type { Desk, Thread, Wire } from '../base/model.ts'
import { samePhone } from '../base/phones.ts'
import { deskFor } from './fields.ts'
import { breaks } from './never.ts'
import type { Has } from './shifts.ts'

export interface Clue { wire: Wire; /** What stood behind `to=` in the address. */ to?: string; /** The number of ours they wrote to. */ line?: string; /** How they begin; left out in the middle of a talk. */ words?: string }
/** What may stand behind `to=`: short, and nothing that needs to be written another way in an address. */
export const LINK = /^[a-z0-9][a-z0-9-]{0,39}$/
export const linkIn = (words: string) => fold(words).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
const only = (some: Desk[]) => (some.length === 1 ? some[0]!.id : undefined)

export function pointed(box: Has, { wire, to, line, words }: Clue): string | undefined {
  const live = box.all('desk').filter((one) => !one.off && one.channels.includes(wire)), link = to?.trim().toLowerCase()
  return (link && live.find((one) => one.link === link || one.id.toLowerCase() === link)?.id)
    || (line && only(live.filter((one) => one.number && samePhone(one.number, line))))
    || (words && only(live.filter((one) => one.words?.length && breaks(one.words, words))))
    || undefined
}
/** Their last account, over every channel that knows who they are. A number typed on a website is not known. */
export function lastOf(box: Has, wire: Wire, who: { row?: string; phone?: string }): string | undefined {
  const last = box.all('thread').filter((one) => one.desk && ((who.row && one.row === who.row) || (who.phone && one.wire !== 'web' && one.who.phone && samePhone(one.who.phone, who.phone)))).sort((a, z) => (z.heard ?? z.at) - (a.heard ?? a.at))[0]
  const desk = box.one('desk', last?.desk); return desk && !desk.off && desk.channels.includes(wire) ? desk.id : undefined
}
export const whoseNew = (box: Has, clue: Clue, who: { row?: string; phone?: string }): string | undefined => pointed(box, clue) ?? lastOf(box, clue.wire, clue.wire === 'web' ? { row: who.row } : who) ?? deskFor(box, clue.wire)
/** Which of somebody's talks these words go into, the one heard last first, and the account it has none of yet. A talk stays with its account, also when a lead
 *  moved it. Only when it was over and they begin again with a word for another account do they go there, so that one never reads what was said to the other. */
export function talkFor(box: Has, theirs: Thread[], clue: Clue): { had?: Thread; desk?: string } {
  const [last] = theirs; if (!last) return {}
  if (!last.desk) return { had: last, desk: pointed(box, last.state === 'done' ? clue : { ...clue, words: undefined }) }
  const desk = last.state === 'done' && clue.wire !== 'web' ? pointed(box, { wire: clue.wire, words: clue.words }) : undefined
  return !desk || desk === last.desk ? { had: last } : { had: theirs.find((one) => one.desk === desk), desk }
}
