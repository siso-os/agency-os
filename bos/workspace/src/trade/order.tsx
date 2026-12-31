// origin: siso build. On an order of somebody who buys all year: which of their addresses it goes to, and what of it is due next when it is paid in parts.
import { useState } from 'react'
import { CopyText } from '@siso-blocks/bos'
import { Drawer, SearchSelect } from '@siso-blocks/bos/desk'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { rowName } from '../base/links.ts'
import { to } from '../base/words.ts'
import { sidesOf } from './offset.ts'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { sumOf } from '../order-rules/order.ts'
import { stopSays } from '../order-rules/say.ts'
import { isAsked } from './acts.ts'
import { aheadOf, isPassed, mayPass, passed } from './ahead.ts'
import { useFirmT } from './firm-say.ts'
import { FirmForm } from './firm.tsx'
import { lacks } from './kind.ts'
import { buyerOf, priceFor } from './price.ts'
import { shortDay } from '../debts/say.ts'
import { inDays } from '../money/sums.ts'
import { exact, numbered } from '../till/said.ts'
import { depositLeft, nextPart, standOf } from './parts.ts'
import { fill, useT } from './say.ts'
import './trade.css'

export function Where({ order, set, open }: { order: Order; set: (part: Partial<Order>) => void; open: boolean }) {
  const box = useBox(), t = useT(), places = (order.row && !order.placed && buyerOf(box, order.row)?.places) || [], now = places.find((one) => one.place === order.place && (!one.who || one.who === order.to?.name)) ?? places.find((one) => one.place === order.place)
  if (!open || !places.length) return order.place && !order.placed ? <p className="ws-ord-line"><span>{t.where}</span><b><CopyText text={order.place} /></b>{order.to?.name ? <span>{fill(t.receives, { name: order.to.name ?? '' })}</span> : null}</p> : null
  return <div className="ws-trade-where"><SearchSelect label={t.where} placeholder={t.whereNone} value={now?.id ?? null} onValueChange={(id) => { const one = places.find((each) => each.id === id); set(one ? { place: one.place, to: { name: one.who ?? one.name, ...(one.phone ? { phone: one.phone } : {}) } } : { place: undefined, to: undefined }) }} options={places.map((one) => ({ value: one.id, label: one.name, hint: one.place }))} />{order.place ? <p className="ws-trade-soft">{order.place}{order.to?.name ? `. ${fill(t.receives, { name: order.to.name ?? '' })}` : ''}</p> : null}</div>
}
/** Under what is open on it: what comes next, and each part with what is still to come. */
export function Due({ order, owes, paid }: { order: Order; owes: number; paid: number }) {
  const t = useT(), { currency } = useHouse(), v = (n: number) => exact(n, order.currency || currency), today = inDays(0), first = depositLeft(order, paid), next = order.parts && owes > 0 ? nextPart(order.parts, owes) : undefined
  if (!order.parts?.length) return first ? <p>{fill(t.depositLeft, { sum: v(first) })}</p> : null
  return <div className="ws-trade-due">{next ? <p data-late={next.on < today || undefined}>{fill(next.on < today ? t.nextLate : t.next, { sum: v(next.left), day: shortDay(next.on) })}</p> : null}<ol aria-label={t.parts}>{standOf(order.parts, owes).map((one, n) => <li key={n} data-paid={!one.left || undefined}><span>{fill(t.partN, { n: numbered(n + 1) })}<small>{shortDay(one.on)}</small></span><span>{v(one.cents)}<small>{one.left ? (one.left < one.cents ? fill(t.partLeft, { sum: v(one.left) }) : '') : t.partPaid}</small></span></li>)}</ol></div>
}
/** On a purchase: whoever sold it to us buys from us as well, so both sides are read from there too. */
export function BothSides({ seller, className }: { seller: string | undefined; className: string }) {
  const box = useBox(), t = useT(), { currency } = useHouse(); useAll('order'); useAll('payment'); useAll('bill')
  const buyer = useAll('buyer').find((one) => !!seller && (one.seller === seller || one.id === seller)), theirs = buyer ? sidesOf(box, buyer.id, seller!, currency).theirs : 0
  return buyer && theirs > 0 ? <p className={className}>{fill(t.alsoBuys, { name: rowName(box, buyer.id), sum: exact(theirs, currency) })} <a className="ws-trade-both" href={to('customers', buyer.id, 'setoff')}>{t.seeOffset}</a></p> : null
}
/** What a line costs them today, where that is something else than what they saw when they sent it in. */
export const movedTo = (box: ReturnType<typeof useBox>, order: Order, line: Order['lines'][number]): number | undefined => { const saw = isAsked(order) ? order.saw?.prices[line.id] : undefined, now = saw === undefined ? undefined : priceFor(box, order.row, line.stock); return now !== undefined && now !== saw ? now : undefined }
/** What stands before the next step: a dealer's order that waits for a yes, a firm nobody can bill yet, a part ahead that is not here. */
export function Before({ order }: { order: Order }) {
  const box = useBox(), t = useFirmT(), { lang } = useHouse(), me = useMe(), people = usePeople(), { toast } = useToast(), [open, setOpen] = useState<'firm' | 'pass'>(), [why, setWhy] = useState(''), v = (n: number) => exact(n, order.currency)
  const stands = order.state !== 'cancelled' && order.state !== 'over', asked = isAsked(order), moved = order.lines.filter((one) => movedTo(box, order, one) !== undefined), missing = stands && lacks(box, order.row).length > 0, ahead = stands && order.state !== 'draft' ? aheadOf(box, order) : undefined, through = !!ahead && isPassed(order, ahead.need)
  const pass = () => { if (!why.trim() || !ahead) return; box.quietly(() => { box.patch('order', order.id, { passed: passed(box.me, why, ahead.need) }) }); setOpen(undefined); setWhy(''); void box.settled().then((done) => { if (done.state === 'refused') toast({ type: 'error', title: stopSays('ahead', lang) }) }) }
  if (!asked && !missing && !ahead && !order.passed) return null
  return <div className="ws-trade-before">
    {asked ? <p role="status"><b>{t.o_waits}</b>{moved.length ? <> <span data-moved="">{t.o_moved} {fill(t.o_all, { was: v(sumOf(order).all), now: v(sumOf({ ...order, lines: order.lines.map((one) => ({ ...one, price: movedTo(box, order, one) ?? one.price })) }).all) })}</span></> : null}</p> : null}
    {missing ? <p role="status"><span>{t.firstFirm}</span> <button type="button" className="ws-quiet" onClick={() => setOpen('firm')}>{t.write}</button></p> : null}
    {ahead ? <p role="status">{ahead.left ? <span>{fill(t.a_left, { left: v(ahead.left), need: v(ahead.need) })}{through ? '' : mayPass(box, me) ? <> <button type="button" className="ws-quiet" aria-expanded={open === 'pass'} onClick={() => setOpen(open === 'pass' ? undefined : 'pass')}>{t.a_pass}</button></> : ` ${t.a_ask}`}</span> : <span>{fill(t.a_ok, { need: v(ahead.need) })}</span>}</p> : null}
    {open === 'pass' ? <form className="ws-trade-reason" onSubmit={(event) => { event.preventDefault(); pass() }}><Input aria-label={t.a_passWhy} placeholder={t.a_passWhy} autoFocus autoComplete="off" value={why} onChange={(event) => setWhy(event.target.value)} /><Button type="submit" disabled={!why.trim()}>{t.a_pass}</Button></form> : null}
    {order.passed ? <p>{fill(t.a_passed, { name: people.get(order.passed.by)?.name ?? '', why: order.passed.why })}</p> : null}
    <Drawer open={open === 'firm'} onClose={() => setOpen(undefined)} title={t.firm} closeLabel={t.shut}>{open === 'firm' && order.row ? <FirmForm row={order.row} onDone={() => setOpen(undefined)} /> : null}</Drawer>
  </div>
}
