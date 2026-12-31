// origin: siso build. What can be done with one row without opening it: put it in another state, ring or write to whoever it is for,
// choose it together with others, throw it away. It rises from the foot of the phone, under the thumb.
import { CheckCheck, MessageCircle, Phone, Trash2 } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, useOne } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import type { Table } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { dialOf, digits } from '../base/phones.ts'
import { reachOf, waysTo } from '../remind/remind.ts'
import type { Face } from './face.ts'
import { PlanButton } from '../mine/plan-button.tsx'
import { rowTarget } from '../mine/plan.ts'
import { TaskRow, rowWork } from '../mine/task-row.tsx'
import { doneOf, setValue } from '../fields/api.ts'

const useT = words(
  { call: 'Call', write: 'Write to', choose: 'Choose several', bin: 'Throw away', gone: 'Thrown away', back: 'Take it back', more: 'More about' },
  { call: 'Gọi', write: 'Nhắn cho', choose: 'Chọn nhiều', bin: 'Bỏ vào thùng rác', gone: 'Đã bỏ', back: 'Hoàn tác', more: 'Thêm về' },
)
export default function RowSheet({ table, id, face, onChoose, onDone }: { table: Table; id: string; face: Face; onChoose: () => void; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), row = useOne('row', id); if (!row) return null
  const name = rowName(box, id) || table.one, state = face.state ?? table.fields.find((one) => one.type === 'choice'), said = (title: string) => toast({ type: 'success', title, action: { label: t.back, onClick: () => box.undo() } }), who = reachOf(box, row, waysTo(box, table))[0]
  return (
    <Pop open onOpen={(on) => { if (!on) onDone() }} label={`${t.more} ${name}`} trigger={<button type="button" hidden aria-hidden="true" tabIndex={-1} />} className="ws-row-sheet">{(close) => <>
      <h2 className="ws-task-sheet">{doneOf(table) ? <TaskRow one={rowWork(box, table, row)} hidePlan><span><span className="ws-task-name">{name}</span></span></TaskRow> : name}</h2>
      {state ? <div role="radiogroup" aria-label={state.name}>{(state.options ?? []).map((one) => <button key={one.id} type="button" role="radio" aria-checked={row.values[state.id] === one.id} style={TONE[one.tone]} onClick={() => { if (row.values[state.id] !== one.id) { setValue(box, row, state.id, one.id); said(`${name}: ${one.label}`) } close() }}>{one.label}</button>)}</div> : null}
      <ul>
        <li><PlanButton label target={rowTarget(id)} title={name} close={close} /></li>
        {who?.phone ? <li><a href={`tel:${dialOf(who.phone)}`} onClick={close}><Phone aria-hidden="true" />{t.call} {who.name}</a></li> : null}
        {who?.number ? <li><a href={`https://wa.me/${digits(who.number)}`} target="_blank" rel="noreferrer" onClick={close}><MessageCircle aria-hidden="true" />{t.write} {who.name}</a></li> : null}
        <li><button type="button" onClick={() => { onChoose(); close() }}><CheckCheck aria-hidden="true" />{t.choose}</button></li>
        <li><button type="button" data-danger="" onClick={() => { close(); box.patch('row', id, { bin: Date.now() }); said(`${t.gone}: ${name}`) }}><Trash2 aria-hidden="true" />{t.bin}</button></li>
      </ul>
    </>}</Pop>
  )
}
