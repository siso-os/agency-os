// Historical source recorded in partner.jsonl.
import { useMemo, useState } from 'react'
import { Button, DateField, Field, Input, SegmentedControl, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, NextStep, SearchSelect } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { mayAnswerFor, payOf } from '../base/line.ts'
import { heapsOf } from '../bank/books.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { askFor } from '../buying/api.ts'
import { debtors, took } from '../debts/door.ts'
import { agreeBill, agreed, inDays, isWageHeap, maySeeWages } from '../money/index.ts'
import { newId } from '../base/model.ts'
import { isKept } from '../order-rules/acts.ts'
import { MOST, keepPaper } from '../proof/papers.ts'
import { Pick } from '../proof/papers.tsx'
import { readPaper } from '../proof/read.ts'
import { useT as useProof } from '../proof/say.ts'
import { cantWrite, setOpening, writeDown } from './acts.ts'
import type { Where } from './book.ts'
import { payables } from './payables.ts'
import { cantSays, fill, toDay, typedCents, useMoney, useT } from './say.ts'

const CUSTOMER_RECEIPT_WORDS = new Set(['thu tien hang', 'sales receipts'])
const SUPPLIER_PAY_WORDS = new Set(['chi thanh toan nha cung cap', 'supplier payments'])
const isCustomerReceiptHeap = (heap: string | null) => !!heap && CUSTOMER_RECEIPT_WORDS.has(fold(heap.trim()))
const isSupplierPayHeap = (heap: string | null) => !!heap && SUPPLIER_PAY_WORDS.has(fold(heap.trim()))

type Draft = { id: string; words: string; amount: string; receipt?: { file: File; photo: boolean } }
const blank = (): Draft => ({ id: newId(), amount: '', words: '' })
function useDate(initial: string) {
  const [day, set] = useState(initial)
  return { day, field: { value: toDay(day), onChange: (date: Date | null | undefined) => { if (date) set(toDateKey(date)) } } }
}

export function Opening({ onClose }: { onClose: () => void }) {
  const box = useBox(), { book, currency } = useHouse(), t = useT(), { toast } = useToast()
  const date = useDate(book?.on ?? inDays(-1))
  const [values, change] = useState(() => ({ cash: typedOf(book?.cash, currency), bank: typedOf(book?.bank, currency) }))
  const cash = typedCents(values.cash, currency), bank = typedCents(values.bank, currency)
  const ready = !!date.day && cash !== undefined && bank !== undefined
  return <form className="ws-cash-form" onSubmit={event => {
    event.preventDefault()
    if (!ready) return
    setOpening(box, date.day, cash, bank)
    toast({ title: t.saved, type: 'success' })
    onClose()
  }}>
    <p className="ws-cash-note">{t.openSays}</p>
    <DateField {...date.field} label={t.openDay} />
    {(['cash', 'bank'] as const).map(key => <MoneyBox key={key} currency={currency} value={values[key]}
      label={key === 'cash' ? t.openCash : t.openBank} onValueChange={value => change({ ...values, [key]: value })} />)}
    <ActionFoot note={ready ? undefined : t.openNeeds} stick><Button disabled={!ready} type="submit">{t.save}</Button></ActionFoot>
  </form>
}

