// origin: a partner's screen, taken over as code and set on the box. Taking the money, beside the counter: how they pay in one tap, and what most
// sales do not need as shut lines. Nothing is charged here: a card is taken on the machine that stands beside the till, and this writes down that it was.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeftRight, Banknote, Check, CreditCard, ReceiptText } from 'lucide-react'
import { Button, DateBox, DrawerSection, Input, StateNotice, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Marked } from '../base/marked.tsx'
import { newId, type Bill, type Drawer, type Order } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { inDays } from '../money/sums.ts'
import { creditOf } from '../debts/limit.ts'
import { askSays, overSays } from '../debts/limit-say.ts'
import { billFor } from '../order-rules/acts.ts'
import { wayWords } from '../order-rules/words.ts'
import { allowance, manual } from '../order-rules/selling.ts'
import { stopSays } from '../order-rules/say.ts'
import { potFor } from '../order-rules/pay.ts'
import { applyPromo, promoWhyText } from '../goods-prices/promos.ts'
import { isOwner } from '../base/line.ts'
import { checkout } from './kept.ts'
import { aheadNow, sell, takeRest } from './acts.ts'
import { totalOf } from './basket.ts'
import { quickNotes } from './cash.ts'
import { Amount, Cut, Field, Gap } from './fold.tsx'
import { inCash } from './pay.ts'
import { laid, partsOf, whole, WAYS, wrongSplit, type Split } from './split.ts'
import { usePos } from './pos-words.ts'
import { FirmFields } from '../trade/firm.tsx'
import { buyerOf, firmOf, kindOf, lacks, lacksOf, namesFirm, setBuyer } from '../trade/terms.ts'
import { Heard } from '../came/on-order.tsx'
import { usePoints } from '../customers/points.tsx'
import { giftStops, goodsOf, isGift, taken } from '../customers/points.ts'
import { exact, fill, numbered, useT } from './said.ts'
import { fresh, useCounter, useMayBill, useMayCut } from './use.ts'
import { Today } from '../where/today.tsx'
import { countFrom, numberFor, otherNumber, payShows } from './number.ts'
import { PayCode } from './screen.tsx'
import { useCodes, useShown } from './show.ts'
import { kindOfOld, NOTHING, oldLacks, oldWords } from './old-one.ts'
import { OldFields } from './trade-in-view.tsx'
import { heldIn, tradeInCatalogOf } from './trade-in.ts'

