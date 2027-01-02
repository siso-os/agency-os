// origin: siso build. One order on its own page: what they want and what it comes to, what is paid, what happened, and the one thing to do
// next as the filled button. A draft is written straight on the page; once confirmed, its prices stay.
import {
  diffOrderEdit, lineColour, priceStop, reviewOf, supplierAsk, ROAD, isFilled, nextOf, rateOf, returned, standing, sumOf,
  wasPromised, type Stop, shelved, standWords, wayWords,
} from '../order-rules/api.ts'
import {
  isLate, billFor, isShort, mayBill, turnBack, newLine, nextFor, heldIn, isWaiting, standingIn, tillOf,
  salesOf, stopSays,
} from '../order-rules/door.ts'
import { shortDay } from '../debts/say.ts'
import { useStockWords } from '../stock/stock-words.ts'
import { Bench, countTable, useBench, useHandover } from './bench.tsx'
import { Sold } from './sold.tsx'
import { useSupplierWords } from './supplier-words.ts'
import { usePos } from '../till/pos-words.ts'
import { useState, type ReactNode } from 'react'
import { ArrowLeft, Ban, ChevronDown, ClipboardCheck, Check, FileText, HandCoins, Package, PackageCheck, PackagePlus, PencilLine, Plus, Printer, ScanLine, Receipt, Send, Trash2, Truck, Undo2, UserRound, IdCard, UserRoundPlus, UsersRound, X } from 'lucide-react'
import { ContactFace } from '../base/bust.tsx'
import { ActionFoot, Drawer, MoreMenu, PhoneCardList, usePhone, type MoreItem } from '@siso-blocks/bos/desk'
import { Button, DateBox, Field, getLocale, Input, intlLocale, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { WhoDid } from '../agents/who-did.tsx'
import { Do } from '../base/do.tsx'
import { AfterOrder } from '../after/on-order.tsx'
import { OnOrder } from '../deliver/on-order.tsx'
import { CameFrom } from '../came/on-order.tsx'
import { Glyph } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import { callsOff, limitsOf } from '../roles/api.ts'
import { typedOf } from '../base/money-box.tsx'
import type { Off, Order, OrderLine, OrderState, Payment } from '../base/model.ts'
import { EditName, Faces, Head, Tag } from '../base/parts.tsx'
import { PickList, Pop, type Pickable } from '../base/pop.tsx'
import { Reasons, useReason } from '../proof/reason.tsx'
import type { Because } from '../proof/reasons.ts'
import { go, to, when, words } from '../base/words.ts'
import { Picture } from '../base/picture.tsx'
import { pendingBalance } from '../trade/credit.ts'
import { overLimit } from '../debts/limit.ts'
import { askSays, overSays } from '../debts/limit-say.ts'
import { Went } from '../print/went.tsx'
import { lettersOf } from '../print/letters.ts'
import { FromSigned } from '../retainer/from-signed.tsx'
import { knownTo } from '../money/known.tsx'
import { cents, inDays, major, rate } from '../money/sums.ts'
import { applyPromo, buyerOf, promoWhyText, recut } from '../goods-prices/promos.ts'
import { isOwner } from '../base/line.ts'
import { stockOf } from '../stock/stock.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { exact } from '../till/said.ts'
import { priceFor, repriced } from '../trade/terms.ts'
import { Before, Due, movedTo, Where } from '../trade/order.tsx'
import { isAsked, onTo, sayYes } from '../trade/acts.ts'
import { useFirmT } from '../trade/firm-say.ts'
import { Held } from '../yes/parts.tsx'
import { doNext, missingSays, useNextWords } from './next-say.ts'
import { fill, useT } from './said.ts'
import { scanId } from '../store/against.ts'
import { useAgainstT } from '../store/against-words.ts'
import { BuyerDetails } from './buyer-details-view.tsx'
import { ChatCustomer } from './chat-customer-view.tsx'
import { takeLowYes } from './price-exception.ts'
import { PriceAsk } from './price-exception-view.tsx'
import { Reissue } from './reissue-view.tsx'
import { TakenIn, mayTakeIn, useTradeT } from '../till/index.ts'
import { isTaken, takenIn } from '../till/door.ts'
import { SlipOpen } from './slip.tsx'
import { Take } from './take.tsx'
import { lineProduct, usePictures } from './things.tsx'

const useCredit = words(
  { after: 'Balance after this order', limit: 'Limit', approve: 'Owner override', reason: 'Reason for approval', hold: 'Held until payment or owner approval.', warn: 'Over the credit limit.', fixed: 'The approval will stay on this order.' },
  { after: 'Dư nợ sau đơn này', limit: 'Hạn mức', approve: 'Chủ duyệt vượt hạn mức', reason: 'Lý do duyệt', hold: 'Tạm giữ đến khi thanh toán hoặc chủ duyệt.', warn: 'Vượt hạn mức công nợ.', fixed: 'Quyết định duyệt sẽ được lưu trên đơn này.' },
)
const useDue = words({ addDay: 'Add a date', addTime: 'Add a time' }, { addDay: 'Thêm ngày', addTime: 'Thêm giờ' })
function DueField({ type, label, value, change }: { type: 'time' | 'date'; label: string; value?: string; change: (next: string) => void }) {
  const t = useDue(), Box = type === 'date' ? DateBox : TimeBox
  return <Box className="ws-box" aria-label={label} placeholder={type === 'date' ? t.addDay : t.addTime} value={value ?? ''} onValueChange={change} />
}

const NEXT = { confirmed: Check, ready: PackageCheck, over: HandCoins, give: Undo2, pay: HandCoins, bill: FileText, send: Send, buy: PackagePlus, way: Truck } as const
const figure = (n: number) => new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits: 3 }).format(n)
export function One({ order, at }: { order: Order; /** Money is taken or given back beside it. */ at?: 'pay' | 'give' | 'return' }) {
  const box = useBox(), t = useT(), house = useHouse(), { toast } = useToast(), { lang } = house, draft = order.state === 'draft'
  const supplier = useSupplierWords()
  const news = useAll('notice').filter(n => n.to === box.me && n.on?.of === 'order' && n.on.id === order.id && /^(received|cancelled|calledoff|refused)-/.test(n.id))
  useAll('bill'); useAll('payment')
  const scanWords = useAgainstT(), pot = tillOf(box).order(order), bill = pot.bills[0], next = nextOf(order.state), stands = standWords(standing(order), lang), asked = useAll('deed').filter((one) => one.state === 'asks' && one.gates).flatMap((one) => one.changes.filter((each) => each.of === 'payment' && (each.now as Payment | null)?.order === order.id).map((each) => each.item))
  const sum = (n: number) => exact(n, order.currency), set = (part: Partial<Order>) => box.patch('order', order.id, part), tell = (stop: Stop | undefined) => { if (stop) toast({ type: 'error', title: stopSays(stop, lang) }); return !stop }
  useAll('order'); useAll('accord')
  const c = useCredit(), balance = pendingBalance(box, order), owner = isOwner(box.one('person', box.me))
  const [override, setOverride] = useState(false), [reason, setReason] = useState('')
  const blocked = !!balance?.held && (!owner || !override || !reason.trim())
  const f = useFirmT(), agree = () => { const done = sayYes(box, order.id, { override, reason }); if (done === 'sent' || done === 'draft') toast({ type: 'success', title: done === 'sent' ? f.o_done : f.o_draft }); else tell(done) }
  const n = useNextWords(), step = (state: OrderState, why?: string) => tell(onTo(box, order.id, state, why)), ready = isFilled(order), phone = usePhone(), [stopping, setStopping] = useState(false), [buyer, setBuyer] = useState<'fix' | 'keep' | ''>(''), up = () => go('orders', order.id), sale = at === 'return' ? salesOf(box).find((one) => one.id === order.id) : undefined
  // What comes next is read off the money, the papers and the goods. Where that is not the plain next state, whoever knows better finds it under the dots.
  useAll('row'); useAll('buy'); useAll('parcel'); useAll('letter')
  const signed = lettersOf(box, 'order', order.id).find(one => one.signed && ['quote', 'order'].includes(one.sheet.kind))
  const review = draft && supplierAsk(order), answer = review && reviewOf(box, order)?.result
  const will = nextFor(box, order, pot, inDays(0)), bench = useBench(), trade = useTradeT(), [old, setOld] = useState(false)
  const hand = useHandover(order, pot.owes, blocked || will?.does !== 'over' || !!will.shut)
  const state = hand.waiting ? 'over' : order.state
  const stockWords = useStockWords(), count = will?.missing?.is === 'shelf' && will.shut ? countTable(box, order) : undefined
  const Next = NEXT[will?.does ?? 'over'], main = count ? <Do icon={<ClipboardCheck aria-hidden="true" />} label={stockWords.count} onClick={() => go('tables', count, 'count')} /> : review ? <Do icon={<FileText aria-hidden="true" />} label={!answer ? supplier.pending : answer.approved ? supplier.approved : supplier.declined} onClick={() => go('orders', 'quotes', order.id)} /> : will ? <Do icon={<Next aria-hidden="true" />} label={isAsked(order) ? f.o_yes : n[will.does]} disabled={will.shut || blocked} title={will.shut ? missingSays(n, will, order, lang) : undefined} onClick={() => { if (isAsked(order)) agree(); else if (will.does === 'over') hand.begin(); else { if (draft) takeLowYes(box, order); tell(doNext(box, order, will)) } }} /> : null, brings = will?.missing?.is === 'goods' ? box.one('buy', will.missing.buy) : undefined
  const kept = isWaiting(order) && order.placed!.holds ? { ...heldIn(box, order), ...order.placed!.holds } : undefined, waits = kept && fill(!kept.n ? t.waitsNone : kept.n < kept.all ? t.waitsPart : t.waits, { n: figure(kept.n), all: figure(kept.all), day: dayWords(dayKey(kept.ended ?? kept.until), true) })
  const over = next && order.row ? overLimit(box, [{ of: 'order', item: order.id, was: order, now: { ...order, state: next } }]) : undefined
  const mayFix = !draft && order.state !== 'cancelled', mayKeep = draft && !order.row && !!order.who.trim()
  const packing = !draft && order.lines.length > 0
  const take = pot.owes && next && packing && will?.does !== 'pay' ? <Button variant="outline" onClick={() => go('orders', order.id, 'pay')}><HandCoins aria-hidden="true" />{t.take}</Button> : null
  const problem = will?.missing && !draft && !isShort(box, order) ? <p className="ws-ord-line" role="status" data-missing="">{missingSays(n, will, order, lang)}{brings ? <a href={to('buying', brings.id)}>{fill(n.brings, { n: brings.number })}</a> : null}</p> : null
  const webBuy = isWaiting(order) && !!house.sellingPolicy?.manualBuying && !review ? <Button variant="outline" onClick={() => go('orders', 'supplier', order.id)}><PackagePlus aria-hidden="true" />{supplier.title}</Button> : null
  const actions = <div className="ws-bench-acts" data-foot={phone || undefined} ref={hand.row}>{hand.choice ?? <>{main}{webBuy}{take}</>}</div>
  const money = <section className="ws-ord-money" data-is={pot.spare ? 'spare' : !pot.owes && pot.worth ? 'paid' : undefined}><h2>{t.money}</h2>
    <strong>{pot.spare ? sum(pot.spare) : pot.owes ? sum(pot.owes) : pot.worth ? t.allPaid : t.free}</strong>
    <p>{pot.spare ? (order.back?.some((one) => one.credit) ? t.kept : t.over) : pot.owes ? `${order.market ? t.payout : t.open}${pot.paid ? `, ${fill(t.of, { sum: sum(pot.worth) })}` : ''}` : pot.worth ? sum(pot.worth) : null}</p>
    {pot.paid > 0 && pot.owes ? <i aria-hidden="true"><b style={{ inlineSize: `${Math.min(100, (100 * pot.paid) / pot.worth)}%` }} /></i> : null}
    {pot.unsaid ? <p>{t.unsaid}</p> : null}
    <Due order={order} owes={pot.owes} paid={pot.paid} />
    <TakenIn order={order} closeLabel={t.shut} menu={packing ? { open: old, close: () => setOld(false) } : undefined} />
    {pot.paid && !(pot.spare && !next) ? <div><a className="ws-quiet" href={to('orders', order.id, 'give')}><Undo2 aria-hidden="true" />{t.give}</a></div> : null}
  </section>
  const who = <div className="ws-ord-who">{draft && !order.saw ? <><h2><EditName value={order.who} onChange={(who) => set({ who, ...(order.row && who !== rowName(box, order.row) ? { row: undefined } : {}) })} placeholder={t.who} label={t.who} first={!order.who && !order.lines[0]?.words} /></h2><Choose order={order} set={set} /></>
        : <>{order.who ? <ContactFace name={order.who} size={56} /> : <span className="ws-sale-nobody" data-size="lg" aria-hidden="true"><UserRound /></span>}<h2>{order.row && box.one('row', order.row) ? <a href={to('customers', order.row)}>{order.who}</a> : order.who || (order.drawer ? t.counter : t.nobody)}</h2></>}
        <span className="ws-ord-held"><Held of="order" id={order.id} />{asked.map((id) => <Held key={id} of="payment" id={id} />)}{order.state === 'cancelled' ? <Tag choice={{ id: order.state, ...stands }} dot /> : null}</span></div>
  const due = next || order.day ? <p className="ws-ord-line">{next && phone ? <>
        <DueField type="date" label={t.day} value={order.day} change={(day) => set({ day: day || undefined, ...(day ? {} : { time: undefined }) })} />
        {order.day ? <DueField type="time" label={t.time} value={order.time} change={(time) => set({ time: time || undefined })} /> : null}
      </> : next ? <><span>{t.day}</span><DateBox className="ws-box" aria-label={t.day} title={t.day} value={order.day ?? ''} onChange={(event) => set({ day: event.target.value || undefined, ...(event.target.value ? {} : { time: undefined }) })} />{order.day ? <TimeBox className="ws-box" aria-label={t.time} title={t.time} value={order.time ?? ''} onChange={(event) => set({ time: event.target.value || undefined })} /> : null}</> : order.day ? <span>{dayWords(order.day, true)} {order.time}</span> : null}</p> : null
  const where = <Where order={order} set={set} open={!!next} />
  return (
    <div className="ws-sheet ws-order">
      <Head reference title={`${t.order} ${order.number}`}>{phone || packing ? null : <>{main}{webBuy}</>}<span className="ws-sale-dots"><MoreMenu label={t.more} items={[
        !!bill && { id: 'bill', label: `${t.seeBill} ${bill.number}`, icon: <FileText />, onSelect: () => go('money', bill.id) }, !bill && mayBill(pot) && { id: 'bill', label: t.bill, icon: <FileText />, onSelect: () => go('money', box.put('bill', billFor(box, order)).id) },
        !!house.sellingPolicy?.manualBuying && !!next && order.lines.some(l => l.stock) && { id: 'supplier', label: supplier.title, icon: <PackagePlus />, onSelect: () => go('orders', 'supplier', order.id) },
        packing && !hand.waiting && mayTakeIn(box, order) && { id: 'trade', label: trade.open, icon: <PackagePlus />, onSelect: () => setOld(true) },
        { id: 'papers', label: t.papers, icon: <Printer />, onSelect: () => go('print', 'order', order.id) },
        order.state === 'confirmed' && order.lines.some((one) => one.stock) && { id: 'scan', label: scanWords.scanIt, icon: <ScanLine />, onSelect: () => go('goods', 'scan', scanId('order', order)) },
        !!next && !!will && ready && !isAsked(order) && (will.shut || will.does !== next) && { id: 'step', label: n[next as 'ready'], icon: <PackageCheck />, onSelect: () => { if (draft) takeLowYes(box, order); step(next) } },
        order.state === 'confirmed' && !bill && { id: 'edit', label: t.edit, icon: <PencilLine />, onSelect: () => { step('draft') } },
        mayFix && { id: 'buyer', label: t.fixBuyer, icon: <IdCard />, onSelect: () => setBuyer('fix') }, mayKeep && { id: 'keep', label: t.keepBuyer, icon: <UserRoundPlus />, onSelect: () => setBuyer('keep') },
        order.state === 'over' && standing(order) !== 'back' && { id: 'back', label: t.return, icon: <Undo2 />, onSelect: () => go('orders', order.id, 'return') },
        draft && !order.placed && !wasPromised(order) && !pot.entries.length ? { id: 'bin', label: t.bin, icon: <Trash2 />, separated: true, onSelect: () => { box.drop('order', order.id); go('orders') } } : !!next && callsOff(limitsOf(box, box.one('person', box.me)!)) && { id: 'cancel', label: t.cancel, icon: <Ban />, separated: true, onSelect: () => setStopping(true) },
      ] satisfies (MoreItem | false)[]} /></span></Head>
      {phone ? null : <a data-up="" className="ws-ord-up" href={to('orders')}><ArrowLeft aria-hidden="true" />{t.back}</a>}
      {news.map(n => <p key={n.id} className="ws-ord-line">{n.words}</p>)}
      {packing ? <Bench order={order} quiet={state === 'over'}>{who}
        {next && order.day ? <details><summary data-late={!hand.waiting && isLate(order, inDays(0)) || undefined}><span>{isLate(order, inDays(0)) ? t.late + ' · ' : ''}{dayWords(order.day, true)} {order.time}</span><span>{bench.change}</span></summary>{due}</details> : due}
        {where}{money}{problem}{phone ? null : actions}
      </Bench> : <>{who}{due}{where}</>}
      <Before order={order} />
      {packing ? null : problem}
      {order.supplied ? <p className="ws-ord-line" role="status" data-supplied={order.supplied}>{order.supplied === 'here' ? supplier.isHere : supplier.isOrdered}</p> : null}
      {waits && kept!.all ? <p className="ws-ord-line" role="status" data-waits="">{waits}</p> : null}
      {order.creditOverride ? <p className="ws-ord-over">{c.approve} · {box.one('person', order.creditOverride.by)?.name} · {when(order.creditOverride.at)} · {order.creditOverride.reason}</p> : null}
      {order.unknownCostLog?.length ? <p className="ws-ord-over" role="status">{order.unknownCostLog.at(-1)!.note} ({order.unknownCostLog.at(-1)!.lines.length})</p> : null}
      <PriceAsk order={order} closeLabel={t.shut} />
      {balance ? <div className="ws-ord-over" data-credit={balance.held ? 'held' : 'open'}>
        <span role="status">{c.after} {sum(balance.owes)} · {c.limit} {sum(balance.limit)}</span>
        {balance.owes > balance.limit ? <b>{balance.held ? c.hold : c.warn}</b> : null}
        {balance.held && owner ? <><label><input type="checkbox" checked={override} onChange={event => setOverride(event.target.checked)} /> {c.approve}</label>
          {override ? <label>{c.reason}<input className="ws-box" value={reason} required onChange={event => setReason(event.target.value)} /><small>{c.fixed}</small></label> : null}</> : null}
      </div> : over ? <p className="ws-ord-over" role="status"><b>{overSays(box, over, lang)}</b> {askSays(box, lang)}</p> : null}
      <Went of="order" id={order.id} href={to('print', 'order', order.id)} />
      {signed ? <FromSigned source={{ of: 'letter', id: signed.id }} compact /> : null}
      {state === 'cancelled' ? <Reissue order={order} closeLabel={t.shut} /> : <ol className="ws-ord-road ws-bench-road" data-finishing={hand.waiting || undefined}>{ROAD.map((step, index) => {
        const at = order.steps.findLast(one => one.to === step)?.at ?? (step === 'draft' ? order.at : undefined)
        return <li key={step} data-is={index < ROAD.indexOf(state) || state === 'over' ? 'done' : step === state ? 'now' : undefined} aria-current={step === state ? 'step' : undefined}>
          {standWords(step, lang).label}
          <small>{at != null && index <= ROAD.indexOf(state) ? shortDay(dayKey(at)) : null}</small>
        </li>
      })}</ol>}
      <div className="ws-ord-parts" tabIndex={-1}>
        <section><Sold order={order} paid={pot.paid} sum={sum}>{(current, edit) =>
          <Lines key={edit ? 'editing' : 'reading'} order={current} set={edit ?? set} editing={!!edit} compact={packing} sum={sum} />
        }</Sold><textarea key={order.note ?? ''} rows={2} className="ws-ord-note" defaultValue={order.note ?? ''} placeholder={t.note} aria-label={t.note} readOnly={!next} hidden={!next && !order.note} onBlur={(event) => { const note = event.target.value.trim(); if (note !== (order.note ?? '')) set({ note: note || undefined }) }} /></section>
        <aside>
          {packing ? null : money}
          <OnOrder order={order} />
          {draft ? null : <CameFrom order={order} />}
          <AfterOrder order={order} />
          <WhoDid of="order" id={order.id} />
          <Happened order={order} entries={pot.entries} things={new Set(takenIn(box, order.id).filter(isTaken).map((one) => one.payment))} sum={sum} onTurn={(id, why) => { const done = turnBack(box, id, why); return tell(typeof done === 'string' ? done : undefined) }} />
        </aside>
      </div>
      {phone && main ? <div className="ws-ord-foot">{packing ? actions : main}</div> : null}
      <Drawer open={at === 'return'} onClose={up} title={t.return} closeLabel={t.shut}>{at === 'return' && sale ? <SlipOpen sale={sale} onDone={up} /> : null}</Drawer>
      <Drawer open={at === 'pay' || at === 'give'} onClose={up} title={at === 'give' ? t.give : t.take} closeLabel={t.shut}>{at === 'pay' || at === 'give' ? <Take key={at} on={{ order: order.id }} back={at === 'give'} beside /> : null}</Drawer>
      <Drawer open={!!buyer} onClose={() => setBuyer('')} title={buyer === 'keep' ? t.keepBuyer : t.fixBuyer} closeLabel={t.shut}>{buyer === 'fix' ? <BuyerDetails order={order} onDone={() => setBuyer('')} /> : buyer === 'keep' ? <ChatCustomer order={order} onDone={() => setBuyer('')} /> : null}</Drawer>
      <Drawer open={stopping} onClose={() => setStopping(false)} title={t.cancel} closeLabel={t.shut}>{stopping ? <Reason ask={t.cancelWhy} act={t.cancel} onDone={(why) => { if (step('cancelled', why)) setStopping(false) }} /> : null}</Drawer>
    </div>
  )
}
/** Why the whole of it is off, before it is. */
function Reason({ ask, act, onDone }: { ask: string; act: string; onDone: (why: string) => void }) {
  const [why, setWhy] = useState('')
  return <form className="ws-sale-one" onSubmit={(event) => { event.preventDefault(); onDone(why) }}><Field label={ask}>{(part) => <Input {...part} autoFocus autoComplete="off" value={why} onChange={(event) => setWhy(event.target.value)} />}</Field><ActionFoot stick><Button type="submit" variant="destructive">{act}</Button></ActionFoot></form>
}
/** A payment is turned back for a reason of the house. */
function Turn({ label, ask, act, onDone }: { label: string; ask: string; act: string; onDone: (why: Because) => boolean }) {
  const { said, setSaid, ready } = useReason()
  return <Pop label={ask} align="end" trigger={<button type="button" className="ws-quiet" data-danger=""><span>{label}</span></button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); if (said && ready && onDone(said)) close() }}><Reasons said={said} onSaid={setSaid} /><footer><Button type="submit" disabled={!ready}>{act}</Button></footer></form>}</Pop>
}
/** Asks for the reason first, then does it. */
function Why({ label, ask, act, icon, onDone }: { label: string; ask: string; act: string; icon: ReactNode; onDone: (why: string) => boolean }) {
  const [why, setWhy] = useState('')
  return <Pop label={ask} align="end" trigger={<button type="button" className="ws-quiet" data-danger="">{icon}<span>{label}</span></button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); if (onDone(why)) close() }}><label htmlFor="ws-ord-why">{ask}</label><input id="ws-ord-why" className="ws-box" value={why} autoFocus onChange={(event) => setWhy(event.target.value)} /><footer><Button type="submit" size="sm">{act}</Button></footer></form>}</Pop>
}
function Choose({ order, set }: { order: Order; set: (part: Partial<Order>) => void }) {
  const box = useBox(), t = useT(), known = knownTo(box)
  return known.length && !order.saw ? <Pop label={t.pick} trigger={<button type="button" className="ws-quiet"><UsersRound aria-hidden="true" /><span>{t.pick}</span></button>}>{(close) => <PickList label={t.pick} items={known} chosen={order.row ? [order.row] : []} onPick={(id) => { set({ row: id, who: known.find((one) => one.id === id)?.label ?? '', lines: repriced(box, order.lines, order.row, id) }); close() }} />}</Pop> : null
}
/** "10%" is a part of it, "5" an amount. */
const readOff = (typed: string, currency: string): Off | undefined => { if (typed.includes('%')) { const percent = rateOf(typed); return percent === '0' ? undefined : { percent } } const n = cents(typed, currency); return n ? { cents: n } : undefined }
const offWords = (off: Off | undefined, currency: string) => (!off ? '' : 'percent' in off ? `${off.percent}%` : major(off.cents, currency))
export function Lines({ order, set, sum, editing, compact }: { compact?: boolean; editing?: boolean; order: Order; set: (part: Partial<Order>) => void; sum: (n: number) => string }) {
  const box = useBox(), house = useHouse(), t = useT(), p = usePos(), f = useFirmT(), pictures = usePictures(), draft = editing || order.state === 'draft', all = sumOf(order), came = returned(order), { currency } = order, cuts = draft || order.lines.some((one) => one.off), /** It goes under its cost or its lowest price, and whoever may let it has not said why. */ low = draft && priceStop(box, order, box.me, 'preview') === 'waive', taxed = draft || new Set(order.lines.map((one) => rateOf(one.tax))).size > 1
  const [code, setCode] = useState(order.promo?.code ?? ''), [codeErr, setCodeErr] = useState(''), [needYes, setNeedYes] = useState(false)
  const tryCode = (yes = false) => {
    const res = applyPromo(box, code, { lines: order.lines, customer: buyerOf(order), taxIn: order.taxIn, excludeOrderId: order.id, ...(yes ? { belowCostYes: { by: box.me, at: Date.now() } } : {}) })
    if (!res.ok) { setCodeErr(promoWhyText(res.why, house.lang)); setNeedYes(res.why === 'belowCost'); return }
    setCodeErr(''); setNeedYes(false)
    set({ off: res.off, promo: { code: res.code, cents: res.cents, ...(yes ? { belowCostYes: { by: box.me, at: Date.now() } } : {}) } })
  }
  // A code takes its share of what stands there now.
  const setLines = (lines: OrderLine[]) => set({ lines, ...(order.promo ? recut(box, order.promo, { lines, customer: buyerOf(order), taxIn: order.taxIn, excludeOrderId: order.id }) : {}) })
  const line = (id: string, part: Partial<OrderLine>) => setLines(order.lines.map((one) => (one.id === id ? { ...one, ...part } : one))), rates = all.rates.filter((one) => one.rate !== '0')
  const shelf = !draft ? [] : box.all('table').filter((one) => stockOf(one)).flatMap((table): (Pickable & { price: number })[] => { const prices = table.fields.filter((one) => one.type === 'money'); return box.all('row').filter((one) => one.table === table.id && !one.bin).map((row) => ({ id: row.id, label: rowName(box, row.id), group: table.name, mark: <Glyph icon={table.icon} size={16} />, price: prices.length === 1 ? cents(String(row.values[prices[0]!.id] ?? ''), currency) : 0 })) })
  const pickStock = (one: OrderLine, stocked: boolean) => shelf.length ? <Pop label={t.shelf} align="end" trigger={<button type="button" className="ws-quiet" aria-label={t.shelf} title={stocked ? t.shelved : t.shelf} data-on={stocked || undefined}><Package aria-hidden="true" /></button>}>{(close) => <PickList label={t.shelf} items={shelf} chosen={one.stock ? [one.stock] : []} onPick={(id) => { const found = shelf.find((each) => each.id === id)!; line(one.id, one.stock === id ? { stock: undefined, parts: undefined, colour: undefined } : { stock: id, parts: undefined, colour: undefined, words: found.label, ...(!one.price ? { price: priceFor(box, order.row, id) ?? found.price } : {}) }); close() }} />}</Pop> : null
  const input = (name: string, one: OrderLine, value: string, keep: (typed: string) => Partial<OrderLine>, hint = '') => <input key={value} className="ws-box" inputMode="decimal" defaultValue={value} placeholder={hint} aria-label={name} onBlur={(event) => { if (event.target.value !== value) line(one.id, keep(event.target.value)) }} />
  // A long name goes on to the next line, for an input would cut it off. It stays one name: Enter is done, not a new line.
  const naming = (one: OrderLine) => <textarea key={one.words} className="ws-box ws-ord-name" rows={1} defaultValue={one.words} placeholder={t.what} aria-label={t.what}
    onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur() } }}
    onBlur={(event) => { const words = event.target.value.replace(/\s*\n\s*/g, ' '); if (words !== one.words) line(one.id, { words }) }} />
  const products = order.lines.map(one => lineProduct(box, one, house.currency, currency))
  const columns = [...new Map(products.flatMap(item => item?.prices.map(p => [p.id, p.name] as const) ?? []))]
  const product = (one: OrderLine, n: number) => {
    const code = products[n]?.code, colour = lineColour(order, one)
    return code || colour ? <small className="ws-sale-code"><span translate="no" className="notranslate">{code}</span> {colour}</small> : null
  }
  const tier = (one: OrderLine, n: number, id: string) => {
    const price = products[n]?.prices.find(p => p.id === id)
    if (price?.cents === undefined) return '—'
    const value = price.cents
    return draft && order.saw?.prices[one.id] === undefined ?
      <button type="button" className="ws-quiet" aria-label={price.name + ' · ' + one.words} onClick={() => line(one.id, { price: value })}>{sum(value)}</button> : sum(value)
  }
  const table = (
      <table className="ws-ord-lines" data-draft={draft || undefined}>
        <thead><tr><th scope="col">{t.what}</th><th scope="col">{t.count}</th><th scope="col">{t.each}</th>{columns.map(([id, name]) => <th key={id} scope="col">{name}</th>)}{cuts ? <th scope="col">{t.off}</th> : null}{taxed ? <th scope="col">{t.tax}{draft ? ' %' : ''}</th> : null}<th scope="col">{t.sum}</th>{draft ? <th aria-hidden="true" /> : null}</tr></thead>
        <tbody>{order.lines.map((one, n) => { const back = figure((order.back ?? []).flatMap((each) => each.lines).reduce((k, each) => (each.line === one.id ? k + each.count : k), 0)), stocked = shelved(box, one); return <tr key={one.id}>
          <td>{draft ? <span>{naming(one)}{pickStock(one, stocked)}</span> : <span className="ws-ord-thing">{pictures(one.stock) ? <Picture src={pictures(one.stock)!} small /> : null}<span>{one.words}{stocked && !pictures(one.stock) ? <Package aria-label={t.shelved} /> : null}{one.note ? <small>{one.note}</small> : null}{back === '0' ? null : <small>{back} {t.returned}</small>}</span></span>}{product(one, n)}</td>
          <td data-col="count" data-word={t.count}>{draft ? input(t.count, one, String(one.count), (typed) => ({ count: Number(rate(typed)) || 0, by: undefined })) : figure(one.count)}</td>
          <td data-col="price" data-word={t.each}>{draft && order.saw?.prices[one.id] === undefined ? input(t.each, one, one.price ? typedOf(one.price, currency) : '', (typed) => ({ price: cents(typed, currency) }), '0') : sum(one.price)}{movedTo(box, order, one) === undefined ? null : <small className="ws-trade-now">{fill(f.o_today, { sum: sum(movedTo(box, order, one)!) })}</small>}</td>
          {columns.map(([id, name]) => <td key={id} data-word={name}>{tier(one, n, id)}</td>)}
          {cuts ? <td data-col="off" data-word={t.off}>{draft && order.saw?.prices[one.id] === undefined ? input(t.off, one, offWords(one.off, currency), (typed) => ({ off: readOff(typed, currency) }), t.offHint) : one.off ? ('percent' in one.off ? `${one.off.percent}%` : sum(one.off.cents)) : ''}</td> : null}
          {taxed ? <td data-col="tax" data-word={draft ? `${t.tax} %` : t.tax}>{draft ? input(`${t.tax}, %`, one, rateOf(one.tax) === '0' ? '' : rateOf(one.tax), (typed) => ({ tax: rateOf(typed) }), '0') : `${rateOf(one.tax)}%`}</td> : null}
          <td>{sum(all.lines[n]!.full - all.lines[n]!.cut)}</td>
          {draft ? <td><button type="button" className="ws-quiet" aria-label={t.out} title={t.out} disabled={order.lines.length < 2} onClick={() => setLines(order.lines.filter((other) => other.id !== one.id))}><X aria-hidden="true" /></button></td> : null}
        </tr> })}</tbody>
      </table>
  )
  const single = compact && !draft && order.lines.length === 1 ? order.lines[0] : undefined, bench = useBench()
  const cards = <PhoneCardList<OrderLine>
        items={order.lines}
        label={t.what}
        pageSize={20}
        table={table}
        renderCard={(one, { index: n, eager }) => {
          const back = figure((order.back ?? []).flatMap((each) => each.lines).reduce((k, each) => (each.line === one.id ? k + each.count : k), 0)), stocked = shelved(box, one), pic = pictures(one.stock)
          return {
            key: one.id,
            media: !draft && pic ? <Picture src={pic} small soon={eager} /> : undefined,
            title: draft ? <span>{naming(one)}{pickStock(one, stocked)}</span> : <>{one.words}{stocked && !pic ? <> <Package aria-label={t.shelved} /></> : null}</>,
            subtitle: <>{product(one, n)}{!draft && (one.note || back !== '0') ? <>{[one.note, back !== '0' ? `${back} ${t.returned}` : ''].filter(Boolean).join(' · ')}</> : null}</>,
            aside: sum(all.lines[n]!.full - all.lines[n]!.cut),
            fields: [
              { id: 'count', label: t.count, numeric: true, value: draft ? input(t.count, one, String(one.count), (typed) => ({ count: Number(rate(typed)) || 0, by: undefined })) : figure(one.count) },
              { id: 'each', label: t.each, numeric: true, value: <>{draft && order.saw?.prices[one.id] === undefined ? input(t.each, one, one.price ? typedOf(one.price, currency) : '', (typed) => ({ price: cents(typed, currency) }), '0') : sum(one.price)}{movedTo(box, order, one) === undefined ? null : <small className="ws-trade-now"> {fill(f.o_today, { sum: sum(movedTo(box, order, one)!) })}</small>}</> },
              ...columns.map(([id, label]) => ({ id: 'channel:' + id, label, numeric: true, value: tier(one, n, id) })),
              ...(cuts ? [{ id: 'off', label: t.off, numeric: true, value: draft && order.saw?.prices[one.id] === undefined ? input(t.off, one, offWords(one.off, currency), (typed) => ({ off: readOff(typed, currency) }), t.offHint) : one.off ? ('percent' in one.off ? `${one.off.percent}%` : sum(one.off.cents)) : '—' }] : []),
              ...(taxed ? [{ id: 'tax', label: draft ? `${t.tax} %` : t.tax, numeric: true, value: draft ? input(`${t.tax}, %`, one, rateOf(one.tax) === '0' ? '' : rateOf(one.tax), (typed) => ({ tax: rateOf(typed) }), '0') : `${rateOf(one.tax)}%` }] : []),
            ],
            actions: draft ? <button type="button" className="ws-quiet" aria-label={t.out} title={t.out} disabled={order.lines.length < 2} onClick={() => setLines(order.lines.filter((other) => other.id !== one.id))}><X aria-hidden="true" />{t.out}</button> : undefined,
          }
        }}
      />
  return (
    <>
      {single ? null : cards}
      {single?.note ? <p>{single.note}</p> : null}
      {draft ? <button type="button" className="ws-quiet" onClick={() => setLines([...order.lines, newLine({}, order.lines.at(-1)?.tax)])}><Plus aria-hidden="true" />{t.line}</button> : null}
      <dl className="ws-ord-all">
        {single ? <div><dt>{figure(single.count)} × {sum(single.price)}</dt><dd>{sum(all.lines[0]!.full)}</dd></div> : null}
        {single && all.lines[0]!.cut ? <div><dt>{t.off}</dt><dd>−{sum(all.lines[0]!.cut)}</dd></div> : null}
        {draft && house.promos?.length ? <div><dt>{house.lang === 'vi' ? 'Mã giảm giá' : 'Discount code'}</dt><dd><input className="ws-box" value={code} placeholder={house.lang === 'vi' ? 'Nhập mã' : 'CODE'} aria-label={house.lang === 'vi' ? 'Mã giảm giá' : 'Discount code'} onChange={(event) => { setCode(event.target.value); setCodeErr(''); setNeedYes(false) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); tryCode(false) } }} /> <button type="button" className="ws-quiet" onClick={() => tryCode(false)}>{house.lang === 'vi' ? 'Áp dụng' : 'Apply'}</button></dd></div> : null}
        {codeErr ? <div><dt /><dd role="alert" className="text-crit">{codeErr}{needYes && isOwner(box.one('person', box.me)) ? <> <button type="button" className="ws-quiet" onClick={() => tryCode(true)}>{house.lang === 'vi' ? 'Đồng ý' : 'Allow'}</button></> : null}</dd></div> : null}
        {draft && ((all.off && !order.promo && !order.gift) || order.discountReason || low) ? <div><dt><label htmlFor="order-reason">{p.reason}</label></dt><dd><input id="order-reason" className="ws-box" defaultValue={order.discountReason} onBlur={event => set({ discountReason: event.target.value.trim() })} /></dd></div> : null}
        {all.off && all.off !== all.lines.reduce((n, one) => n + one.cut, 0) || draft ? <div><dt>{order.promo?.code ? `${t.offAll} (${order.promo.code})` : t.offAll}</dt><dd>{draft ? <input key={offWords(order.off, currency)} className="ws-box" inputMode="decimal" defaultValue={offWords(order.off, currency)} placeholder={t.offHint} aria-label={t.offAll} onBlur={(event) => { const off = readOff(event.target.value, currency); if (offWords(off, currency) !== offWords(order.off, currency)) set({ off, promo: undefined }) }} /> : `−${sum(all.lines.reduce((n, one) => n + one.share, 0))}`}</dd></div> : null}
        {rates.length && !order.taxIn ? <><div><dt>{t.net}</dt><dd>{sum(all.net)}</dd></div>{rates.map((one) => <div key={one.rate}><dt>{fill(t.taxOf, { rate: one.rate })}</dt><dd>{sum(one.tax)}</dd></div>)}</> : null}
        <div data-all=""><dt>{t.all}</dt><dd>{sum(all.all)}</dd></div>
        {order.taxIn ? rates.map((one) => <div key={one.rate}><dt>{fill(t.within, { rate: one.rate })}</dt><dd>{sum(one.tax)}</dd></div>) : null}
        {came.all ? <div><dt>{t.came}</dt><dd>−{sum(came.all)}</dd></div> : null}
      </dl>
      {single ? <details className="ws-bench-prices"><summary>{bench.prices}<ChevronDown aria-hidden="true" /></summary>{cards}</details> : null}
      {draft && rates.length ? <label className="ws-ord-tick"><input type="checkbox" checked={!!order.taxIn} onChange={(event) => set({ taxIn: event.target.checked || undefined })} /><span>{t.taxIn}</span></label> : null}
    </>
  )
}
/** Everything that was done with it, the last first. A payment that was a mistake is taken back from here, and both stay. */
function Happened({ order, entries, things, sum, onTurn }: { order: Order; entries: Payment[]; /** What was handed in is taken off where it stands, with its thing. */ things: ReadonlySet<string | undefined>; sum: (n: number) => string; onTurn: (id: string, why: Because) => boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), names = wayWords(lang), stand = new Set(standingIn(entries).map((one) => one.id)), icon = { in: HandCoins, back: Undo2 }
  const personName = (id: string) => box.one('person', id)?.name ?? id
  const all = [
    { id: 'made', at: order.at, by: order.by, says: t.made, icon: Receipt, why: undefined as string | undefined, diffs: [] as string[], sum: '', turn: false, off: false },
    ...order.steps.map((one) => ({ id: one.id, at: one.at, by: one.by, says: t[`step_${one.to}`], icon: one.to === 'cancelled' ? Ban : one.to === 'over' ? PackageCheck : one.to === 'draft' ? PencilLine : Check, why: one.why, diffs: [] as string[], sum: '', turn: false, off: false })),
    ...(order.edits ?? []).map((one) => ({ id: `edit-${one.id}`, at: one.at, by: one.by, says: t.edited, icon: PencilLine, why: one.why, diffs: diffOrderEdit(one, personName, sum, lang), sum: one.was.total !== one.now.total ? `${sum(one.was.total)} → ${sum(one.now.total)}` : '', turn: false, off: false })),
    ...(order.back ?? []).map((one) => ({ id: one.id, at: one.at, by: one.by, says: `${t.came}: ${one.lines.map((each) => `${figure(each.count)} × ${order.lines.find((line) => line.id === each.line)?.words ?? ''}`).join(', ')}`, icon: Undo2, why: one.why, diffs: [] as string[], sum: '', turn: false, off: false })),
    ...entries.map((one) => ({ id: one.id, at: one.at, by: one.by, says: one.turns ? t.turnedIn : `${one.dir === 'in' ? t.paidIn : t.paidBack}, ${names[one.way].toLocaleLowerCase(lang)}`, icon: icon[one.dir], why: one.why ?? (stand.has(one.id) || one.turns ? undefined : t.wrong), diffs: [] as string[], sum: `${one.dir === 'back' ? '−' : ''}${sum(one.amount)}`, turn: stand.has(one.id) && !things.has(one.id), off: !stand.has(one.id) && !one.turns })),
  ].sort((a, z) => z.at - a.at)
  return <section><h2>{t.happened}</h2><ol className="ws-ord-log">{all.map((one) => { const Mark = one.icon; return <li key={one.id} data-off={one.off || undefined}><Mark aria-hidden="true" /><div><b>{one.says}</b>{one.sum ? <strong>{one.sum}</strong> : null}<small><Faces ids={[one.by]} size={18} names /> · {when(one.at)}</small>{one.why ? <p>{one.why}</p> : null}{one.diffs.length ? <ul className="ws-ord-log-diffs">{one.diffs.map((line, i) => <li key={i}>{line}</li>)}</ul> : null}{one.turn ? <Turn label={t.turn} ask={t.turnWhy} act={t.turnDo} onDone={(why) => onTurn(one.id, why)} /> : null}</div></li> })}</ol></section>
}
