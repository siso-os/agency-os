// origin: siso build. Sells what a supplier has and we do not: which supplier, for how much, and the order and the draft to the supplier are made together.
// A product we do not have yet is proposed on the spot, and an owner says yes to it here.
import { useMemo, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button, Card, CardContent, Field, Input, MoneyInput, SearchSelect, useToast } from '@siso-blocks/bos/ui'
import { NextStep } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import { newId } from '../base/model.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { day, fill, typedCents } from '../base/money-say.ts'
import { Bar } from '../base/page-bar.tsx'
import { go, words } from '../base/words.ts'
import { sellersOf } from '../buying/find.ts'
import { PickBuyer } from '../customers/pick.tsx'
import { exact } from '../till/said.ts'
import { sumOf, reviewOf, supplierAsk } from '../order-rules/api.ts'
import { potNow } from '../order-rules/door.ts'
import { lacks } from '../order-rules/next.ts'
import { serverSays } from './said.ts'
import { useSupplierWords, type OfferChoice } from './supplier-words.ts'
import { useSupplierOffers } from './use-supplier-offers.ts'
import { mayBuyForSale, visibleSupplierOffers } from './buy-for-sale.ts'
import { parsedPayments, SalePaySection, type PayDraft } from './buy-for-sale-pay.tsx'

const useT = words(
  { title: 'Sell from a supplier', back: 'Orders', sub: 'The order and a draft to each supplier are made together.', who: 'Customer', other: 'Change', good: 'Product', goodHint: 'Find a product a supplier has', none: 'No supplier list has this', supplier: 'Supplier', choose: 'Choose a supplier', left: '{n} left', many: 'How many', price: 'Price for one', name: 'Name of the new product', code: 'Maker’s code', add: 'Another product', fresh: 'A product we do not have yet', off: 'Take off', make: 'Make the order', loss: 'That is less than it costs us. Ask an owner.', count: 'Look at the numbers again.', not: 'The order could not be made.', asks: 'New products waiting for a yes', yes: 'Yes, add it', no: 'No', added: 'Added to the products', refused: 'Not added', done: 'Order recorded', openOrder: 'Open order', openBill: 'Open invoice', printBill: 'Print invoice', another: 'Sell another', denied: 'You cannot sell from this screen.' },
  { title: 'Bán hàng của nhà cung cấp', back: 'Đơn hàng', sub: 'Đơn bán và phiếu nháp cho từng nhà cung cấp được tạo cùng lúc.', who: 'Khách', other: 'Đổi khách', good: 'Sản phẩm', goodHint: 'Tìm sản phẩm nhà cung cấp đang có', none: 'Không có trong bảng của nhà cung cấp nào', supplier: 'Nhà cung cấp', choose: 'Chọn nhà cung cấp', left: 'còn {n}', many: 'Số lượng', price: 'Giá một cái', name: 'Tên sản phẩm mới', code: 'Mã hãng', add: 'Thêm sản phẩm', fresh: 'Sản phẩm mình chưa có', off: 'Bỏ', make: 'Tạo đơn', loss: 'Thấp hơn giá vốn. Hãy hỏi chủ cửa hàng.', count: 'Xem lại số lượng và giá.', not: 'Chưa tạo được đơn.', asks: 'Sản phẩm mới chờ duyệt', yes: 'Duyệt', no: 'Không', added: 'Đã thêm vào sản phẩm', refused: 'Không thêm', done: 'Đã tạo đơn', openOrder: 'Mở đơn', openBill: 'Mở hoá đơn', printBill: 'In hoá đơn', another: 'Tạo đơn khác', denied: 'Bạn không có quyền bán hàng ở màn hình này.' },
)
interface Line { key: number; fresh: boolean; stock: string; supplier: string; name: string; code: string; many: string; price: string }
const blank = (key: number, fresh: boolean): Line => ({ key, fresh, stock: '', supplier: '', name: '', code: '', many: '1', price: '' })

export default function BuyForSale({ orderId }: { orderId?: string }) {
  return useHouse().sellingPolicy?.manualBuying ? <ManualSale orderId={orderId} /> : <LegacySale />
}

