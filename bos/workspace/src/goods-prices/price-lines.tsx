// origin: a partner's screen, taken over as code and set on the box.
// Every place a product is sold at. What a rule works out is quiet; what somebody set stands in ink, with the way back to the rule beside it.
import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { minor } from '../money/sums.ts'
import { setValue } from '../fields/values.ts'
import { Write } from '../goods/box.tsx'
import type { Price, Thing } from '../goods/list.ts'
import { DealUntil } from './deal.tsx'
import { useThingT, type ThingSaid } from '../goods/thing-words.ts'
import { useMayChange } from '../goods/use.ts'

export function PriceLines({ one }: { one: Thing }) { const h = useThingT(); return <dl className="gd-prices">{one.prices.map((each) => <PriceLine key={each.id} one={one} price={each} h={h} />)}</dl> }
function PriceLine({ one, price, h }: { one: Thing; price: Price; h: ThingSaid }) {
  const box = useBox(), house = useHouse(), may = useMayChange(), [open, setOpen] = useState(false), field = one.table.fields.find((each) => each.id === price.field)!, base = one.prices[0]!.usual ?? one.price, off = price.id !== 'price' && base && price.cents !== undefined ? Math.round((price.cents / base - 1) * 100) : undefined
  const note = price.id === 'price' ? '' : `${price.own ? h.byHand : h.byRule}${off === undefined ? '' : `, ${off ? `${Math.abs(off)}% ${off < 0 ? h.less : h.more}` : h.same}`}`, can = may(one.table, one.row, field.id)
  if (open) return <div data-open=""><dt>{price.name}</dt><dd><Write table={one.table} row={one.row} field={field} currency={house.currency} onDone={() => setOpen(false)} /></dd></div>
  return (
    <div data-own={price.own || undefined}>
      <dt>{price.name}{price.deal ? <small><DealUntil price={price} /></small> : note ? <small>{note}{price.own && can ? <> · <button type="button" onClick={() => setValue(box, one.row, field.id, undefined)}>{h.back}</button></> : null}</small> : null}</dt>
      <dd>{price.usual === undefined ? null : <s>{minor(price.usual, price.currency, price.currency === house.currency, true)}</s>}{price.cents === undefined ? '—' : minor(price.cents, price.currency, price.currency === house.currency, true)}</dd>
      {can ? <Button variant="ghost" size="icon-sm" className="gd-pencil" aria-label={`${h.edit}: ${price.name}`} title={h.edit} onClick={() => setOpen(true)}><Pencil aria-hidden="true" /></Button> : null}
    </div>
  )
}
