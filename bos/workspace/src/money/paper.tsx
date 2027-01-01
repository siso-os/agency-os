// origin: siso build. One invoice as paper on a desk. While it is a draft you write straight on it; once sent it stays as it was,
// and a change is a new one. What you print is the paper and nothing else.
import { useContext, useState } from 'react'
import { Ban, Check, ChevronLeft, Copy, HandCoins, Mail, Plus, Printer, RotateCcw, SendHorizontal, ShoppingBag, Trash2, X, Repeat } from 'lucide-react'
import { ContactFace } from '../base/bust.tsx'
import { LogoMark, isWord } from '@siso-blocks/bos'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Button, DateBox } from '@siso-blocks/bos/ui'
import { Moment } from '../base/art.tsx'
import { BarContext } from '../base/bar.ts'
import { useAll, useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { WhoDid } from '../agents/who-did.tsx'
import { newId, type Bill } from '../base/model.ts'
import { Glyph, TONE } from '../base/glyph.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { Bar } from '../base/page-bar.tsx'
import { go, to, when, words } from '../base/words.ts'
import { billKnown, knownSays, readable } from '../proof/known.ts'
import { Papers } from '../proof/papers.tsx'
import { unseen } from '../proof/payee.ts'
import { OurAccount, PaidTo } from '../proof/payee.tsx'
import type { Read } from '../proof/read.ts'
import { Reasons, useReason } from '../proof/reason.tsx'
import { reasonSays, type Because } from '../proof/reasons.ts'
import { useT as useProof } from '../proof/say.ts'
import { TransferQr } from '../proof/transfer-qr.tsx'
import { notPaid } from './undo.ts'
import { oursOf } from '../print/sheet.ts'
import { Went } from '../print/went.tsx'
import { dayKey, dayWords } from '../fields/values.ts'
import { answers, isOwner, mayAnswerFor, payOf } from '../base/line.ts'
import { WaitsFor } from '../people/who.tsx'
import { Held } from '../yes/parts.tsx'
import { agreeBill, agreed, ownYes } from './agree.ts'
import { onBill, potFor } from '../order-rules/pay.ts'
import { knownTo } from './known.tsx'
import { EveryModule } from '../modules.tsx'
import { isOn, turned } from '../own/block.ts'
import { repeatBill } from '../repeats/acts.ts'
import { OneOf } from '../repeats/on-who.tsx'
import { useFirmT } from '../trade/firm-say.ts'
import { lacksFor, named, onPaper } from '../trade/terms.ts'
import { billParts, billSum, cents, isLate, lineSum, major, minor, newBill, rate } from './sums.ts'
import { Today } from '../where/today.tsx'
import { called } from '../base/called.ts'

const useT = words(
  { take: 'Take payment', repeat: 'Send it every month', order: 'Order', off: 'Discount', still: 'Still to pay', back: 'All money', more: 'More', invoice: 'Invoice', bill: 'Bill', to: 'For', from: 'From', number: 'Number', sent: 'Date', due: 'Due', what: 'What', count: 'How many', price: 'Each', sum: 'Amount', add: 'Add a line', net: 'Before tax', tax: 'Tax', all: 'To pay', whole: 'Total', note: 'A last line: how to pay, and thank you', who: 'Who is it for?', whoFrom: 'Who is it from?', ours: 'Your address, phone and tax number. Written once, it stands on every invoice.', where: 'Their address', draft: 'Draft', state_sent: 'Sent', got: 'To pay', late: 'Late', paid: 'Paid', void: 'Cancelled', send: 'Mark as sent', owe: 'It is right', pay: 'It is paid', agree: 'Approve {sum}', agreed: 'agreed', agreeWords: 'agreed your bill', unpaid: 'Not paid after all', print: 'Print', give: 'Print or send', mail: 'Email', copy: 'Copy', cancel: 'Cancel', bin: 'Delete', bold: 'Paid', missing: 'It needs a name and an amount.', pick: 'Choose from', line: 'Take this line out', mailWords: 'Hello,\n\nhere is invoice {n} for {sum}, due {due}.\n\nThank you',
    reminders: 'Reminders sent', stopRemind: 'Stop reminders', resumeRemind: 'Resume reminders', dispute: 'Mark disputed', undispute: 'Clear dispute', remindedOff: 'Automatic reminders stopped', remindedDispute: 'Disputed — reminders stopped' },
  { take: 'Nhận tiền', repeat: 'Gửi lại mỗi tháng', order: 'Đơn hàng', off: 'Giảm giá', still: 'Còn phải trả', back: 'Tất cả', more: 'Thêm', invoice: 'Hoá đơn', bill: 'Khoản phải trả', to: 'Gửi', from: 'Từ', number: 'Số', sent: 'Ngày', due: 'Hạn', what: 'Nội dung', count: 'Số lượng', price: 'Đơn giá', sum: 'Thành tiền', add: 'Thêm dòng', net: 'Trước thuế', tax: 'Thuế', all: 'Phải trả', whole: 'Tổng cộng', note: 'Dòng cuối: cách trả tiền và lời cảm ơn', who: 'Gửi cho ai?', whoFrom: 'Của ai?', ours: 'Địa chỉ, điện thoại và mã số thuế của bạn. Viết một lần, hiện trên mọi hoá đơn.', where: 'Địa chỉ', draft: 'Nháp', state_sent: 'Đã gửi', got: 'Phải trả', late: 'Quá hạn', paid: 'Đã trả', void: 'Đã huỷ', send: 'Đánh dấu đã gửi', owe: 'Đúng rồi', pay: 'Đã trả xong', agree: 'Duyệt {sum}', agreed: 'đã duyệt', agreeWords: 'đã duyệt khoản chi của bạn', unpaid: 'Thật ra chưa trả', print: 'In', give: 'In hoặc gửi', mail: 'Email', copy: 'Sao chép', cancel: 'Huỷ', bin: 'Bỏ đi', bold: 'Đã trả', missing: 'Cần có tên và số tiền.', pick: 'Chọn từ', line: 'Bỏ dòng này', mailWords: 'Xin chào,\n\nđây là hoá đơn {n}, số tiền {sum}, hạn {due}.\n\nCảm ơn',
    reminders: 'Nhắc đã gửi', stopRemind: 'Dừng nhắc tự động', resumeRemind: 'Bật lại nhắc tự động', dispute: 'Đánh dấu khiếu nại', undispute: 'Bỏ khiếu nại', remindedOff: 'Đã dừng nhắc tự động', remindedDispute: 'Đang khiếu nại — đã dừng nhắc' },
)
/** It was said to be paid: a reason first, and then it waits for its money again. */
function Unpaid({ label, onDone }: { label: string; onDone: (why: Because) => void }) {
  const { said, setSaid, ready } = useReason()
  return <Pop label={label} align="end" trigger={<button type="button" className="ws-quiet"><RotateCcw aria-hidden="true" /><span>{label}</span></button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); if (said && ready) { close(); onDone(said) } }}><Reasons said={said} onSaid={setSaid} /><footer><Button type="submit" disabled={!ready}>{label}</Button></footer></form>}</Pop>
}
export function Paper({ bill: kept }: { bill: Bill }) {
  const [justPaid, setJustPaid] = useState(false)
  const bill = readable(kept), unsure = billKnown(kept), proof = useProof(),
    box = useBox(), t = useT(), house = useHouse(), me = useMe(), people = usePeople(), sum = billSum(bill), draft = bill.state === 'draft' && !box.one('order', bill.order)?.einvoice, out = bill.way === 'out', ready = !!bill.who.trim() && sum.all > 0 && (out || !!house.payto) && !(draft && lacksFor(box, bill).length), firm = useFirmT(), lacks = draft && lacksFor(box, bill).length > 0, account = useOne('payee', out ? bill.row : undefined), stuck = !!account && !!unseen(box, bill.row), lang = house.lang, waits = out && bill.state === 'sent' && !agreed(box, bill), mine = waits && mayAnswerFor(box, box.me, bill.by, payOf(bill, box)), yes = out ? people.get(bill.yes?.by ?? '') : undefined
  const set = (part: Partial<Bill>) => box.patch('bill', bill.id, part), line = (id: string, part: Partial<Bill['lines'][number]>) => set({ lines: bill.lines.map((one) => (one.id === id ? { ...one, ...part } : one)) })
  const known = knownTo(box), parts = billParts(bill), entries = useAll('payment'), pot = out ? undefined : potFor(box, { bill: bill.id }), came = entries.length > 0 && !!pot?.entries.length, on = pot && onBill({ bill: () => pot }, bill), covered = bill.state !== 'draft' && !!on?.paid, late = !covered && isLate(bill, dayKey(Date.now())), order = box.one('order', bill.order)
  const copy = () => go('money', box.put('bill', newBill(box.all('bill'), bill.way, bill.currency, box.me, { ...(bill.off ? { off: bill.off } : {}), ...(bill.taxIn ? { taxIn: true } : {}), who: bill.who, address: bill.address, email: bill.email, row: bill.row, tax: bill.tax, note: bill.note, lines: bill.lines.map((one) => ({ ...one, id: newId() })) })).id)
  const every = useContext(EveryModule), repeats = () => { if (!isOn(house, 'repeats')) box.patch('house', 'house', { places: turned(every, house, 'repeats', true) }); go('repeats', repeatBill(box, bill, 'month').id) }
  const reads = (read: Read) => { if (!draft || !out) return; const line = bill.lines[0]; set({ ...(read.number && !bill.number ? { number: read.number } : {}), ...(read.day ? { sent: read.day } : {}), ...(read.cents && !sum.all && line && (read.currency ?? bill.currency) === bill.currency ? { lines: bill.lines.map((one, n) => (n ? one : { ...one, price: read.cents!, count: 1 })) } : {}) }) }
  const fill = (text: string) => text.replace('{n}', bill.number).replace('{sum}', minor(sum.all, bill.currency, undefined, true)).replace('{due}', dayWords(bill.due, true)), mail = `mailto:${encodeURIComponent(bill.email ?? '')}?subject=${encodeURIComponent(`${t.invoice} ${bill.number}, ${house.name}`)}&body=${encodeURIComponent(fill(t.mailWords))}`
  const input = (name: 'who' | 'address' | 'number' | 'note', label: string, rows = 0) => (rows ? <textarea key={`${name}${draft}`} rows={rows} readOnly={!draft} className="ws-ink" defaultValue={bill[name] ?? ''} placeholder={draft ? label : ''} aria-label={label} onBlur={(event) => { if (event.target.value !== (bill[name] ?? '')) set({ [name]: event.target.value }) }} /> : <input key={`${name}${bill[name] ?? ''}`} readOnly={!draft} className="ws-ink" defaultValue={bill[name] ?? ''} placeholder={draft ? label : ''} aria-label={label} onBlur={(event) => { if (event.target.value !== (bill[name] ?? '')) set({ [name]: event.target.value }) }} />)
  const day = (name: 'sent' | 'due', label: string) => <div><dt>{label}</dt><dd>{draft ? <DateBox required className="ws-ink" value={bill[name]} aria-label={label} onChange={(event) => { if (event.target.value) set({ [name]: event.target.value }) }} /> : dayWords(bill[name], true)}</dd></div>
  const goesOut = () => { const paidNow = !!(pot && !pot.owes && pot.paid); if (paidNow) setJustPaid(true); set({ ...(out ? {} : { who: named(box, bill).who, address: named(box, bill).address }), ...(paidNow ? { state: 'paid', paid: dayKey(pot.entries.at(-1)!.at) } : { state: 'sent', ...(out ? ownYes(box) : {}) }), ...(out || !oursOf(house) ? {} : { ours: oursOf(house) }) }) }
  const act = draft ? { icon: out ? <Check aria-hidden="true" /> : <SendHorizontal aria-hidden="true" />, label: out ? t.owe : t.send, off: !ready, why: ready ? undefined : lacks ? firm.needAll : !out && !house.payto ? proof.oursLine : t.missing, run: goesOut }
    : bill.state !== 'sent' ? undefined
      : waits ? mine ? { icon: <Check aria-hidden="true" />, label: fill(t.agree), off: stuck, why: stuck ? proof.waits : undefined, run: () => { agreeBill(box, bill, t.agreeWords) } } : undefined
        : !out ? on?.left ? { icon: <HandCoins aria-hidden="true" />, label: t.take, run: () => go('money', bill.id, 'pay') } : undefined
          : { icon: <Check aria-hidden="true" />, label: t.pay, off: stuck || !!unsure.missing, why: stuck ? proof.waits : undefined, run: () => { setJustPaid(true); box.quietly(() => set({ state: 'paid', paid: dayKey(Date.now()) })) } }
  const bar = useContext(BarContext)
  const more = [
    { id: 'print', label: out ? t.print : t.give, icon: <Printer aria-hidden="true" />, onSelect: () => go('print', 'bill', bill.id) },
    order && { id: 'order', label: t.order, icon: <ShoppingBag aria-hidden="true" />, onSelect: () => go('orders', order.id) },
    !out && !draft && { id: 'mail', label: t.mail, icon: <Mail aria-hidden="true" />, render: <a href={mail} /> },
    !out && bill.state === 'sent' && { id: 'chaseOff', label: bill.chase?.off ? t.resumeRemind : t.stopRemind, icon: <Ban aria-hidden="true" />, onSelect: () => { const { off, ...rest } = bill.chase ?? {}; set({ chase: off ? rest : { ...rest, off: { by: me.id, at: Date.now() } } }) } },
    !out && bill.state === 'sent' && { id: 'dispute', label: bill.chase?.disputed ? t.undispute : t.dispute, icon: <Ban aria-hidden="true" />, onSelect: () => { const { disputed, ...rest } = bill.chase ?? {}; set({ chase: disputed ? rest : { ...rest, disputed: { by: me.id, at: Date.now() } } }) } },
    { id: 'copy', label: t.copy, icon: <Copy aria-hidden="true" />, onSelect: copy },
    !out && !order && !bill.repeat && bill.state !== 'void' && ready && (isOn(house, 'repeats') || isOwner(me)) && { id: 'repeat', label: t.repeat, icon: <Repeat aria-hidden="true" />, onSelect: repeats },
    bill.state === 'sent' && { id: 'cancel', label: t.cancel, icon: <Ban aria-hidden="true" />, separated: true, onSelect: () => set({ state: 'void' }) },
    draft && { id: 'bin', label: t.bin, icon: <Trash2 aria-hidden="true" />, separated: true, onSelect: () => { box.drop('bill', bill.id); go('money') } },
  ]
  const unpaid = bill.state === 'paid' && !came ? <Unpaid label={t.unpaid} onDone={(why) => { setJustPaid(false); notPaid(box, bill.id, why) }} /> : null
  const stateLine = <><span className="ws-tag" data-dot="" style={TONE[covered || bill.state === 'paid' ? 'ok' : late ? 'crit' : bill.state === 'sent' ? 'info' : 'neutral']}>{late ? t.late : covered ? t.paid : bill.state === 'sent' ? (out ? t.got : t.state_sent) : t[bill.state]}</span>{waits && !mine ? <WaitsFor who={answers(box, bill.by, payOf(bill, box))} /> : yes ? <span className="ws-waits-for"><ContactFace name={yes.name} src={yes.photo} size={22} /><span>{called(yes, box.one('house', 'house')?.lang)} {t.agreed}</span></span> : null}<OneOf id={bill.repeat} /><Held of="bill" id={bill.id} /></>
  return (
    <div className="ws-desk">
      {bar ? <>
        <Bar title={`${out ? t.bill : t.invoice}${bill.number ? ` ${bill.number}` : ''}`} say={t.more} back={{ at: ['money'], label: t.back }} act={act} more={more}>{unpaid}</Bar>
        <header>{stateLine}</header>
      </> : <>
        <a data-up="" className="gd-back" href={to('money')}><ChevronLeft aria-hidden="true" />{t.back}</a>
        <header className="ws-desk-bar">
          <div className="ws-desk-state">{stateLine}</div>
          <div className="ws-desk-acts">{unpaid}{act ? <Do icon={act.icon} label={act.label} onClick={act.run} disabled={act.off} {...(act.why ? { title: act.why } : {})} /> : null}<MoreMenu items={more} label={t.more} /></div>
        </header>
      </>}
      <Went of="bill" id={bill.id} href={to('print', 'bill', bill.id)} />
      {lacks && !out ? <p className="ws-proof-ours" role="status"><small>{firm.firstFirm}</small>{bill.row ? <a className="ws-quiet" href={to('customers', bill.row, 'firm')}>{firm.write}</a> : null}</p> : null}
      {draft && !out ? <OurAccount /> : out && bill.row && (draft || bill.state === 'sent') ? <PaidTo id={bill.row} of="row" name={bill.who} /> : null}
      {bill.state === 'void' || (draft && !out) ? null : <Papers missing={bill.state === 'paid' && out} on={{ of: 'bill', id: bill.id }} sum={draft ? undefined : sum.all} currency={bill.currency} onRead={reads} />}
      <article className="ws-bill" lang={lang} data-draft={draft || undefined}>
        <header>
          <div>{out ? null : house.logo ? <LogoMark of={house.logo} on="day" name={house.name} size={isWord(house.logo) ? 34 : 44} /> : <Glyph icon={house.mark} size={26} tile />}{!out && isWord(house.logo) ? null : <b>{out ? t.bill : house.name}</b>}{out ? null : draft && isOwner(me) ? <textarea key={house.head ?? ''} rows={3} className="ws-ink" defaultValue={house.head ?? ''} placeholder={t.ours} aria-label={t.ours} onBlur={(event) => { const head = event.target.value.trim(); if (head !== (house.head ?? '')) box.patch('house', 'house', { head: head || undefined }) }} /> : <small className="ws-bill-ours">{bill.ours ?? (oursOf(house) || undefined) ?? people.get(bill.by)?.email}</small>}</div>
          <h1>{out ? null : t.invoice}<span translate="no" className="notranslate">{input('number', t.number)}</span></h1>
        </header>
        {bill.state === 'paid' ? <em className="ws-stamp"><Moment name="paid" size={64} still={!justPaid} tone="ok" playKey={bill.paid ?? bill.id} /><span>{t.bold}<small>{dayWords(bill.paid)}</small></span></em> : null}
        <section>
          <div><small>{out ? t.from : t.to}</small><div className="ws-bill-who">{input('who', out ? t.whoFrom : t.who)}{draft && known.length ? <Pop label={t.pick} align="end" trigger={<button type="button" className="ws-quiet" aria-label={t.pick}><Plus aria-hidden="true" /></button>}>{(close) => <PickList label={t.pick} items={known} chosen={bill.row ? [bill.row] : []} onPick={(id) => { const one = known.find((other) => other.id === id); set({ row: id, who: one?.label ?? '', email: one?.line, ...onPaper(box, id) }); close() }} />}</Pop> : null}</div>{bill.email ? <small>{bill.email}</small> : null}{draft || bill.address ? input('address', t.where, 2) : null}{draft && bill.address ? <Today place={bill.address} currency={house.currency} onUse={(now) => set({ address: now })} /> : null}</div>
          <dl>{day('sent', t.sent)}{day('due', t.due)}</dl>
        </section>
        <table>
          <thead><tr><th scope="col">{t.what}</th><th scope="col">{t.count}</th><th scope="col">{t.price}</th><th scope="col">{t.sum}</th>{draft ? <th aria-hidden="true" /> : null}</tr></thead>
          <tbody>{bill.lines.map((one, n) => <tr key={one.id}>
            <td>{draft ? <input className="ws-ink" defaultValue={one.words} aria-label={t.what} placeholder={t.what} onBlur={(event) => { if (event.target.value !== one.words) line(one.id, { words: event.target.value }) }} /> : one.words}</td>
            <td>{draft ? <input className="ws-ink" key={one.count} inputMode="decimal" defaultValue={one.count} aria-label={t.count} onBlur={(event) => { const count = Number(rate(event.target.value)); if (count !== one.count) line(one.id, { count }) }} /> : one.count}</td>
            <td>{draft ? <input className="ws-ink" key={one.price} inputMode="decimal" defaultValue={one.price ? major(one.price, bill.currency) : ''} placeholder="0" aria-label={t.price} onBlur={(event) => { const price = cents(event.target.value, bill.currency); if (price !== one.price) line(one.id, { price }) }} /> : minor(one.price, bill.currency, undefined, true)}</td>
            <td>{minor(lineSum(one) - (parts?.lines[n]?.cut ?? 0), bill.currency, undefined, true)}{one.off ? <small> {'percent' in one.off ? `−${one.off.percent}%` : `−${minor(one.off.cents, bill.currency, undefined, true)}`}</small> : null}</td>
            {draft ? <td><button type="button" aria-label={t.line} disabled={bill.lines.length < 2} onClick={() => set({ lines: bill.lines.filter((other) => other.id !== one.id) })}><X aria-hidden="true" /></button></td> : null}
          </tr>)}</tbody>
        </table>
        {draft ? <button type="button" className="ws-quiet" onClick={() => set({ lines: [...bill.lines, { id: newId(), words: '', count: 1, price: 0 }] })}><Plus aria-hidden="true" />{t.add}</button> : null}
        <dl className="ws-bill-sum">{parts && bill.off ? <div><dt>{bill.promo?.code ? `${t.off} (${bill.promo.code})` : t.off}</dt><dd>−{minor(parts.lines.reduce((n, one) => n + one.share, 0), bill.currency, undefined, true)}</dd></div> : null}{parts && (parts.rates.length > 1 || bill.taxIn) ? <><div><dt>{t.net}</dt><dd>{minor(sum.net, bill.currency, undefined, true)}</dd></div>{parts.rates.map((one) => <div key={one.rate}><dt>{t.tax} {one.rate}%</dt><dd>{minor(one.tax, bill.currency, undefined, true)}</dd></div>)}</> : Number(bill.tax) || draft ? <><div><dt>{t.net}</dt><dd>{minor(sum.net, bill.currency, undefined, true)}</dd></div><div><dt>{t.tax} {draft ? <><input className="ws-ink" key={bill.tax} inputMode="decimal" defaultValue={bill.tax} aria-label={`${t.tax}, %`} onBlur={(event) => { const tax = rate(event.target.value); if (tax !== bill.tax) set({ tax }) }} />%</> : `${bill.tax}%`}</dt><dd>{minor(sum.tax, bill.currency, undefined, true)}</dd></div></> : null}<div><dt>{bill.state === 'paid' || bill.state === 'void' ? t.whole : t.all}</dt><dd title={knownSays(unsure, bill.currency, lang).why}>{unsure.missing ? (unsure.cents > 0 ? `${lang === 'vi' ? 'ít nhất' : 'at least'} ${minor(unsure.cents, bill.currency, undefined, true)}` : '–') : minor(unsure.cents, bill.currency, undefined, true)}</dd></div>{on?.had && on.left ? <><div><dt>{t.paid}</dt><dd>−{minor(on.had, bill.currency, undefined, true)}</dd></div><div><dt>{t.still}</dt><dd>{minor(on.left, bill.currency, undefined, true)}</dd></div></> : null}</dl>
        {draft || bill.note ? <footer>{input('note', t.note, 2)}</footer> : null}
      </article>
      {!out && bill.state !== 'draft' && bill.state !== 'void' && pot ? <TransferQr kind="invoice" bill={bill} pot={pot} /> : null}
      <WhoDid of="bill" id={bill.id} />
      {!out && (bill.chase?.sent?.length || bill.chase?.off || bill.chase?.disputed) ? (
        <ul className="ws-proof-undone" aria-label={t.reminders}>
          {bill.chase?.disputed ? <li><b>{t.remindedDispute}</b><small>{[people.get(bill.chase.disputed.by)?.name, when(bill.chase.disputed.at)].filter(Boolean).join(' · ')}</small></li> : null}
          {bill.chase?.off ? <li><b>{t.remindedOff}</b><small>{[people.get(bill.chase.off.by)?.name, when(bill.chase.off.at)].filter(Boolean).join(' · ')}</small></li> : null}
          {(bill.chase?.sent ?? []).map((one) => <li key={one.id}><b>{t.reminders}: {one.way} → {one.to}</b><small>{when(one.at)} · {one.words}</small></li>)}
        </ul>
      ) : null}
      {bill.undone?.length ? <ul className="ws-proof-undone">{bill.undone.map((one) => <li key={one.id}><b>{proof.back}: {reasonSays(house, one.reason) ?? one.why}</b><small>{[reasonSays(house, one.reason) === one.why ? '' : one.why, people.get(one.by)?.name, when(one.at)].filter(Boolean).join(' · ')}</small></li>)}</ul> : null}
    </div>
  )
}
