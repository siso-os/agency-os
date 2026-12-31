// origin: siso build. The same rows in other shapes: a board, cards, a timeline, a chart, a form. (The grid is grid.tsx, days are
// calendar/days.tsx.) Every one writes the same fields, so a card dragged here has moved everywhere.
import { useMemo, useState } from 'react'
import { ArrowRight, Check, Plus } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import { BarsPlot, placed, useLift } from '@siso-blocks/bos'
import { useBox, type Box } from '../base/box.ts'
import type { Field, Row, Table, View } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import { Faces, Ground, Tag } from '../base/parts.tsx'
import { go, to, words } from '../base/words.ts'
import { Lit } from '../live/marks.tsx'
import { Change, Value } from './fields.tsx'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { useProjectLines } from './project-update.tsx'
import type { TasksOn } from './tasks-on.ts'
import { cash, empty, fieldsIn, groupsOf, list, makeRow, num, optionOf, read, setValue, startOf } from '../fields/api.ts'

const useT = words(
  { none: 'Nothing chosen', add: 'New', untitled: 'Untitled', send: 'Send', sent: 'Sent. Thank you.', another: 'Send another', need: 'Give it a name first', how: 'how many', noDate: 'This view needs a date field', noGroup: 'This view needs a field to group by', nothing: 'No rows yet', lift: 'picked up from', over: 'over', drop: 'put in', back: 'put back in' },
  { none: 'Chưa chọn', add: 'Thêm', untitled: 'Chưa đặt tên', send: 'Gửi', sent: 'Đã gửi. Cảm ơn bạn.', another: 'Gửi thêm', need: 'Hãy đặt tên trước', how: 'số lượng', noDate: 'Chế độ xem này cần một trường ngày', noGroup: 'Chế độ xem này cần một trường để nhóm', nothing: 'Chưa có dòng nào', lift: 'nhấc lên từ', over: 'trên', drop: 'đặt vào', back: 'trả lại' },
)
export interface ViewProps { table: Table; view: View; rows: Row[]; small?: boolean; /** On the page of tasks. */ tasks?: TasksOn }
const href = (table: Table, row: Row) => to('tables', table.id, 'row', row.id)
/** The few fields a card has room for: not its name, not what it is grouped by, not the long ones, only what is filled in. */
const factsOf = (box: Box, table: Table, view: View, row: Row, most: number, but: string[] = []) => fieldsIn(table, view).slice(1).filter((field) => field.id !== view.group && !but.includes(field.id) && field.type !== 'long' && !empty(read(box, table, row, field))).slice(0, most)
const personOf = (table: Table, row: Row) => { const field = table.fields.find((one) => one.type === 'person' && !empty(row.values[one.id])); return field ? { field, ids: list(row.values[field.id]) } : null }

