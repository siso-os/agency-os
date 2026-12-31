// origin: siso build. Every product that is made of parts: how many there are, what one costs, and what is left of its price.
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { Two } from '../base/list.tsx'
import type { Row } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { Says } from '../base/says.tsx'
import { TypedMoney, exact } from '../base/type-over.tsx'
import { go } from '../base/words.ts'
import { pictureOf } from '../buying/find.ts'
import { listed, placeOf, useCents } from './bits.tsx'
import { marginOf, type Margin } from './cost.ts'
import { freeOfRow, setFree } from './recipe.ts'
import { useMakeT } from './words.ts'

type T = ReturnType<typeof useMakeT>
interface Line { row: Row; name: string; sum: Margin; left: number | undefined }
/** "Made ahead · 3 parts · 25 min". */
const howSays = (t: T, { make }: Row) => [make!.as === 'set' ? t.set : t.ahead, make!.parts.length === 1 ? t.parts1 : fill(t.partsN, { n: make!.parts.length }), make!.minutes ? fill(t.min, { n: exact(make!.minutes) }) : ''].filter(Boolean).join(' · ')

export function Products({ rows, costs }: { rows: Row[]; costs: boolean }) {
  const box = useBox(), house = useHouse(), t = useMakeT(), cents = useCents(), owner = box.one('person', box.me)?.access === 'owner', wage = house.making?.wage
  if (!rows.length) return <Nothing scene="reading-room" title={t.noRecipes} line={t.noRecipesLine} under />
  // What loses money stands first, then what nobody can tell, then the least that is left.
  const place = ({ sum }: Line) => (sum.underwater ? -2 : !sum.known ? -1 : (sum.percent ?? 101))
  const all = rows.map((row): Line => ({ row, name: rowName(box, row.id), sum: marginOf(box, row), left: row.make!.as === 'set' ? setFree(box, row) : freeOfRow(box, row.id) })).sort((a, z) => (costs ? place(a) - place(z) : 0) || a.name.localeCompare(z.name))
  const left = ({ row, left: n }: Line) => (n === undefined ? '' : fill(row.make!.as === 'set' ? t.sellable : t.shelf, { n: exact(n) }))
  const columns: DeskColumn<Line>[] = [
    { id: 'thing', header: t.thing, value: (one) => one.name, cell: (one) => <Two picture={pictureOf(box, one.row.id)} top={one.name} under={howSays(t, one.row)} /> },
    { id: 'left', header: t.left, sortable: true, phone: 'line', value: (one) => one.left ?? -1, cell: (one) => <span className="mk-soft">{left(one)}</span> },
    ...(costs ? [{ id: 'cost', header: t.costs, numeric: true, sortable: true, phone: 'named' as const, value: (one) => (one.sum.known ? one.sum.cost ?? 0 : -1), cell: (one) => (one.sum.known ? cents(one.sum.cost ?? 0) : <span className="mk-two"><span>{t.noCost}</span><small>{listed(one.sum.missing.map((id) => rowName(box, id)), t.and)}</small></span>) } satisfies DeskColumn<Line>] : []),
    { id: 'price', header: t.price, numeric: true, sortable: true, value: (one) => one.sum.price ?? -1, cell: (one) => (one.sum.price === undefined ? <span className="mk-soft">{t.noPrice}</span> : cents(one.sum.price)), phone: costs ? 'named' as const : 'end' as const },
    ...(costs ? [{ id: 'earns', header: t.earns, numeric: true, sortable: true, phone: 'end', value: (one) => one.sum.left ?? -1e12, cell: (one) => (one.sum.left === undefined ? '' : <span className="mk-two" data-bad={one.sum.underwater || undefined}><span>{cents(one.sum.left)}</span>{one.sum.percent === undefined ? null : <small>{Math.round(one.sum.percent)}%</small>}</span>) } satisfies DeskColumn<Line>] : []),
  ]
  return (
    <section className="mk-view">
      {costs && owner ? <Says small>{t.wage1} <TypedMoney label={t.wageLabel} value={wage || undefined} holder={t.wageNot} currency={house.currency} own onSave={(next) => box.patch('house', 'house', { making: next > 0 ? { ...house.making, wage: next } : {} })} />. {t.taxLine}</Says> : null}
      <DataTable<Line> label={t.products} rows={all} columns={columns} openIn="thing" rowKey={(one) => one.row.id} columnFilters={false} memoryKey={false} maxHeight="none" pageSize={50} state="ready" onOpen={(one) => go(...placeOf(box, one.row.id))} />
    </section>
  )
}
