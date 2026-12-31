// origin: a partner's screen, set on the box and drawn in our hand. Costs paid ahead (annual rent, insurance, software licenses, tools/supplies):
// spread over their months, reconciled side-by-side against the books, with dual-control early write-off.
import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button, Switch, DateField, Field, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer, SearchSelect } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Bill, Prepaid } from '../base/model.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import { toDay } from '../debts/say.ts'
import { billSum } from '../money/sums.ts'
import { costsOf } from '../profit/costs.ts'
import { daySays, fill, useSum } from '../profit/say.ts'
import { useToday } from '../profit/use.ts'
import {
  allocationsOf,
  answerPrepaidWriteOff,
  beforePrepaid,
  billsForPrepaid,
  nextMonthCharge,
  prepaidGlCheck,
  proposePrepaidWriteOff,
  remainingOf,
  setPrepaid,
  type PrepaidError,
} from './prepaid.ts'
import { useB, type B } from './say.ts'
import { useEntries } from './use.ts'
import { BookViews } from './views.tsx'

const useW = words(
  {
    title: 'Costs paid ahead',
    remaining: 'Still to spread',
    agreesGl: 'Agrees with books',
    diffGl: 'Differs from books by {v}',
    add: 'Add paid ahead',
    empty: 'No costs paid ahead yet',
    emptyWhy: 'Annual rent, insurance, software or tools paid upfront can be spread evenly over their months instead of spiking one month.',
    nameLabel: 'What was paid ahead',
    costLabel: 'Expense category',
    billLabel: 'Paid with this bill (optional)',
    noBill: 'No bill — already paid before books began',
    amountLabel: 'Total amount (without tax)',
    dayLabel: 'Start date',
    monthsLabel: 'Spread over (months)',
    openingLabel: 'Already spread before opening (optional)',
    nextLabel: 'Next: {m} ({v})',
    doneLabel: 'Fully spread',
    writtenOffLabel: 'Written off on {d}',
    allocatedSoFar: 'Spread so far: {v} · Remaining: {r}',
    scheduleTitle: 'Monthly spread posted',
    writeOffTitle: 'Write off early',
    writeOffWhy: 'Reason for early write-off',
    writeOffDay: 'Write-off date',
    borneBy: 'Who bears what is left',
    company: 'Company expense',
    reimbursement: 'Staff reimbursement (receivable)',
    proposeWriteOff: 'Propose write-off',
    separate: 'Require a different owner to approve a write-off',
    waitingTitle: 'Write-offs waiting for approval',
    askedWriteOff: '{w} proposes writing off {v} on {d} ({who}): {why}',
    agree: 'Agree',
    back: 'Send back',
    backWhy: 'Say why you send it back.',
    send: 'Send',
    why: 'Why',
    own: 'You proposed it, so somebody else has to approve.',
    e_name: 'Enter a name, category, positive amount and months.',
    e_much: 'That exceeds the linked bill amount.',
    e_closed: 'That day is in a closed month.',
    e_gone: 'Item or bill not found.',
    e_done: 'Nothing left to write off.',
    e_day: 'Date must be between the start date and today.',
    e_why: 'Write a reason.',
    e_own: 'Somebody else has to approve: you proposed it.',
    e_owner: 'Only an owner can approve or reject.',
    e_stale: 'Remaining value changed since proposed. Propose again.',
  },
  {
    title: 'Chi phí trả trước',
    remaining: 'Còn chờ phân bổ',
    agreesGl: 'Khớp với sổ sách',
    diffGl: 'Lệch sổ sách {v}',
    add: 'Thêm chi phí trả trước',
    empty: 'Chưa có chi phí trả trước nào',
    emptyWhy: 'Tiền thuê cả năm, bảo hiểm, phần mềm hay công cụ dụng cụ có thể chia đều theo từng tháng thay vì dồn vào một tháng.',
    nameLabel: 'Nội dung trả trước',
    costLabel: 'Loại chi phí',
    billLabel: 'Trả theo phiếu chi (không bắt buộc)',
    noBill: 'Không có phiếu — đã có trước khi mở sổ',
    amountLabel: 'Tổng số tiền (chưa thuế)',
    dayLabel: 'Ngày bắt đầu',
    monthsLabel: 'Phân bổ trong (tháng)',
    openingLabel: 'Đã phân bổ trước mở sổ (không bắt buộc)',
    nextLabel: 'Kỳ tới: {m} ({v})',
    doneLabel: 'Đã phân bổ hết',
    writtenOffLabel: 'Đã ghi giảm ngày {d}',
    allocatedSoFar: 'Đã phân bổ: {v} · Còn lại: {r}',
    scheduleTitle: 'Các tháng đã phân bổ',
    writeOffTitle: 'Ghi giảm sớm',
    writeOffWhy: 'Lý do ghi giảm sớm',
    writeOffDay: 'Ngày ghi giảm',
    borneBy: 'Ai chịu phần còn lại',
    company: 'Chi phí công ty',
    reimbursement: 'Nhân viên bồi thường (phải thu)',
    proposeWriteOff: 'Đề nghị ghi giảm',
    separate: 'Yêu cầu chủ khác duyệt ghi giảm',
    waitingTitle: 'Đề nghị ghi giảm chờ duyệt',
    askedWriteOff: '{w} đề nghị ghi giảm {v} ngày {d} ({who}): {why}',
    agree: 'Duyệt',
    back: 'Trả lại',
    backWhy: 'Hãy ghi lý do trả lại.',
    send: 'Gửi',
    why: 'Lý do',
    own: 'Bạn là người đề nghị, nên phải có người khác duyệt.',
    e_name: 'Hãy nhập tên, loại chi phí, số tiền và số tháng.',
    e_much: 'Số tiền vượt quá phiếu chi đã chọn.',
    e_closed: 'Ngày đó thuộc tháng đã khoá sổ.',
    e_gone: 'Không tìm thấy khoản hoặc phiếu.',
    e_done: 'Không còn giá trị để ghi giảm.',
    e_day: 'Ngày phải từ ngày bắt đầu đến hôm nay.',
    e_why: 'Hãy ghi lý do.',
    e_own: 'Phải có người khác duyệt: bạn là người đề nghị.',
    e_owner: 'Chỉ chủ mới duyệt hoặc từ chối được.',
    e_stale: 'Giá trị còn lại đã thay đổi từ lúc đề nghị. Hãy đề nghị lại.',
  },
)