export function Write({ onClose }: { onClose: () => void }) {
  const box = useBox(), t = useT(), proof = useProof(), { currency } = useHouse(), money = useMoney(), { toast } = useToast()
  const bills = useAll('bill'), orders = useAll('order'), payments = useAll('payment'), openings = useAll('openingDebt'), buys = useAll('buy'), slips = useAll('slip'), credits = useAll('supplierCredit'), costs = useAll('cost')
  const [draft, update] = useState(blank), [posted, finish] = useState<{ note: string; cents: number } | null>(null), date = useDate(inDays(0))
  const [dir, direction] = useState<'in' | 'out'>('out'), [where, fund] = useState<Where>('cash'), [heap, category] = useState<string | null>(null)
  const [debtorId, setDebtorId] = useState<string | null>(null), [buyId, setBuyId] = useState<string | null>(null), [payMode, setPayMode] = useState<'now' | 'ask'>('now')
  const today = inDays(0)
  const canWages = maySeeWages(box, box.one('person', box.me))
  const heapOptions = useMemo(() => heapsOf(box, dir).filter(label => canWages || !isWageHeap(box, label)).map(label => ({ label, value: label })), [box, dir, canWages, bills, costs])
  const wantCustomer = dir === 'in' && isCustomerReceiptHeap(heap)
  const wantBuy = dir === 'out' && isSupplierPayHeap(heap)
  const openDebtors = useMemo(() => (wantCustomer ? debtors(box, today).filter(one => one.currency === currency && one.owes > 0) : []), [box, wantCustomer, today, currency, bills, orders, payments, openings])
  const pickedDebtor = wantCustomer && debtorId ? openDebtors.find(one => one.id === debtorId) : undefined
  const openBuys = useMemo(() => (wantBuy ? payables(box, today).flatMap(one => (one.of === 'buy' && one.buy && one.currency === currency && (one.freeAmount ?? 0) > 0 && !one.uneven ? [{ buy: one.buy, free: one.freeAmount! }] : [])) : []), [box, wantBuy, bills, buys, slips, credits, currency, today])
  const pickedBuy = wantBuy && buyId ? openBuys.find(one => one.buy.id === buyId) : undefined
  const { id, amount, words, receipt } = draft, cents = typedCents(amount, currency) ?? 0
  const canPayNow = !!pickedBuy && mayAnswerFor(box, box.me, box.me, payOf({ id: '', way: 'out', number: '', who: pickedBuy.buy.who, ...(pickedBuy.buy.from ? { row: pickedBuy.buy.from } : {}), lines: [{ id: '', words: '', count: 1, price: Math.max(1, cents), buy: pickedBuy.buy.id }], tax: '0', currency, sent: date.day, due: date.day, state: 'sent', by: box.me, at: Date.now() }, box))
  const entry = { id, dir, where, words, cents, day: date.day, heap: heap ?? '' }
  const linkError = pickedDebtor && cents > pickedDebtor.owes ? fill(t.customerOver, { v: money(pickedDebtor.owes) }) : pickedBuy && cents > pickedBuy.free ? fill(t.buyOver, { v: money(pickedBuy.free) }) : undefined
  const baseError = cantWrite(entry), errorNote = linkError ?? (!baseError ? undefined : cents ? cantSays(t, baseError) : t.needs)
  const fail = (title: string) => toast({ type: 'error', title })
  async function attach(file: File, photo: boolean) {
    if (file.size > MOST) return fail(proof.big)
    update({ ...draft, receipt: { file, photo } })
    const scan = await readPaper(file, currency)
    if (amount || !scan.cents || (scan.currency && scan.currency !== currency)) return
    const found = typedOf(scan.cents, currency)
    update(current => current.receipt?.file === file && !current.amount ? { ...current, amount: found } : current)
    if (scan.day && scan.day <= inDays(0)) date.field.onChange(toDay(scan.day))
    toast({ title: proof.filled, type: 'info' })
  }
  function save() {
    if (baseError || linkError) return
    if (pickedDebtor) {
      const stop = took(box, pickedDebtor.pieces, cents, where === 'cash' ? 'cash' : 'transfer', { on: date.day, ...(words.trim() ? { why: words.trim() } : {}) })
      if (stop) return fail(t.cantPayLink)
      finish({ note: [t[dir], heap, pickedDebtor.name, words].filter(Boolean).join(' · '), cents })
      return
    }
    if (pickedBuy) {
      const made = box.together(() => {
        const [bill] = askFor(box, [{ id: pickedBuy.buy.id, amount: cents }], date.day)
        if (!bill) return null
        const payNow = canPayNow && payMode === 'now'
        if (payNow) {
          if (!agreed(box, bill)) agreeBill(box, bill, '')
          box.patch('bill', bill.id, { state: 'paid', paid: date.day, ...(where === 'cash' ? { cash: true } : {}), ...(words.trim() ? { note: words.trim() } : {}) })
        }
        return { bill, payNow }
      })
      if (!made) return fail(t.cantPayLink)
      finish({ note: [made.payNow ? t.paidNow : t.sentForYes, pickedBuy.buy.who, pickedBuy.buy.number].filter(Boolean).join(' · '), cents })
      if (receipt) void isKept(box).then(kept => kept ? keepPaper(box, { of: 'bill', id: made.bill.id }, receipt.file, receipt.photo) : undefined).catch(() => fail(proof.off))
      return
    }
    const result = writeDown(box, entry)
    if (typeof result === 'string') return fail(cantSays(t, result))
    finish({ note: [t[dir], heap, words].filter(Boolean).join(' · '), cents })
    if (receipt) void isKept(box).then(kept => kept ? keepPaper(box, { of: 'bill', id: result.id }, receipt.file, receipt.photo) : undefined).catch(() => fail(proof.off))
  }
  const options = (values: ('cash' | 'bank' | 'in' | 'out')[]) => values.map(value => ({ value, label: t[value] }))
  const submitTemplate = pickedBuy ? (canPayNow && payMode === 'now' ? t.writePaid : t.writeAsk) : dir === 'in' ? t.writeIn : t.writeOut
  const submit = fill(submitTemplate, { v: cents ? money(cents) : '' }).replace(/ {2,}/g, ' ')
  if (posted) return <div className="ws-cash-form">
    <NextStep title={pickedBuy && !(canPayNow && payMode === 'now') ? t.sentForYes : t.written} note={posted.note} value={money(posted.cents)}>
      <Button onClick={() => { update(blank()); setDebtorId(null); setBuyId(null); finish(null) }} type="button">{t.writeAnother}</Button>
      <Button onClick={onClose} variant="outline" type="button">{t.close}</Button>
    </NextStep>
  </div>
  return <form className="ws-cash-form" onSubmit={e => { e.preventDefault(); save() }}>
    <SegmentedControl options={options(['out', 'in'])} label={t.way} value={dir} onValueChange={v => { direction(v as typeof dir); category(null); setDebtorId(null); setBuyId(null) }} />
    <MoneyBox currency={currency} value={amount} label={t.much} onValueChange={amount => update({ ...draft, amount })} />
    <SearchSelect value={heap} onValueChange={next => { category(next); setDebtorId(null); setBuyId(null) }} label={t.heap} emptyMessage={t.noHeap} placeholder={t.pickHeap} options={heapOptions} />
    {wantCustomer ? <>
      <SearchSelect value={debtorId} onValueChange={setDebtorId} label={t.linkCustomer} emptyMessage={t.noCustomer} placeholder={t.pickCustomer} options={openDebtors.map(one => ({ value: one.id, label: `${one.name} · ${money(one.owes)}` }))} />
      <p className="ws-cash-note">{pickedDebtor ? fill(t.customerOwes, { v: money(pickedDebtor.owes) }) : t.customerHint}</p>
    </> : null}
    {wantBuy ? <>
      <SearchSelect value={buyId} onValueChange={setBuyId} label={t.linkBuy} emptyMessage={t.noBuy} placeholder={t.pickBuy} options={openBuys.map(({ buy, free }) => ({ value: buy.id, label: `${buy.who} · ${buy.number} · ${money(free)}` }))} />
      <p className="ws-cash-note">{pickedBuy ? fill(t.buyOwes, { v: money(pickedBuy.free) }) : t.buyHint}</p>
      {canPayNow ? <SegmentedControl options={[{ value: 'now', label: t.paidNow }, { value: 'ask', label: t.askOnly }]} label={t.payTiming} value={payMode} onValueChange={v => setPayMode(v as 'now' | 'ask')} /> : null}
    </> : null}
    <Field label={t.note}>{props => <Input {...props} onChange={e => update({ ...draft, words: e.target.value })} value={words} />}</Field>
    <div className="ws-cash-pair">
      <div className="ws-cash-of"><span>{t.wasIn}</span><SegmentedControl options={options(['cash', 'bank'])} value={where} label={t.wasIn} onValueChange={v => fund(v as Where)} /></div>
      <DateField {...date.field} label={t.date} />
    </div>
    <div className="ws-proof">
      {receipt && <p className="ws-cash-note">{receipt.file.name || proof.photo}</p>}
      {box.source.keepFile && <Pick quiet={!!receipt} onFile={(file, photo) => void attach(file, photo)} />}
    </div>
    <ActionFoot stick note={errorNote}><Button disabled={!!errorNote} type="submit">{submit}</Button></ActionFoot>
  </form>
}
