// origin: siso build. A live table inside a page: the same rows, the same views, changed in place.
import { useMemo } from 'react'
import { ArrowUpRight, Plus } from 'lucide-react'
import { useAll, useBox, useOne } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { go, to, words } from '../base/words.ts'
import { VIEW_ICON } from './menus.tsx'
import { Show } from './show.tsx'
import { makeRow, rowsOf, startOf, viewsOf } from '../fields/api.ts'
import './tables.css'

const useT = words({ gone: 'This table is not here any more.', add: 'New', open: 'Open the table' }, { gone: 'Bảng này không còn nữa.', add: 'Thêm', open: 'Mở bảng' })
const MOST = 60
export function LiveView({ table: id, view: at, onView }: { table: string; view: string; onView?: (view: string) => void }) {
  const box = useBox(), t = useT(), table = useOne('table', id), all = useAll('row'), views = table ? viewsOf(table, box.me) : [], view = views.find((one) => one.id === at) ?? views[0]
  const rows = useMemo(() => (table && view ? rowsOf(box, table, view, all).slice(0, MOST) : []), [box, table, view, all])
  if (!table || !view) return <p className="ws-none">{t.gone}</p>
  return (
    <section className="ws-embed" data-kind={view.kind} aria-label={`${table.name}, ${view.name}`}>
      <header><a href={to('tables', table.id, view.id)}><Glyph icon={table.icon} size={16} />{table.name}<ArrowUpRight aria-hidden="true" /></a><nav>{onView ? views.filter((one) => one.kind !== 'form').map((one) => { const Icon = VIEW_ICON[one.kind]; return <button key={one.id} type="button" aria-pressed={one.id === view.id} aria-label={one.name} title={one.name} onClick={() => onView(one.id)}><Icon aria-hidden="true" /></button> }) : null}<button type="button" aria-label={`${t.add} ${table.one.toLowerCase()}`} onClick={() => go('tables', table.id, 'row', makeRow(box, table, startOf(view)).id)}><Plus aria-hidden="true" /></button></nav></header>
      <Show table={table} view={view} rows={rows} small />
    </section>
  )
}
