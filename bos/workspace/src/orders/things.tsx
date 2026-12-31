// origin: siso build. What is in an order, as somebody knows it: the pictures of its first things and how many more there are.
import { useMemo, type ReactNode } from 'react'
import { UserRound } from 'lucide-react'
import { pricesOf, textIn } from '../goods/list.ts'
import { useAll, useBox, useHouse, type Box } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { OrderLine } from '../base/model.ts'
import { Picture } from '../base/picture.tsx'
import { exact, numbered } from '../till/said.ts'
import './desk.css'

type Lines = readonly Pick<OrderLine, 'words' | 'count' | 'stock'>[]
/** The first picture of a thing by its row, where the table it lies in has pictures. */
export function usePictures(): (stock?: string) => string | undefined {
  const box = useBox(), tables = useAll('table'), fields = useMemo(() => new Map(tables.flatMap((one) => (one.sell?.picture ? [[one.id, one.sell.picture] as const] : []))), [tables])
  return (stock) => {
    const row = box.one('row', stock), field = row && fields.get(row.table), shown = field ? row.values[field] : undefined, first = Array.isArray(shown) ? shown[0] : shown
    return field && typeof first === 'string' ? first : field ? '' : undefined
  }
}
/** Who it is for: their letters, or a quiet mark for somebody who gave no name. */
export const Whom = ({ who, none, under }: { who: string; none: string; under?: ReactNode }) => (who ? <Two who={who} top={who} under={<span translate="no" className="notranslate">{under}</span>} /> : <span className="ws-faced"><span className="ws-sale-nobody" aria-hidden="true"><UserRound /></span><Two top={none} under={<span translate="no" className="notranslate">{under}</span>} /></span>)
// A channel is a business-named money column. Quotes show today's rates alongside the agreed price.
export function lineProduct(box: Box, one: Pick<OrderLine, 'stock' | 'words'>, base: string, currency?: string) {
  const row = box.one('row', one.stock), table = row && box.one('table', row.table)
  if (!row || !table?.sell) return
  const code = textIn(table, row, table.sell.code)
  const unit = table.fields.find(f => f.id === table.sell!.price)?.currency ?? base
  const prices = currency && unit !== currency ? [] : pricesOf(table, row, one.words, unit).slice(1)
    .filter(p => (p.own || p.less !== undefined) && (table.fields.find(f => f.id === p.field)?.currency ?? unit) === unit)
  return { code, prices }
}
/** The things of a bill or a quote under each other, each with its picture. */
export function Goods({ lines, pictures, bill }: { bill?: boolean; lines: { id: string; words: string; stock?: string; sum: string; under: string }[]; pictures: (stock?: string) => string | undefined }) {
  const box = useBox(), house = useHouse()
  return <ul className="ws-sale-lines">{lines.map(one => {
    const src = pictures(one.stock), product = lineProduct(box, one, house.currency)
    return <li key={one.id}>
      {src === undefined ? null : <Picture small {...(src ? { src } : {})} />}
      <Two top={one.words} under={<>{one.under}
        {product?.code && <span translate="no" className="ws-sale-code notranslate">{product.code}</span>}
        {!bill && product?.prices.map(p => p.cents !== undefined && <span className="ws-sale-code" key={p.id}>{p.name} · {exact(p.cents, p.currency)}</span>)}
      </>} />
      <b className="ws-sale-n">{one.sum}</b>
    </li>
  })}</ul>
}
/** Up to three pictures, then a number for the rest. Things without a picture of their own are said in words. */
export function Things({ lines, pictures }: { lines: Lines; pictures: (stock?: string) => string | undefined }) {
  const there = lines.filter((one) => one.words.trim()), shown = there.flatMap((one) => { const src = pictures(one.stock); return src ? [{ src, words: one.words, stock: one.stock! }] : [] }), first = shown.slice(0, there.length > 3 ? 2 : 3), rest = there.length - first.length
  if (!there.length) return null
  if (!first.length) return <span className="ws-sale-words">{there[0]!.words}{rest > 1 ? ` +${numbered(rest - 1)}` : ''}</span>
  return <span className="ws-sale-things" title={there.map((one) => `${numbered(one.count)} × ${one.words}`).join('\n')}>{first.map((one, n) => <Picture key={`${one.stock}${n}`} src={one.src} name={one.words} small soon />)}{rest ? <span className="ws-sale-rest">+{numbered(rest)}</span> : null}</span>
}