const long = (b: B, months: number) => (months === 12 ? b.oneYear : months % 12 ? fill(b.months, { n: months }) : fill(b.years, { n: months / 12 }))

export function Prepaids({ form, setForm }: { form: boolean; setForm: (open: boolean) => void }) {
  const b = useB(), w = useW(), sum = useSum(), box = useBox(), today = useToday(), house = useHouse(), people = usePeople()
  const owner = isOwner(box.one('person', box.me))
  const all = useAll('prepaid'), entries = useEntries()
  const [shown, setShown] = useState<string | null>(null), [open, setOpen] = useState(false)
  const one = all.find((each) => each.id === shown)

  const list = useMemo(() => [...all].sort((a, z) => Number(!!a.writtenOff) - Number(!!z.writtenOff) || z.day.localeCompare(a.day)), [all])
  const pending = useMemo(() => list.filter((each) => Boolean(each.asks)), [list])
  const gl = useMemo(() => prepaidGlCheck(box, entries, today), [box, entries, today, all])
  const much = sum(gl.bookRemaining)
  const shut = () => { setOpen(false); setForm(false) }

  const line = (each: Prepaid) => {
    if (each.writtenOff && each.writtenOff.day <= today) return fill(w.writtenOffLabel, { d: daySays(each.writtenOff.day, true) })
    const rem = remainingOf(each, today, house.book)
    const next = nextMonthCharge(each, today, house.book)
    return [
      `${b.t_day} ${daySays(each.day, true)}`,
      long(b, each.months),
      rem <= 0 ? w.doneLabel : next ? fill(w.nextLabel, { m: next.month, v: sum(next.cents) }) : fill(b.aMonth, { v: sum(Math.round(each.cents / each.months)) }),
    ].join(' · ')
  }

  return <>
    <div className="ws-profit-when"><BookViews at="prepaid" /></div>
    {owner ? <Switch label={w.separate} checked={!!house.ledger?.separateWriteOffApproval} onCheckedChange={(on) => box.patch('house', 'house', { ledger: { ...house.ledger, separateWriteOffApproval: on } })} /> : null}
    {pending.length ? <section className="ws-profit-asks" aria-label={w.waitingTitle}>
      <h3>{w.waitingTitle} <small>{pending.length}</small></h3>
      <ul>{pending.map((each) => <PendingWriteOff key={each.id} one={each} owner={owner} who={people.get(each.asks!.by)} today={today} />)}</ul>
    </section> : null}

    {list.length ? <>
      <section className="ws-profit-big" aria-label={w.remaining}>
        <header>
          <h2>{w.remaining}</h2>
          <strong style={{ '--n': much.length } as Record<string, number>}>{much}</strong>
          <p>{house.ledger?.on ? (gl.diff ? <span data-down="">{fill(w.diffGl, { v: sum(Math.abs(gl.diff)) })}</span> : <span data-plain="">{w.agreesGl}</span>) : null}</p>
        </header>
      </section>
      <section className="ws-books-list" data-things="" aria-label={w.title}>
        <ul>{list.map((each) => (
          <li key={each.id} data-gone={each.writtenOff ? '' : undefined}>
            <button type="button" onClick={() => { setShown(each.id); setOpen(true) }}>
              <span className="ws-books-name">
                <b>{each.name}</b>
                <small>{line(each)}</small>
              </span>
              <span>
                <strong>{sum(remainingOf(each, today, house.book))}</strong>
                <small>{fill(b.cost, { v: sum(each.cents) })}</small>
              </span>
              <ChevronRight aria-hidden="true" />
            </button>
          </li>
        ))}</ul>
      </section>
    </> : <Nothing under scene="stock-room" title={w.empty} line={w.emptyWhy}><Button onClick={() => setForm(true)}>{w.add}</Button></Nothing>}

    <Drawer open={form || open} onClose={shut} title={open && one ? one.name : w.add} closeLabel={b.close}>
      <PrepaidDrawer key={`${open ? shown : ''} ${form || open ? 1 : 0}`} one={open ? one : undefined} onClose={shut} />
    </Drawer>
  </>
}