export function Board({ table, view, rows, small }: ViewProps) {
  const update = useProjectLines(table.id === 'projects')
  const box = useBox(), t = useT(), [said, setSaid] = useState(''), field = table.fields.find((one) => one.id === view.group), groups = useMemo(() => groupsOf(box, table, field, rows, t.none), [box, table, field, rows, t]), order = useMemo(() => Object.fromEntries(groups.map((one) => [one.id, one.rows.map((row) => row.id)])), [groups])
  const many = field?.type === 'choices' || field?.type === 'link', valueFor = (id: string) => (many ? (id ? [id] : []) : field?.type === 'check' ? !!id : id || undefined)
  const { root, ghost, lifted, grip } = useLift({
    lists: groups.map((one) => one.id), order, disabled: !field, say: (what, id, spot) => setSaid(`${rowName(box, id)}: ${t[what === 'refused' ? 'back' : what]} ${groups.find((one) => one.id === spot.list)?.label ?? ''}`),
    onDrop: (id, spot, from) => {
      const row = box.one('row', id), next = placed(order[spot.list] ?? [], id, spot.before), at = next.indexOf(id), above = box.one('row', next[at - 1])?.order, below = box.one('row', next[at + 1])?.order
      if (row && field) box.together(() => { box.patch('row', id, { order: above === undefined ? (below ?? 1) - 1 : below === undefined ? above + 1 : (above + below) / 2 }); if (from !== spot.list) setValue(box, row, field.id, valueFor(spot.list)) })
    },
  })
  if (!field) return <p className="ws-none">{t.noGroup}</p>
  const figure = table.fields.find((one) => one.type === 'money')
  const face = (row: Row) => { const who = personOf(table, row); return <>
    {view.cover && !empty(row.values[view.cover]) ? <Ground cover={String(row.values[view.cover])} deep /> : null}
    <b>{rowName(box, row.id) || t.untitled}</b>{update(row)}
    <dl>{factsOf(box, table, view, row, small ? 2 : 4, who ? [who.field.id] : []).map((one) => <div key={one.id} data-type={one.type}><dt className="sr-only">{one.name}</dt><dd><Value table={table} row={row} field={one} plain /></dd></div>)}{who?.ids.length ? <div className="ws-who"><dt className="sr-only">{who.field.name}</dt><dd><Faces ids={who.ids} size={22} /></dd></div> : null}</dl></> }
  return (
    <div className="ws-board" ref={root} data-small={small || undefined} data-lifting={lifted ? '' : undefined}>
      {groups.map((group) => { const ids = order[group.id]!, sum = figure ? group.rows.reduce((n, row) => n + num(read(box, table, row, figure)), 0) : 0, slot = lifted?.by === 'pointer' && lifted.spot.list === group.id ? lifted : null, drawn = lifted?.by === 'keys' ? (lifted.spot.list === group.id ? placed(ids, lifted.id, lifted.spot.before) : ids.filter((id) => id !== lifted.id)) : ids, gap = slot ? <li key="gap" className="ws-gap" style={{ blockSize: slot.height }} aria-hidden="true" /> : null; return (
        <section key={group.id} style={group.choice ? TONE[group.choice.tone] : undefined} data-over={lifted?.spot.list === group.id || undefined} aria-label={group.label}>
          <header>{group.choice ? <Tag choice={group.choice} dot /> : group.person ? <Faces ids={[group.person]} names /> : <b>{group.label}</b>}<small>{ids.length}</small>{sum ? <span>{cash(box, sum, figure?.currency)}</span> : null}<button type="button" aria-label={`${t.add}: ${group.label}`} onClick={() => go('tables', table.id, 'row', makeRow(box, table, { ...startOf(view), [field.id]: valueFor(group.id) }).id)}><Plus aria-hidden="true" /></button></header>
          <ul data-lift-list={group.id}>
            {drawn.flatMap((id) => { const row = box.one('row', id); return row ? [slot?.spot.before === id ? gap : null, <li key={id} data-lift={id} data-gone={(lifted?.id === id && lifted.by === 'pointer') || undefined} data-held={(lifted?.id === id && lifted.by === 'keys') || undefined}><a href={href(table, row)} draggable={false} {...grip(id, group.id)}>{face(row)}<Lit of="row" id={id} /></a></li>] : [] })}
            {slot && slot.spot.before === null ? gap : null}
          </ul>
        </section>) })}
      {lifted?.by === 'pointer' && box.one('row', lifted.id) ? <div ref={ghost} className="ws-board-ghost" style={{ inlineSize: lifted.width }} aria-hidden="true"><div>{face(box.one('row', lifted.id)!)}</div></div> : null}
      <span className="sr-only" role="status">{said}</span>
    </div>
  )
}

export function Cards({ table, view, rows }: ViewProps) {
  const update = useProjectLines(table.id === 'projects')
  const box = useBox(), t = useT(), cover = view.cover, mark = table.fields.find((one) => one.type === 'choice')
  return (
    <div className="ws-gallery">
      {rows.map((row) => { const who = personOf(table, row), tone = optionOf(mark, mark && row.values[mark.id]); return <a key={row.id} href={href(table, row)} style={tone ? TONE[tone.tone] : undefined}><Ground cover={(cover && String(row.values[cover] ?? '')) || undefined} deep />
        <b>{rowName(box, row.id) || t.untitled}</b>{update(row)}<dl>{factsOf(box, table, view, row, 4, [...(who ? [who.field.id] : []), ...(cover ? [cover] : [])]).map((one) => <div key={one.id} data-type={one.type}><dt>{one.name}</dt><dd><Value table={table} row={row} field={one} plain /></dd></div>)}</dl>{who ? <Faces ids={who.ids} size={24} /> : null}<Lit of="row" id={row.id} /></a> })}
      <button type="button" onClick={() => go('tables', table.id, 'row', makeRow(box, table, startOf(view)).id)}><Plus aria-hidden="true" />{t.add} {table.one.toLowerCase()}</button>
    </div>
  )
}

