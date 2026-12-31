// origin: siso build. Reminders that go out by themselves: a road from before the due day to long after it, each stop with its message as the customer
// reads it, a first round to look at before anything leaves, and what went out.
import { useRef, useState } from 'react'
import { Bell, Check, Plus, Trash2 } from 'lucide-react'
import { Button, Select, Switch, useToast } from '@siso-blocks/bos/ui'
import { Line, Lines } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId, type Bill, type BillChaseStep, type ChaseRules } from '../base/model.ts'
import { to, when, words } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { onBill, tillOf } from '../order-rules/pay.ts'
import { chaseDue, chaseWords, defaultChase } from './chase.ts'
import { fill, useMoney } from './say.ts'

const useT = words(
  { title: 'Automatic reminders', off: 'Off. Nothing goes out by itself.', wait: 'Turned on, waiting for your yes on the first round below before anything leaves.', live: 'On. It stops at once when a bill is paid, promised, disputed or paused.', owners: 'Only an owner can change automatic reminders.',
    every: 'Fewest days between reminders', repeat: 'Remind up to three more times after the last step', ways: 'Send by', email: 'Email', sms: 'SMS', before: '{n} days before', onDay: 'The due day', after: '{n} days after', day1: '1 day before', dayAfter: '1 day after', whenIs: 'When', isBefore: 'days before it is due', isOn: 'on the due day', isAfter: 'days after it was due', says: 'What it says', reads: 'What {who} reads', put: 'Put in', who: 'Name', number: 'Bill number', sum: 'What is owed', due: 'Due day', house: 'Your name', page: 'The page of the bill is added below, where they can pay.', add: 'Add a step', drop: 'Remove step',
    first: 'First round to check', firstLine: 'Look at what would go out now. Nothing leaves until you say yes.', firstNone: 'Nothing is due to go out today. Once you say yes, reminders will start on the next due bill.', yes: 'Yes, start sending', yesDone: 'Automatic reminders are live',
    sent: 'Sent automatically', sentNone: 'No automatic reminders have gone out yet.' },
  { title: 'Nhắc thanh toán tự động', off: 'Đang tắt. Không tự gửi gì.', wait: 'Đã bật, đang chờ bạn duyệt đợt đầu bên dưới trước khi gửi.', live: 'Đang chạy. Tự dừng ngay khi hoá đơn đã trả, đã hẹn, có khiếu nại hoặc bị tạm dừng.', owners: 'Chỉ chủ mới đổi được nhắc tự động.',
    every: 'Ít nhất bao nhiêu ngày giữa hai lần nhắc', repeat: 'Nhắc thêm tối đa ba lần sau bước cuối', ways: 'Gửi qua', email: 'Email', sms: 'SMS', before: 'Trước hạn {n} ngày', onDay: 'Đúng ngày hạn', after: 'Sau hạn {n} ngày', day1: 'Trước hạn 1 ngày', dayAfter: 'Sau hạn 1 ngày', whenIs: 'Khi nào', isBefore: 'ngày trước hạn', isOn: 'đúng ngày hạn', isAfter: 'ngày sau hạn', says: 'Nội dung', reads: '{who} sẽ đọc', put: 'Chèn', who: 'Tên khách', number: 'Số hoá đơn', sum: 'Số tiền còn nợ', due: 'Ngày hạn', house: 'Tên của bạn', page: 'Trang của hoá đơn được thêm bên dưới, khách trả tiền tại đó.', add: 'Thêm bước', drop: 'Bỏ bước',
    first: 'Đợt đầu tiên cần duyệt', firstLine: 'Xem những tin sẽ gửi hôm nay. Chưa tin nào rời đi trước khi bạn đồng ý.', firstNone: 'Hôm nay chưa có hoá đơn nào đến lượt nhắc. Khi bạn đồng ý, hệ thống sẽ nhắc từ hoá đơn tiếp theo.', yes: 'Đồng ý, bắt đầu gửi', yesDone: 'Đã bật nhắc thanh toán tự động',
    sent: 'Đã gửi tự động', sentNone: 'Chưa có nhắc tự động nào được gửi.' },
)

const DAY = 86_400_000, TAGS = ['who', 'number', 'sum', 'due', 'house'] as const
const stepLabel = (t: ReturnType<typeof useT>, days: number) => (days === 0 ? t.onDay : days === -1 ? t.day1 : days === 1 ? t.dayAfter : days < 0 ? fill(t.before, { n: -days }) : fill(t.after, { n: days }))