function PendingWriteOff({ one, owner, who, today }: { one: Prepaid; owner: boolean; who: ReturnType<ReturnType<typeof usePeople>['get']>; today: string }) {
  const b = useB(), w = useW(), sum = useSum(), box = useBox(), { toast } = useToast()
  const [no, setNo] = useState(false), [why, setWhy] = useState('')
  const ask = one.asks!
  const separate = useHouse().ledger?.separateWriteOffApproval
  const mine = ask.by === box.me && (!owner || separate)
  const decide = (yes: boolean) => {
    const res = answerPrepaidWriteOff(box, one.id, yes, why, today)
    if (typeof res === 'string') toast({ type: 'error', title: w[`e_${res}`] })
    else toast({ type: 'success', title: b.saved })
  }
  return <li>
    <div className="ws-profit-ask">
      <p>
        <b>{one.name}</b>
        <small>{fill(w.askedWriteOff, { w: who?.name ?? '…', v: sum(ask.remaining), d: daySays(ask.day, true), who: ask.borneBy === 'reimbursement' ? w.reimbursement : w.company, why: ask.reason })}</small>
      </p>
      {mine ? <small>{w.own}</small> : owner ? <span>
        <Button size="sm" variant="outline" onClick={() => setNo(!no)}>{w.back}</Button>
        <Button size="sm" variant="outline" onClick={() => decide(true)}>{w.agree}</Button>
      </span> : null}
    </div>
    {no ? <form className="ws-profit-why" onSubmit={(e) => { e.preventDefault(); decide(false) }}>
      <Input aria-label={w.why} placeholder={w.backWhy} value={why} onChange={(e) => setWhy(e.target.value)} />
      <Button type="submit" size="sm" disabled={!why.trim()}>{w.send}</Button>
    </form> : null}
  </li>
}