export { Timeline } from './timeline.tsx'

/** One bar for each group: how many rows, or the sum of a number field. */
export function Chart({ table, view, rows, small }: ViewProps) {
  const box = useBox(), t = useT(), field = table.fields.find((one) => one.id === view.group), figure = table.fields.find((one) => one.id === view.figure)
  if (!field) return <p className="ws-none">{t.noGroup}</p>
  const groups = groupsOf(box, table, field, rows, t.none, false), value = (list: Row[]) => (figure ? list.reduce((n, row) => n + num(read(box, table, row, figure)), 0) : list.length), say = (n: number) => (figure?.type === 'money' ? cash(box, Math.round(n), figure.currency) : formatNumber(n)), all = value(rows)
  const months = table.fields.find((one) => one.type === 'date'), over = months ? [...new Set(rows.map((row) => String(row.values[months.id] ?? '').slice(0, 7)).filter(Boolean))].sort().slice(-8) : []
  return (
    <div className="ws-chart" data-small={small || undefined}>
      <header><b>{say(all)}</b><span>{figure?.name ?? t.how}</span></header>
      <ul>{groups.sort((a, z) => value(z.rows) - value(a.rows)).map((group) => { const n = value(group.rows); return <li key={group.id} style={group.choice ? TONE[group.choice.tone] : undefined}><span>{group.person ? <Faces ids={[group.person]} names /> : group.label}</span><i><b style={{ inlineSize: `${all ? n / value(groups[0]!.rows) * 100 : 0}%` }} /></i><em>{say(n)}</em></li> })}</ul>
      {over.length > 1 && !small ? <BarsPlot label={`${table.name}, ${months!.name}`} height={240} x="month" format={say} series={[{ key: 'n', label: figure?.name ?? table.name }]} rows={over.map((month) => ({ month, n: value(rows.filter((row) => String(row.values[months!.id] ?? '').startsWith(month))) }))} /> : null}
    </div>
  )
}

/** The table as a page anyone can fill in: each field a question, one row made when it is sent. */
export function FormView({ table, view }: ViewProps) {
  const box = useBox(), t = useT(), [values, setValues] = useState<Record<string, unknown>>({}), [sent, setSent] = useState(false), [asked, setAsked] = useState(false), fields = fieldsIn(table, view).filter((one) => one.type !== 'sum'), first = table.fields[0]!
  if (sent) return <div className="ws-form" data-sent=""><span><Check aria-hidden="true" /></span><h2>{t.sent}</h2><Button variant="outline" onClick={() => { setSent(false); setValues({}) }}>{t.another}</Button></div>
  const row: Row = { id: 'draft', table: table.id, order: 0, values, by: box.me, at: 0, made: 0 }
  return (
    <form className="ws-form" onSubmit={(event) => { event.preventDefault(); setAsked(true); if (empty(values[first.id])) return; makeRow(box, table, { ...startOf(view), ...values }); setSent(true); setAsked(false) }}>
      <Ground cover={view.cover ?? 'drawn:contour'} deep /><h2>{view.name}</h2>{view.intro ? <p>{view.intro}</p> : null}
      {fields.map((field: Field) => { const Icon = FIELD_ICON[field.type]; return <div key={field.id} className="ws-question"><span><Icon aria-hidden="true" />{field.name}</span>{field.type === 'choice' && (field.options?.length ?? 0) < 7 ? <div className="ws-choices" role="radiogroup" aria-label={field.name}>{field.options!.map((one) => <button key={one.id} type="button" role="radio" aria-checked={values[field.id] === one.id} style={TONE[one.tone]} onClick={() => setValues({ ...values, [field.id]: values[field.id] === one.id ? undefined : one.id })}>{one.label}</button>)}</div> : <Change table={table} row={row} field={field} onChange={(value) => setValues((was) => ({ ...was, [field.id]: value }))} />}{field.help ? <small>{field.help}</small> : null}{asked && field.id === first.id && empty(values[first.id]) ? <small role="alert">{t.need}</small> : null}</div> })}
      <Button type="submit" size="lg">{t.send}<ArrowRight aria-hidden="true" /></Button>
    </form>
  )
}
