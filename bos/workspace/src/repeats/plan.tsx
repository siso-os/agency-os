// origin: siso build. One bill that repeats: what was agreed as a sentence, the bill that comes next, the ones that went out, and what became of it over time.
import { useState } from 'react'
import { Ban, Pause, Play, Plus, SendHorizontal, SkipForward, X } from 'lucide-react'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { billSum } from '../base/bill-sum.ts'
import { Do } from '../base/do.tsx'
import { TONE } from '../base/glyph.tsx'
import { newId, type Bill } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { DayFill, Keep } from '../base/says.tsx'
import { isOwner } from '../base/line.ts'
import { to, words } from '../base/words.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { tillOf } from '../order-rules/pay.ts'
import { decidePrice, billNow, billsOf, changeRepeat, endRepeat, linesOn, restRepeat, skipRepeat, wakeRepeat } from './acts.ts'
import type { Repeat, RepeatStep } from './kinds.ts'
import { daySays, put, rhythmSays, useT } from './say.ts'
import { LineBox, NoWay, Sentence, useSum } from './sentence.tsx'
import { spanWords } from './span.ts'
import { differs, spanOf } from './terms.ts'

const usePrice = words(
  { ask: 'Requested unit price', yes: 'Approve', no: 'Decline', changed: 'This plan has changed. Review the request with the customer.' },
  { ask: 'Đơn giá đề nghị', yes: 'Duyệt', no: 'Từ chối', changed: 'Gói đã thay đổi. Vui lòng xác nhận lại với khách.' },
)
function PriceRequest({ one }: { one: Repeat }) {
  const box = useBox(), t = usePrice(), sum = useSum(one.currency), ask = one.proposal
  if (!ask || ask.answer || ask.row !== one.row || one.state === 'end' || !isOwner(box.one('person', box.me))) return null
  const line = one.lines.find((each) => each.id === ask.line), ok = one.state === 'on' && line?.price === ask.was
  return <section className="ws-rep-next"><div><h2>{t.ask} · {line?.words}</h2><p>{sum(ask.was)} → {sum(ask.price)}</p>{ok ? null : <p>{t.changed}</p>}</div>
    <div className="ws-rep-acts"><Button disabled={!ok} onClick={() => decidePrice(box, one.id, ask.id, true)}>{t.yes}</Button><Button variant="ghost" onClick={() => decidePrice(box, one.id, ask.id, false)}>{t.no}</Button></div>
  </section>
}

