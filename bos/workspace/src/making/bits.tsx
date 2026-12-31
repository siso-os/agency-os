// origin: siso build. What the pages of Making share: where a thing is opened, how a list of names is said, and what a run takes from the shelf.
import type { ReactNode } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import type { Box } from '../base/box.ts'
import { useBox, useHouse } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { fill } from '../base/money-say.ts'
import { exact } from '../base/type-over.tsx'
import { go, to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { orderMissing, planMissing, type Shortage } from './runs.ts'
import { useMakeT } from './words.ts'
import './making.css'

/** A thing that is sold opens where it is sold; a part that is only used opens on its shelf. */
export const placeOf = (box: Pick<Box, 'one'>, row: string): string[] => (box.one('table', box.one('row', row)?.table)?.sell ? ['goods', row] : ['stock', 'thing', row])
export const ThingLink = ({ row }: { row: string }) => { const box = useBox(); return <a className="mk-name" href={to(...placeOf(box, row))}>{rowName(box, row)}</a> }
/** With its cents, in the money of the house. */
export const useCents = () => { const { currency } = useHouse(); return (cents: number) => minor(cents, currency, true, true) }
/** "Brass tube, Glass globe and 2 more". */
export const listed = (names: readonly string[], more: string, most = 2) => (names.length > most + 1 ? fill(more, { list: names.slice(0, most).join(', '), n: names.length - most }) : names.join(', '))

/** A line for each part: how much of it, its name, and at the end what there is to say about it. */
export function Parts({ label, lines }: { label: string; lines: { row: string; n: ReactNode; end?: ReactNode; short?: boolean }[] }) {
  return <ul className="mk-parts" aria-label={label}>{lines.map((one) => <li key={one.row} data-short={one.short || undefined}><span className="mk-n">{one.n}</span><ThingLink row={one.row} />{one.end === undefined ? null : <span className="mk-end">{one.end}</span>}</li>)}</ul>
}
/** What to do about parts that are not there: buy the ones that are bought, and make the ones that are made here. */
export function Missing({ short, note, due, store, who }: { short: readonly Shortage[]; note?: string | undefined; due?: string | undefined; store?: string | undefined; who?: string | undefined }) {
  const box = useBox(), t = useMakeT(), { toast } = useToast(), buys = short.filter((one) => !one.make), makes = short.filter((one) => one.make), with_ = { ...(note ? { note } : {}), ...(due ? { due } : {}) }
  const undo = { label: t.undo, onClick: () => { box.undo() } }
  const order = () => { const n = orderMissing(box, buys, with_).length; toast({ type: 'success', title: n === 1 ? t.ordered1 : fill(t.orderedN, { n }), action: { label: t.openBuying, onClick: () => go('buying') } }) }
  const first = () => { const n = planMissing(box, makes, { ...with_, ...(store ? { store } : {}), ...(who ? { who } : {}) }).length; toast({ type: 'success', title: n === 1 ? t.planned1 : fill(t.plannedN, { n }), action: undo }) }
  return !short.length ? null : <p className="mk-missing">{makes.length ? <button type="button" className="ws-quiet" onClick={first}>{t.makeFirst}</button> : null}{buys.length ? <button type="button" className="ws-quiet" onClick={order}>{t.orderMissing}</button> : null}</p>
}
/** How much of a part is there, beside how much it takes. */
export const Stands = ({ short }: { short: Shortage | undefined }) => { const t = useMakeT(); return short ? <>{short.have > 0 ? fill(t.have, { n: exact(short.have) }) : t.haveNone}</> : null }
