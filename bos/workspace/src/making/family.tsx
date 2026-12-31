// origin: siso build. All the kinds of one product in one table: names, codes, prices, what lies there and what the shop shows, typed over where they stand.
import { useState } from 'react'
import { ChevronLeft, Plus } from 'lucide-react'
import { Switch, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Fill } from '../base/fill.tsx'
import { fill } from '../base/money-say.ts'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { Picture } from '../base/picture.tsx'
import { Says } from '../base/says.tsx'
import { TypedMoney, TypedNumber, TypedText, exact } from '../base/type-over.tsx'
import { to } from '../base/words.ts'
import { kindSays } from '../goods/kinds.ts'
import { thingOf, type Thing } from '../goods/list.ts'
import { useMayChange, useThings } from '../goods/use.ts'
import { minor } from '../money/sums.ts'
import { alike } from '../shop/goods.ts'
import { codeFamily, familyRows, patchFamilyRows, repriceFamily, toggleFamilyOnline, type FamilyRowEdit } from './family.ts'
import { MatrixSheet } from './matrix.tsx'
import { useMakeT } from './words.ts'
import '../base/frame.css'
import './making.css'

export default function FamilyPage({ id }: { id?: string }) {
  const box = useBox(), house = useHouse(), t = useMakeT(), { toast } = useToast(), all = useThings(), change = useMayChange(), one = all.find((each) => each.id === id)
  useAll('row')
  const [adding, setAdding] = useState(false), [up, setUp] = useState(true), [by, setBy] = useState(5), [cents, setCents] = useState(500), [unit, setUnit] = useState<'percent' | 'amount'>('percent'), [front, setFront] = useState('')
  if (!one) return <NotHere title={t.familyEmpty} back={['goods']} backLabel={t.toProduct} />
  const { table } = one, { code, online } = table.sell!, stock = table.stock?.field, may = change(table, one.row), own = one.currency === house.currency
  const rows = one.family ? familyRows(box, table, one.family) : [one.row], kinds = rows.flatMap((row): Thing[] => { const thing = thingOf(box, house, table, row); return thing ? [thing] : [] }), title = (kinds.length > 1 && alike(kinds.map((each) => each.name))) || one.name
  const told = (n: number) => { if (n) toast({ type: 'success', title: n === 1 ? t.changed1 : fill(t.changedN, { n: formatNumber(n) }), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  const price = () => { const way = up ? 1 : -1; told(repriceFamily(box, table, rows, unit === 'percent' ? { percent: way * by } : { deltaCents: way * cents })) }
  const edit = (row: string, part: Omit<FamilyRowEdit, 'id'>) => { patchFamilyRows(box, table, [{ id: row, ...part }]) }
  return (
    <div className="ws-sheet ws-work">
      <Head title={title} line={kinds.length === 1 ? t.kinds1 : fill(t.kinds, { n: formatNumber(kinds.length) })}>{may ? <Do icon={<Plus aria-hidden="true" />} label={t.familyAdd} onClick={() => setAdding(true)} /> : null}</Head>
      <a data-up="" className="gd-back mk-back" href={to('goods', one.id)}><ChevronLeft aria-hidden="true" />{t.toProduct}</a>
      {may && kinds.length > 1 ? <div className="mk-all">
        <Says small><Fill label={t.bulkHow} said={up ? t.raise : t.lower} items={[{ id: 'up', label: t.raise }, { id: 'down', label: t.lower }]} chosen={[up ? 'up' : 'down']} onPick={(way) => setUp(way === 'up')} /> {t.prices}{' '}
          {unit === 'percent' ? <TypedNumber label={t.bulkBy} value={by} least={0.01} most={up ? 1000 : 100} onSave={setBy} /> : <TypedMoney label={t.bulkBy} value={cents} currency={one.currency} own={own} onSave={setCents} />}{' '}
          <Fill label={t.bulkIn} said={unit === 'percent' ? t.percent : one.currency} items={[{ id: 'percent', label: t.percent }, { id: 'amount', label: one.currency }]} chosen={[unit]} onPick={(next) => setUnit(next as typeof unit)} /> <button type="button" className="ws-quiet" onClick={price}>{t.bulkGo}</button></Says>
        {code ? <Says small>{t.codes} <TypedText bare label={t.codes} holder="ABC" value={front} onSave={setFront} /> <button type="button" className="ws-quiet" disabled={!front} onClick={() => told(codeFamily(box, table, rows, front))}>{t.codesGo}</button></Says> : null}
        {online ? <p><button type="button" className="ws-quiet" onClick={() => told(toggleFamilyOnline(box, table, rows, kinds.some((each) => !each.online)))}>{kinds.some((each) => !each.online) ? t.allOn : t.allOff}</button></p> : null}
      </div> : null}
      <table className="mk-kinds">
        <thead><tr><th scope="col">{t.kind}</th><th scope="col">{t.name}</th>{code ? <th scope="col">{t.code}</th> : null}<th scope="col" data-num="">{t.price}</th>{stock ? <th scope="col" data-num="">{t.stock}</th> : null}{online ? <th scope="col">{t.online}</th> : null}</tr></thead>
        <tbody>{kinds.map((each) => {
          const said = kindSays(each, all), level = each.level === undefined ? '' : exact(each.level)
          return (
            <tr key={each.id}>
              <th scope="row"><a href={to('goods', each.id)}><Picture src={each.pictures[0]} small /><span>{said}</span></a></th>
              <td data-in={t.name}>{may ? <TypedText cell wide label={`${t.name}: ${said}`} value={each.name} onSave={(name) => edit(each.id, { name })} /> : each.name}</td>
              {code ? <td data-in={t.code}>{may ? <TypedText cell bare label={`${t.code}: ${said}`} holder={t.code} value={each.code} onSave={(next) => edit(each.id, { code: next })} /> : each.code}</td> : null}
              <td data-in={t.price} data-num="">{may ? <TypedMoney cell label={`${t.price}: ${said}`} value={each.price} currency={each.currency} own={own} onSave={(priceCents) => edit(each.id, { priceCents })} /> : each.price === undefined ? t.noPrice : minor(each.price, each.currency, own, true)}</td>
              {stock ? <td data-in={t.stock} data-num="">{each.row.lots ? <a href={to('stock', 'thing', each.id)} title={t.batched}>{level}</a> : may && each.row.make?.as !== 'set' ? <TypedNumber cell label={`${t.stock}: ${said}`} value={each.level} least={-1_000_000} onSave={(n) => edit(each.id, { stock: n })} /> : level}</td> : null}
              {online ? <td data-in={t.online}><Switch label="" aria-label={`${t.online}: ${said}`} checked={each.online} disabled={!may} onCheckedChange={(next: boolean) => edit(each.id, { online: next })} /></td> : null}
            </tr>
          )
        })}</tbody>
      </table>
      {adding ? <MatrixSheet one={one} open onClose={() => setAdding(false)} /> : null}
    </div>
  )
}
