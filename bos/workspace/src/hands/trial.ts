// origin: siso build. A copy of the box to try something in. What is done to it is counted, and goes nowhere.
import { findOf, lets, letsFind, letsOf, toTheEnd, worked, type InBites } from '../base/bites.ts'
import { Box, type BoxBacking } from '../base/box.ts'
import { KINDS, type Change, type Held, type Kind, type Kinds, type Source } from '../base/model.ts'

/** What somebody may see of the box. */
export type Sight = <K extends Kind>(box: Box, me: string, of: K, item: Kinds[K]) => boolean
const ALL: Sight = () => true
/** Two trials for one person can look through different rules: what was worked out for the one is not for the other. */
const rules = new WeakMap<Sight, number>()
let many = 0
const ruleOf = (sees: Sight) => { let is = rules.get(sees); if (is === undefined) rules.set(sees, (is = ++many)); return is }
export const NOWHERE: Source = { read: async () => ({}), write: async () => {} }
/** The box as this one sees it, to try something in: what is done to it goes nowhere. */
export function trial(box: Box, me: string, sees: Sight = ALL, /** Whoever it is tried as, when they may do less here than they are. */ as?: Kinds['person'], /** What of each thing they may look through. */ shows?: <K extends Kind>(of: K, item: Kinds[K]) => Kinds[K]): { on: Box; step: () => Change[] } {
  const show = <K extends Kind>(of: K, item: Kinds[K]) => (as && of === 'person' && item.id === me ? as as Kinds[K] : shows ? shows(of, item) : item)
  const theirs = <K extends Kind>(of: K, some: readonly Kinds[K][]) => some.filter((item) => sees(box, me, of, item)).map((item) => show(of, item))
  const on = new Box({ ...NOWHERE, talking: box.source.talking }, Object.fromEntries(KINDS.filter((of) => !box.looksUp(of)).map((of) => [of, theirs(of, box.all(of))])) as Held), step: Change[] = []
  if (KINDS.some((of) => box.looksUp(of))) on.attachBacking(through(box, theirs, (of, start) => worked(on, `all of ${of}`, start), !shows))
  on.me = me
  on.app = box.app
  // What is worked out in bites for the box is worked out so for the trial too, until something is changed in it. What this one may see is in its name.
  const way = letsOf(box), before = on.edits, eyes = `tried ${me} ${ruleOf(sees)} ${as ? JSON.stringify(as) : ''} ${!!shows}`
  if (way) lets(on, (name, start, kept) => (on.edits === before || kept ? way(`${eyes} ${name}`, start) : toTheEnd(start())))
  // Where words are hidden from an app the index would say that something is there, or miss what stands in their place.
  const finds = shows ? undefined : findOf(box)
  if (finds) letsFind(on, (of, words) => (on.edits === before ? finds(of, words) : undefined))
  on.heed((some) => { step.push(...some) })
  // An item touched twice is one change, from what it was to what it is.
  return { on, step: () => [...step.reduce((heap, one) => { const key = `${one.of}/${one.item}`, had = heap.get(key); heap.set(key, had ? { ...had, now: one.now, at: one.at } : one); return heap }, new Map<string, Change>()).values()].filter((one) => one.now || one.was) }
}
/** The long lists are looked up in the box it is tried on, and never copied. What is tried is laid over them here (`Box.all`), so it is read back
 *  in the trial and stands nowhere else: nothing in here can write. */
function through(box: Box, theirs: <K extends Kind>(of: K, some: readonly Kinds[K][]) => Kinds[K][], bites: InBites, /** Nothing in a paper is hidden here that they may see. */ same: boolean): BoxBacking {
  const lists = new Map<Kind, { from: unknown; list: unknown[] }>()
  const all = <K extends Kind>(of: K): Kinds[K][] => { const from = box.all(of), had = lists.get(of); if (had?.from === from) return had.list as Kinds[K][]; const list = bites(of, function* () { const out: Kinds[K][] = []; for (let n = 0; n < from.length; n += 500) { if (n) yield; out.push(...theirs(of, from.slice(n, n + 500))) } return out }); lists.set(of, { from, list }); return list }
  return {
    mine: true, apart: true, has: (of) => box.looksUp(of), all,
    one: (of, id) => { const item = box.one(of, id); return item && theirs(of, [item])[0] },
    count: (of) => all(of).length,
    *pages(of, sieve) { for (const some of box.pages(of, sieve) ?? [all(of)]) yield theirs(of, some) },
    // With one paper out of sight here, another may be open that was not: then all have to be looked at.
    ...(same ? { stillOpen: () => { const open = box.stillOpen(), here = open && { order: theirs('order', open.order), bill: theirs('bill', open.bill), payment: theirs('payment', open.payment) }; return here && here.order.length === open.order.length && here.bill.length === open.bill.length && here.payment.length === open.payment.length ? here : undefined } } : {}),
    begins: (of) => { const some = box.begins(of), here = some && theirs(of, some); return here && here.length === some.length ? here : undefined },
    linked: (of, field, value) => { const some = box.linked(of, field, value); return some && theirs(of, some) },
    between: (of, from, until) => { const some = box.between(of, from, until); return some && theirs(of, some) },
  }
}