export function Pay({ drawer, order: id }: { drawer: Drawer; /** What was still owed for this one. */ order?: string }) {
  const box = useBox(), t = useT(), p = usePos(), house = useHouse(), { toast } = useToast(), mayCut = useMayCut(), mayBill = useMayBill(), [{ basket }, turn] = useCounter(); useAll('payment')
  const pot = id ? potFor(box, { order: id }) : undefined, currency = pot?.currency ?? house.currency, sum = (n: number) => exact(n, currency), names = wayWords(house.lang), step = house.till?.round
  const paying = useRef(false), [busy, setBusy] = useState(false)
  const [hand, setHand] = useState<Omit<Split, 'cash'>>({ transfer: 0, card: 0, debt: 0 }), [tapped, setTapped] = useState<keyof Split>(), [cash, setCash] = useState<number>(), [given, setGiven] = useState(0)
  const [heard, setHeard] = useState(''), [old, setOld] = useState(NOTHING), olds = tradeInCatalogOf(box), what = oldWords(old, olds), [later, setLater] = useState({ on: false, place: '', day: '', time: '' }), firm = !id && !!basket.row && namesFirm(kindOf(box, basket.row).is), kept = buyerOf(box, basket.row)?.firm, [bill, setBill] = useState({ on: firm && !!house.payto, buyer: basket.who ?? '', company: '', tax: '', email: '' }), [named, setNamed] = useState(() => firmOf(kept ?? {})), [lacked] = useState(() => (id ? [] : lacks(box, basket.row)).length > 0)
  const points = usePoints(id ? undefined : basket.row)
  const [code, setCode] = useState(basket.promo?.code ?? ''), [codeErr, setCodeErr] = useState(''), [needYes, setNeedYes] = useState(false)
  const worth = old.worth, due = (id ? pot?.owes ?? 0 : totalOf(basket).all) - worth, typed = laid(tapped, due, hand), sale = id ? pot?.order : basket, codes = useCodes() && typed.transfer > 0 && typed.transfer <= due && !!sale?.lines.length
  // The code carries the number the sale will have, so the bank's own line can be laid beside it. It is given out once, when a code is first wanted.
  useEffect(() => { if (codes && !id && !basket.number) turn((was) => ({ ...was, basket: { ...was.basket, number: numberFor(box, drawer.till) } })) }, [codes, id, basket.number])
  const way = typed.transfer ? 'transfer' as const : typed.card ? 'card' as const : typed.debt ? 'debt' as const : 'cash' as const
  const told = useShown(payShows(sale, way, way === 'cash' ? inCash(due, step).cash : due, codes ? typed.transfer : undefined), codes), other = id ? undefined : otherNumber(basket.number, told)
  // Somebody else has that number: the basket takes the one the book says, so it is asked again and the code comes under the number of this sale.
  useEffect(() => { if (other) { countFrom(box, other); turn((was) => (was.basket.id === basket.id ? { ...was, basket: { ...was.basket, number: other } } : was)) } }, [other, basket.id])
  if (id && !pot?.order) return <NotHere bare title={t.gone} back={['till']} backLabel={p.back} />
  if (!id && !basket.lines.length) return <StateNotice kind="empty" title={p.empty} why={p.emptyWhy} action={<Button variant="outline" onClick={() => go('till')}>{p.back}</Button>} />
  const rest0 = Math.max(0, due - typed.transfer - typed.card - typed.debt), split: Split = { ...typed, cash: cash ?? rest0 }, rest = due - split.cash - split.transfer - split.card - split.debt
  // The cash that settles it is what the coins there are can make; a part of it is taken to the cent.
  const coins = split.debt ? split.cash : inCash(split.cash, step).cash, who = id ? pot!.order!.who : basket.who, off = totalOf(basket).lines.reduce((n, one) => n + one.share, 0)
  const goods = goodsOf(basket), had = basket.gift && points?.plan.gifts.find((one) => one.id === basket.gift!.id), stale = !id && !!basket.gift && (!had || !points || !!giftStops(had, points.has, goods) || !isGift(box, basket)), offers = id ? [] : points?.plan.gifts.filter((one) => one.id === basket.gift?.id || !giftStops(one, points.has, goods)) ?? []
  const wrong = wrongSplit(due, split, { who, given, coins })
  const all_ = totalOf(basket).all, need = id || later.on || all_ <= 0 ? 0 : aheadNow(box, basket.row, all_), short = need > all_ - split.debt ? need : 0
  const manualOff = !id && manual(box, basket).cents > 0, cap = allowance(box, box.me)
  // Whoever may not write invoices sells all the same: the sale stands in the book, and the invoice is made from it.
  const billed = mayBill && bill.on
  const why = busy ? p.busy : manualOff && !basket.discountReason?.trim() ? p.reason : stale ? p.whyGift : wrong === 'rest' ? fill(p.whyRest, { sum: sum(rest) }) : wrong === 'over' ? fill(p.whyOver, { sum: sum(-rest) }) : wrong === 'who' ? p.whyWho : wrong === 'given' ? p.whyGiven : wrong === 'none' ? t.nothingDue : oldLacks(old, olds) ? p.whyTrade : later.on && !later.place.trim() ? p.whyAddress : billed && !house.payto ? p.whyPayto : firm && billed && lacksOf(named).length ? p.whyFirm : billed && !firm && !(bill.buyer.trim() || bill.company.trim()) ? p.whyBuyer : short ? fill(p.whyAhead, { sum: sum(short) }) : ''
  const credit = id ? undefined : creditOf(box, basket.row, currency), over = credit && split.debt > 0 && credit.owes + split.debt > credit.limit ? { ...credit, row: basket.row!, currency, was: credit.owes, owes: credit.owes + split.debt } : undefined, asks = over && askSays(box, house.lang)
  // One reduction for a sale: a reward stands in place of what somebody typed, and the other way round.
  const cut = (part: Pick<typeof basket, 'off' | 'gift' | 'promo'>) => turn((was) => { const { off: _off, gift: _gift, promo: _promo, ...rest } = was.basket; return { ...was, basket: { ...rest, ...part } } })
  const tryCode = (yes = false) => {
    const res = applyPromo(box, code, { lines: basket.lines, customer: [basket.row], taxIn: basket.taxIn, ...(yes ? { belowCostYes: { by: box.me, at: Date.now() } } : {}) })
    if (!res.ok) { setCodeErr(promoWhyText(res.why, house.lang)); setNeedYes(res.why === 'belowCost'); return }
    setCodeErr(''); setNeedYes(false); cut({ off: res.off, promo: { code: res.code, cents: res.cents, ...(yes ? { belowCostYes: { by: box.me, at: Date.now() } } : {}) } })
  }
  const labels = { cash: names.cash, transfer: names.transfer, card: names.card, debt: p.debt }, now = whole(due, split), all = (way: keyof Split) => { setCash(way === 'cash' ? undefined : 0); setGiven(0); setTapped(way) }, byHand = (part: Partial<typeof hand>) => { setHand({ ...typed, ...part }); setTapped(undefined) }
  const finish = async (event: FormEvent) => {
    event.preventDefault()
    if (why || paying.current) return
    const parts = [...(worth ? [{ way: 'other' as const, amount: worth, why: fill(p.tradeSays, { what }) }] : []), ...partsOf(split, given, step)]
    paying.current = true; setBusy(true)
    const submit = (draft: typeof box) => {
      const had = new Set(worth && id ? potFor(draft, { order: id })?.entries.map((one) => one.id) : [])
      const result = id ? takeRest(draft, id, parts, drawer) : sell(draft, basket, parts, drawer, { ...(later.on ? { later: { place: later.place.trim(), ...(later.day ? { day: later.day } : {}), ...(later.time ? { time: later.time } : {}) } } : {}), ...(heard ? { heard } : {}) })
      if (typeof result !== 'string') {
        if (firm && billed && lacked) setBuyer(draft, basket.row!, { firm: firmOf(named) })
        if (billed && !asks && result) write(draft, result)
        // What was handed in stands beside the payment it is, so it can be found, given back or taken off again.
        const kind = kindOfOld(old, olds), sold = draft.one('order', id ?? basket.id), paid = worth && (kind || isOwner(box.one('person', box.me))) ? potFor(draft, { order: sold?.id })?.entries.find((one) => one.way === 'other' && one.dir === 'in' && one.amount === worth && !had.has(one.id)) : undefined
        if (sold && paid) draft.put('tradeIn', heldIn(newId(), box.me, sold, worth, kind, what, { payment: paid.id }))
      }
      return result
    }
    let done: ReturnType<typeof submit>
    try { done = await checkout(box, submit, manualOff ? 'online' : 'queue') }
    catch (error) {
      toast({ type: 'error', title: error instanceof Error ? error.message : String(error) })
      return
    } finally { paying.current = false; setBusy(false) }
    if (typeof done === 'string' && done !== 'twice') { toast({ type: 'error', title: stopSays(done, house.lang) }); return }
    const sold = id ?? basket.id
    if (!id) fresh(box)
    go('till', 'done', sold)
  }
  const write = (box: import('../base/box.ts').Box, order: Order) => {
    const was = billFor(box, order), name = bill.company.trim() || bill.buyer.trim(), under = [bill.company.trim() && bill.buyer.trim(), bill.tax.trim() && `${p.taxNo} ${bill.tax.trim()}`].filter(Boolean).join('\n'), paid = !potFor(box, { order: order.id })?.owes
    box.put('bill', { ...was, ...(firm ? {} : { who: name }), ...(under && !firm ? { address: under } : {}), ...(bill.email.trim() ? { email: bill.email.trim() } : {}), state: paid ? 'paid' : 'sent', ...(paid ? { paid: inDays(0) } : {}) } satisfies Bill)
  }
  return (
    <form className="ws-pos-form" onSubmit={finish}>
      <div className="ws-pos-total"><span>{p.due}{id ? <small> {pot!.order!.number}</small> : null}</span><strong>{sum(Math.max(0, due))}</strong></div>
      {offers.length || stale ? <DrawerSection title={fill(p.points, { n: numbered(points?.has ?? 0) })}>
        <div className="ws-pos-gifts" role="group" aria-label={p.gifts}>{offers.map((one) => { const on = one.id === basket.gift?.id; return <Button key={one.id} type="button" variant="outline" aria-pressed={on} onClick={() => cut(on ? {} : taken(one, goods))}>{on ? <Check aria-hidden="true" /> : null}<span>{one.name}</span><small>{fill(p.costs, { n: numbered(one.points) })}</small></Button> })}{stale ? <Button type="button" variant="outline" onClick={() => cut({})}>{p.giftDrop}</Button> : null}</div>
      </DrawerSection> : null}
      <DrawerSection title={p.payWay}>
        <div className="ws-pos-chips" role="group" aria-label={p.payWay}>{WAYS.map((way) => { const on = now === way, icon = way === 'cash' ? <Banknote aria-hidden="true" /> : way === 'card' ? <Marked id="payCard" icon={<CreditCard aria-hidden="true" />} size={20} quiet={!on} /> : way === 'transfer' ? <Marked id="payTransfer" icon={<ArrowLeftRight aria-hidden="true" />} size={20} quiet={!on} /> : <Marked id="payCredit" icon={<ReceiptText aria-hidden="true" />} size={20} quiet={!on} />; return <Button key={way} type="button" className="justify-start" data-tender={way} variant="outline" aria-pressed={on} onClick={() => all(way)}>{icon}<span>{labels[way]}</span>{on ? <Check className="ws-pos-way-check" aria-hidden="true" /> : null}</Button> })}</div>
        <PayCode told={told} currency={currency} wanted={codes} />
        <Gap name={<><Marked id="paySplit" icon={null} size={20} quiet />{p.split}</>} open={rest !== 0}><div className="ws-pos-fields">
          <Amount label={labels.cash} value={split.cash} currency={currency} onValue={(n) => { setCash(n); byHand({}) }} />{(['transfer', 'card', 'debt'] as const).map((way) => <Amount key={way} label={labels[way]} value={typed[way]} currency={currency} onValue={(n) => byHand({ [way]: n })} />)}
        </div>{rest !== 0 ? <><p className="ws-pos-row"><span>{p.remaining}</span><strong>{rest < 0 ? '−' : ''}{sum(Math.abs(rest))}</strong></p><Button type="button" variant="outline" onClick={() => setCash(undefined)}>{p.fill}</Button></> : null}</Gap>
        {split.cash > 0 ? <Gap name={p.handed} holds={given > coins ? `${p.change_} ${sum(given - coins)}` : undefined}>
          <div className="ws-pos-notes" role="group" aria-label={p.handed}>{[coins, ...quickNotes(coins, currency).filter((one) => one !== coins)].slice(0, 6).map((one) => <Button key={one} type="button" variant="outline" aria-pressed={given === one} onClick={() => setGiven(given === one ? 0 : one)}>{sum(one)}</Button>)}</div>
          <Amount label={p.handed} value={given} currency={currency} empty onValue={setGiven} />
          {given ? <p className="ws-pos-row" role="status"><span>{given < coins ? p.notEnough : p.change_}</span><strong>{sum(Math.abs(given - coins))}</strong></p> : null}
        </Gap> : null}
      </DrawerSection>
      {id ? null : <>
        {house.found?.till === false ? null : <DrawerSection title={p.heard}><Heard label={p.heard} value={heard} onChange={setHeard} /></DrawerSection>}
        {manualOff ? <Field label={p.reason}><Input required value={basket.discountReason ?? ''} onChange={event => turn({ basket: { ...basket, discountReason: event.target.value }, parts: [] })} /></Field> : null}
        <div className="ws-pos-gaps">
          {mayCut ? <Gap name={p.discount} holds={off ? `${basket.promo?.code ? `${basket.promo.code} · ` : ''}−${sum(off)}` : undefined}>
            {!cap.owner ? <small>{fill(p.upTo, { n: numbered(cap.limit / 100) })}</small> : null}
            <Cut off={basket.off} currency={currency} label={p.discount} onOff={(next) => cut(next ? { off: next } : {})} />
            {house.promos?.length ? (
              <div className="ws-pos-fields">
                <Field label={house.lang === 'vi' ? 'Mã giảm giá' : 'Discount code'}><Input value={code} placeholder="CODE" autoComplete="off" onChange={(event) => { setCode(event.target.value); setCodeErr(''); setNeedYes(false) }} /></Field>
                <Button type="button" variant="outline" onClick={() => tryCode(false)}>{house.lang === 'vi' ? 'Áp dụng' : 'Apply'}</Button>
              </div>
            ) : null}
            {codeErr ? <p className="ws-pos-note" role="alert">{codeErr}{needYes && isOwner(box.one('person', box.me)) ? <> <Button type="button" size="sm" variant="outline" onClick={() => tryCode(true)}>{house.lang === 'vi' ? 'Duyệt bán dưới giá vốn' : 'Allow below cost'}</Button></> : null}</p> : null}
          </Gap> : null}
          <Gap name={p.trade} holds={worth ? `−${sum(worth)}` : undefined}><OldFields value={old} currency={currency} onValue={setOld} /></Gap>
          <Gap name={p.bring} holds={later.on ? later.place || p.yes : undefined}><label className="ws-pos-check"><input type="checkbox" checked={later.on} onChange={(event) => setLater({ ...later, on: event.target.checked })} />{p.bringIt}</label>
            {later.on ? <><Field label={p.address}><Input value={later.place} autoComplete="off" onChange={(event) => setLater({ ...later, place: event.target.value })} /></Field><Today place={later.place} currency={house.currency} onUse={(now) => setLater({ ...later, place: now })} /><div className="ws-pos-fields"><Field label={p.day}><DateBox min={inDays(0)} value={later.day} onChange={(event) => setLater({ ...later, day: event.target.value })} /></Field><Field label={p.time}><TimeBox value={later.time} onChange={(event) => setLater({ ...later, time: event.target.value })} /></Field></div><p className="ws-pos-note">{p.bringWhy}</p></> : null}</Gap>
          {mayBill ? <Gap name={p.invoice} holds={bill.on ? p.yes : undefined} open={firm && lacked}><label className="ws-pos-check"><input type="checkbox" checked={bill.on} onChange={(event) => setBill({ ...bill, on: event.target.checked })} />{p.invoiceIt}</label>
            {bill.on && firm ? <>{lacked ? <FirmFields value={named} onChange={setNamed} /> : <p className="ws-pos-note">{fill(p.toFirm, { name: named.name, tax: named.tax })}</p>}<Field label={p.email}><Input type="email" autoComplete="off" value={bill.email} onChange={(event) => setBill({ ...bill, email: event.target.value })} /></Field></> : bill.on ? <div className="ws-pos-fields">{(['buyer', 'company', 'tax', 'email'] as const).filter(key => key !== 'tax' || box.pack?.taxLookup).map((key) => <Field key={key} label={key === 'tax' ? p.taxNo : p[key]}><Input type={key === 'email' ? 'email' : 'text'} autoComplete="off" value={bill[key]} onChange={(event) => setBill({ ...bill, [key]: event.target.value })} /></Field>)}</div> : null}</Gap> : firm ? <p className="ws-pos-note">{p.invoiceOther}</p> : null}
        </div>
      </>}
      <div className="ws-pos-foot">{over ? <p className="ws-pos-note" role="status" id="ws-pos-over"><b>{overSays(box, over, house.lang)}</b>{asks ? ` ${asks}` : ''}</p> : null}<Button type="submit" className="ws-pos-main text-base" disabled={!!why} aria-describedby={why ? 'ws-pos-why' : undefined}>{asks ? p.askYes : p.pay} · {sum(split.debt || now !== 'cash' ? Math.max(0, due) : coins)}</Button>{why ? <p id="ws-pos-why" className="ws-pos-note" role="status">{why}</p> : null}</div>
    </form>
  )
}
