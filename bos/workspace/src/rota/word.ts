// origin: siso build. Who has the last word about a shift. On its own, because Home asks it on the first page and needs no more of the rota.
import type { Duty } from '../base/model.ts'
import { answers, isOwner, lineOf, manages, type World } from '../base/line.ts'

/** An agent plans for whoever it works for. */
export const hand = (box: World, me: string) => (box.one('person', me)?.agent ? lineOf(box.all('person')).boss.get(me) ?? '' : me)
export const plans = (box: World, me: string) => { const by = hand(box, me); return isOwner(box.one('person', by)) || manages(box, by) }

/** Who has the last word about a shift that is given away or taken. */
export function waitsGive(box: World, one: Duty): string[] {
  const whose = one.told?.who, by = box.one('person', one.by)
  return whose ? answers(box, whose, 'off') : by && !by.left && !by.agent && plans(box, by.id) ? [by.id] : one.give?.taker ? answers(box, one.give.taker, 'off') : []
}
