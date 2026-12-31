// origin: siso build. Bind the shared planner to one table's rows, date columns and access rules.
import { dayNumber, dayString, moveMilestones, spanOf, travel, useUndo, wouldLoop, type PlanItem, type PlanMilestone, type PlanSpan } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import type { Row, Table, View } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { to, words } from '../base/words.ts'
import { dayKey, list, num, onDay, optionOf, setValues } from '../fields/api.ts'
import { useMayChange } from '../goods/use.ts'

export const usePlanWords = words(
  { none: 'Nothing chosen', untitled: 'Untitled', noDate: 'This view needs a date field', moved: 'Dates changed', changed: 'The dates or your access have changed. Open the row to check.' },
  { none: 'Chưa chọn', untitled: 'Chưa đặt tên', noDate: 'Chế độ xem này cần một trường ngày', moved: 'Đã đổi ngày', changed: 'Ngày hoặc quyền truy cập đã đổi. Mở dòng để kiểm tra.' },
)

export function usePlan(table: Table, view: View) {
  const box = useBox(), all = useAll('row'), may = useMayChange(), undo = useUndo(), t = usePlanWords(), me = box.me
  const date = table.fields.find(field => field.id === view.date && field.type === 'date')
  const end = table.fields.find(field => field.id === view.until && field !== date && field.type === 'date')
  const percent = table.fields.find(field => field.type === 'percent'), state = table.fields.find(field => field.type === 'choice')
  const today = dayNumber(dayKey(Date.now()))!
  const allowed = (row: Row) => !box.still && me === box.me && !!date && may(table, row, date.id) && (!end || may(table, row, end.id))
  const belongs = (row?: Row): row is Row => !!row && row.table === table.id && !row.bin
  const rows = all.filter(belongs)
  const items: PlanItem[] = rows.map(row => {
    const choice = optionOf(state, state && row.values[state.id])
    const who = table.fields.find(field => field.type === 'person' && row.values[field.id])
    const span = spanOf(date && row.values[date.id], end && row.values[end.id])
    const progress = percent ? num(row.values[percent.id]) : undefined
    return {
      id: row.id, name: rowName(box, row.id) || t.untitled, waitsFor: row.waitsFor, milestones: row.milestones, span, progress,
      locked: !allowed(row), href: to('tables', table.id, 'row', row.id), tone: TONE[choice?.tone ?? 'action'],
      late: span && span.until < today && (progress ?? 0) < 100 && choice?.tone !== 'ok',
      face: who && <Faces ids={list(row.values[who.id]).slice(0, 1)} size={26} />,
    }
  })
  function onDates(id: string, span: PlanSpan) {
    const row = box.one('row', id), original = rows.find(one => one.id === id)
    if (!date || !belongs(row) || !original || !allowed(row)) return
    const fields = end ? [date, end] : [date]
    if (fields.some(field => original.values[field.id] !== row.values[field.id])) return
    const values = { ...row.values, [date.id]: onDay(row.values[date.id], dayString(span.from)) }
    if (end) values[end.id] = onDay(row.values[end.id], dayString(span.until))
    const shift = travel(spanOf(row.values[date.id], end && row.values[end.id]), span)
    const points = shift && row.milestones?.length ? moveMilestones(row.milestones, shift) : undefined
    if (points) box.patch('row', id, { values, milestones: points, by: me, at: Date.now() })
    else setValues(box, row, values)
    undo({ done: t.moved + ' · ' + rowName(box, id), back: () => {
      const latest = box.one('row', id)
      if (!belongs(latest) || !allowed(latest) || fields.some(field => latest.values[field.id] !== values[field.id])) return t.changed
      const restored = { ...latest.values }
      for (const field of fields) restored[field.id] = row.values[field.id]
      if (points) {
        if (JSON.stringify(latest.milestones) !== JSON.stringify(points)) return t.changed
        box.patch('row', id, { values: restored, milestones: row.milestones, by: me, at: Date.now() })
      } else setValues(box, latest, restored)
    } })
  }
  function onMilestones(id: string, milestones: PlanMilestone[]) {
    const row = box.one('row', id)
    if (!belongs(row) || !allowed(row) || row.milestones !== rows.find(item => item.id === id)?.milestones) return
    box.patch('row', id, { milestones, at: Date.now(), by: me })
  }
  function onLink(id: string, source: string, remove: boolean) {
    const row = box.one('row', id)
    if (!belongs(row) || !allowed(row)) return
    const previous = row.waitsFor ?? []
    if (!remove && (!belongs(box.one('row', source)) || previous.includes(source) || wouldLoop(id, source, key => box.one('row', key)))) return
    const waitsFor = remove ? previous.filter(key => key !== source) : [...previous, source]
    box.patch('row', id, { waitsFor, at: Date.now(), by: me })
  }
  return { items, today, singleDate: !end, onDates, onLink, onMilestones, date }
}