export function Plan({ one, today, mails }: { one: Repeat; today: string; mails: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), sum = useSum(one.currency), bills = useAll('bill'), payments = useAll('payment'), [asks, setAsks] = useState<'rest' | 'end' | ''>('')
  const next = billSum({ ...one, lines: linesOn(one, one.next) }).all, went = billsOf(box, one.id), till = tillOf(box), once = one.once ?? [], change = (part: Parameters<typeof changeRepeat>[2], more?: Parameters<typeof changeRepeat>[3]) => changeRepeat(box, one.id, part, more)
  void bills; void payments
  const since = one.steps.at(-1), day = (at: number) => daySays(lang, dayIn(at, zoneOf(box)), today)
  return (
    <div className="ws-rep-plan">
      <PriceRequest one={one} />
      {one.state === 'on' ? null : <div className="ws-rep-rest" role="status"><p><b>{put(one.state === 'rest' ? t.restsSince : t.endedOn, { day: day(since?.at ?? one.at) })}.</b>{since?.why ? ` ${since.why}.` : ''}{one.state === 'rest' ? <small>{t.restLine}</small> : null}</p><Button onClick={() => wakeRepeat(box, one.id)}><Play aria-hidden="true" />{t.wake}</Button></div>}
      <div inert={one.state === 'end'}><Sentence one={one} set={(part) => change(part)} today={today} gap={(lines) => differs(one, lines, today)}
        onLines={(lines, now) => change({ lines }, now ? { now, words: put(t.restOf, { what: lines.find((line) => !one.lines.some((had) => had.id === line.id && had.words === line.words && had.price === line.price && had.count === line.count))?.words ?? lines[0]!.words, day: daySays(lang, today, today) }) } : {})}
        when={one.state === 'end' ? ` ${rhythmSays(t, lang, one.every, one.from).split(' ').slice(2).join(' ')}.` : <>{'. '}{t.nextOn}{' '}<Keep><DayFill label={t.nextOn} said={daySays(lang, one.next, today)} day={one.next} least={today} onPick={(next) => change({ next })} />{'.'}</Keep></>} /></div>
      {one.send && !mails && one.state === 'on' ? <NoWay /> : null}
      {one.state === 'on' ? <section className="ws-rep-next">
        <div><h2>{went.length ? t.nextBill : t.first}</h2><strong>{sum(next)}</strong><p>{put(t.due, { day: daySays(lang, one.next, today), span: spanWords(spanOf(one, one.next), lang) })}{Number(one.tax) ? `, ${t.withTax}` : ''}</p></div>
        <div className="ws-rep-acts">
          <Do icon={<SendHorizontal aria-hidden="true" />} label={t.now} onClick={() => { const bill = billNow(box, one.id, mails); toast({ type: 'success', title: bill?.state === 'sent' ? t.billed : t.drafted }) }} />
          <button type="button" className="ws-quiet" onClick={() => { skipRepeat(box, one.id); toast({ type: 'success', title: put(t.skipped, { day: daySays(lang, box.one('repeat', one.id)!.next, today) }), action: { label: t.undo, onClick: () => { box.undo() } } }) }}><SkipForward aria-hidden="true" />{t.skip}</button>
          <MoreMenu label={t.end} items={[{ id: 'rest', label: t.letRest, icon: <Pause aria-hidden="true" />, onSelect: () => setAsks('rest') }, { id: 'end', label: t.end, icon: <Ban aria-hidden="true" />, onSelect: () => setAsks('end') }]} />
        </div>
        {asks ? <Stop key={asks} title={asks === 'rest' ? t.letRest : t.end} line={asks === 'rest' ? t.restLine : t.endLine} onClose={() => setAsks('')} onDone={(why) => { if (asks === 'rest') restRepeat(box, one.id, why); else endRepeat(box, one.id, why); setAsks('') }} /> : null}
        <ul className="ws-rep-once">
          {once.map((line) => <li key={line.id}><span>{line.count === 1 ? '' : `${line.count} × `}{line.words}<small>{t.onceOnly}</small></span><b>{sum(line.price * line.count)}</b><button type="button" className="ws-out" aria-label={`${t.take}: ${line.words}`} onClick={() => change({ once: once.length > 1 ? once.filter((each) => each.id !== line.id) : undefined })}><X aria-hidden="true" /></button></li>)}
          <li><Pop label={t.addOnce} trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{t.addOnce}</button>}>{(close) => <LineBox line={{ id: newId(), words: '', count: 1, price: 0 }} currency={one.currency} saves={t.addOnce} onSave={(line) => { change({ once: [...once, line] }); close() }} />}</Pop></li>
        </ul>
      </section> : one.state === 'rest' ? <button type="button" className="ws-quiet ws-rep-end" onClick={() => setAsks('end')}><Ban aria-hidden="true" />{t.end}</button> : null}
      {one.state === 'rest' && asks === 'end' ? <Stop title={t.end} line={t.endLine} onClose={() => setAsks('')} onDone={(why) => { endRepeat(box, one.id, why); setAsks('') }} /> : null}
      <section><h2>{t.bills}</h2>{went.length ? <ul className="ws-rep-bills">{went.map((bill) => <Row key={bill.id} bill={bill} owes={till.bill(bill).owes} paid={till.bill(bill).paid} today={today} />)}</ul> : <p className="ws-none">{t.noBills}</p>}</section>
      <section><h2>{t.story}</h2><ol className="ws-rep-story">{one.steps.map((step, n) => <Told key={n} step={step} first={!n} by={one.by} day={day(step.at)} />).reverse()}</ol></section>
    </div>
  )
}
function Row({ bill, owes, paid, today }: { bill: Bill; owes: number; paid: number; today: string }) {
  const t = useT(), { lang } = useHouse(), sum = useSum(bill.currency), late = bill.state === 'sent' && bill.due < today && owes > 0
  const says = bill.state === 'paid' || (bill.state === 'sent' && owes <= 0) ? t.paid : bill.state === 'draft' ? t.draft : bill.state === 'void' ? t.void : `${put(late ? t.lateBill : t.open, { day: daySays(lang, bill.due, today) })}${paid > 0 ? `, ${put(t.part_, { sum: sum(owes) })}` : ''}`
  return <li><a href={to('money', bill.id)}><span className="ws-duo"><span>{bill.span ? spanWords(bill.span, lang) : daySays(lang, bill.sent, today)}</span><span>{bill.number}</span></span><span style={late ? TONE.crit : undefined} data-late={late || undefined}>{says}</span><b>{sum(billSum(bill).all)}</b></a></li>
}
function Told({ step, first, by, day }: { step: RepeatStep; first: boolean; by: string; day: string }) {
  const box = useBox(), t = useT(), sum = useSum(), who = box.one('person', step.by)?.name ?? box.one('person', by)?.name ?? '', self = !box.one('person', step.by)
  const says = step.to === 'on' ? (first ? t.s_on : t.s_on2) : step.to === 'changed' ? t.s_changed : step.to === 'rest' ? (self ? t.s_rest_self : t.s_rest) : self ? t.s_end_self : t.s_end
  return <li><time>{day}</time><span>{put(says, { who, sum: sum(step.month) })}{step.why ? <small>{step.why}</small> : null}</span></li>
}
/** Why it stops: for whoever looks at it later. */
function Stop({ title, line, onDone, onClose }: { title: string; line: string; onDone: (why: string) => void; onClose: () => void }) {
  const t = useT(), [why, setWhy] = useState('')
  return <form className="ws-rep-stop" onSubmit={(event) => { event.preventDefault(); onDone(why) }} onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }}><p>{line}</p><Field label={t.why}>{(props) => <Input {...props} autoFocus value={why} maxLength={200} placeholder={t.whyHint} onChange={(event) => setWhy(event.target.value)} />}</Field><Button type="submit">{title}</Button></form>
}
