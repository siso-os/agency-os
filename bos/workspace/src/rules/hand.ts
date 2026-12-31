// origin: a partner's meter, taken over and set on the box. What people did by hand that a rule could do for them. It is counted by presses and not by what
// a press wrote: three hundred rows written in one second by one person doing one thing are one press. Pure: the server and a browser count alike.
import type { Box } from '../base/box.ts'
import { newId, type Act, type Change, type Kind, type Message, type Row, type Rule, type Table, type Turn, type When } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { doneOf, empty } from '../fields/values.ts'

type Here = Pick<Box, 'one'>
/** One thing done again and again. `set`: a field got the same value, `add`: a row was put in under the same name, `say`: the same words in a room, `write`: the same words to customers. */
export type Hand = { presses: number; rows: number; who: string[] } & (
  | { is: 'set'; table: string; field: string; value: unknown }
  | { is: 'add'; table: string; words: string }
  | { is: 'say'; room: string; words: string; hour: number }
  | { is: 'write'; words: string })
export interface HandWork { /** All presses of people in these days. */ presses: number; all: Hand[] }
export const WEEK = 7 * 86_400_000
/** So often in a week, and it is worth a rule. */
export const OFTEN = 3
/** So many of them are named. */
const NAMED = 5
const PICKED = new Set(['choice', 'person', 'check', 'rating'])
const second = (at: number) => Math.floor(at / 1000)
const clean = (words: string) => fold(words).replace(/\s+/g, ' ').trim()

type What = { key: string; hand: Hand }
/** What of an edit a rule could have done: nothing for most. `before` and `now` may hold only what changed. */
function whatOf(here: Here, { of, item, was, now }: Change): What[] {
  const none = { presses: 0, rows: 0, who: [] }
  if (!now) return []
  if (of === 'message' && !was) { const { room, words, via, carries, under } = now as Message, said = words && clean(words); return said && !via && !carries && !under ? [{ key: `say/${room}/${said}`, hand: { ...none, is: 'say', room, words, hour: 9 } }] : [] }
  if (of === 'turn' && !was) { const { way, words, via, ready } = now as Turn, said = words && clean(words); return way === 'out' && said && !via && !ready ? [{ key: `write/${said}`, hand: { ...none, is: 'write', words } }] : [] }
  if (of !== 'row') return []
  const row = here.one('row', item) ?? (now as Row), table = here.one('table', row.table) as Table | undefined, next = (now as Row).values ?? {}
  if (!table) return []
  if (!was) { const name = table.fields[0], words = name && next[name.id], said = typeof words === 'string' ? clean(words) : ''; return said ? [{ key: `add/${table.id}/${said}`, hand: { ...none, is: 'add', table: table.id, words: words as string } }] : [] }
  // The last step of a thing says that somebody did it: no rule knows that.
  const done = doneOf(table), had = (was as Row).values ?? {}
  return table.fields.flatMap((field): What[] => {
    const value = next[field.id]
    if (!PICKED.has(field.type) || !(field.id in next) || empty(value) || JSON.stringify(value) === JSON.stringify(had[field.id]) || (field.id === done?.field.id && value === done.done.id)) return []
    return [{ key: `set/${table.id}/${field.id}/${JSON.stringify(value)}`, hand: { ...none, is: 'set', table: table.id, field: field.id, value } }]
  })
}
/** Counted from the edits of these days. What an agent did, and what a rule did in somebody's name, is nobody's press. */
export function handWork(here: Here, steps: readonly Change[]): HandWork {
  const people = new Map<string, boolean>(), ruled = new Set(steps.filter((one) => one.of === 'ran' && !one.was).map((one) => `${one.by} ${one.at}`)), all = new Set<string>(), heaps = new Map<string, { hand: Hand; presses: Set<string>; who: Set<string>; at: number[] }>()
  const person = (id: string) => { const had = people.get(id); if (had !== undefined) return had; const one = here.one('person', id), is = !!one && !one.agent && one.access !== 'guest'; people.set(id, is); return is }
  for (const step of steps) {
    if (!person(step.by) || ruled.has(`${step.by} ${step.at}`)) continue
    const press = `${step.by} ${second(step.at)}`
    all.add(`${press} ${kindOf(here, step)}`)
    for (const { key, hand } of whatOf(here, step)) {
      const heap = heaps.get(key) ?? { hand, presses: new Set(), who: new Set(), at: [] }
      heap.presses.add(press); heap.who.add(step.by); heap.hand.rows += 1; heap.at.push(step.at); heaps.set(key, heap)
    }
  }
  const often = [...heaps].filter(([, one]) => one.presses.size >= OFTEN).sort(([a, one], [z, two]) => two.presses.size - one.presses.size || two.hand.rows - one.hand.rows || (a < z ? -1 : 1)).slice(0, NAMED)
  return { presses: all.size, all: often.map(([, { hand, presses, who, at }]) => ({ ...hand, ...(hand.is === 'say' ? { hour: new Date(at.sort((a, z) => a - z)[at.length >> 1]!).getHours() } : {}), presses: presses.size, who: [...who] })) }
}
/** What kind of thing a press did: one second of ticking boxes and one of writing are two. */
const kindOf = (here: Here, { of, item, was, now }: Change): string => `${of}${of === 'row' ? `/${(here.one('row', item) ?? (now as Row | null) ?? (was as Row | null))?.table ?? ''}` : ''}/${!was ? 'new' : !now ? 'gone' : 'change'}` as `${Kind}/${string}`
/** Whether a rule does this already, on or off. */
export const does = (one: Hand, rule: Rule): boolean => rule.then.some((act) =>
  one.is === 'set' ? act.do === 'set' && 'table' in rule.when && rule.when.table === one.table && act.field === one.field && JSON.stringify(act.value) === JSON.stringify(one.value)
  : one.is === 'add' ? act.do === 'add' && act.table === one.table && clean(act.words) === clean(one.words)
  : one.is === 'say' ? act.do === 'say' && act.room === one.room && clean(act.words) === clean(one.words)
  : act.do === 'write' && clean(act.words) === clean(one.words))
/** The rule that would do it, not switched on yet: whoever makes it says when. */
export function ruleFor(one: Hand, by: string, now: number, today: string): Rule {
  const id = newId(), draft = (when: When, then: Act): Rule => ({ id: newId(), on: false, when, tests: [], then: [then], by, at: now, since: now }), time = (hour: number) => `${String(hour).padStart(2, '0')}:00`
  if (one.is === 'set') return draft({ is: 'added', table: one.table }, { id, do: 'set', field: one.field, value: one.value })
  if (one.is === 'add') return draft({ is: 'round', repeat: { every: 'week', days: [1] }, start: today, time: time(9) }, { id, do: 'add', table: one.table, words: one.words })
  if (one.is === 'say') return draft({ is: 'round', repeat: { every: 'week', days: [1, 2, 3, 4, 5] }, start: today, time: time(one.hour) }, { id, do: 'say', room: one.room, words: one.words })
  return draft({ is: 'writes', words: '' }, { id, do: 'write', words: one.words })
}