function PrepaidDrawer({ one, onClose }: { one: Prepaid | undefined; onClose: () => void }) {
  const b = useB(), w = useW(), sum = useSum(), box = useBox(), today = useToday(), house = useHouse(), { toast } = useToast()
  const me = useOne('person', box.me), bills = useAll('bill')
  const costs = useMemo(() => costsOf(box), [box])
  const costOptions = useMemo(() => costs.tree(today).filter((t) => !t.aside).flatMap((t) => t.has.filter((c) => !c.off).map((c) => ({ value: c.id, label: c.name, line: t.name }))), [costs, today])

  const [name, setName] = useState(one?.name ?? '')
  const [cost, setCost] = useState<string | null>(one?.cost ?? costOptions[0]?.value ?? 'insurance')
  const [typed, setTyped] = useState(one ? typedOf(one.cents, house.currency) : '')
  const [day, setDay] = useState(one?.day ?? today)
  const [months, setMonths] = useState(String(one?.months ?? 12))
  const [bill, setBill] = useState<string | null>(one?.bill ?? null)
  const [openingText, setOpeningText] = useState(one?.openingAllocated ? typedOf(one.openingAllocated, house.currency) : '')

  const [woDay, setWoDay] = useState(today)
  const [borneBy, setBorneBy] = useState<'company' | 'reimbursement'>('company')
  const [woReason, setWoReason] = useState('')

  const billOptions = useMemo(() => billsForPrepaid(box).slice(0, 400).map((each: Bill) => ({
    value: each.id,
    label: `${each.who || each.number} · ${sum(billSum(each).net)}`,
    line: daySays(each.paid ?? each.sent, true),
  })), [box, bills])

  const tell = (res: PrepaidError | Prepaid) => {
    if (typeof res === 'string') { toast({ type: 'error', title: w[`e_${res}`] }); return }
    toast({ type: 'success', title: b.saved })
    onClose()
  }

  const pickBill = (id: string | null) => {
    setBill(id)
    const paper = id ? box.one('bill', id) : undefined
    if (!paper) return
    setDay(paper.paid ?? paper.sent)
    if (!typed) setTyped(typedOf(billSum(paper).net, house.currency))
    if (!name.trim()) setName(paper.lines[0]?.words ?? '')
  }

  const schedule = one ? allocationsOf(one, today, house.book) : []
  const allocated = one ? beforePrepaid(one, house.book) + schedule.reduce((s, c) => s + c.cents, 0) : 0
  const remaining = one ? remainingOf(one, today, house.book) : 0

  if (one?.writtenOff) {
    return <div className="ws-profit-form">
      <p className="ws-books-gone">
        <b>{fill(w.writtenOffLabel, { d: daySays(one.writtenOff.day, true) })}</b>
        <span>{one.writtenOff.borneBy === 'reimbursement' ? w.reimbursement : w.company} · {sum(one.writtenOff.remaining)} · {one.writtenOff.reason}</span>
      </p>
      {schedule.length ? <section className="ws-profit-steps">
        <h3>{w.scheduleTitle}</h3>
        <ul>{schedule.map((c) => <li key={c.month}><b>{c.month}</b><small>{sum(c.cents)}</small></li>)}</ul>
      </section> : null}
    </div>
  }

  return <>
    <form className="ws-profit-form" onSubmit={(e) => {
      e.preventDefault()
      const openingAllocated = openingText.trim() ? typedCents(openingText, house.currency) : undefined
      tell(setPrepaid(box, {
        name,
        cost: cost ?? 'insurance',
        cents: typedCents(typed, house.currency) ?? 0,
        day,
        months: Number(months),
        ...(bill ? { bill } : {}),
        ...(openingAllocated !== undefined ? { openingAllocated } : {}),
      }, one?.id))
    }}>
      <Field label={w.nameLabel}>{(props) => <Input {...props} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <SearchSelect label={w.costLabel} placeholder={w.costLabel} emptyMessage={w.costLabel} options={costOptions} value={cost} onValueChange={setCost} />
      <SearchSelect label={w.billLabel} placeholder={w.noBill} emptyMessage={w.noBill} options={billOptions} value={bill} onValueChange={pickBill} />
      <MoneyBox label={w.amountLabel} value={typed} onValueChange={setTyped} currency={house.currency} />
      <DateField label={w.dayLabel} value={toDay(day)} onChange={(d) => d && setDay(toDateKey(d))} />
      <Field label={w.monthsLabel}>{(props) => <Input {...props} inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value.replace(/\D/g, ''))} />}</Field>
      <div className="ws-books-quick" role="group" aria-label={w.monthsLabel}>
        {[6, 12, 24, 36].map((n) => <button key={n} type="button" aria-pressed={months === String(n)} onClick={() => setMonths(String(n))}>{long(b, n)}</button>)}
      </div>
      {!bill ? <MoneyBox label={w.openingLabel} value={openingText} onValueChange={setOpeningText} currency={house.currency} /> : null}
      {one ? <p className="ws-profit-note">{fill(w.allocatedSoFar, { v: sum(allocated), r: sum(remaining) })}</p> : null}
      <ActionFoot stick><Button type="submit">{b.save}</Button></ActionFoot>
    </form>

    {one && schedule.length ? <section className="ws-profit-steps">
      <h3>{w.scheduleTitle}</h3>
      <ul>{schedule.map((c) => <li key={c.month}><b>{c.month}</b><small>{sum(c.cents)}</small></li>)}</ul>
    </section> : null}

    {one && remaining > 0 ? <form className="ws-profit-form ws-books-end" onSubmit={(e) => { e.preventDefault(); tell(proposePrepaidWriteOff(box, one.id, { day: woDay, borneBy, reason: woReason }, today)) }}>
      <h3>{w.writeOffTitle}</h3>
      <DateField label={w.writeOffDay} value={toDay(woDay)} onChange={(d) => d && setWoDay(toDateKey(d))} />
      <div className="ws-books-quick" role="group" aria-label={w.borneBy}>
        <button type="button" aria-pressed={borneBy === 'company'} onClick={() => setBorneBy('company')}>{w.company}</button>
        <button type="button" aria-pressed={borneBy === 'reimbursement'} onClick={() => setBorneBy('reimbursement')}>{w.reimbursement}</button>
      </div>
      <Field label={w.writeOffWhy}>{(props) => <Input {...props} value={woReason} onChange={(e) => setWoReason(e.target.value)} />}</Field>
      <div className="ws-books-two">
        <Button type="submit" variant="outline" disabled={!woReason.trim()}>{w.proposeWriteOff}</Button>
        {me && isOwner(me) ? <Button type="button" variant="ghost" onClick={() => { box.drop('prepaid', one.id); onClose() }}>{b.t_drop}</Button> : null}
      </div>
    </form> : null}
  </>
}
