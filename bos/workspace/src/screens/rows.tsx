// origin: siso build. Rows to work from: a list, tickets like on a kitchen's rail, and the one that is picked, in full. One press moves a
// row on to its next state; finished, it leaves.
import { useRef, type CSSProperties } from 'react'
import { ArrowRight, ArrowUpRight, Check, CircleCheck, MousePointer2 } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { hrefOf, rowName } from '../base/links.ts'
import type { Box } from '../base/box.ts'
import type { Choice, Field, PartOf, Row, Table, Test } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { daysTo, to } from '../base/words.ts'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { Change, Value } from '../tables/fields.tsx'
import { Show } from '../tables/show.tsx'
import { dayAt, dayWords, empty, isDone, list, optionOf, read, setValue } from '../fields/values.ts'
import { stateOf } from './read.ts'
import { facedOf } from './say.ts'
import { useFlow, usePicks, useRows } from './use-parts.ts'
import { useT } from './words.ts'

type Rows = Extract<PartOf, { is: 'rows' }>
const ANY: Rows = { is: 'rows', table: '', as: 'queue', tests: [] }, MOST = 60, FEW = 10, MINUTE = 60_000
/** The state after this one. A state that says something is wrong is not on the way. */
export function nextOf(table: Table, row: Row): { field: Field; choice: Choice; done: boolean } | undefined {
  const is = stateOf(table); if (!is) return undefined
  const all = is.field.options ?? [], at = all.findIndex((one) => one.id === row.values[is.field.id]), next = all.slice(at + 1).find((one) => one.tone !== 'crit')
  return next && !isDone(table, row) ? { field: is.field, choice: next, done: next.id === is.done.id } : undefined
}
export function useAge(): (at: number) => string {
  const now = useNow(MINUTE / 2), short = new Intl.NumberFormat(document.documentElement.lang || undefined, { style: 'unit', unit: 'minute', unitDisplay: 'short' }), as = (unit: string, n: number) => new Intl.NumberFormat(short.resolvedOptions().locale, { style: 'unit', unit, unitDisplay: 'short' }).format(n)
  return (at) => { const minutes = Math.max(0, Math.floor((now - at) / MINUTE)); return minutes < 60 ? as('minute', minutes) : minutes < 48 * 60 ? as('hour', Math.floor(minutes / 60)) : as('day', Math.floor(minutes / 1440)) }
}
const dueIn = (table: Table) => table.fields.find((one) => one.type === 'date' && one.due) ?? table.fields.filter((one) => one.type === 'date').at(-1)
const whoIn = (table: Table) => table.fields.find((one) => one.type === 'person')
const SKIP = new Set(['long', 'picture', 'person', 'file', 'live', 'check'])
const factsIn = (box: Box, table: Table, row: Row, most: number) => { const state = stateOf(table)?.field, due = dueIn(table); return table.fields.slice(1).filter((one) => one !== state && one !== due && !SKIP.has(one.type) && !empty(read(box, table, row, one))).slice(0, most) }

function Due({ table, row, age }: { table: Table; row: Row; age: (at: number) => string }) {
  const field = dueIn(table), at = field ? dayAt(row.values[field.id]) : NaN, late = !Number.isNaN(at) && daysTo(at) < 0 && !!stateOf(table) && !isDone(table, row)
  return <time data-late={late || undefined}>{Number.isNaN(at) ? age(row.made) : dayWords(row.values[field!.id])}</time>
}
function Next({ table, row, big }: { table: Table; row: Row; big?: boolean }) {
  const box = useBox(), next = nextOf(table, row); if (!next) return null
  return <button type="button" className="ws-scr-next" data-big={big || undefined} style={TONE[next.choice.tone]} onClick={(event) => { event.stopPropagation(); setValue(box, row, next.field.id, next.choice.id) }}>{next.done ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}<span>{next.choice.label}</span></button>
}
export function Empty({ words }: { words?: string }) { const t = useT(); return <p className="ws-scr-empty"><CircleCheck aria-hidden="true" />{words ?? t.empty}</p> }

/** The week it is stands in sight, however low the part is. */
const toToday = (at: HTMLElement | null) => { const box = at?.parentElement, now = at?.querySelector('[data-today]')?.parentElement; if (box && now) box.scrollTop += now.getBoundingClientRect().top - box.getBoundingClientRect().top - now.clientHeight }
function Rest({ table, many }: { table: Table; many: number }) { const t = useT(); return many > 0 ? <a className="ws-scr-rest" href={to('tables', table.id)}>{many} {t.left}</a> : null }

export function RowsPart({ what, table }: { what: Rows; table: Table }) {
  const rows = useRows(what, table), t = useT()
  if (!rows.length && (what.as === 'queue' || what.as === 'tickets' || what.as === 'gallery')) return <Empty words={stateOf(table) ? t.clear : t.empty} />
  return what.as === 'queue' ? <Queue table={table} rows={rows} tests={what.tests} /> : what.as === 'tickets' ? <Tickets table={table} rows={rows} /> : <div className="ws-scr-view" data-kind={what.as} ref={what.as === 'calendar' ? toToday : undefined}><Show table={table} view={facedOf(what, table)} rows={rows.slice(0, 400)} small /></div>
}

