// origin: siso build. What happened to this row, on its page: a line of time with the face of whoever did it, each value before beside
// after, and one press puts a value or the whole row back.
import { useMemo, useState } from 'react'
import { ArrowRight, ChevronDown, Undo2 } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import type { Field, Row, Table } from '../base/model.ts'
import { hrefOf } from '../base/links.ts'
import { when, words } from '../base/words.ts'
import { Value } from './fields.tsx'
import { momentsOf, putBack, valuesAt } from './past.ts'
import { usePast } from './use-past.ts'
import { addedWords } from '../stock/stock.ts'
import { empty } from '../fields/api.ts'

const useT = words(
  { title: 'What happened', made: 'made it', binned: 'threw it away', back: 'took it out of the bin', wrote: 'wrote in it', put: 'Put back', whole: 'Back to this', more: 'Earlier', somebody: 'Somebody', done: 'Put back' },
  { title: 'Những gì đã xảy ra', made: 'đã tạo', binned: 'đã bỏ vào thùng rác', back: 'đã khôi phục', wrote: 'đã viết thêm', put: 'Đặt lại', whole: 'Trở về lúc này', more: 'Trước đó', somebody: 'Ai đó', done: 'Đã đặt lại' },
)
const FEW = 6
export function Past({ table, row }: { table: Table; row: Row }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), changes = usePast(row), deeds = useAll('deed'), [many, setMany] = useState(FEW), all = useMemo(() => momentsOf(table, changes ?? [], deeds), [table, changes, deeds])
  if (!all.length) return null
  const put = (values: Row['values']) => { putBack(box, row, values); toast({ title: t.done }) }
  return (
    <section className="ws-happened">
      <h2>{t.title}</h2>
      <ol>{all.slice(0, many).map((one, n) => { const who = people.get(one.by); return (
        <li key={one.id}>
          {who ? <Who person={who} size={28} /> : <i />}
          <div>
            <header><b>{who?.name ?? t.somebody}</b>{one.how ? <span>{t[one.how]}</span> : null}<time dateTime={new Date(one.at).toISOString()}>{when(one.at)}</time>{n && all.slice(0, n).some((later) => later.bits.length) ? <button type="button" onClick={() => put(valuesAt(row, all, one.id))}><Undo2 aria-hidden="true" />{t.whole}</button> : null}</header>
            {one.deed?.why ? <a href={hrefOf(box, { of: 'deed', id: one.deed.id })}>{one.deed.why}</a> : null}
            {one.bits.length ? <ul>{one.bits.map(({ field, was, now, moved }, n) => moved ? <li key={`${field.id} ${n}`}><small>{field.name}</small><span>{addedWords(now)}</span></li> : <li key={field.id}><small>{field.name}</small><span data-was=""><At table={table} row={row} field={field} value={was} /></span><ArrowRight aria-hidden="true" /><span><At table={table} row={row} field={field} value={now} /></span><button type="button" aria-label={`${t.put}: ${field.name}`} title={t.put} onClick={() => put({ [field.id]: was })}><Undo2 aria-hidden="true" /></button></li>)}</ul> : null}
          </div>
        </li>) })}</ol>
      {all.length > many ? <button type="button" className="ws-quiet" onClick={() => setMany(many + 20)}><ChevronDown aria-hidden="true" />{t.more}</button> : null}
    </section>
  )
}
const At = ({ table, row, field, value }: { table: Table; row: Row; field: Field; value: unknown }) => (empty(value) && value !== 0 ? <i>{field.type === 'check' ? <span className="ws-tick" /> : '—'}</i> : <Value table={table} row={{ ...row, values: { ...row.values, [field.id]: value } }} field={{ ...field, due: undefined }} plain />)
