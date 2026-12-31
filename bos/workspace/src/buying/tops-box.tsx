// origin: siso build. The costs on top of a purchase, written. One plain sum as long as that is all there is to say; or each by itself: what for, how much, in which
// money, and what it is shared out by. A cost by weight asks what one of each thing weighs, and one in another money shows the rate it is counted at.
import { Plus, X } from 'lucide-react'
import { Button, Field, Input, SegmentedControl, Select } from '@siso-blocks/bos/ui'
import { newId, type BuyLine, type BuyTop } from '../base/model.ts'
import { atHome, MONEYS } from '../pay/abroad.ts'
import { MoneyBox } from '../base/money-box.tsx'
import type { Extras, Know } from './extras.ts'
import { day as daySays, fill, sum, typedCents, typedCount, useT } from './say.ts'
import { useK } from './top-say.ts'
import { perOf, rateFor, typedRate, type TypedTop } from './tops.ts'
import './tops.css'

export type Weighed = Pick<BuyLine, 'id' | 'words'>
export function Costs({ value, onChange, currency, know, lines }: { value: Extras; onChange: (part: Partial<Extras>) => void; currency: string; know: Know; lines: readonly Weighed[] }) {
  const t = useT(), k = useK(), list = value.tops
  const plain: TypedTop = { id: 'extra', words: '', amount: value.extra, by: 'value', money: currency }, fresh = (): TypedTop => ({ id: newId(), words: '', amount: '', by: 'value', money: currency })
  if (!list) return <div className="bt-plain"><MoneyBox label={t.extra} value={value.extra} currency={currency} onValueChange={(extra) => onChange({ extra })} /><button type="button" className="ws-quiet" onClick={() => onChange({ tops: [plain] })}>{k.more}</button></div>
  const set = (id: string, part: Partial<TypedTop>) => onChange({ tops: list.map((one) => (one.id === id ? { ...one, ...part } : one)) }), drop = (id: string) => { const left = list.filter((one) => one.id !== id); onChange(left.length ? { tops: left } : { tops: null, extra: '' }) }
  const weighs = list.some((one) => one.by === 'weight') && lines.length > 0, moneys = [...new Set([currency, ...list.map((one) => one.money), ...know.rates.map((one) => one.currency), ...MONEYS])]
  return (
    <section className="bt-tops" aria-label={t.extra}>
      <h4>{t.extra}</h4>
      <ul>{list.map((one) => (
        <li key={one.id}>
          <Field label={k.what}>{(props) => <Input {...props} value={one.words} maxLength={100} placeholder={k.whatHint} onChange={(event) => set(one.id, { words: event.target.value })} />}</Field>
          <MoneyBox label={k.amount} value={one.amount} currency={one.money} onValueChange={(amount) => set(one.id, { amount })} />
          {currency === know.home ? <label className="bt-by"><span>{k.money}</span><Select className="ws-box" value={one.money} onChange={(event) => { const money = event.target.value; const { rate: _rate, per: _per, on: _on, ...rest } = one; onChange({ tops: list.map((each) => (each.id === one.id ? { ...rest, money } : each)) }) }}>{moneys.map((each) => <option key={each}>{each}</option>)}</Select></label> : null}
          <div className="bt-by"><span aria-hidden="true">{k.by}</span><SegmentedControl label={k.by} value={one.by} onValueChange={(by) => set(one.id, { by: by as BuyTop['by'] })} options={[{ value: 'value', label: k.value }, { value: 'count', label: k.count }, { value: 'weight', label: k.weight }]} /></div>
          <Button variant="ghost" size="icon" aria-label={fill(k.drop, { n: one.words || k.plain })} onClick={() => drop(one.id)}><X aria-hidden="true" /></Button>
          {one.money === know.home ? null : <At one={one} know={know} set={(part) => set(one.id, part)} />}
        </li>
      ))}</ul>
      <Button variant="ghost" size="sm" onClick={() => onChange({ tops: [...list, fresh()] })}><Plus aria-hidden="true" />{k.add}</Button>
      {weighs ? <div className="bt-kg"><p>{k.weighs}</p>{lines.map((line) => <label key={line.id}><span>{line.words}</span><Input aria-label={fill(k.kgOf, { n: line.words })} inputMode="decimal" autoComplete="off" value={value.kg[line.id] ?? know.kg(line.id) ?? ''} aria-invalid={!typedCount(value.kg[line.id] ?? know.kg(line.id) ?? '') || undefined} onChange={(event) => onChange({ kg: { ...value.kg, [line.id]: event.target.value.replace(/[^\d.,]/g, '') } })} /></label>)}</div> : null}
    </section>
  )
}
/** The rate a cost is counted at, whose it is, and what the cost comes to in ours. */
function At({ one, know, set }: { one: TypedTop; know: Know; set: (part: Partial<TypedTop>) => void }) {
  const k = useK(), rate = rateFor(one, know), cents = typedCents(one.amount, one.money), typed = one.rate !== undefined || !rate, per = one.per ?? rate?.per ?? perOf(know.home), [a, b] = per === 'ours' ? [know.home, one.money] : [one.money, know.home]
  return (
    <div className="bt-at">
      {typed ? <Field label={fill(k.rate, { a, b })}>{(props) => <Input {...props} inputMode="decimal" value={one.rate ?? ''} onChange={(event) => set({ rate: event.target.value, per, on: know.day })} />}</Field> : null}
      <p>{rate ? typed ? null : <>{know.says(rate)}. {fill(k.rateOn, { d: daySays(rate.from) })}. </> : fill(k.noRate, { c: one.money })}{rate && cents ? fill(k.isWorth, { v: sum(atHome(cents, know.home, rate), know.home, true) }) : null} {typed ? null : <button type="button" className="ws-quiet" onClick={() => set({ rate: typedRate(rate.rate, know.lang), per: rate.per, on: know.day })}>{k.other}</button>}</p>
    </div>
  )
}
