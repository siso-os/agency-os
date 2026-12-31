// origin: siso build. A table as a shelf: every thing against one line, the point at which it has to be ordered. What is under it comes first.
import { useMemo, type CSSProperties } from 'react'
import { ArrowRight, ClipboardCheck, PackageCheck } from 'lucide-react'
import { Button, StateNotice, formatNumber } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Table } from '../base/model.ts'
import { to } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import type { ViewProps } from '../tables/views.tsx'
import { upFirst } from '../calendar/say.ts'
import { SetNumber } from './set.tsx'
import { becomeShelf, byNeed, itemsOf, type Item } from './shelf.ts'
import { lasts, longDay, many, shortDay, unitOf, useStockWords } from './stock-words.ts'
import { stockOf } from './stock.ts'
import './stock.css'

/** Where the line stands on the way across. Past it a bar grows ever slower, so ten times the line still fits. */
const LINE = 34
export const reach = (n: number, low: number | undefined, whole: number | undefined): number => {
  if (n <= 0) return 0
  if (!low) return Math.min(100, whole ? (n / whole) * 100 : 60)
  const part = n / low; return part <= 1 ? part * LINE : LINE + (100 - LINE) * (1 - 1 / (1 + (part - 1) / 1.7))
}
export default function Shelf({ table, view, rows }: ViewProps) {
  const box = useBox(), t = useStockWords(), { lang } = useHouse(), all = useAll('row'), trips = useAll('trip'), today = dayKey(Date.now())
  const items = useMemo(() => itemsOf(box, table, rows, today), [box, table, rows, all, trips, today]), shown = view.sort.length ? items : byNeed(items), needs = items.filter((one) => one.order), next = items.flatMap((one) => (one.out && !one.order ? [one.out] : [])).sort()[0], lines = items.some((one) => one.low), old = items.filter((one) => one.soon).sort((a, z) => a.soon!.until.localeCompare(z.soon!.until))
  if (!stockOf(table)) return <Begin table={table} />
  const first = byNeed(needs)[0], why = first && lasts(first, t, lang)
  return (
    <div className="ws-stock">
      <header data-needs={needs.length ? '' : undefined}>
        <h2>{needs.length ? <><b>{needs.length}</b> {t.order}</> : t.enough}</h2>
        <p>{first ? `${first.name}${why ? `: ${lower(why)}` : ''}` : next ? `${t.until} ${longDay(next, lang)}` : ''}</p>
        {old.length ? <p data-soon=""><a href={to('tables', table.id, 'row', old[0]!.row.id)}>{t.soon}: {old.map((one) => one.name).slice(0, 3).join(', ')}{old.length > 3 ? ` +${old.length - 3}` : ''}</a></p> : null}
        <div>{needs.length ? <a data-main="" href={to('tables', table.id, 'order')}>{t.write}<ArrowRight aria-hidden="true" /></a> : null}<a href={to('tables', table.id, 'count')}><ClipboardCheck aria-hidden="true" />{t.count}</a></div>
      </header>
      {lines ? <p className="ws-stock-line" aria-hidden="true"><span>{t.line}</span></p> : null}
      <ol data-lines={lines || undefined}>{shown.map((one) => <Line key={one.row.id} table={table} item={one} today={today} />)}</ol>
    </div>
  )
}
const lower = (said: string) => said.charAt(0).toLowerCase() + said.slice(1)
function Line({ table, item, today }: { table: Table; item: Item; today: string }) {
  const t = useStockWords(), { lang } = useHouse(), { level = 0, held, coming, low, full } = item, at = reach(level, low, full), due = item.row.coming?.n
  const more = [due ? `${formatNumber(due)} ${t.coming}` : coming ? `${formatNumber(coming)} ${t.coming}` : '', held ? `${formatNumber(held)} ${t.held}` : '', item.soon ? `${formatNumber(item.soon.n)} ${item.soon.past ? t.past : t.best}${item.soon.past ? '' : ` ${shortDay(item.soon.until, lang)}`}` : item.waste ? (item.until! < today ? `${formatNumber(item.waste)} ${t.past}` : `${formatNumber(item.waste)} ${t.waste} (${shortDay(item.until!, lang)})`) : ''].filter(Boolean)
  return (
    <li data-stand={item.stand} data-order={item.order || undefined}>
      <a href={to('tables', table.id, 'row', item.row.id)}><b>{item.name}</b><small>{[item.place, item.from].filter(Boolean).join(' · ')}</small></a>
      <span className="ws-stock-lane" aria-hidden="true" style={{ '--at': `${at}%`, '--free': `${reach(level - held, low, full)}%`, '--soon': `${reach(Math.max(0, level) + coming, low, full)}%` } as CSSProperties}>{coming ? <i data-soon="" /> : null}{held && level > 0 ? <i data-held="" /> : null}{level > 0 ? <i data-here="" /> : null}</span>
      <SetNumber table={table} item={item}><button type="button" aria-label={`${item.name}: ${item.stand === 'blank' ? t.blank : many(level, item.unit)}. ${t.change}`}><b>{item.stand === 'blank' ? '?' : formatNumber(level)}</b><small>{unitOf(level, item.unit)}</small></button></SetNumber>
      <p><span>{lasts(item, t, lang) || (item.order ? upFirst(t.order) : '')}</span>{more.length ? <small data-warn={(item.soon || item.waste) && !coming && !held ? (item.soon && !item.soon.past ? 'soon' : '') : undefined}>{more.join(' · ')}</small> : null}</p>
      {due ? <SetNumber table={table} item={item} start="arrived"><button type="button" className="ws-stock-in"><PackageCheck aria-hidden="true" />{t.came}</button></SetNumber> : null}
    </li>
  )
}
/** A table that is not a shelf yet: one press, and what its fields are called says the rest. */
function Begin({ table }: { table: Table }) {
  const box = useBox(), t = useStockWords()
  return <StateNotice kind="empty" title={t.noShelf} action={<Button size="sm" onClick={() => becomeShelf(box, table, t.inStock, t.orderAt)}>{t.addNumber}</Button>} />
}
