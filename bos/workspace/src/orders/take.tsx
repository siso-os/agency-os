// origin: siso build. Taking money: how much stands there already, so it is one press on how they pay and one to take it. Giving money
// back is the same page the other way round. For an order, and for an invoice in `money/`.
import { useState } from 'react'
import { ArrowLeft, ArrowLeftRight, Banknote, CreditCard, Ellipsis } from 'lucide-react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { Marked } from '../base/marked.tsx'
import { newId, type PayWay } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { cents } from '../money/sums.ts'
import { exact, typedSum } from '../till/said.ts'
import { isKept, pay, WAYS, onBill, potFor, stopSays } from '../order-rules/door.ts'
import { wayWords } from '../order-rules/api.ts'
import { fill, useT } from './said.ts'
import { late } from '../base/late.ts'
import { useT as useProof } from '../proof/say.ts'
import './orders.css'

const PartsForm = late(() => import('../proof/parts.tsx').then((all) => ({ default: all.PartsForm })))

const MARK = { cash: Banknote, card: CreditCard, transfer: ArrowLeftRight, other: Ellipsis }
const DRAWN_PAY: Partial<Record<PayWay, string>> = { card: 'payCard', transfer: 'payTransfer' }
export function Take({ on, back = false, beside, first, onDone }: { /** So much is proposed: a part that comes before the rest. */ first?: number; /** Taken from a page of something else: it goes on there. */ onDone?: () => void; on: { order?: string; bill?: string }; back?: boolean; /** In a panel over the page it belongs to. */ beside?: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), pot = (useAll('payment'), potFor(box, on)), bill = box.one('bill', on.bill), /** An invoice asks for its own; whoever pays more of the order may. */ asks = pot ? (bill ? onBill({ bill: () => pot }, bill).left : pot.owes) : 0, most = pot ? (back ? pot.spare || pot.paid : asks) : 0, [typed, setTyped] = useState<string | undefined>(() => (first && pot && first < pot.owes ? typedSum(first, pot.currency) : undefined)), [way, setWay] = useState<PayWay>(), [why, setWhy] = useState(''), [id] = useState(newId), [several, setSeveral] = useState(false), proof = useProof()
  const home = on.order ? ['orders', on.order] : ['money', on.bill]
  if (!pot) return <NotHere bare={beside} title={t.gone} back={on.order ? ['orders'] : ['money']} backLabel={on.order ? t.back : t.toBill} />
  const { currency } = pot, sum = (n: number) => exact(n, currency), amount = typed === undefined ? most : cents(typed, currency), rest = (amount > asks ? pot.owes : asks) - amount, names = wayWords(house.lang), shown = typed ?? (most ? typedSum(most, currency) : ''), wrong = back ? amount > pot.paid : false
  const half = Math.round(most / 2), keep = () => { if (!way) return; const done = pay(box, { id, ...on, way, amount, back, why }); if (typeof done === 'string') toast({ type: 'error', title: stopSays(done, house.lang) }); else { if (onDone) onDone(); else go(...home); void isKept(box).then((kept) => { if (kept) toast({ type: 'success', title: fill(back ? t.gave : t.took, { sum: sum(amount) }) }) }) } }
  const who = pot.order?.who ?? pot.bills[0]?.who ?? '', number = <span translate="no" className="notranslate">{bill?.number || (pot.order ? `${t.order} ${pot.order.number}` : pot.bills[0]?.number)}</span>, says = wrong ? stopSays(pot.paid ? 'more' : 'nothing', house.lang) : !way ? t.pickWay : back || !amount ? null : rest > 0 ? fill(t.after, { sum: sum(rest) }) : rest < 0 ? fill(t.tooMuch, { sum: sum(-rest) }) : t.settled
  const form = several && !back ? <div className="ws-ord-take">{who ? <Two who={who} top={who} under={number} /> : <Two top={number} />}<PartsForm on={on} owes={asks} currency={currency} onDone={onDone ?? (() => go(...home))} /></div> : (
    <form className="ws-ord-take" onSubmit={(event) => { event.preventDefault(); keep() }}>
      {who ? <Two who={who} top={who} under={number} /> : <Two top={number} />}
      <label><span>{t.amount}</span><span className="ws-ord-sum"><input inputMode="decimal" value={shown} placeholder="0" aria-label={t.amount} onChange={(event) => setTyped(event.target.value)} /><i>{currency}</i></span></label>
      {most > 1 ? <div className="ws-ord-parts-of" role="group" aria-label={t.amount}><button type="button" aria-pressed={amount === most} onClick={() => setTyped(undefined)}>{t.whole} <b>{sum(most)}</b></button><button type="button" aria-pressed={amount === half} onClick={() => setTyped(typedSum(half, currency))}>{t.half} <b>{sum(half)}</b></button></div> : null}
      <fieldset><legend>{back ? t.howBack : t.how}</legend><div>{WAYS.map((one) => { const Mark = MARK[one], drawn = DRAWN_PAY[one]; return <button key={one} type="button" aria-pressed={way === one} onClick={() => setWay(one)}>{drawn ? <Marked id={drawn} icon={<Mark aria-hidden="true" />} size={22} quiet={way !== one} /> : <Mark aria-hidden="true" />}<span>{names[one]}</span></button> })}</div></fieldset>
      {back ? <Field label={t.why}>{(part) => <Input {...part} value={why} autoComplete="off" placeholder={t.whyHint} onChange={(event) => setWhy(event.target.value)} />}</Field> : null}
      {!back && most > 1 ? <button type="button" className="ws-quiet" onClick={() => setSeveral(true)}><Marked id="paySplit" icon={null} size={18} quiet />{proof.inParts}</button> : null}
      <p className="ws-ord-after" data-wrong={wrong || undefined} role="status">{says}</p>
      <ActionFoot stick><Button type="submit" disabled={!way || !amount || wrong}>{fill(back ? t.giveSum : t.takeSum, { sum: sum(amount) })}</Button></ActionFoot>
    </form>
  )
  // Beside the order it stands in the panel, which brings its own name and its own way out.
  return beside ? form : <div className="ws-sheet"><Head title={back ? t.give : t.take} /><a data-up="" className="ws-ord-up" href={to(...home)}><ArrowLeft aria-hidden="true" />{on.order ? t.toOrder : t.toBill}</a>{form}</div>
}
