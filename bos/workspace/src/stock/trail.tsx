// origin: siso build. One thing on a shelf, over time: the line its number drew, the day somebody counted, and where it goes from here. Under it,
// what took from it and what came.
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { ClipboardCheck, PackageCheck } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { useSized } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Row, Table } from '../base/model.ts'
import { to } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { Batches } from './batches.tsx'
import { SetNumber } from './set.tsx'
import { daysFrom, flowName, itemOf, pathOf } from './shelf.ts'
import { batchName, lasts, many, shortDay, unitOf, useStockWords } from './stock-words.ts'
import { flowsOf } from './stock.ts'
import './stock.css'

const TALL = 170, TOP = 26, FOOT = 24
export default function Trail({ table, row }: { table: Table; row: Row }) {
  const box = useBox(), t = useStockWords(), { lang } = useHouse(), all = useAll('row'), trips = useAll('trip'), today = dayKey(Date.now()), pane = useRef<HTMLDivElement>(null), [wide, setWide] = useState(640), [open, setOpen] = useState(false)
  const { item, path, gone, held } = useMemo(() => ({ item: itemOf(box, table, row, today), path: pathOf(box, table, row, today), ...flowsOf(box, table, row, today) }), [box, table, row, all, trips, today])
  useSized(pane, (el) => setWide(Math.round(el.clientWidth)))
  const past = [...gone].sort((a, z) => z.seen.localeCompare(a.seen)), most = 3, when = lasts(item, t, lang), due = item.row.coming?.n
  // What went and what is there belong together: the batches stand over the list of what moved them.
  return (
    <section className="ws-trail" data-stand={item.stand} data-order={item.order || undefined}>
      <header>
        <SetNumber table={table} item={item}><button type="button" aria-label={`${t.change}: ${item.name}`}><b>{item.stand === 'blank' ? '?' : formatNumber(item.level!)}</b><small>{unitOf(item.level ?? 0, item.unit) || t.here}</small></button></SetNumber>
        <p><b>{when || (item.stand === 'low' ? t.order : '')}</b><small>{[item.pace ? `${formatNumber(Math.round(item.pace * 7 * 10) / 10)} ${t.week}` : '', due ? `${formatNumber(due)} ${t.coming}` : '', item.held ? `${formatNumber(item.held)} ${t.held}` : ''].filter(Boolean).join(' · ')}</small></p>
        <span>{due ? <SetNumber table={table} item={item} start="arrived"><button type="button" className="ws-stock-in"><PackageCheck aria-hidden="true" />{t.came}</button></SetNumber> : null}<SetNumber table={table} item={item} start="took"><button type="button" className="ws-stock-in" data-quiet="">{t.take}</button></SetNumber></span>
      </header>
      <div ref={pane}>{path && path.path.length > 1 ? <Draw path={path.path} counts={path.counts} item={item} wide={wide} today={today} label={t.where} words={{ line: t.line, count: t.start, day: (day) => shortDay(day, lang) }} /> : null}</div>
      {item.lots ? <Batches table={table} row={row} item={item} today={today} /> : null}
      {past.length || held.length ? <ul>
        {held.slice(0, 3).map((one, n) => <li key={`h${n}`} data-held=""><small>{one.on && one.on > today ? shortDay(one.on, lang) : one.n > 0 ? t.coming : t.held}</small><a href={one.row ? to('tables', one.row.table, 'row', one.row.id) : undefined}>{flowName(box, one)}</a><b>{one.n > 0 ? '+' : '−'}{formatNumber(Math.abs(one.n))}</b></li>)}
        {past.slice(0, open ? 40 : most).map((one, n) => <li key={n} data-in={one.n > 0 || undefined}><small>{shortDay(one.seen, lang)}</small>{one.row ? <a href={to('tables', one.row.table, 'row', one.row.id)}>{flowName(box, one)}{one.batch ? <em>{batchName(one.batch, t, lang)}</em> : null}</a> : <span>{flowName(box, one) || (one.count ? t.counted : one.n > 0 ? t.arrived : t.took)}{one.batch ? <em>{batchName(one.batch, t, lang)}</em> : null}</span>}<b>{one.n > 0 ? '+' : '−'}{formatNumber(Math.abs(one.n))}</b></li>)}
        {past.length > most && !open ? <li data-more=""><button type="button" onClick={() => setOpen(true)}>{t.all} ({Math.min(40, past.length)})</button></li> : null}
      </ul> : item.counted ? null : <p className="ws-trail-none"><ClipboardCheck aria-hidden="true" />{t.nothingYet}</p>}
    </section>
  )
}
/** A stair, because a shelf goes down one sale at a time; ahead of today it is only a guess, and drawn as one. */
function Draw({ path, counts, item, wide, today, label, words }: { path: { day: string; n: number }[]; counts: { day: string; from?: number; to: number }[]; item: ReturnType<typeof itemOf>; wide: number; today: string; label: string; words: { line: string; count: string; day: (day: string) => string } }) {
  const first = path[0]!.day, back = daysFrom(first, today), ahead = item.days === undefined ? 0 : Math.min(Math.ceil(item.days), Math.max(14, back)), span = Math.max(1, back + ahead + (ahead ? 1 : 0)), most = Math.max(...path.map((one) => one.n), item.low ?? 0, 1) * 1.05, x = (day: number) => (day / span) * wide, y = (n: number) => TOP + (1 - Math.max(0, n) / most) * (TALL - TOP - FOOT)
  let line = `M0 ${y(path[0]!.n)}`; path.forEach((one, at) => { if (at) line += ` H${x(at)} V${y(one.n)}` }); line += ` H${x(back + (ahead ? .5 : 0))}`
  const now = x(back + (ahead ? .5 : 0)), end = item.days !== undefined && ahead >= Math.ceil(item.days), left = Math.max(0, (item.level ?? 0) - (item.pace ?? 0) * ahead), last = x(back + ahead)
  return (
    <svg viewBox={`0 0 ${wide} ${TALL}`} width={wide} height={TALL} role="img" aria-label={label} style={{ '--long': `${wide * 2}` } as CSSProperties}>
      {item.low ? <g data-low=""><line x1="0" x2={wide} y1={y(item.low)} y2={y(item.low)} /><text x={wide} y={y(item.low) - 6} textAnchor="end">{words.line}</text></g> : null}
      <path data-area="" d={`${line} V${TALL - FOOT} H0 Z`} /><path data-line="" d={line} />
      {ahead ? <path data-ahead="" d={`M${now} ${y(item.level ?? 0)} L${last} ${y(left)}`} /> : null}
      {counts.map((one) => { const at = x(daysFrom(first, one.day)), side = at > wide - 90 ? 'end' : at < 60 ? 'start' : 'middle'; return <g key={one.day} data-count=""><circle cx={at} cy={y(one.to)} r="5" /><text x={at} y={Math.max(12, y(Math.max(one.to, one.from ?? 0)) - 12)} textAnchor={side}>{words.count} {formatNumber(one.to)}</text></g> })}
      <circle data-now="" cx={now} cy={y(item.level ?? 0)} r="6" />
      <text x="0" y={TALL - 5}>{words.day(first)}</text>{end && item.out ? <text data-out="" x={Math.min(last, wide)} y={TALL - 5} textAnchor="end">{words.day(item.out)}</text> : null}
    </svg>
  )
}
