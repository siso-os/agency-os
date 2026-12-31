// origin: siso build. Only references live in a plan. Resolve the work through today's rights on every read.
import type { Box } from '../base/box.ts'
import { newId, type Person, type Row, type Table } from '../base/model.ts'
import type { Block } from '../docs/write.ts'
import { dayKey, doneOf, isDone, list, waitsUntil } from '../fields/api.ts'

export type Picked = NonNullable<Person['dayPlan']>[number]
type Here = Pick<Box, 'one'>
export type Target = Pick<Picked, 'id' | 'of' | 'item'>
export function assigned(table: Table, row: Row, who: string) {
  return !row.bin && !row.erased && !!doneOf(table) && !isDone(table, row) && table.fields.some(field => field.type === 'person' && list(row.values[field.id]).includes(who))
}
function checked(blocks: Block[], id: string, who: string): boolean {
  return blocks.some(block => block.id === id
    ? block.type === 'checkListItem' && !block.props?.checked && Array.isArray(block.content) && block.content.some(bit => bit.type === 'mention' && bit.props.of === 'person' && bit.props.id === who)
    : !!block.children && checked(block.children, id, who))
}
export function available(here: Here, who: string, pick: Target, today?: string): boolean {
  const { of, item, id } = pick
  if (of === 'doc') {
    const doc = here.one('doc', item)
    return !!doc && !doc.bin && id.startsWith(item + '.') && checked(doc.body as Block[], id.slice(item.length + 1), who)
  }
  if (id !== item) return false
  if (of === 'make') {
    const run = here.one(of, item)
    return run?.who === who && (run.state === 'wait' || run.state === 'on')
  }
  if (of === 'round') {
    const round = here.one(of, item)
    return !!round && !round.done && (round.who === who || !!here.one('list', round.list)?.who.includes(who))
  }
  if (of !== 'row') return false
  const row = here.one(of, item), table = row && here.one('table', row.table)
  return !!table && !!row && assigned(table, row, who) && !(today && waitsUntil(row, today))
}
export const targetOf = (one: { key: string; of: Target['of'] | 'todo'; id: string }): Target => ({ id: one.key, of: one.of === 'todo' ? 'doc' : one.of, item: one.id })
export const rowTarget = (id: string): Target => ({ id, of: 'row', item: id })
export const pickOf = (me: Person | undefined, key: string) => me?.dayPlan?.find(one => one.id === key)

/** A fresh token distinguishes a later pick of the same work, even on a second device. Never replace the rest of the plan from a stale view. */
export function changePlan(box: Box, target: Target, on: boolean, expected: Picked | undefined, who = box.me): { added?: Picked; back: () => boolean } | undefined {
  const me = box.one('person', who), current = pickOf(me, target.id)
  if (!me || box.still || box.me !== who || current?.token !== expected?.token || !!current === on || (on && !available(box, who, target, dayKey(Date.now())))) return
  const added = on ? { ...target, token: newId() } : undefined
  const next = (me.dayPlan ?? []).filter(one => one.id !== target.id)
  if (added) next.push(added)
  box.patch('person', who, { dayPlan: next })
  return { added, back: () => !!changePlan(box, target, !on, added, who) }
}
