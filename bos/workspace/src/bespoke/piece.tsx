// origin: siso build. One piece: what was wished for on the left as it was said, the piece and its versions on the right, our talk under it, and one button for what
// comes next. What a step still needs is asked where the button is.
import { useState } from 'react'
import { Ban, CalendarClock, Eye, Link2, MessageCircle, Phone, ReceiptText, Undo2, Unlock } from 'lucide-react'
import { Button, DateField, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { Drawer, MoreMenu } from '@siso-blocks/bos/desk'
import type { MomentName } from '@siso-blocks/bos/moments'
import { Shots } from '../base/shots.tsx'
import { Award, Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse, useMe, useOne } from '../base/box.ts'
import { late } from '../base/late.ts'
import type { Commission, CommissionState } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { go, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { day } from '../deliver/say.ts'
import type { Stop } from '../order-rules/order.ts'
import { dayAt } from '../fields/values.ts'
import { FromSigned } from '../retainer/from-signed.tsx'
import { Agree, Full, MakerPick } from './agree.tsx'
import { isLate } from './board.ts'
import { answered, goesTo, isOpen, leads, moneyOf, nextOf, step, type Does, type PieceStop } from './piece.ts'
import { Letters, Paid, State, useNames, useSum } from './parts.tsx'
import { Proof } from './proof.tsx'
import { noSays, stateSays, useT } from './say.ts'
import { linkOf, usePutUp } from './use.ts'

const Take = late(() => import('../orders/take.tsx').then((all) => ({ default: all.Take })))
const Remarks = late(() => import('../docs/remarks.tsx').then((all) => ({ default: all.Remarks })))
/** Everything here that wants a sentence before it is done. */
type Asks = 'past' | 'no' | 'back' | 'off' | 'change' | 'pay'
export function PiecePage({ id, today, onDone }: { id: string; today: string; onDone: () => void }) {
  const one = useOne('commission', id), t = useT(); useAll('order'); useAll('payment'); useAll('file')
  return one ? <Whole one={one} today={today} onDone={onDone} /> : <NotHere bare title={t.gone} line={t.noPiecesLine} onBack={onDone} backLabel={t.board} />
}
function Whole({ one, today, onDone }: { one: Commission; today: string; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), sum = useSum(), me = useMe(), names = useNames(), { toast } = useToast(), putUp = usePutUp(one), [asks, setAsks] = useState<Asks>(), [why, setWhy] = useState(''), [no, setNo] = useState<PieceStop | Stop>(), [just, setJust] = useState<MomentName>()
  const money = moneyOf(box, one), open = isOpen(one), next = nextOf(box, one), lead = leads(box, me), row = one.row ? to('customers', one.row) : undefined, on = (at: number) => day(dayIn(at, zoneOf(box))), known = money.is === 'known' ? money : undefined, cut = (cents: number) => sum(cents, known?.pot.currency), due = known ? (known.first && one.state === 'agreed' ? known.first : known.owes) : 0
  const ask = (what?: Asks) => { setAsks(what); setNo(undefined); setWhy('') }, told = (stop: PieceStop | Stop | undefined, moment?: MomentName) => { setNo(stop); if (!stop) { ask(); setJust(moment) } }
  const move = (state: CommissionState, past?: boolean) => { told(step(box, one.id, state, { why, ...(past ? { past } : {}) }), state === 'over' ? 'delivered' : undefined) }
  const put = async (files: FileList | null) => { const got = await putUp.put(files); if (got && got !== 'done') toast({ type: 'error', title: got === 'big' ? t.tooBig : got === 'off' ? t.notKept : t.notRead }); else if (got) setJust(undefined) }
  const press: Record<Does, () => void> = { agree: () => {}, pay: () => ask('pay'), start: () => move('making'), show: putUp.ask, hear: () => told(answered(box, one.id, true), 'approved'), ready: () => move('ready'), over: () => move('over') }
  const label: Record<Does, string> = { agree: '', pay: fill(t.take, { s: cut(due) }), start: t.start, show: one.tries.length ? t.showAgain : t.show, hear: t.heardYes, ready: t.isReady, over: t.handOver }
  const order = box.one('order', one.order), score = order?.asked?.score, still = one.state === 'off' ? order && order.state === 'cancelled' ? Math.max(0, (known?.paid ?? 0)) : 0 : 0
  const save = () => { if (asks === 'past') move(one.state === 'ready' ? 'over' : 'making', true); else if (asks === 'back') move('making'); else if (asks === 'off') move('off'); else if (asks === 'no') told(answered(box, one.id, false, why), 'sent-back') }
  return (
    <div className="ws-bsp-piece">
      <header>
        <p className="ws-bsp-facts"><State state={one.state} /><b>{row ? <a href={row}>{one.who}</a> : one.who}</b><span>{one.number}</span>{one.maker ? <Faces ids={[one.maker]} size={24} names /> : <span>{t.nobody}</span>}<span className={isLate(one, today) ? 'text-crit' : undefined}>{one.day ? fill(isLate(one, today) ? t.wasPromised : t.promised, { d: day(one.day) }) : one.wants ? fill(t.hoped, { d: day(one.wants) }) : t.noDay}</span></p>
        {money.is === 'none' ? null : <p className="ws-bsp-money">{known ? <><Paid money={money} /><span>{known.owes ? fill(t.paidOf, { a: cut(known.paid), b: cut(known.worth) }) : fill(t.paidAll, { b: cut(known.worth) })}</span></> : <span>{money.is === 'free' ? t.costsNone : money.is === 'off' ? t.offMoney : t.unknownMoney}</span>}{order ? <a href={to('orders', order.id)}>{fill(t.order, { n: order.number })}</a> : null}</p>}
        {one.order && one.state !== 'asked' && one.state !== 'off' ? <FromSigned source={{ of: 'commission', id: one.id }} compact /> : null}
        {just ? <Moment key={just} name={just} size={72} className="ws-bsp-moment" /> : score === 5 ? <Award name="five-stars" size={64} label={t.five} className="ws-bsp-moment" /> : null}
      </header>
      <div className="ws-bsp-two">
        <article className="ws-bsp-wish" aria-label={t.wish}>
          <h2>{t.wish}</h2>
          <p>{one.words}</p>
          {one.exact ? <><h3>{t.letters}</h3><Letters words={one.exact} /></> : null}
          {one.avoid ? <p className="ws-bsp-not"><b>{t.not}:</b> {one.avoid}</p> : null}
          <Shots shots={one.pics} label={t.pics} {...(one.state === 'asked' ? { onChange: (pics) => box.patch('commission', one.id, { pics }) } : {})} />
        </article>
        <section className="ws-bsp-made" aria-label={one.state === 'asked' ? t.agree : t.piece}>
          <h2>{one.state === 'asked' ? t.agree : t.piece}</h2>
          {one.state === 'asked' ? <Agree one={one} today={today} onDone={() => setJust('order-in')} /> : <Proof one={one} />}
          {still ? <p className="ws-bsp-none"><b>{fill(t.stillHere, { s: sum(still, order?.currency) })}</b><a href={to('orders', one.order, 'give')}>{t.giveBack}</a></p> : null}
        </section>
      </div>
      <section className="ws-bsp-talk"><Remarks on={{ of: 'commission', id: one.id }} remarks={box.all('remark').filter((each) => each.on.of === 'commission' && each.on.id === one.id)} quote="" onQuote={() => {}} /></section>
      <section className="ws-bsp-past"><h2>{t.soFar}</h2><ol>{[...one.steps].reverse().map((each) => <li key={each.id}><b>{stateSays(lang, each.to).label}{each.past ? `, ${t.pastSaid}` : ''}</b><span>{[each.why, each.by ? names(each.by) : one.web || each.to !== 'asked' ? t.onPage : ''].filter(Boolean).join(' · ')}</span><time>{on(each.at)}</time></li>)}</ol></section>
      {asks && asks !== 'pay' ? <form className="ws-bsp-form" id="ws-bsp-ask" onSubmit={(event) => { event.preventDefault(); save() }}>
        {asks === 'change' ? <Change one={one} onDone={() => ask()} /> : <label className="ws-bsp-why"><span>{asks === 'past' ? t.whyPast : asks === 'no' || asks === 'back' ? t.whatChange : t.why}</span><Input value={why} autoFocus maxLength={400} onChange={(event) => { setWhy(event.target.value); setNo(undefined) }} /></label>}
        {no ? <p className="text-crit" role="alert">{noSays(lang, no)}</p> : null}
      </form> : null}
      <input ref={putUp.input} type="file" className="sr-only" accept="image/*,video/*" tabIndex={-1} aria-label={t.show} onChange={(event) => { void put(event.target.files); event.target.value = '' }} />
      <Drawer open={asks === 'pay'} onClose={() => ask()} title={t.takeTitle} closeLabel={t.close}>{asks === 'pay' && one.order ? <Take on={{ order: one.order }} beside first={due} onDone={() => { ask(); setJust('paid') }} /> : null}</Drawer>
      {!open || asks === 'change' ? null : <ThingFoot asks={!!asks && asks !== 'pay'} {...(!asks && no ? { note: <span className="text-crit" role="alert">{noSays(lang, no)}</span> } : {})}>
        {asks && asks !== 'pay' ? null : <MoreMenu label={t.more} items={[
          { id: 'link', label: t.link, icon: <Link2 aria-hidden="true" />, onSelect: () => { void navigator.clipboard?.writeText(linkOf(box, one.key)).then(() => toast({ type: 'success', title: t.linkCopied })) } },
          { id: 'see', label: t.linkSee, icon: <Eye aria-hidden="true" />, onSelect: () => go('outside', 'see', one.key) },
          !!one.thread && !!box.one('thread', one.thread) && { id: 'talk', label: t.talk, icon: <MessageCircle aria-hidden="true" />, onSelect: () => go('inbox', one.thread) },
          !!one.phone && { id: 'call', label: t.call, icon: <Phone aria-hidden="true" />, onSelect: () => { location.href = `tel:${one.phone!.replace(/[^\d+]/g, '')}` } },
          one.state !== 'asked' && { id: 'change', label: t.change, icon: <CalendarClock aria-hidden="true" />, separated: true, onSelect: () => ask('change') },
          known && known.owes > 0 && next !== 'pay' && { id: 'pay', label: fill(t.take, { s: cut(known.owes) }), icon: <ReceiptText aria-hidden="true" />, onSelect: () => ask('pay') },
          one.state === 'check' && { id: 'again', label: t.showAgain, icon: <Eye aria-hidden="true" />, onSelect: putUp.ask },
          (one.state === 'ready' || (one.state === 'check' && next === 'ready')) && { id: 'back', label: t.back, icon: <Undo2 aria-hidden="true" />, onSelect: () => ask('back') },
          lead && next === 'pay' && { id: 'past', label: one.state === 'ready' ? t.pastRest : t.past, icon: <Unlock aria-hidden="true" />, onSelect: () => ask('past') },
          goesTo(one).includes('off') && { id: 'off', label: t.callOff, icon: <Ban aria-hidden="true" />, separated: true, onSelect: () => ask('off') }]} />}
        {asks && asks !== 'pay' ? <><Button variant="ghost" onClick={() => ask()}>{t.cancel}</Button><Button type="submit" form="ws-bsp-ask">{asks === 'off' ? t.callOff : t.save}</Button></>
          : <>{next === 'hear' ? <Button variant="outline" onClick={() => ask('no')}>{t.heardNo}</Button> : null}{next && next !== 'agree' ? <Button disabled={putUp.busy} onClick={press[next]}>{putUp.busy ? t.sending : label[next]}</Button> : null}</>}
      </ThingFoot>}
      {open ? null : <Button variant="ghost" className="ws-bsp-out" onClick={onDone}>{t.board}</Button>}
    </div>
  )
}
function Change({ one, onDone }: { one: Commission; onDone: () => void }) {
  const box = useBox(), t = useT(), [on, setOn] = useState(one.day ?? ''), [maker, setMaker] = useState(one.maker)
  return <>
    <div className="ws-bsp-pair"><DateField label={t.day} value={on ? new Date(dayAt(on) + 43_200_000) : undefined} onChange={(date) => setOn(date ? toDateKey(date) : '')} /><MakerPick value={maker} onValueChange={setMaker} /></div>
    <Full maker={maker} day={on} not={one.id} />
    <div className="ws-bsp-acts"><Button type="button" variant="ghost" onClick={onDone}>{t.cancel}</Button><Button type="button" onClick={() => { box.together(() => { box.patch('commission', one.id, { day: on || undefined, maker }); if (one.order && box.one('order', one.order)) box.patch('order', one.order, { day: on || undefined }) }); onDone() }}>{t.save}</Button></div>
  </>
}
