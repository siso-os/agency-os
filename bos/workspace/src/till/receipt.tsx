// origin: siso build. A sale that is made: the change in figures that are read across a counter, its receipt, and what may still be done with it.
import { ArrowLeft, ArrowRight, Check, HandCoins, Package, Printer, Smartphone, Undo2 } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Order } from '../base/model.ts'
import { Do, DoLink } from '../base/do.tsx'
import { Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { potFor } from '../order-rules/pay.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { wayWords } from '../order-rules/words.ts'
import { newKey } from '../doors/keys.ts'
import { numberWas } from './kept.ts'
import { changeOf } from './pay.ts'
import { creditSays } from '../debts/limit-say.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import type { PointWhy } from '../customers/points.ts'
import { usePoints } from '../customers/points.tsx'
import { askField, mayAsk } from '../customers/how.ts'
import { useMay } from '../customers/use.ts'
import { setValues } from '../fields/values.ts'
import { exact, fill, numbered, useT } from './said.ts'
import { CopyAddress, QrPicture } from './qr.tsx'
import { RollButton } from './roll.tsx'
import { slipOf } from './slip.ts'
import { SlipView } from './slip.tsx'
import { TransferQr } from '../proof/transfer-qr.tsx'
import { useShown } from './show.ts'
import { handedIn } from './trade-in.ts'
import { printSlip, useDrawer, useEnter, useTillAction } from './use.ts'

export function Receipt({ id, just }: { id: string; just?: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), order = useOne('order', id), drawer = useDrawer(); useAll('payment'); useAll('tradeIn')
  const pot = order && potFor(box, { order: id }), next = () => go('till')
  useEnter(!!just, next)
  const points = usePoints(order?.row), pointsBy = (why: PointWhy[]) => points?.lines.reduce((n, one) => (one.of === id && why.includes(one.why) ? n + one.points : n), 0) ?? 0, spent = -pointsBy(['gift', 'kept']), got = pointsBy(['order', 'back'])
  const buyer = useOne('row', order?.row), table = useOne('table', buyer?.table), asks = askField(table), may = useMay(table).write
  const last = pot?.entries.filter((one) => one.dir === 'in').at(-1)
  useShown(just && order?.lines.length ? { stage: 'paid', basket: { lines: order.lines, ...(order.off ? { off: order.off } : {}), ...(order.taxIn ? { taxIn: true } : {}) }, number: order.number, way: pot?.owes ? 'debt' : last?.way === 'cash' || last?.way === 'card' ? last.way : 'transfer', ...(last ? { change: (pot?.entries ?? []).reduce((n, one) => n + (one.dir === 'in' ? changeOf(one) : 0), 0) } : {}) } : undefined)
  const waits = useAll('deed').find((one) => one.state === 'asks' && !!one.gates && one.changes.some((each) => each.of === 'order' && each.item === id))
  if (waits) return <div className="ws-sheet"><Nothing scene="first-sale" title={t.yesWaits} line={`${creditSays(box, waits.changes, house.lang)} ${t.yesWhy}`.trim()}><Button onClick={next}>{t.next}</Button></Nothing></div>
  if (!order || !pot || order.state === 'draft') return <NotHere title={t.gone} back={['till']} backLabel={t.toSell} />
  const sum = (n: number) => exact(n, order.currency), names = wayWords(house.lang), came = pot.entries.filter((one) => one.dir === 'in'), back = pot.entries.filter((one) => one.dir === 'back'), change = came.reduce((n, one) => n + changeOf(one), 0), all = sumOf(order).all, gave = returned(order).all, left = order.lines.some((one) => one.count > (order.back ?? []).flatMap((each) => each.lines).reduce((n, each) => n + (each.line === one.id ? each.count : 0), 0))
  const by = called(box.one('person', order.by)), handed = handedIn(box, id), way = (one: (typeof came)[number]) => handed(one) ?? names[one.way], slip = slipOf(house, order, pot, house.lang, by, handed), big = just ? (change ? sum(change) : pot.owes ? sum(pot.owes) : sum(all)) : sum(all - gave)
  // Somebody else had its number: it says so, because the paper in the customer's hand may have the old one.
  const had = numberWas(order.id)
  return (
    <div className="ws-till-sold" data-just={just || undefined}>
      <section>
        {just ? null : <a className="ws-quiet" data-up="" href={to('till', 'sales')}><ArrowLeft aria-hidden="true" />{t.sales}</a>}
        <p data-tone={pot.owes ? 'warn' : 'ok'}>{pot.owes ? null : just ? <Moment name="paid" size={28} playKey={id} /> : <Check aria-hidden="true" />}{just ? (change ? t.change : pot.owes ? t.owesNow : t.noChange) : `${t.receipt} ${order.number}`}</p>
        <h1 data-long={big.length > 9 || undefined}>{big}</h1>
        <small>{(just && change ? [`${t.total} ${sum(all)}`, ...came.map((one) => `${way(one)} ${sum(one.given ?? one.amount)}`)] : came.map((one) => `${way(one)} ${sum(one.amount + (one.round ?? 0))}`)).join(' · ')}</small>
        {order.who ? <small>{order.who}</small> : null}
        {had && had !== order.number ? <small data-tone="warn" role="status">{fill(t.numberNow, { now: order.number, was: had })}</small> : null}
        {points && (spent > 0 || got > 0) ? <small>{[spent > 0 ? fill(t.pointsLess, { n: numbered(spent) }) : '', got > 0 ? fill(t.pointsGot, { n: numbered(got) }) : '', fill(t.pointsNow, { n: numbered(points.has) })].filter(Boolean).join(' ')}</small> : null}
        {just && house.asks && asks && buyer && may ? (mayAsk(box, buyer) ? <small>{t.asksThem}</small> : <span><Button variant="outline" size="sm" onClick={() => setValues(box, buyer, { ...buyer.values, [asks.id]: true })}>{t.mayAsk}</Button></span>) : null}
        {!just && pot.owes ? <small data-tone="warn">{fill(t.owes, { sum: sum(pot.owes) })}</small> : null}
        {!just && gave ? <small>{fill(t.gave, { sum: sum(gave) })}{back.length ? ` · ${back.map((one) => `${names[one.way]} ${sum(one.amount + (one.round ?? 0))}`).join(' · ')}` : ''}</small> : null}
        <div>
          {just ? <Do icon={<ArrowRight aria-hidden="true" />} label={t.next} onClick={next} /> : pot.owes && drawer ? <DoLink icon={<HandCoins aria-hidden="true" />} label={t.takeRest} href={to('till', 'pay', id)} /> : null}
          <button type="button" className="ws-till-act" onClick={() => printSlip()}><Printer aria-hidden="true" /><span>{t.print}</span></button>
          <RollButton slip={slip} {...(just ? { cash: came.reduce((n, one) => n + (one.way === 'cash' ? one.amount + (one.round ?? 0) : 0), 0) } : {})} />
          {box.source.rules ? <ToPhone order={order} /> : null}
          {!just && left && drawer ? <a className="ws-till-act" href={to('till', 'back', id)}><Undo2 aria-hidden="true" /><span>{t.giveBack}</span></a> : null}
          {just ? null : <a className="ws-till-act" href={to('orders', id)}><Package aria-hidden="true" /><span>{t.order}</span></a>}
        </div>
        <TransferQr kind="receipt" order={order} pot={pot} />
      </section>
      <SlipView of={slip} />
    </div>
  )
}

/** The receipt at an address of its own. It is opened by the press and not before: until then nobody outside can read it. */
function ToPhone({ order }: { order: Order }) {
  const t = useT(), link = order.web ? `${location.origin}/p/${order.web.key}` : ''
  const save = useTillAction()
  const open = (on: boolean) => { if (on && !order.web) void save(draft => draft.patch('order', order.id, { web: { key: newKey(), by: draft.me, at: Date.now() } })) }
  return <Pop label={t.phone} side="top" onOpen={open} trigger={<button type="button" className="ws-till-act"><Smartphone aria-hidden="true" /><span>{t.phone}</span></button>}><div className="ws-till-phone">{link ? <QrPicture text={link} label="QR" /> : null}<p>{t.phoneWhy}</p><p>{t.phoneOpen}</p><CopyAddress link={link} copy={t.copy} copied={t.copied} /></div></Pop>
}