/** One stop of the road: the message as it arrives, with a real bill in it, and beside it when it goes and what it says. */
function Stop({ step, bill, owes, owner, last, set, drop }: { step: BillChaseStep; bill: Bill; owes: number; owner: boolean; last: boolean; set: (part: Partial<BillChaseStep>) => void; drop: () => void }) {
  const house = useHouse(), t = useT(), area = useRef<HTMLTextAreaElement>(null), side = step.days < 0 ? -1 : step.days > 0 ? 1 : 0
  const seen = { ...bill, due: dayKey(Date.now() - step.days * DAY) }
  const put = (tag: string) => { const at = area.current, from = at?.selectionStart ?? step.words.length, to = at?.selectionEnd ?? from; set({ words: `${step.words.slice(0, from)}{${tag}}${step.words.slice(to)}` }); at?.focus() }
  return (
    <div className="ws-chase-stop">
      <figure>
        <figcaption>{fill(t.reads, { who: bill.who })}</figcaption>
        <blockquote>{chaseWords(house, seen, owes, step)}</blockquote>
        <small>{t.page}</small>
      </figure>
      <div>
        <label htmlFor={`when-${step.id}`}>{t.whenIs}</label>
        <div className="ws-chase-when">
          {side ? <input id={`when-${step.id}`} type="number" min={1} max={365} className="ws-box" value={Math.abs(step.days)} onChange={(event) => set({ days: side * Math.min(365, Math.max(1, Math.round(Number(event.target.value)) || 1)) })} /> : null}
          <Select {...(side ? { 'aria-label': t.whenIs } : { id: `when-${step.id}` })} className="ws-box" value={side} onChange={(event) => set({ days: Number(event.target.value) * (Math.abs(step.days) || 3) })}>
            <option value={-1}>{t.isBefore}</option><option value={0}>{t.isOn}</option><option value={1}>{t.isAfter}</option>
          </Select>
          {owner && !last ? <button type="button" className="ws-quiet" onClick={drop}><Trash2 aria-hidden="true" />{t.drop}</button> : null}
        </div>
        <label htmlFor={`says-${step.id}`}>{t.says}</label>
        <textarea ref={area} id={`says-${step.id}`} rows={4} maxLength={600} className="ws-box" value={step.words} onChange={(event) => set({ words: event.target.value })} />
        <div className="ws-chase-tags" role="group" aria-label={t.put}>{TAGS.map((tag) => <button key={tag} type="button" onClick={() => put(tag)}><Plus aria-hidden="true" />{t[tag]}</button>)}</div>
      </div>
    </div>
  )
}