interface Buyer { name: string; row?: string }
/** Who it is for, found by name or number: then it stands on their page and in what they owe. Somebody passing by is a name only. */
function Who({ who, onWho, disabled }: { who: Buyer; onWho: (who: Buyer) => void; disabled?: boolean }) {
  const t = useT()
  return <Field label={t.who}>{() => (who.name
    ? <div className="ws-ord-bfs-who"><b>{who.name}</b><Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onWho({ name: '' })}>{t.other}</Button></div>
    : <PickBuyer onTake={(name, row) => onWho({ name, ...(row ? { row } : {}) })} />)}</Field>
}

function LegacySale() {
  const box = useBox(), t = useT(), { toast } = useToast(), { currency, lang } = useHouse(), me = box.one('person', box.me), rows = useAll('row')
  const [who, setWho] = useState<Buyer>({ name: '' }), [lines, setLines] = useState<Line[]>([blank(0, false)]), [busy, setBusy] = useState(false)
  const [makeBill, setMakeBill] = useState(true), [payRows, setPayRows] = useState<PayDraft[]>([{ way: 'transfer', amount: '' }])
  const [recorded, setRecorded] = useState<{ order: string; bill?: string }>()
  const attempt = useRef<{ orderId: string; requestKey: string } | null>(null)
  const inFlight = useRef(false)
  const offers = useMemo(() => (me ? visibleSupplierOffers(box, me) : []), [box, me, rows]), sellers = sellersOf(box)
  const goods = useMemo(() => [...new Set(offers.map((one) => one.row))].map((row) => ({ value: row, label: rowName(box, row), keywords: offers.filter((one) => one.row === row).map((one) => one.code) })), [box, offers])
  const resetAttempt = () => { if (!inFlight.current) attempt.current = null }
  const set = (key: number, part: Partial<Line>) => { resetAttempt(); setLines((all) => all.map((one) => (one.key === key ? { ...one, ...part } : one))) }
  const more = (fresh: boolean) => { resetAttempt(); setLines((all) => [...all, blank(Math.max(-1, ...all.map((one) => one.key)) + 1, fresh)]) }
  const total = lines.reduce((sum, one) => {
    const qty = Number(one.many), price = typedCents(one.price, currency)
    return qty > 0 && price !== undefined ? sum + qty * price : sum
  }, 0)
  const paid = parsedPayments(payRows, currency)
  const payBad = paid.bad || paid.sum > total
  const ready = !payBad && lines.length > 0 && !!who.name && lines.every((one) => (one.fresh ? one.name.trim() : one.stock) && one.supplier && Number(one.many) > 0 && typedCents(one.price, currency) !== undefined)
  if (!mayBuyForSale(box, me)) return <div className="ws-sheet ws-work ws-ord-bfs"><Bar title={t.title} say="" back={{ at: ['orders'], label: t.back }} /><p role="alert">{t.denied}</p></div>
  const make = async () => {
    if (inFlight.current || !ready) return
    inFlight.current = true
    const ids = (attempt.current ??= { orderId: newId(), requestKey: newId() })
    setBusy(true)
    try {
      const said = await box.source.orderFromSupplier?.({
        action: 'place', newOrderId: ids.orderId, requestKey: ids.requestKey, makeBill, payments: paid.payments,
        who: who.name, ...(who.row ? { row: who.row } : {}), currency,
        lines: lines.map((one) => ({ supplierRow: one.supplier, ...(one.stock && one.code ? { supplierCode: one.code } : {}), count: Number(one.many), sellPrice: typedCents(one.price, currency), ...(one.fresh ? { newProduct: { name: one.name, ...(one.code.trim() ? { code: one.code } : {}) } } : { stock: one.stock }) })),
      })
      const body = (await said?.json().catch(() => null)) as { why?: string; order?: string; bill?: string } | null
      if (said?.ok) {
        setRecorded({ order: body?.order ?? ids.orderId, ...(body?.bill ? { bill: body.bill } : {}) })
        return
      }
      const stop = body?.why
      toast({ type: 'error', title: stop === 'loss' ? t.loss : stop === 'count' || stop === 'price' || stop === 'amount' ? t.count : stop === 'denied' ? t.denied : serverSays(stop, lang) ?? t.not })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  const again = () => { attempt.current = null; setWho({ name: '' }); setLines([blank(0, false)]); setPayRows([{ way: 'transfer', amount: '' }]); setMakeBill(true); setRecorded(undefined) }
  if (recorded) return (
    <div className="ws-sheet ws-work ws-ord-bfs">
      <Bar title={t.title} say="" back={{ at: ['orders'], label: t.back }} />
      <NextStep title={t.done} value={exact(total, currency)} note={who.name}>
        <Button onClick={() => go('orders', recorded.order)}>{t.openOrder}</Button>
        {recorded.bill ? <Button variant="outline" onClick={() => go('money', recorded.bill)}>{t.openBill}</Button> : null}
        {recorded.bill ? <Button variant="outline" onClick={() => go('print', 'bill', recorded.bill)}>{t.printBill}</Button> : null}
        <Button variant="ghost" onClick={again}>{t.another}</Button>
      </NextStep>
    </div>
  )
  return (
    <div className="ws-sheet ws-work ws-ord-bfs">
      <Bar title={t.title} say="" back={{ at: ['orders'], label: t.back }} />
      <Proposals />
      <p className="ws-ord-bfs-empty">{t.sub}</p>
      <form className="ws-ord-bfs" onSubmit={(event) => { event.preventDefault(); void make() }}>
        <Who who={who} onWho={(next) => { resetAttempt(); setWho(next) }} disabled={busy} />
        <ul className="ws-ord-bfs-list">{lines.map((one) => { const theirs = offers.filter((offer) => offer.row === one.stock); return (
          <li className="ws-ord-bfs-card" key={one.key}>
            {one.fresh ? <><Field label={t.name}>{(props) => <Input {...props} value={one.name} maxLength={160} onChange={(event) => set(one.key, { name: event.target.value })} />}</Field>
              <Field label={t.code} optional>{(props) => <Input {...props} translate="no" className="notranslate" value={one.code} onChange={(event) => set(one.key, { code: event.target.value })} />}</Field></>
              : <SearchSelect label={t.good} placeholder={t.goodHint} emptyMessage={t.none} value={one.stock || null} options={goods} onValueChange={(stock) => { const first = offers.filter((offer) => offer.row === stock); set(one.key, { stock: stock ?? '', code: first.length === 1 ? first[0]!.code : '', supplier: first.length === 1 ? first[0]!.supplierRow : '' }) }} />}
            <SearchSelect label={t.supplier} placeholder={t.choose} emptyMessage={t.none} value={one.fresh ? one.supplier || null : one.supplier ? JSON.stringify([one.supplier, one.code]) : null} onValueChange={(value) => {
              const offer = theirs.find(o => JSON.stringify([o.supplierRow, o.code]) === value)
              set(one.key, one.fresh ? { supplier: value ?? '' } : { supplier: offer?.supplierRow ?? '', code: offer?.code ?? '' })
            }}
              options={one.fresh ? sellers.map((each) => ({ value: each.id, label: each.name })) : theirs.map((each) => ({ value: JSON.stringify([each.supplierRow, each.code]), label: [each.supplierName, each.colour, each.code].filter(Boolean).join(' · '), ...(each.left === undefined ? {} : { hint: t.left.replace('{n}', String(each.left)) }) }))} />
            <div className="ws-ord-bfs-nums">
              <Field label={t.many}>{(props) => <Input {...props} type="number" min={1} value={one.many} onChange={(event) => set(one.key, { many: event.target.value })} />}</Field>
              <MoneyBox label={t.price} currency={currency} value={one.price} onValueChange={(price) => set(one.key, { price })} />
            </div>
            {lines.length > 1 ? <div className="ws-ord-bfs-actions"><Button size="sm" variant="outline" onClick={() => { resetAttempt(); setLines((all) => all.filter((each) => each !== one)) }}><X aria-hidden="true" />{t.off}</Button></div> : null}
          </li>) })}</ul>
        <div className="ws-ord-bfs-actions">
          <Button variant="outline" onClick={() => more(false)}><Plus aria-hidden="true" />{t.add}</Button>
          <Button variant="outline" onClick={() => more(true)}><Plus aria-hidden="true" />{t.fresh}</Button>
        </div>
        <SalePaySection total={total} owed={total} currency={currency} customer={who.name} makeBill={makeBill} onMakeBill={(next) => { resetAttempt(); setMakeBill(next) }} rows={payRows} onRows={(next) => { resetAttempt(); setPayRows(next) }} disabled={busy} />
        <div className="ws-ord-bfs-actions">
          <Button type="submit" disabled={busy || !ready}>{t.make}</Button>
        </div>
      </form>
    </div>
  )
}
function Proposals() {
  const box = useBox(), t = useT(), { toast } = useToast(), waiting = useAll('productProposal').filter((one) => one.state === 'pending'), owner = isOwner(box.one('person', box.me))
  if (!waiting.length) return null
  const say = async (id: string, approved: boolean) => { const said = await box.source.orderFromSupplier?.({ action: 'decide_product', id, approved }); toast(said?.ok ? { type: 'success', title: approved ? t.added : t.refused } : { type: 'error', title: t.not }) }
  return (
    <section className="ws-ord-rpt"><h3>{t.asks}</h3><ul className="ws-ord-rpt-list">{waiting.map((one) => (
      <li className="ws-ord-rpt-card" key={one.id}><div className="ws-ord-rpt-top"><strong className="ws-ord-rpt-name">{one.name}</strong><span className="ws-ord-rpt-net">{exact(one.sellPrice, one.currency)}</span></div>
        <div className="ws-ord-rpt-meta">{[one.code, one.supplierName, box.one('person', one.by)?.name].filter(Boolean).map((word) => <span key={word} translate={word === one.code ? "no" : undefined} className={word === one.code ? "notranslate" : undefined}>{word}</span>)}</div>
        {owner ? <div className="ws-ord-bfs-actions"><Button size="sm" onClick={() => void say(one.id, true)}>{t.yes}</Button><Button size="sm" variant="outline" onClick={() => void say(one.id, false)}>{t.no}</Button></div> : null}</li>))}</ul></section>
  )
}

type Pick = { key: number; line?: string; stock?: string; choice?: OfferChoice; propose?: boolean; name: string; count: string; price: number | null }
const emptyPick = (key: number): Pick => ({ key, name: '', count: '1', price: null })

function SupplierChoice({ item, refresh, change, disabled }: {
  item: Pick; refresh: number; change: (part: Partial<Pick>) => void; disabled: boolean
}) {
  const w = useSupplierWords(), { currency } = useHouse()
  const { stock, propose, choice } = item
  const { offers, error, search } = useSupplierOffers(stock, propose, refresh, choice => change({ choice }))
  const details = (one: OfferChoice) => {
    const minutes = Math.floor((Date.now() - one.read) / 60000)
    return [one.colour, one.supplier, one.left === undefined ? one.unit : [fill(w.left, { n: one.left }), one.unit].filter(Boolean).join(' '),
      minutes > 0 ? fill(w.checked, { n: minutes }) : w.recent, one.costCents === undefined ? '' : exact(one.costCents, currency)].filter(Boolean).join(' · ')
  }
  const options = offers ?? []
  const choices = choice && !options.some(o => o.id === choice.id) ? [choice, ...options] : options
  return <>
    {stock && <strong>{item.count} × {item.name} · {exact(item.price!, currency)}</strong>}
    {error ? <p role="alert">{error}</p> : stock && !offers ? <p role="status">{w.loading}</p> :
      stock && options.length === 0 ? <p>{w.empty}</p> : stock && choice && options.length === 1 ? null :
        <SearchSelect label={propose ? w.fresh : w.choose} placeholder={w.search} emptyMessage={w.empty} disabled={disabled}
          loading={!offers} value={choice?.id ?? null} onQueryChange={stock ? undefined : search}
          options={choices.map(o => ({ value: o.id, label: o.name, hint: details(o) }))}
          onValueChange={id => {
            const choice = choices.find(o => o.id === id)
            change({ choice, ...(!stock ? { name: choice?.name ?? '' } : {}) })
          }}
          footer={!stock && <Button type="button" variant="ghost" onClick={() => change({ propose: !propose, choice: undefined, name: '' })}>{propose ? w.search : w.fresh}</Button>} />}
    {choice && <p className="ws-ord-bfs-empty">{details(choice)}{choice.due && <> · {w.arrival} {day(choice.due)}</>}</p>}
  </>
}

function ManualSale({ orderId }: { orderId?: string }) {
  const box = useBox(), order = useOne('order', orderId), { currency, lang } = useHouse(), t = useT(), w = useSupplierWords()
  const [who, setWho] = useState<Buyer>({ name: order?.who ?? '' })
  const [items, setItems] = useState<Pick[]>(() => {
    if (!order) return [emptyPick(0)]
    // Only what we do not have ourselves. Where nothing is missing, somebody came here on purpose and gets every line.
    const missing = new Set(lacks(box, order).map(one => one.id))
    return order.lines.flatMap((l, key) => l.stock && (!missing.size || missing.has(l.stock)) ? [{
      key, line: l.id, stock: l.stock, name: l.words, count: String(l.count), price: l.price,
    }] : [])
  })
  const [busy, setBusy] = useState(false), [refresh, reload] = useState(0)
  const [makeBill, setMakeBill] = useState(true), [payRows, setPayRows] = useState<PayDraft[]>([{ way: 'transfer', amount: '' }])
  const [error, setError] = useState(''), [leads, lead] = useState<{ order: string; quote?: boolean }>(), [valid, setValid] = useState(false), [recorded, done] = useState<{ order: string; bill?: string }>()
  const [refusal, refuse] = useState<{ key: number; why: string; review?: boolean }>()
  const attempt = useRef<string | null>(null)
  const inFlight = useRef(false)
  const reset = () => { setValid(false); setError(''); lead(undefined); if (!inFlight.current) attempt.current = null }
  const set = (key: number, part: Partial<Pick>) => {
    reset()
    const before = items.find(one => one.key === key)
    if (refusal?.key === key && before && (('price' in part && before.price !== part.price) ||
        ('count' in part && Number(before.count) !== Number(part.count)) || ('choice' in part && before.choice?.id !== part.choice?.id))) refuse(undefined)
    setItems(all => all.map(one => one.key === key ? { ...one, ...part } : one))
  }
  const existingPot = order ? potNow(box, order) : undefined
  const total = order ? sumOf(order).all : items.reduce((sum, item) => sum + Number(item.count) * (item.price ?? 0), 0)
  const owed = existingPot ? existingPot.owes : total
  const hasBill = Boolean(existingPot?.bills.some((b) => b.way === 'in' && b.state !== 'void'))
  const paid = parsedPayments(payRows, currency)
  const payBad = paid.bad || paid.sum > owed
  const ready = !busy && !payBad && !!items.length && !!who.name && items.every(one =>
    one.choice && one.name.trim() && Number(one.count) > 0 && one.price !== null)
  const review = order && supplierAsk(order), decision = review && reviewOf(box, order)?.result
  async function submit(action: 'check' | 'place' | 'review') {
    if (inFlight.current || !ready || (refusal && action !== 'review')) return
    inFlight.current = true
    const requestKey = action === 'place' ? (attempt.current ??= newId()) : undefined
    setValid(false); setError(''); lead(undefined)
    setBusy(true)
    try {
      const response = await box.source.orderFromSupplier?.({ action, orderId, ...(requestKey ? { requestKey, makeBill, payments: paid.payments } : {}), who: who.name, ...(who.row ? { row: who.row } : {}),
        lines: items.map(({ line, choice, name, count, price }) => ({ line, choice: choice!.id, name, count: Number(count), sellPrice: price })) })
      const result = await response?.json()
      if (!response?.ok) {
        if (result?.order) lead(result)
        if (result?.refresh) {
          setItems(all => all.map(one => ({ ...one, choice: undefined })))
          reload(n => n + 1)
          refuse(undefined)
        } else if (result?.line !== undefined || result?.review) {
          return refuse({ key: items[result.line ?? 0]!.key, why: serverSays(result.why, lang) ?? t.not, review: result.review })
        }
        return setError(serverSays(result?.why, lang) ?? w.failed)
      }
      if (action === 'check') return setValid(true)
      if (result.pending) return go('orders', 'quotes', result.order)
      done({ order: result.order, ...(result.bill ? { bill: result.bill } : {}) })
    } catch { setError(w.failed) } finally { inFlight.current = false; setBusy(false) }
  }
  const again = () => {
    if (orderId) return go('orders', 'supplier')
    attempt.current = null
    setWho({ name: '' }); setItems([emptyPick(0)]); setPayRows([{ way: 'transfer', amount: '' }]); setMakeBill(true); done(undefined); reload(0)
  }
  return (
    <div className="ws-sheet ws-work ws-ord-bfs">
      <Bar title={w.title} say="" back={{ at: orderId ? ['orders', orderId] : ['orders'], label: t.back }} />
      {recorded ? <>
        <NextStep title={w.recorded} value={exact(total, currency)} note={who.name}>
          <Button onClick={() => go('orders', recorded.order)}>{w.open}</Button>
          {recorded.bill ? <Button variant="outline" onClick={() => go('money', recorded.bill)}>{t.openBill}</Button> : null}
          {recorded.bill ? <Button variant="outline" onClick={() => go('print', 'bill', recorded.bill)}>{t.printBill}</Button> : null}
          <Button variant="outline" onClick={again}>{w.another}</Button>
        </NextStep>
        <Card><CardContent className="ws-ord-bfs">
          <strong>{w.outstanding}</strong>
          {items.map(item => <div key={item.key}>{item.count} × {item.name}
            {item.choice?.due && <p className="ws-ord-bfs-empty">{w.arrival} {day(item.choice.due)}</p>}</div>)}
        </CardContent></Card>
      </> : orderId && !order ? <p role="alert">{w.denied}</p> : <>
        <Proposals />
        <form className="ws-ord-bfs ws-ord-bfs-manual" onSubmit={event => { event.preventDefault(); void submit('place') }}>
          {order ? <strong><span translate="no" className="notranslate">{order.number}</span> · {order.who}</strong> : <Who who={who} onWho={one => { reset(); setWho(one) }} disabled={busy} />}
          {review && !refusal && !error && <p role="status">{!decision ? w.pending : decision.approved ? w.approved : w.declined}</p>}
          {items.map(one => {
            const no = refusal?.key === one.key ? refusal : undefined
            return <Card size="sm" key={one.key}><CardContent className="ws-ord-bfs">
              <SupplierChoice item={one} refresh={refresh} disabled={busy} change={part => set(one.key, part)} />
              {one.propose && one.choice && <Field label={t.name}>{props => <Input {...props} disabled={busy} className="min-h-11" value={one.name} maxLength={160} onChange={e => set(one.key, { name: e.target.value })} />}</Field>}
              {order ? no && <p role="alert">{no.why}</p> : <div className="ws-ord-bfs-nums">
                <Field label={t.many}>{props => <Input {...props} disabled={busy} className="min-h-11" type="number" inputMode="numeric" min={1} value={one.count} onChange={e => set(one.key, { count: e.target.value })} />}</Field>
                <MoneyInput compact disabled={busy} label={one.choice?.unit ? fill(w.per, { unit: one.choice.unit }) : t.price}
                  value={one.price} error={no?.why} onValueChange={price => set(one.key, { price })} />
              </div>}
              {no?.review && <Button type="button" disabled={!ready} onClick={() => void submit('review')}>{w.review}</Button>}
              {items.length > 1 && <Button type="button" disabled={busy} variant="outline" onClick={() => {
                reset(); if (no) refuse(undefined); setItems(all => all.filter(i => i.key !== one.key))
              }}>{t.off}</Button>}
            </CardContent></Card>
          })}
          {!order && <Button type="button" disabled={busy} variant="outline" onClick={() => { reset(); setItems(all => [...all, emptyPick(Math.max(...all.map(i => i.key)) + 1)]) }}><Plus aria-hidden="true" />{t.add}</Button>}
          <SalePaySection total={total} owed={owed} currency={currency} customer={order?.who ?? who.name} hasBill={hasBill} makeBill={makeBill} onMakeBill={(next) => { reset(); setMakeBill(next) }} rows={payRows} onRows={(next) => { reset(); setPayRows(next) }} disabled={busy} />
          {error && <p role="alert">{error}</p>}
          {leads && <Button type="button" variant="outline" className="min-h-11" onClick={() => leads.quote ? go('orders', 'quotes', leads.order) : go('orders', leads.order)}>{leads.quote ? w.toQuote : w.open}</Button>}
          {valid && <p role="status">{w.valid}</p>}
          <div className="ws-ord-bfs-actions">
            <Button type="button" variant="outline" disabled={!ready || !!refusal} onClick={() => void submit('check')}>{w.check}</Button>
            <Button type="submit" disabled={!ready || !!refusal}>{w.order}</Button>
          </div>
        </form>
      </>}
    </div>
  )
}