function Queue({ table, rows, tests }: { table: Table; rows: Row[]; tests: Test[] }) {
  const box = useBox(), age = useAge(), { at, pick, shows, few } = usePicks(), on = useRef<HTMLUListElement>(null), some = rows.slice(0, few ? FEW : MOST), state = stateOf(table)?.field, who = whoIn(table), picks = shows.has(table.id), chosen = at[table.id] ?? rows[0]?.id
  // What the heading says already is not said again on every line.
  const same = !!state && tests.some((one) => one.is === 'is' && one.field === state.id && list(one.value).length === 1), today = tests.some((one) => one.is === 'soon' && one.value === 0)
  useFlow(on, some.map((one) => one.id).join())
  return (
    <><ul ref={on} className="ws-scr-queue">{some.map((row) => {
      const is = optionOf(state, state && row.values[state.id]), facts = factsIn(box, table, row, 2), inside = <><b>{rowName(box, row.id)}</b>{facts.length ? <small>{facts.map((field) => <Value key={field.id} table={table} row={row} field={field} plain />)}</small> : null}</>
      return <li key={row.id} data-id={row.id} data-on={(picks && chosen === row.id) || undefined} style={is ? TONE[is.tone] : undefined}>
        {is && !same ? <span className="ws-scr-is">{is.label}</span> : null}
        {picks ? <button type="button" className="ws-scr-what" aria-pressed={chosen === row.id} onClick={() => pick(table.id, row.id)}>{inside}</button> : <a className="ws-scr-what" href={hrefOf(box, { of: 'row', id: row.id })}>{inside}</a>}
        {today ? null : <Due table={table} row={row} age={age} />}{who ? <Faces ids={list(row.values[who.id])} size={26} most={2} /> : null}<Next table={table} row={row} />
      </li> })}</ul><Rest table={table} many={rows.length - some.length} /></>
  )
}
/** The oldest first, from the left, with one large button each: a glance across the room is enough. */
function Tickets({ table, rows }: { table: Table; rows: Row[] }) {
  const box = useBox(), age = useAge(), { few } = usePicks(), on = useRef<HTMLUListElement>(null), some = rows.slice(0, few ? FEW : MOST), state = stateOf(table)?.field, who = whoIn(table), long = table.fields.find((one) => one.type === 'long')
  useFlow(on, some.map((one) => `${one.id}${state ? String(one.values[state.id]) : ''}`).join())
  return (
    <><ul ref={on} className="ws-scr-tickets">{some.map((row) => {
      const is = optionOf(state, state && row.values[state.id]), facts = factsIn(box, table, row, 3), more = long && String(row.values[long.id] ?? '')
      return <li key={row.id} data-id={row.id} style={is ? TONE[is.tone] : undefined}>
        <header><span>{is?.label}</span><Due table={table} row={row} age={age} /></header>
        <a href={hrefOf(box, { of: 'row', id: row.id })}><b>{rowName(box, row.id)}</b>{more ? <p>{more}</p> : null}{facts.length ? <dl>{facts.map((field) => <div key={field.id}><dt>{field.name}</dt><dd><Value table={table} row={row} field={field} plain /></dd></div>)}</dl> : null}</a>
        <footer>{who ? <Faces ids={list(row.values[who.id])} size={28} most={3} /> : null}<Next table={table} row={row} big /></footer>
      </li> })}</ul><Rest table={table} many={rows.length - some.length} /></>
  )
}

export function PickedPart({ table }: { table: Table }) {
  const box = useBox(), t = useT(), { at, from } = usePicks(), all = useAll('row'), first = useRows(from?.get(table.id) ?? ANY, from?.has(table.id) ? table : undefined)[0], row = all.find((one) => one.id === at[table.id] && !one.bin) ?? first
  if (!row) return <p className="ws-scr-empty"><MousePointer2 aria-hidden="true" />{t.pick}</p>
  const state = stateOf(table)?.field, is = optionOf(state, state && row.values[state.id]), picture = table.fields.find((one) => one.type === 'picture'), cover = picture && String(row.values[picture.id] ?? '')
  return (
    <div className="ws-scr-one" key={row.id} style={(is ? TONE[is.tone] : undefined) as CSSProperties}>
      {cover && /^(https?:|data:|\/)/.test(cover) ? <img src={cover} alt="" /> : null}
      <h3>{rowName(box, row.id)}<a href={hrefOf(box, { of: 'row', id: row.id })} aria-label={t.open} title={t.open}><ArrowUpRight aria-hidden="true" /></a></h3>
      <dl>{table.fields.slice(1).filter((one) => one !== picture).slice(0, 12).map((field) => { const Icon = FIELD_ICON[field.type]; return <div key={field.id} data-type={field.type}><dt><Icon aria-hidden="true" />{field.name}</dt><dd><Change table={table} row={row} field={field} /></dd></div> })}</dl>
      <footer><Next table={table} row={row} big /></footer>
    </div>
  )
}
