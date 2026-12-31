// origin: siso build. One bill beside the list: who it is for and what is still to pay, what was sold, one tap for how they pay, and at the foot the print
// and the return.
import { lineColour, returned, standing, sumOf, wayWords, worthOfLine } from '../order-rules/api.ts'
import { billFor, mayBill, linesOf, takeAll, type Sale, stopSays } from '../order-rules/door.ts'
import { useState } from 'react'
import { Printer } from 'lucide-react'
import { Chips, Fold, MoreMenu } from '@siso-blocks/bos/desk'
import { CopyText, useNow } from '@siso-blocks/bos'
import { Button, buttonVariants, useToast } from '@siso-blocks/bos/ui'
import { ThingFoot } from '../base/thing-foot.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import type { PayWay } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { day } from '../base/money-say.ts'
import { buyersOf } from '../customers/who.ts'
import { dialOf } from '../base/phones.ts'
import { dayKey } from '../fields/values.ts'
import { Amount } from '../till/fold.tsx'
import { exact, fill, numbered } from '../till/said.ts'
import { useDrawer } from '../till/use.ts'
import { cameThrough, useDesk } from './desk-words.ts'
import { Goods, usePictures, Whom } from './things.tsx'

const WAYS = ['cash', 'transfer', 'card', 'other'] as const
export function BillOpen({ sale }: { sale: Sale }) {
  const box = useBox(), t = useDesk(), { lang } = useHouse(), people = usePeople(), { toast } = useToast(), drawer = useDrawer(), pictures = usePictures(), today = dayKey(useNow(60_000)), names = wayWords(lang), { pot } = sale, { currency, order } = pot, sum = (n: number) => exact(n, currency), on = sale.of === 'order' ? { order: sale.id } : { bill: sale.id }
  const [way, setWay] = useState<PayWay>('cash'), [split, setSplit] = useState<Partial<Record<PayWay, number>>>({}), typed = WAYS.reduce((n, each) => n + (split[each] ?? 0), 0), amount = typed || pot.owes, over = typed > pot.owes
  const off = order ? sumOf(order).off : 0, back = order ? returned(order).all : 0, tax = order && !order.taxIn ? sumOf(order).tax : 0, buyer = sale.row ? buyersOf(box).find((one) => one.id === sale.row) : undefined, mayReturn = !!order && order.state === 'over' && standing(order) !== 'back', bill = pot.bills[0], why = order?.back?.at(-1)?.why
  const record = () => { const stop = takeAll(box, on, typed ? WAYS.map((each) => ({ way: each, amount: split[each] ?? 0 })) : [{ way, amount: pot.owes }], drawer?.currency === currency ? drawer.id : undefined); if (stop) toast({ type: 'error', title: stopSays(stop, lang) }); else { setSplit({}); toast({ type: 'success', title: fill(t.tookIt, { sum: sum(amount), n: sale.number }) }) } }
  const line = [day(dayKey(sale.at)), cameThrough(box, order, sale.channel, lang), people.get(sale.whose)?.name].filter(Boolean).join(' · ')
  return (
    <div className="ws-sale-one">
      <header><Whom who={sale.who} none={t.walkIn} under={line} /><p className="ws-sale-big"><strong>{sum(pot.owes || pot.worth)}</strong><span data-tone={pot.owes ? (sale.due && sale.due < today ? 'late' : 'warn') : undefined}>{pot.owes ? [t.left, sale.due ? fill(sale.due < today ? t.wasDue : t.dueBy, { day: day(sale.due) }) : ''].filter(Boolean).join(', ') : t.paid}</span></p></header>
      <Goods bill pictures={pictures} lines={linesOf(sale).map((one) => ({ id: one.id, words: [one.words, order && lineColour(order, one)].filter(Boolean).join(' · '), ...('stock' in one && one.stock ? { stock: one.stock } : {}), sum: sum(worthOfLine(one)), under: [fill(t.perOne, { n: numbered(one.count), sum: sum(one.price) }), 'note' in one ? one.note : ''].filter(Boolean).join(' · ') }))} />
      <dl className="ws-sale-sums">
        {off ? <div><dt>{t.less}</dt><dd>− {sum(off)}</dd></div> : null}
        {back ? <div><dt>{t.returns}</dt><dd>− {sum(back)}</dd></div> : null}
        {tax ? <div><dt>{t.tax}</dt><dd>{sum(tax)}</dd></div> : null}
        <div data-main=""><dt>{t.total}</dt><dd>{sum(pot.worth)}</dd></div>
        <div><dt>{t.got}</dt><dd>{sum(pot.paid)}</dd></div>
      </dl>
      {why ? <p className="ws-sale-soft">{fill(t.whyBack, { why })}</p> : null}
      {pot.owes ? <section className="ws-sale-pay">
        <h3>{t.howPay}</h3>
        <Chips label={t.paying} value={typed ? '' : way} onValueChange={(next) => { setWay((next || way) as PayWay); setSplit({}) }} options={WAYS.map((value) => ({ value, label: names[value] }))} />
        <Fold title={t.several}><div className="ws-sale-split">{WAYS.map((each) => <Amount key={each} label={names[each]} value={split[each] ?? 0} currency={currency} empty onValue={(n) => setSplit((was) => ({ ...was, [each]: n }))} />)}</div></Fold>
        {over ? <p role="alert" className="ws-sale-debt">{t.over}</p> : null}
        <Button className="ws-sale-go" disabled={over} onClick={record}>{fill(t.record, { sum: sum(amount) })}</Button>
      </section> : pot.spare ? <section className="ws-sale-pay"><p><b>{t.toGive}</b><b className="ws-sale-warn">{sum(pot.spare)}</b></p><Button className="ws-sale-go" variant="outline" onClick={() => go('orders', sale.id, 'give')}>{t.give}</Button></section> : null}
      {buyer?.phone || buyer?.email || order?.place || order?.note || sale.row ? <div className="ds-folds"><Fold title={t.person} says={buyer?.phone || buyer?.email || order?.place?.split('\n')[0] || sale.who || t.walkIn}><div className="ws-sale-person">{buyer?.phone ? <CopyText text={buyer.phone}><a href={`tel:${dialOf(buyer.phone)}`}>{buyer.phone}</a></CopyText> : null}{buyer?.email ? <CopyText text={buyer.email}><a href={`mailto:${buyer.email}`}>{buyer.email}</a></CopyText> : null}{order?.place ? <p><CopyText text={order.place} /></p> : null}{order?.note ? <p>{order.note}</p> : null}{sale.row ? <a href={to('customers', sale.row)}>{t.page}</a> : null}</div></Fold></div> : null}
      <ThingFoot>
        <MoreMenu label={t.more} items={[order && { id: 'whole', label: t.whole, onSelect: () => go('orders', sale.id) }, bill ? { id: 'bill', label: t.invoice, onSelect: () => go('money', bill.id) } : order && mayBill(pot) && { id: 'make', label: t.makeInvoice, onSelect: () => go('money', box.put('bill', billFor(box, order)).id) }]} />
        <a className={buttonVariants({ variant: 'outline' })} href={to('print', sale.of, sale.id)}><Printer aria-hidden="true" />{t.print}</a>
        {mayReturn ? <Button variant="outline" onClick={() => go('orders', 'bills', sale.id, 'return')}>{t.giveBack}</Button> : null}
      </ThingFoot>
    </div>
  )
}
