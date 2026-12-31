// origin: siso build. A month on its way to a customer: on the left what they will read, as they will read it, on the right a few words from us and the draft of its bill.
// Somebody looks at it and sends it; nothing goes by itself.
import { useState } from 'react'
import { Eye, Link2, MessageCircle, ReceiptText } from 'lucide-react'
import { Button, Field, StateNotice, Textarea, useToast } from '@siso-blocks/bos/ui'
import { Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Monthly } from './kinds.ts'
import { ThingFoot } from '../base/thing-foot.tsx'
import { go } from '../base/words.ts'
import { linkOf } from '../bespoke/use.ts'
import { readyMonth, sendMonth, type DealStop } from './acts.ts'
import { termOn, lastOf, sentOf } from './deal.ts'
import { Paper, useNames, useSum } from './parts.tsx'
import { amount, fill, monthSays, stopSays, useT } from './say.ts'

function useSay(one: Monthly) {
  const box = useBox(), t = useT(), { toast } = useToast(), thread = useAll('thread').filter((each) => !!one.row && each.row === one.row).sort((a, z) => z.at - a.at)[0]
  return { thread, copy: () => { void navigator.clipboard?.writeText(linkOf(box, one.key)).then(() => toast({ type: 'success', title: t.pageCopied })) } }
}
export function SendPage({ one, month, now, onDone }: { one: Monthly; month: string; now: number; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), sum = useSum(), names = useNames(), [note, setNote] = useState(''), [no, setNo] = useState<DealStop>(), sent = sentOf(one, month); useAll('shift'); useAll('week'); useAll('row')
  if (sent) return <Sent one={one} month={month} onDone={onDone} />
  const ready = readyMonth(box, one, month, now); if (typeof ready === 'string') return <StateNotice kind="empty" title={stopSays(lang, ready)} />
  const { figures } = ready, term = termOn(one, lastOf(month)), says = (n: number) => amount(lang, term, n), whole = (one.repeat ? 0 : figures.cents) + figures.extra, called = monthSays(lang, month, true)
  const send = () => { const stop = sendMonth(box, one.id, month, { note, shown: figures, words: { base: fill(t.lineBase, { m: called }), extra: fill(t.lineExtra, { a: says(figures.over), m: called }) } }); if (typeof stop === 'string') setNo(stop) }
  return (
    <div className="ws-ret-send">
      <section aria-label={t.willSee}><p className="ws-ret-hint">{t.willSee}</p><Paper who={one.who} one={{ ...figures, note }} word={term.word} by={names(one.whose)} /></section>
      <form className="ws-ret-form" id="ws-ret-send" onSubmit={(event) => { event.preventDefault(); send() }}>
        <Field label={t.sendNote}>{(props) => <Textarea {...props} rows={5} value={note} maxLength={1000} placeholder={t.sendHint} onChange={(event) => setNote(event.target.value)} />}</Field>
        <ul className="ws-ret-facts">
          {ready.waits ? <li data-tone="warn">{fill(t.waitsLine, { a: says(ready.waits) })} <a href="#/time">{t.seeHours}</a></li> : null}
          {ready.early ? <li data-tone="warn">{t.earlyLine}</li> : null}
          {figures.over ? <li>{term.more === undefined ? fill(t.overAsked, { a: says(figures.over) }) : fill(t.overBilled, { a: says(figures.over), s: sum(figures.extra) })}</li> : null}
          {one.repeat ? <li><a href={`#/repeats/${one.repeat}`}>{lang === 'vi' ? 'Phí tháng đã có trong hoá đơn định kỳ' : 'The monthly fee is on the repeating bill'}</a></li> : null}
          <li>{whole ? fill(t.billDraft, { s: sum(whole) }) : t.noBill}</li>
        </ul>
      </form>
      <ThingFoot {...(no ? { note: <span className="text-crit" role="alert">{stopSays(lang, no)}</span> } : {})}><Button variant="ghost" onClick={onDone}>{t.cancel}</Button><Button type="submit" form="ws-ret-send">{t.sendNow}</Button></ThingFoot>
    </div>
  )
}
function Sent({ one, month, onDone }: { one: Monthly; month: string; onDone: () => void }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), sent = sentOf(one, month)!, { thread, copy } = useSay(one), bill = box.one('bill', sent.bill)
  return (
    <div className="ws-ret-sent"><Moment name="approved" size={120} /><h2>{fill(t.isSent, { m: monthSays(lang, month) })}</h2><p>{t.isSentLine}</p>
      <div className="ws-ret-acts"><Button onClick={copy}><Link2 aria-hidden="true" />{t.page}</Button>{thread ? <Button variant="outline" onClick={() => go('inbox', thread.id)}><MessageCircle aria-hidden="true" />{t.write_}</Button> : null}{bill ? <Button variant="outline" onClick={() => go('money', bill.id)}><ReceiptText aria-hidden="true" />{t.seeBill}</Button> : null}</div>
      <Button variant="ghost" onClick={onDone}>{fill(t.back, { n: one.who })}</Button></div>
  )
}
/** A month that was sent, as it was sent. */
export function MonthPage({ one, month }: { one: Monthly; month: string }) {
  const t = useT(), box = useBox(), names = useNames(), sent = sentOf(one, month), { copy } = useSay(one); if (!sent) return <StateNotice kind="empty" title={t.notSent} />
  const bill = box.one('bill', sent.bill)
  return <div className="ws-ret-past"><Paper who={one.who} one={sent} word={termOn(one, lastOf(month)).word} by={names(sent.by)} /><ThingFoot>{bill ? <Button variant="ghost" onClick={() => go('money', bill.id)}><ReceiptText aria-hidden="true" />{t.seeBill}</Button> : null}{one.open ? <Button variant="ghost" onClick={() => go('outside', 'see', one.key)}><Eye aria-hidden="true" />{t.pageSee}</Button> : null}<Button variant="outline" onClick={copy}><Link2 aria-hidden="true" />{t.page}</Button></ThingFoot></div>
}
