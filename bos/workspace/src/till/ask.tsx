// origin: siso build. What is still to be said about something before it can be sold: its weight, its price, or what it is at all.
import { useState, type FormEvent } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { Do } from '../base/do.tsx'
import type { OrderLine } from '../base/model.ts'
import { cents } from '../money/sums.ts'
import { newLine } from '../order-rules/new.ts'
import { rateOf } from '../order-rules/order.ts'
import { lineFor, type Good } from './goods.ts'
import { exact, useT } from './said.ts'
import { gramsOf, Keys, SumField } from './sum.tsx'

export type Asked = { good?: Good; price: boolean; weight: boolean }
export function Ask({ asked: { good, price, weight }, currency, rate, onDone }: { asked: Asked; currency: string; rate: string; onDone: (line?: OrderLine) => void }) {
  const t = useT(), [name, setName] = useState(''), [kilos, setKilos] = useState(''), [sum, setSum] = useState(''), [at, setAt] = useState<'weight' | 'price'>(weight ? 'weight' : 'price')
  const grams = gramsOf(kilos), each = price ? cents(sum, currency) : good?.price ?? 0, ready = (!weight || grams > 0) && each > 0 && (!!good || !!name.trim())
  const [value, set, unit] = at === 'weight' ? [kilos, setKilos, 'kg'] as const : [sum, setSum, currency] as const
  const keep = (event: FormEvent) => { event.preventDefault(); if (ready) onDone(good ? lineFor(good, weight ? grams / 1000 : 1, each) : newLine({ words: name.trim(), count: 1, price: each }, rateOf(rate))) }
  return (
    <form className="ws-till-ask" onSubmit={keep} onFocus={(event) => { const { id } = event.target; if (id === 'ws-till-kilos') setAt('weight'); if (id === 'ws-till-price') setAt('price') }}>
      <button type="button" className="ws-quiet" onClick={() => onDone()}><ArrowLeft aria-hidden="true" />{t.back}</button>
      {good ? <h1>{good.name}</h1> : <div className="ws-till-field"><label htmlFor="ws-till-name">{t.name}</label><span><input id="ws-till-name" autoFocus value={name} autoComplete="off" onChange={(event) => setName(event.target.value)} /></span></div>}
      {weight ? <SumField id="ws-till-kilos" label={t.weight} unit="kg" value={kilos} onValue={setKilos} start /> : null}
      {price ? <SumField id="ws-till-price" label={weight || good?.weighed ? `${t.price}, ${t.kilo}` : t.price} unit={currency} value={sum} onValue={setSum} start={!!good && !weight} /> : null}
      <Keys value={value} onValue={set} unit={unit} />
      <footer><Do type="submit" icon={<Plus aria-hidden="true" />} label={ready && weight ? `${t.addIt} · ${exact(Math.round(each * grams / 1000), currency)}` : t.addIt} disabled={!ready} /></footer>
    </form>
  )
}