export function Chase() {
  const box = useBox(), house = useHouse(), me = useMe(), owner = isOwner(me), t = useT(), money = useMoney(), { toast } = useToast()
  const bills = useAll('bill'), today = dayKey(Date.now()), rules: ChaseRules = house.chase ?? defaultChase(house.lang)
  const save = (next: ChaseRules) => box.patch('house', 'house', { chase: next })
  const toggleOn = (on: boolean) => save({ ...rules, on, ...(on ? {} : { yes: undefined }) })
  const approve = () => { save({ ...rules, on: true, yes: { by: me.id, at: Date.now() } }); toast({ type: 'success', title: t.yesDone }) }
  const setStep = (id: string, part: Partial<BillChaseStep>) => save({ ...rules, steps: rules.steps.map((one) => (one.id === id ? { ...one, ...part } : one)) })
  const addStep = () => {
    const max = rules.steps.length ? Math.max(...rules.steps.map((one) => one.days)) : 0
    const nextDays = max >= 0 ? max + 7 : 0
    const id = newId(); setAt(id)
    save({ ...rules, steps: [...rules.steps, { id, days: nextDays, words: defaultChase(house.lang).steps.at(-1)!.words }] })
  }
  const toggleWay = (way: 'email' | 'sms') => {
    const cur = rules.ways ?? ['email', 'sms'], next = cur.includes(way) ? cur.filter((one) => one !== way) : [...cur, way]
    if (next.length) save({ ...rules, ways: next })
  }
  const steps = [...rules.steps].sort((a, z) => a.days - z.days), [at, setAt] = useState(''), stop = steps.find((one) => one.id === at) ?? steps[0]
  const real = bills.filter((one) => one.way === 'in' && one.state === 'sent' && one.lines.length).sort((a, z) => a.due.localeCompare(z.due))[0]
  const example: Bill = real ?? { id: '', way: 'in', number: 'A-1042', who: 'Ada Nash', lines: [], tax: '', currency: house.currency, sent: today, due: today, state: 'sent', by: me.id, at: 0 }, owes = (real && onBill(tillOf(box), real).left) || 24_000
  const preview = rules.on && !rules.yes ? chaseDue(box, today, { preview: true }) : []
  const sent = bills.flatMap((bill) => (bill.chase?.sent ?? []).map((one) => ({ ...one, bill }))).sort((a, z) => z.at - a.at).slice(0, 30)
  const status = !rules.on ? t.off : !rules.yes ? t.wait : t.live

  return (
    <section className="ws-owe-view ws-chase">
      <div className="ws-chase-head">
        <div>
          <h3><Bell aria-hidden="true" />{t.title}</h3>
          <p>{status}</p>
        </div>
        <Switch hideLabel label={t.title} checked={rules.on} disabled={!owner} onCheckedChange={toggleOn} />
      </div>
      {!owner ? <p className="ws-owe-hint">{t.owners}</p> : null}

      {rules.on && !rules.yes ? (
        <div className="ws-chase-first" role="region" aria-label={t.first}>
          <header>
            <div><h4>{t.first}</h4><p>{preview.length ? t.firstLine : t.firstNone}</p></div>
            {owner ? <Button onClick={approve}><Check aria-hidden="true" />{t.yes}</Button> : null}
          </header>
          {preview.length ? (
            <Lines label={t.first}>
              {preview.map((one) => (
                <Line key={one.once} name={<a href={to('money', one.bill.id)}>{one.bill.who} · {one.bill.number || one.bill.sent}</a>} hint={`${stepLabel(t, one.days)} · ${one.way === 'sms' ? t.sms : t.email} · ${one.to}`} value={<b className="tabular-nums">{money(one.owes, one.bill.currency)}</b>}><p>{one.words}</p></Line>
              ))}
            </Lines>
          ) : null}
        </div>
      ) : null}

      <fieldset className="ws-chase-form" disabled={!owner}>
        <ol className="ws-chase-road">
          {steps.map((one) => <li key={one.id} data-side={one.days < 0 ? 'before' : one.days ? 'after' : 'due'}><button type="button" aria-pressed={one.id === stop?.id} onClick={() => setAt(one.id)}><i aria-hidden="true" />{stepLabel(t, one.days)}</button></li>)}
          {owner && steps.length < 8 ? <li data-side="new"><button type="button" onClick={addStep}><i aria-hidden="true"><Plus /></i>{t.add}</button></li> : null}
        </ol>
        {stop ? <Stop key={stop.id} step={stop} bill={example} owes={owes} owner={owner} last={rules.steps.length < 2} set={(part) => setStep(stop.id, part)} drop={() => save({ ...rules, steps: rules.steps.filter((one) => one.id !== stop.id) })} /> : null}
        <div className="ws-chase-row">
          <label>
            <span>{t.every}</span>
            <input type="number" min={1} max={90} className="ws-box" value={rules.every} onChange={(event) => save({ ...rules, every: Math.max(1, Number(event.target.value) || 1) })} />
          </label>
          <div className="ws-chase-ways" role="group" aria-label={t.ways}>
            <span>{t.ways}</span>
            <div>
              {(['email', 'sms'] as const).map((way) => (
                <button key={way} type="button" aria-pressed={(rules.ways ?? ['email', 'sms']).includes(way)} onClick={() => toggleWay(way)}>{t[way]}</button>
              ))}
            </div>
          </div>
          <label className="ws-chase-repeat">
            <input type="checkbox" checked={!!rules.repeat} onChange={(event) => save({ ...rules, repeat: event.target.checked })} />
            <span>{t.repeat}</span>
          </label>
        </div>
      </fieldset>

      <div className="ws-owe-part">
        <h3>{t.sent} <small>{sent.length}</small></h3>
        {sent.length ? (
          <Lines label={t.sent}>
            {sent.map((one) => (
              <Line key={one.id} name={<a href={to('money', one.bill.id)}>{one.bill.who} · {one.bill.number || one.bill.sent}</a>} hint={`${stepLabel(t, one.days)} · ${one.way === 'sms' ? t.sms : t.email} · ${one.to}`} value={<small>{when(one.at)}</small>} />
            ))}
          </Lines>
        ) : <p className="ws-owe-hint">{t.sentNone}</p>}
      </div>
    </section>
  )
}
