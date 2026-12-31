// origin: siso build. The end of a seller's day: what they sold, the chats they answered and how fast, and a word to whoever comes next. An owner sees everybody's.
import { useMemo, useState } from 'react'
import { Button, DateField, Field, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { Bar } from '../base/page-bar.tsx'
import { words } from '../base/words.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { exact } from '../till/said.ts'
import { readEodReports, type ComputedSellerEod } from './eod-report.ts'

const useT = words(
  { title: 'End of the day', back: 'Orders', day: 'Day', all: 'Everybody', orders: 'Orders', chats: 'Chats answered', open: 'Still waiting for an answer', reply: 'Usual reply', slowest: 'Slowest', min: 'min', none: 'No chats answered', note: 'For whoever comes next', send: 'Hand in', again: 'Hand in again', sent: 'Handed in', done: 'Handed in', not: 'It could not be handed in.' },
  { title: 'Báo cáo cuối ngày', back: 'Đơn đặt hàng', day: 'Ngày', all: 'Cả nhóm', orders: 'Đơn', chats: 'Khách đã trả lời', open: 'Khách còn chờ trả lời', reply: 'Thường trả lời trong', slowest: 'Lâu nhất', min: 'phút', none: 'Chưa trả lời khách nào', note: 'Nhắn cho ca sau', send: 'Nộp báo cáo', again: 'Nộp lại', sent: 'Đã nộp', done: 'Đã nộp báo cáo', not: 'Chưa nộp được.' },
)

export default function EndOfDay() {
  const box = useBox(), t = useT(), [day, setDay] = useState(() => dayKey(Date.now())), me = box.one('person', box.me)
  const orders = useAll('order'), bills = useAll('bill'), turns = useAll('turn'), threads = useAll('thread'), reports = useAll('eodReport')
  const said = useMemo(() => (me ? readEodReports(box, me, { day }) : undefined), [box, me, day, orders, bills, turns, threads, reports])
  const value = said?.ok ? said.value : undefined
  return (
    <div className="ws-sheet ws-work ws-ord-rpt">
      <Bar title={t.title} say="" back={{ at: ['orders'], label: t.back }} />
      <DateField label={t.day} value={new Date(dayAt(day))} maxDate={new Date()} onChange={(to) => { if (to) setDay(dayKey(to.getTime())) }} />
      {value && isOwner(me) && value.sellers.length > 1 ? <article className="ws-ord-rpt-card"><Head name={t.all} sum={exact(value.team.net, value.currency)} /><Counts one={value.team} /></article> : null}
      <ul className="ws-ord-rpt-list">{value?.sellers.map((one) => <li key={`${one.seller} ${day}`}><Seller one={one} mine={one.seller === box.me} /></li>)}</ul>
    </div>
  )
}
const Head = ({ name, sum }: { name: string; sum: string }) => <div className="ws-ord-rpt-top"><h3 className="ws-ord-rpt-name">{name}</h3><strong className="ws-ord-rpt-net">{sum}</strong></div>
function Counts({ one }: { one: Pick<ComputedSellerEod, 'orders' | 'chatsHandled' | 'unansweredChats' | 'medianReplyMin' | 'maxReplyMin'> }) {
  const t = useT()
  return <div className="ws-ord-rpt-meta"><span>{t.orders}: <strong>{one.orders}</strong></span><span>{t.chats}: <strong>{one.chatsHandled}</strong></span><span>{t.open}: <strong>{one.unansweredChats}</strong></span>
    {one.medianReplyMin === undefined ? <span>{t.none}</span> : <><span>{t.reply}: <strong>{one.medianReplyMin} {t.min}</strong></span><span>{t.slowest}: <strong>{one.maxReplyMin} {t.min}</strong></span></>}</div>
}
function Seller({ one, mine }: { one: ComputedSellerEod; mine: boolean }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [note, setNote] = useState(one.submitted?.note ?? ''), [busy, setBusy] = useState(false)
  const send = async () => {
    setBusy(true)
    const said = await box.source.orderDay?.({ day: one.day, seller: one.seller, note }).finally(() => setBusy(false))
    toast(said?.ok ? { type: 'success', title: t.done } : { type: 'error', title: t.not })
  }
  return (
    <article className="ws-ord-rpt-card"><Head name={one.sellerName} sum={exact(one.net, one.currency)} /><Counts one={one} />
      {mine ? <form className="ws-ord-bfs" onSubmit={(event) => { event.preventDefault(); void send() }}>
        <Field label={t.note}>{(props) => <Textarea {...props} rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
        <div className="ws-ord-bfs-actions"><Button type="submit" disabled={busy}>{one.submitted ? t.again : t.send}</Button></div>
      </form> : one.submitted ? <p className="ws-ord-bfs-empty">{t.sent}{one.submitted.note ? `: ${one.submitted.note}` : ''}</p> : null}
    </article>
  )
}
