// origin: a partner's screen, taken over as code and set on the box. A draft priced in its drawer: who took the goods in wrote what came and how many,
// here goes what each cost and what came off. The foot shows what will be owed. Taking it into stock keeps what was typed first, so no price is lost.
import { useState, type ReactNode } from 'react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { Buy, BuyLine, House } from '../base/model.ts'
import { inBoxes, useBoxT } from '../stock/box-say.ts'
import { eachOf } from '../stock/boxes.ts'
import { wrongIn } from './acts.ts'
import { Item, Items } from './item.tsx'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { needsRate, readExtras, typedExtras, useKnow, type Extras } from './extras.ts'
import { MoreMoney } from './more-money.tsx'
import { fill, typedCents, useT } from './say.ts'
import { sumOf } from './sums.ts'
import { useK } from './top-say.ts'
import { wrongWords } from './wrong.ts'

interface Typed { of: Buy; prices: Record<string, { price: string; off: string }>; extras: Extras }
const from = (buy: Buy, lang: House['lang']): Typed => ({ of: buy, prices: Object.fromEntries(buy.lines.map((one) => [one.id, { price: typedOf(one.price === undefined ? undefined : one.price * (one.by ?? 1), buy.currency), off: typedOf(one.off, buy.currency) }])), extras: typedExtras(buy, lang) })

export interface Pricing { /** Null when there is nothing to price here. */ boxes: ReactNode; /** The purchase as it is typed now. */ typed: Buy; total: number | null; missing: number; changed: boolean; wrong: string; /** Whether what was typed is kept now. */ keep: () => boolean }
export function usePricing(buy: Buy, on: boolean): Pricing {
  const box = useBox(), t = useT(), b = useBoxT(), k = useK(), know = useKnow(buy.day, buy.lines), house = useHouse(), [held, setHeld] = useState<Typed | null>(null), [wrong, setWrong] = useState('')
  // Somebody else's change to the same draft starts the boxes over: what they wrote is newer than what is half typed here.
  const typed = held?.of === buy ? held : from(buy, house.lang), changed = held?.of === buy, change = (part: (was: Typed) => Partial<Typed>) => { setWrong(''); setHeld((was) => { const now = was?.of === buy ? was : from(buy, house.lang); return { ...now, ...part(now) } }) }
  if (!on) return { boxes: null, typed: buy, total: null, missing: 0, changed: false, wrong: '', keep: () => true }
  let split: Omit<BuyLine, 'price' | 'off'> | undefined
  const priced = buy.lines.map(({ price: _price, off: _off, ...one }) => { const { price, off } = typed.prices[one.id] ?? { price: '', off: '' }, whole = typedCents(price, buy.currency), cents = whole === undefined ? undefined : eachOf(whole, one.by), less = typedCents(off, buy.currency); if (whole !== undefined && cents === undefined) split ??= one; return { ...one, ...(cents === undefined ? {} : { price: cents }), ...(less ? { off: less } : {}) } })
  const money = readExtras(typed.extras, buy.currency, know), lines = know.weigh(priced, money.tops, typed.extras.kg), blank = needsRate(typed.extras, know), stops = wrongIn({ lines, tops: money.tops }), set = (id: string, part: Partial<{ price: string; off: string }>) => change((was) => ({ prices: { ...was.prices, [id]: { ...(was.prices[id] ?? { price: '', off: '' }), ...part } } }))
  const keep = () => { if (!changed) return true; if (split) { setWrong(`${split.words}: ${fill(b.split, { k: formatNumber(split.by!) })}`); return false } if (blank) { setWrong(fill(k.needRate, { n: blank.words || k.plain, c: blank.money })); return false } if (stops) { setWrong(wrongWords(t, stops)); return false } box.patch('buy', buy.id, { lines, ...money }); setHeld(null); return true }
  const boxes = (
    <div className="ws-buy-pricing">
      <Items label={t.lines}>
        {buy.lines.map((line) => (
          <Item key={line.id} line={line} value={`× ${formatNumber(line.count)}`} {...(line.by ? { says: inBoxes(b, line) } : {})}>
              <span className="ws-buy-field"><span aria-hidden="true">{line.by ? b.price : t.price}</span><MoneyBox hideLabel label={fill(t.priceOf, { n: line.words })} value={typed.prices[line.id]?.price ?? ''} currency={buy.currency} onValueChange={(price) => set(line.id, { price })} /></span>
              <span className="ws-buy-field"><span aria-hidden="true">{t.perPiece}</span><MoneyBox hideLabel label={fill(t.offOf, { n: line.words })} value={typed.prices[line.id]?.off ?? ''} currency={buy.currency} onValueChange={(off) => set(line.id, { off })} /></span>
          </Item>
        ))}
      </Items>
      <MoreMoney value={typed.extras} currency={buy.currency} own={buy.currency === house.currency} know={know} lines={buy.lines} onChange={(part) => change((was) => ({ extras: { ...was.extras, ...part } }))} />
    </div>
  )
  return { boxes, typed: { ...buy, lines, ...money }, total: (stops && stops.why !== 'weight' && stops.why !== 'spread') || split ? null : sumOf({ lines, off: money.off, extra: money.extra, vat: money.vat }).all, missing: lines.filter((one) => one.price === undefined).length, changed, wrong, keep }
}
