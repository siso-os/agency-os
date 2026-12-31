// origin: siso build. Counting a shelf, one thing after the other, with one hand and a phone in it. What it says there should be is not shown
// until the count is in: whoever knows the answer does not count. Each number stands the moment it is given, so half a count is worth half,
// and what is sold while somebody counts is not lost.
import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, CheckCheck, CornerDownLeft, Delete, RotateCcw } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { minorDigits } from '@siso-blocks/bos'
import { Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse, type Box } from '../base/box.ts'
import type { Batch, Table } from '../base/model.ts'
import { to } from '../base/words.ts'
import { cash, dayAt, dayKey, num, setValue } from '../fields/values.ts'
import { useKeys } from '../base/keys.ts'
import { keepInView } from './hands.ts'
import { versus } from './set.tsx'
import { addUp, costOf, itemsOf, type Item } from './shelf.ts'
import { countBatch } from './goods.ts'
import { batchName, many, unitOf, useStockWords } from './stock-words.ts'
import { foundIt, stockOf, tripsOf } from './stock.ts'
import './stock.css'

const PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '0', '.']
export default function Tally({ table }: { table: Table }) {
  const box = useBox(), t = useStockWords(), { lang } = useHouse(), all = useAll('row'), today = dayKey(Date.now()), stock = stockOf(table)
  const [since, setSince] = useState(() => dayAt(today)), [place, setPlace] = useState<string | null>(null), [held, setHeld] = useState<string>(), [typed, setTyped] = useState(''), [last, setLast] = useState<{ id: string; name: string; says: string; right: boolean }>(), list = useRef<HTMLDivElement>(null)
  const trips = useAll('trip'), items = useMemo(() => linesOf(box, itemsOf(box, table, all.filter((one) => one.table === table.id && !one.bin), today), dayAt(today), (batch) => batchName(batch, t, lang)).sort((a, z) => Number(!a.place) - Number(!z.place) || a.place.localeCompare(z.place) || a.name.localeCompare(z.name)), [box, table, all, trips, today, lang])
  const places = [...new Set(items.map((one) => one.place))], here = place === null ? items : items.filter((one) => one.place === place), isIn = (one: Line) => !!one.counted && one.counted.at >= since && one.counted.at !== dayAt(today), open = here.filter((one) => !isIn(one)), now = here.find((one) => one.key === held) ?? open[0], n = addUp(typed)
  const after = (one: Line) => { const at = here.indexOf(one), left = [...here.slice(at + 1), ...here.slice(0, at)].filter((each) => !isIn(each)); return left[0]?.key }
  const hold = (id: string | undefined) => { setHeld(id); setTyped(''); keepInView(list.current, id) }
  const put = (one: Line, n: number) => { if (one.lot) countBatch(box, one.row.id, one.lot.batch, one.lot.place, n); else setValue(box, one.row, stock!.field, n) }
  const next = () => {
    if (!now) return
    if (n !== undefined) { const got = now.lot ? undefined : foundIt(n, now.level, now.row.coming?.n); put(now, n); setLast({ id: now.key, name: now.name, says: versus(t, n, now.level, now.unit, got), right: now.level === undefined || now.level === n || !!got }) }
    hold(after(now))
  }
  const press = (key: string) => setTyped((was) => (key === 'Backspace' ? was.slice(0, -1) : '+×'.includes(key) && !/\d$/.test(was) ? was : key === '.' && /(^|[+×])[^+×]*\.[^+×]*$/.test(was) ? was : (was + key).slice(0, 18)))
  useKeys({ ...Object.fromEntries([...PAD, 'Backspace'].map((key) => [key, () => press(key)])), ',': () => press('.'), x: () => press('×'), '*': () => press('×'), Enter: next, ArrowDown: () => { if (now) hold(here[here.indexOf(now) + 1]?.key ?? now.key) }, ArrowUp: () => { if (now) hold(here[here.indexOf(now) - 1]?.key ?? now.key) } })
  if (!stock || !items.length) return <div className="ws-tally" data-none=""><section className="ws-tally-now"><Back table={table} label={t.back} /><h1>{t.gone}</h1></section></div>
  const done = here.length - open.length, over = !now
  const rest = () => { box.together(() => { for (const one of open) if (one.level !== undefined) put(one, one.level) }); setLast(undefined); hold(undefined) }
  return (
    <div className="ws-tally" data-over={over || undefined}>
      <section className="ws-tally-now">
        <header><Back table={table} label={t.back} /><span className="ws-tally-far" role="img" aria-label={`${done} ${t.of} ${here.length}`}>{here.length <= 40 ? here.map((one) => <i key={one.key} data-in={isIn(one) || undefined} data-now={one === now || undefined} />) : <i data-whole="" style={{ inlineSize: `${(done / here.length) * 100}%` }} />}</span><small>{done} {t.of} {here.length}</small></header>
        {now ? <>
          <div className="ws-tally-what" key={now.key}><h1>{now.name}</h1>{stock!.place ? <p>{now.place || t.nowhere}</p> : null}</div>
          <output aria-live="polite" data-blank={!typed || undefined} data-long={typed.length > 6 || undefined}><b>{typed.replace(/[+×]/g, ' $& ') || '0'}</b><small>{/[+×]/.test(typed) && n !== undefined ? `= ${many(n, now.unit)}` : unitOf(n ?? 0, now.unit)}</small></output>
          <p className="ws-tally-last" aria-live="polite" data-off={last && !last.right ? '' : undefined}>{last ? <>{last.right ? <Check aria-hidden="true" /> : null}<span>{last.name}: {last.says}</span></> : null}</p>
          <div className="ws-tally-pad">{PAD.map((key) => <button key={key} type="button" onClick={() => press(key)}>{key === '.' && lang === 'vi' ? ',' : key}</button>)}</div>
          <footer><button type="button" aria-label={t.rub} disabled={!typed} onClick={() => press('Backspace')}><Delete aria-hidden="true" /></button><button type="button" onClick={() => hold(after(now) === now.key ? undefined : after(now))}>{t.skip}</button><button type="button" data-main="" disabled={n === undefined} onClick={next}>{t.next}<CornerDownLeft aria-hidden="true" /></button></footer>
        </> : <Done items={here} table={table} t={t} onAgain={() => { setSince(Date.now()); setLast(undefined); hold(undefined) }} />}
      </section>
      <div className="ws-tally-all" ref={list}>
        {places.length > 1 ? <nav aria-label={t.all}><button type="button" aria-pressed={place === null} onClick={() => { setPlace(null); hold(undefined) }}>{t.all}</button>{places.map((one) => <button key={one} type="button" aria-pressed={place === one} onClick={() => { setPlace(one); hold(undefined) }}>{one || t.nowhere}</button>)}</nav> : null}
        <ol>{here.map((one) => { const ok = isIn(one), said = ok && one.counted ? one.counted : undefined, off = said && said.was !== undefined && said.was !== said.n && !said.got; return <li key={one.key} data-key={one.key}><button type="button" aria-current={one === now || undefined} onClick={() => hold(one.key)}><span><b>{one.name}</b><small>{said ? versus(t, said.n, said.was, one.unit, said.got) : place === null ? one.place : ''}</small></span>{said ? <em data-off={off ? '' : undefined}>{formatNumber(said.n)}</em> : null}{said && !off ? <Check aria-hidden="true" /> : null}</button></li> })}</ol>
        {done && open.length ? <button type="button" className="ws-tally-rest" onClick={rest}><CheckCheck aria-hidden="true" />{t.restRight}</button> : null}
      </div>
    </div>
  )
}
/** One thing to count: a thing, or one batch of it in one place. */
interface Line extends Item { key: string; lot?: { batch: string; place: string; cents?: number } }
function linesOf(box: Box, items: Item[], since: number, call: (batch: Batch) => string): Line[] {
  return items.flatMap((item): Line[] => {
    if (!item.lots) return [{ ...item, key: item.row.id }]
    // A batch that was just counted as none stays in the list until the count is over.
    const done = new Map(tripsOf(box, item.row).filter((one) => one.do === 'count' && one.found !== undefined).map((one) => [`${one.batch} ${one.place ?? ''}`, one])), spots = new Map(item.lots.lots.flatMap((lot) => [...lot.cells.map((cell) => ({ lot, place: cell.place, left: cell.left })), ...[...done.values()].filter((one) => one.batch === lot.batch.id && one.at >= since).map((one) => ({ lot, place: one.place ?? '', left: lot.cells.find((cell) => cell.place === (one.place ?? ''))?.left ?? 0 }))]).map((one) => [`${one.lot.batch.id} ${one.place}`, one]))
    return spots.size ? [...spots].map(([key, { lot, place, left }]): Line => { const { counted: _all, ...rest } = item, last = done.get(key); return { ...rest, key: `${item.row.id} ${key}`, name: `${item.name}, ${call(lot.batch)}`, level: left, place: place || item.place, lot: { batch: lot.batch.id, place, ...(lot.cents === undefined ? {} : { cents: lot.cents }) }, ...(last ? { counted: { on: last.on, at: last.at, by: last.by, n: last.found!, was: Math.round((last.found! - last.n) * 1000) / 1000 } } : {}) } }) : [{ ...item, key: item.row.id }]
  })
}
const Back = ({ table, label }: { table: Table; label: string }) => <a className="ws-tally-back" href={to('tables', table.id)} aria-label={`${label} ${table.name}`}><ArrowLeft aria-hidden="true" /><span>{table.name}</span></a>
/** What the count found: the numbers that were not what they should have been, and what that is worth. */
function Done({ items, table, t, onAgain }: { items: Line[]; table: Table; t: ReturnType<typeof useStockWords>; onAgain: () => void }) {
  const box = useBox(), cost = costOf(table), off = items.flatMap((one) => (one.counted && one.counted.was !== undefined && one.counted.was !== one.counted.n && !one.counted.got ? [{ one, by: Math.round((one.counted.n - one.counted.was) * 1000) / 1000 }] : [])).sort((a, z) => a.by - z.by), lost = cost ? off.reduce((sum, { one, by }) => (by < 0 ? sum - by * (one.lot?.cents === undefined ? num(one.row.values[cost.id]) : one.lot.cents / 10 ** minorDigits(cost.currency ?? box.one('house', 'house')?.currency ?? 'EUR')) : sum), 0) : 0
  return <div className="ws-tally-done">
    <Moment name="stock-counted" size={72} playKey={`${table.id}:${items.length}`} />
    <h1>{t.done}</h1>
    <p>{off.length ? `${off.length} ${t.off}` : t.matched}{lost ? <>, {t.missing} {t.worth} <b>{cash(box, Math.round(lost * 100) / 100, cost!.currency)}</b></> : null}</p>
    {off.length ? <ul>{off.slice(0, 8).map(({ one, by }) => <li key={one.key}><b>{by > 0 ? '+' : '−'}{formatNumber(Math.abs(by))}</b><span>{one.name}</span></li>)}</ul> : null}
    <button type="button" onClick={onAgain}><RotateCcw aria-hidden="true" />{t.again}</button>
  </div>
}
