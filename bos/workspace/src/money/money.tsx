// origin: siso build. The money module: what is still coming, as one figure; what came and went, month by month; every invoice and
// bill under it, the late ones first; and an invoice as the paper it is.
import { ArrowLeft, Plus } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import type { Bill } from '../base/model.ts'
import { usePhone } from '../base/turn.ts'
import { Bar } from '../base/page-bar.tsx'
import { go, to } from '../base/words.ts'
import { late } from '../base/late.ts'
import { PageTabs } from '../base/list.tsx'
import { isOn } from '../own/block.ts'
import { isOwner } from '../base/line.ts'
import { limitsOf, raises } from '../roles/api.ts'
import { Take } from '../orders/take.tsx'
import { Paper } from './paper.tsx'
import { PayeePage } from '../proof/payee.tsx'
import { Bills } from './list.tsx'
import { useT } from './say.ts'
import { useQuietSince } from '../base/reading.ts'
import { Figured } from '../base/reading.tsx'
import { useClosed } from '../roles/sees.ts'
import { hiddenAmount } from '../proof/known.ts'
import { newBill } from './sums.ts'
import '../base/frame.css'
import './money.css'

const Bank = late(() => import('../bank/bank.tsx'))

/** Whoever sees every bill sees the bank beside them (`server/sight.ts` says the same). */
const useBooks = () => { const box = useBox(), me = useOne('person', box.me); useAll('role'); return !!me && (isOwner(me) || raises(limitsOf(box, me), me, 'entry')) }
/** With "Match the money" in the menu the bank has a place of its own, and this page is the invoices. */
function Tabs({ at }: { at: 'bills' | 'bank' }) {
  const t = useT(), books = useBooks(), own = isOn(useHouse(), 'bank')
  if (own) return at === 'bank' ? <a data-up="" className="ws-quiet ws-money-up" href={to('bank', 'lines')}><ArrowLeft aria-hidden="true" />{t.match}</a> : null
  return books ? <PageTabs label={t.money} at={at} all={[{ id: 'bills', label: t.bills, href: to('money') }, { id: 'bank', label: t.bank, href: to('money', 'bank') }]} /> : null
}
export default function Money({ path }: { path: string[] }) {
  const [id, at, ...more] = path, t = useT(), bill = useOne('bill', id), books = useBooks(), house = useHouse()
  if (id === 'bank' && books) return <div className="ws-sheet ws-money"><Tabs at="bank" /><Bank path={[at ?? '', ...more]} /></div>
  if (id === 'payee' && at) return <PayeePage id={at} />
  if (id && !bill) return <NotHere title={t.gone} back={['money']} backLabel={t.back} />
  if (bill?.amountHidden) return <div className="ws-sheet ws-money"><Tabs at="bills" /><p className="ws-none"><span translate="no" className="notranslate">{bill.number}</span> · {hiddenAmount(house.lang)}</p></div>
  return bill && at === 'pay' && bill.way === 'in' ? <Take on={{ bill: bill.id }} /> : bill ? <Paper key={bill.id} bill={bill.who === undefined ? { ...bill, who: '' } : bill} /> : <Till />
}
function Till() {
  const box = useBox(), t = useT(), house = useHouse(), phone = usePhone(), bills = useAll('bill'), start = (way: Bill['way']) => go('money', box.put('bill', newBill(box.all('bill'), way, house.currency, box.me)).id)
  const closed = useClosed(['bill']), since = useQuietSince()
  if (!bills.length && (closed || since !== null)) return <div className="ws-sheet"><Tabs at="bills" /><p className="ws-none"><Figured of={closed ?? { is: 'unread', since: since! }} say={() => null} /></p></div>
  if (!bills.length) return <div className="ws-sheet"><Tabs at="bills" /><Nothing scene="first-sale" picture="money" title={t.first} line={t.firstWhy}><Button onClick={() => start('in')}><Plus aria-hidden="true" />{t.add}</Button></Nothing></div>
  return (
    <div translate="no" className="ws-sheet ws-work ws-money notranslate">
      <Bar title={t.money} say={t.rest} act={{ label: t.add, icon: <Plus aria-hidden="true" />, run: () => start('in') }} more={phone ? [{ id: 'bill', label: t.bill, icon: <Plus aria-hidden="true" />, onSelect: () => start('out') }] : undefined}>{phone ? null : <Button variant="outline" size="sm" onClick={() => start('out')}><Plus aria-hidden="true" />{t.bill}</Button>}</Bar>
      <Tabs at="bills" />
      <Bills />
    </div>
  )
}
