// origin: siso build. A completion has its own undo. Later edits, including a successor somebody has started, never go with it.
import type { Box } from '../base/box.ts'
import { same, stands } from '../base/merge.ts'
import type { Change, Row, Table } from '../base/model.ts'
import { doneOf, isDone } from '../fields/api.ts'
import { available, targetOf } from './plan.ts'
import { dueOf, finish, type Work } from './work.ts'

interface Completion { step: Change[]; next?: string; back: () => boolean }
const recent = new WeakMap<Box, Map<string, Completion>>()

/** makeRows creates and then decorates a repeat. Check and undo that as one insertion. */
function together(step: Change[]) {
  const records = new Map<string, Change>()
  for (const change of step) {
    const key = change.of + '/' + change.item, first = records.get(key)
    records.set(key, first ? { ...first, now: change.now } : change)
  }
  return [...records.values()]
}

export function complete(box: Box, one: Work): Completion | undefined {
  const who = box.me, before = one.row && box.one('row', one.id), table = before && box.one('table', before.table)
  if (box.still || (one.of === 'row' ? !before || !table || before.bin || isDone(table, before) || !doneOf(table) || !same(before, one.row) : one.of !== 'todo' || !available(box, who, targetOf(one)))) return
  let step: Change[] = []
  const off = box.heed(changes => { if (changes.some(edit => edit.item === one.id && edit.of === (before ? 'row' : 'doc'))) step = changes })
  try { finish(box, one) } finally { off() }
  if (!step.length) return
  const joined = together(step), primary = joined.find(edit => edit.item === one.id && edit.of === (before ? 'row' : 'doc'))!
  const created = joined.find(edit => edit.of === 'row' && !edit.was), date = table && dueOf(table)
  let reversed = false
  const receipt: Completion = {
    step,
    next: created?.now && date ? String((created.now as Row).values[date.id]).slice(0, 10) : undefined,
    back() {
      if (reversed || box.me !== who || box.still) return false
      const current = box.one(primary.of, primary.item)
      if (!current || !stands(primary.was, primary.now, current)) return false
      if (before && table) {
        const live = box.one('table', table.id), status = live && doneOf(live), row = current as Row
        if (!status || !live || row.bin || !isDone(live, row) || row.done !== (primary.now as Row).done || status.field.id !== doneOf(table)?.field.id) return false
        if (table.fields.some(field => field.type === 'person' && !same(row.values[field.id], before.values[field.id]))) return false
      }
      // If the next occurrence has changed, leave its new work and recurrence alone.
      const keepNext = created && !same(created.now, box.one('row', created.item))
      const edits = joined.filter(edit => edit !== created || !keepNext).map(edit =>
        keepNext && edit === primary && before ? { ...edit, was: { ...before, again: undefined } } : edit)
      reversed = box.undoChanges(step, edits)
      return reversed
    },
  }
  const saved = recent.get(box) ?? new Map<string, Completion>()
  saved.set(one.key, receipt)
  if (saved.size > 100) saved.delete(saved.keys().next().value!)
  recent.set(box, saved)
  return receipt
}

/** After a reload the row history still knows its actual previous option. Never guess the first one. */
export async function reopen(box: Box, table: Table, row: Row) {
  const receipt = recent.get(box)?.get(row.id)
  if (receipt) return receipt.back()
  const status = doneOf(table), who = box.me
  if (!status || !isDone(table, row)) return false
  const field = status.field.id
  const find = (changes: Change[]) => changes.filter(one => one.of === 'row' && one.item === row.id && one.was && one.now &&
    (one.now as Row).values?.[field] === status.done.id && (one.was as Row).values?.[field] !== status.done.id).sort((a, b) => b.at - a.at)[0]
  const edit = find(box.changes) ?? (box.source.steps && find(await box.source.steps(row.id)))
  if (!edit || box.still || box.me !== who || box.one('row', row.id) !== row || box.one('table', table.id) !== table) return false
  const prior = (edit.was as Row).values?.[field]
  if (prior != null && !status.field.options?.some(option => option.id === prior)) return false
  box.patch('row', row.id, { values: { ...row.values, [field]: prior }, at: Date.now(), by: who })
  return true
}
