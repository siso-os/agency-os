// origin: siso build. A mention: a person, a page, a row or a day, always under its name of today. Pages, chat and tables use it.
import { useSyncExternalStore } from 'react'
import { visible } from './link.ts'
import { doneOf, isDone } from '../fields/api.ts'
import { Who } from '../agents/face.tsx'
import { useBox, useOne } from '../base/box.ts'
import { factHref, factName, factNow, readFact, stands } from '../base/facts.ts'
import { Glyph } from '../base/glyph.tsx'
import { hrefOf, rowName, type On } from '../base/links.ts'
import { when, words } from '../base/words.ts'

const useT = words({ done: 'Done', open: 'Open', draft: 'Draft', confirmed: 'Confirmed', ready: 'Ready', over: 'Handed over', cancelled: 'Cancelled', gone: 'gone', untitled: 'Untitled' }, { done: 'Đã xong', open: 'Đang làm', draft: 'Nháp', confirmed: 'Đã xác nhận', ready: 'Sẵn sàng', over: 'Đã giao', cancelled: 'Đã huỷ', gone: 'đã xoá', untitled: 'Chưa đặt tên' })
/** A value out of a table, a rule, a person: always the one of now, with the one it was written with struck out until somebody has looked. */
function Fact({ id }: { id: string }) {
  const box = useBox(), t = useT(), fact = readFact(id), now = useSyncExternalStore(box.subscribe, () => factNow(box, fact))
  if (!fact) return <span className="ws-mention" data-of="gone">{t.gone}</span>
  const [whose, what] = factName(box, fact), off = !stands(box, fact)
  return <a className="ws-mention" data-of="fact" data-off={off || undefined} title={`${whose} ${what}`} href={factHref(box, fact)}>{off ? <s>{fact.was}</s> : null}{now ?? t.gone}</a>
}
export function Mention({ of, id }: { of: string; id: string }) {
  const box = useBox(), t = useT(), person = useOne('person', of === 'person' ? id : null), doc = useOne('doc', of === 'doc' ? id : null), row = useOne('row', of === 'row' ? id : null), table = useOne('table', of === 'table' ? id : row?.table)
  const allowed = useSyncExternalStore(box.subscribe, () =>
    of !== 'doc' && of !== 'row' && of !== 'order' && of !== 'person' || visible(box, { of, id }))
  const order = useOne('order', of === 'order' ? id : null)
  if (!allowed) return <span className="ws-mention" data-of="gone">{t.gone}</span>
  if (order) return <a className="ws-mention" data-of="order" href={hrefOf(box, { of: 'order', id })}>{order.number} · {t[order.state]}</a>
  if (of === 'fact') return <Fact id={id} />
  if (of === 'day') return <span className="ws-mention" data-of="day">{when(Number(id))}</span>
  if (person) return <a className="ws-mention" data-of="person" href={hrefOf(box, { of: 'person', id })}><Who person={person} size={18} />{person.name}</a>
  if (doc) return <a className="ws-mention" data-of="doc" href={hrefOf(box, { of: 'doc', id })}><Glyph icon={doc.icon} size={16} />{doc.title || t.untitled}</a>
  if (row) return <a className="ws-mention" data-of="row" href={hrefOf(box, { of: 'row', id } as On)}><Glyph icon={table?.icon} or="Table2" size={16} />{rowName(box, id) || t.untitled}{table && doneOf(table) ? ' · ' + (isDone(table, row) ? t.done : t.open) : null}</a>
  if (of === 'table' && table) return <a className="ws-mention" data-of="table" href={`#/tables/${id}`}><Glyph icon={table.icon} or="Table2" size={16} />{table.name}</a>
  if (['bill', 'order', 'job', 'deed', 'room', 'thread'].includes(of)) {
    const item = box.one(of as 'bill' | 'order' | 'job' | 'deed' | 'room' | 'thread', id) as { name?: string; title?: string; number?: string; who?: string | { name?: string }; told?: string } | undefined
    if (item) {
      const label = item.title || item.name || item.number || (typeof item.who === 'string' ? item.who : item.who?.name) || item.told?.slice(0, 40) || `${of}/${id}`
      return <a className="ws-mention" data-of={of} href={hrefOf(box, { of, id } as On)}>{label}</a>
    }
  }
  return <span className="ws-mention" data-of="gone">{t.gone}</span>
}
