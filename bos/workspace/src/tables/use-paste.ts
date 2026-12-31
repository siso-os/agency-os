// origin: siso build. Reads what is pasted into a plan. A clean one is written at once, a doubtful one waits to be looked at, and each is one step of undo.
import { useState } from 'react'
import { formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useBox, type Box } from '../base/box.ts'
import type { Field, Row, Table } from '../base/model.ts'
import { count, words } from '../base/words.ts'
import { say } from '../fields/api.ts'
import { useMayChange, useMayShape } from '../goods/use.ts'
import { planPaste, type Laid, type PasteIssue, type PastePlan, type Spread } from './carry.ts'
import type { Cells } from './sheet.ts'
import { useTableWords } from './table-words.ts'

export const usePasteWords = words(
  { review: 'Check before pasting', updated: 'row changes|rows change', added: 'new row|new rows', made: 'New choice in {field}|New choices in {field}', left: 'cell is left out|cells are left out', keeps: 'What stands there now stays.', limit: 'row is past the limit of {n}|rows are past the limit of {n}', outside: 'column has no field here|columns have no field here', fixed: 'worked out by the table', denied: 'not yours to change', invalid: 'does not fit', repeated: 'this row is already in the paste', new: 'New', rest: 'more row like these|more rows like these', others: 'Also left out', row: 'Row', cancel: 'Cancel', paste: 'Paste {n} cell|Paste {n} cells', done: 'Cells pasted', undo: 'Undo', stale: 'The data changed. Paste again to check the new values.', later: 'Undo newer edits first.', none: 'Nothing here fits these columns.' },
  { review: 'Xem lại trước khi dán', updated: 'dòng thay đổi', added: 'dòng mới', made: 'Lựa chọn mới ở {field}', left: 'ô bị bỏ qua', keeps: 'Giá trị đang có vẫn giữ nguyên.', limit: 'dòng vượt giới hạn {n}', outside: 'cột không có trường tương ứng', fixed: 'bảng tự tính', denied: 'bạn không có quyền sửa', invalid: 'không phù hợp', repeated: 'dòng này đã có trong phần dán', new: 'Mới', rest: 'dòng tương tự nữa', others: 'Cũng bị bỏ qua', row: 'Dòng', cancel: 'Thôi', paste: 'Dán {n} ô', done: 'Ô đã dán', undo: 'Hoàn tác', stale: 'Dữ liệu đã thay đổi. Dán lại để kiểm tra giá trị mới.', later: 'Hoàn tác các thay đổi mới hơn trước.', none: 'Không có ô nào phù hợp với các cột này.' },
)

const form = (n: number, forms: string) => { const [one, many = one] = forms.split('|'); return (n === 1 ? one : many)! }
type Said = { is: 'change' | 'add' | 'choice' | 'left'; words: string; names?: string; under?: readonly string[] }
export type PasteLook = ReturnType<typeof lookAt>

/** What a person has to know before saying yes: what it does in words, and the first rows as they will be. */
function lookAt(box: Box, table: Table, plan: PastePlan, t: ReturnType<typeof usePasteWords>, types: ReturnType<typeof useTableWords>) {
  const first = plan.soon.fields[0]!, n = formatNumber, rest = plan.updated + plan.added - plan.shown.filter((one) => one.put.size).length
  const says: Said[] = [
    ...(plan.updated ? [{ is: 'change', words: count(plan.updated, t.updated) } as const] : []),
    ...(plan.added ? [{ is: 'add', words: count(plan.added, t.added) } as const] : []),
    ...plan.columns.flatMap(({ field }): Said[] => {
      const all = plan.made.filter((one) => one.field === field.name).map((one) => one.label)
      return all.length ? [{ is: 'choice', words: form(all.length, t.made).replace('{field}', field.name), names: all.slice(0, 6).join(', ') + (all.length > 6 ? ` +${n(all.length - 6)}` : '') }] : []
    }),
    ...(plan.lost ? [{ is: 'left', words: `${count(plan.lost, t.left)}. ${t.keeps}`, under: [
      ...(plan.extraRows ? [count(plan.extraRows, t.limit).replace('{n}', n(plan.most))] : []), ...(plan.extraColumns ? [count(plan.extraColumns, t.outside)] : []),
    ] } as const] : []),
  ]
  const rows = plan.shown.map(({ row, values, left }) => {
    const soon = { ...(row ?? { id: 'new', table: table.id, by: box.me, order: 0, at: 0, made: 0 }), values } as Row
    return { row, soon, cells: plan.columns.map(({ field: was }, over) => {
      const field = plan.soon.fields.find((one) => one.id === was.id)!, had = row ? say(box, table, row, was) : ''
      return { field, left: left.get(over), was: had, same: had === say(box, plan.soon, soon, field) }
    }) }
  })
  return { plan, table, says, rows, stale: !plan.current(), button: form(plan.accepted, t.paste).replace('{n}', n(plan.accepted)), more: rest > 0 ? `+ ${count(rest, t.rest)}` : '',
    /** The name of each row, when it is not among what was pasted. */
    name: plan.columns.some(({ field }) => field.id === first.id) ? undefined : first,
    beyond: plan.issues.filter((issue) => issue.row > plan.shown.length && issue.field),
    why: (issue: PasteIssue) => t[issue.why] + (issue.why === 'invalid' && issue.field ? ` (${types[issue.field.type]})` : '') }
}

export function usePasting(table: Table, fields: Field[], order: Row[], after: (laid: Laid) => void, focus: () => void) {
  const [plan, set] = useState<PastePlan>(), box = useBox(), may = useMayChange(), shape = useMayShape(), t = usePasteWords(), types = useTableWords(), { toast } = useToast()
  const cancel = () => { set(undefined); focus() }
  const write = (draft: PastePlan) => {
    const previous = box.undoId, laid = draft.apply(), id = box.undoId
    if (!laid) { toast({ title: t.stale }); return }
    after(laid)
    if (id && previous !== id) toast({ type: 'success', title: t.done + ' · ' + formatNumber(draft.accepted), action: { label: t.undo, onClick: () => {
      if (box.undoId === id) box.undo()
      else toast({ title: t.later })
    } } })
  }
  const paste = (at: Spread, cells: string[][], ours: Cells | undefined, start: Record<string, unknown>) => {
    const draft = planPaste(box, table, fields, order, at, cells, ours, start, 20_000, { may: (row, field) => may(table, row, field.id), shape: shape(table) })
    if (draft.review) set(draft)
    else write(draft)
  }
  return { look: plan && lookAt(box, table, plan, t, types), paste, cancel, accept: () => { cancel(); if (plan) write(plan) } }
}
