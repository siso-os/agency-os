// origin: siso build. One week of somebody on a page of its own: what it is worth, where it stands, what changed since it was handed in, each day of it, and how the
// sum came to be. Whoever looks says yes to what stands here, or sends it back with a reason.
import { useMemo, useState } from 'react'
import { Button, Field, Input, SegmentedControl, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Drawer, Fold, MoreMenu } from '@siso-blocks/bos/desk'
import { ArrowRight, BadgeCheck, Check, ChevronRight, Printer, RotateCcw, Send, Undo2, UserRound, Wallet, X } from 'lucide-react'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Top } from '../base/list.tsx'
import { newId, type Person, type Week } from '../base/model.ts'
import { Opened } from '../base/opened.tsx'
import { Pop } from '../base/pop.tsx'
import { clock, go, to } from '../base/words.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { dayAfter } from '../calendar/times.ts'
import { LeftOut } from '../logins/sure.tsx'
import { useSure } from '../logins/use-sure.ts'
import { isOwner, mayAnswerFor } from '../base/line.ts'
import { known } from '../rota/who.ts'
import { dayKey } from '../fields/values.ts'
import { hm } from '../time/hours.ts'
import { mayRight, nobody } from '../time/right.ts'
import { useRight } from '../time/right-say.ts'
import { Before, RightDay } from '../time/right.tsx'
import { weekDays, type WeekDay } from './days.ts'
import { PayParts, Slip } from './parts.tsx'
import { termsOf } from './run.ts'
import { daySays, percentSays, shareWhole, termsWhole, useMoney, useT } from './say.ts'
import { useMoves, usePays, useScopes } from './use.ts'
import { countWeek, idOfWeek, movedIn, seesWorth, typedShare, weekBalance, weekLines, withoutWorth, wrongPay, type Moved } from './week.ts'
import { correctWeekPayment, countsAll, handIn, notPaid, payWeek, payWeekPart, sayYes, sendBack, setWeek } from './week-acts.ts'
import { dayName, fill, movedSays, useW, weekSpan, wrongSays } from './week-say.ts'
import './pay.css'
import { called } from '../base/called.ts'

export default function WeekPage({ who, monday }: { who: string; monday: string }) {
  const box = useBox(), w = useW(), people = usePeople(), person = people.get(who), mine = who === box.me, close = () => go('time', mine ? undefined : 'everyone')
  if (!person || !/^\d{4}-\d{2}-\d{2}$/.test(monday) || dayKey(Date.now()) < monday) return null
  return <OneWeek key={idOfWeek(who, monday)} person={person} monday={monday} mine={mine} w={w} onClose={close} />
}
function OneWeek({ person, monday, mine, w, onClose }: { person: Person; monday: string; mine: boolean; w: ReturnType<typeof useW>; onClose: () => void }) {
  const box = useBox(), t = useT(), money = useMoney(), { currency, lang } = useHouse(), { toast } = useToast(), { held } = useSure(), { kind } = useScopes(), moves = useMoves(), duties = useAll('duty'), people = usePeople(), who = person.id, id = idOfWeek(who, monday), week = useOne('week', id), all = useAll('week'), pays = usePays(), me = people.get(box.me)
  const now = useMemo(() => countWeek(box, who, monday), [box, who, monday, ...moves]), days = useMemo(() => weekDays(box, { who, monday }, known(box)), [box, who, monday, duties, ...moves])
  const sees = seesWorth(box, me, who) && !held, stands = week && week.state !== 'back' ? week : undefined, worth = sees ? (stands ? stands.pay : now.pay) : undefined, minutes = stands ? stands.minutes : now.minutes, can = !mine && mayAnswerFor(box, box.me, who, 'week'), first = called(person, box.one('house', 'house')?.lang), name = (one: string | undefined) => people.get(one ?? '')?.name ?? '…'
  const changed: Moved[] = stands ? movedIn(countsAll(box) && !held ? stands : (withoutWorth(stands) as Week), now) : [], waits = week?.state === 'sent' && can, next = waits || week?.state === 'yes' ? all.find((one) => one.state === 'sent' && one.id !== id && one.who !== box.me && mayAnswerFor(box, box.me, one.who, 'week')) : undefined
  const said = (wrong: Parameters<typeof wrongSays>[1] | undefined, done: string) => toast(wrong ? { type: 'warning', title: wrongSays(w, wrong) } : { type: 'success', title: done })
  const bal = week ? weekBalance(box, week) : undefined, partPaid = !!bal && bal.paidSum > 0 && bal.left > 0
  const does = mine && !stands && minutes ? <Do icon={<Send aria-hidden="true" />} label={week ? w.again : w.hand} disabled={days.some((one) => one.shifts.some((each) => each.end === undefined))} onClick={() => said(handIn(box, monday, { held }), w.handed)} />
    : waits && !changed.length ? <Do icon={<BadgeCheck aria-hidden="true" />} label={w.yes} onClick={() => said(sayYes(box, id, w.noticeYes, { minutes, ...(worth ? { cents: worth.sum } : {}) }), fill(w.yesDone, { who: first }))} />
    : week?.state === 'yes' && pays && !week.paid && sees && !wrongPay(box, week) ? <Do icon={<Wallet aria-hidden="true" />} label={partPaid && bal ? fill(t.payRest, { v: money(bal.left) }) : w.pay} onClick={() => said(payWeek(box, id, dayKey(Date.now()), w.noticePaid), w.paidDone)} /> : null
  const alone = isOwner(me) && mine, r = useRight(), [right, setRight] = useState<string>(), leads = mayRight(box, box.me, who), today = dayKey(Date.now())
  return (
    <Opened open onClose={onClose} title={person.name} description={weekSpan(monday)} aside={<><MoreMenu label={w.menu} items={[
      stands && worth && !worth.wants ? { id: 'print', label: w.print, icon: <Printer aria-hidden="true" />, onSelect: () => go('print', 'week', id, 'payslip') } : null,
      mine && week?.state === 'sent' && week.bps === undefined && !week.once ? { id: 'reopen', label: w.reopen, icon: <Undo2 aria-hidden="true" />, onSelect: () => { box.drop('week', id); go('time') } } : null,
      alone && week?.state === 'yes' && !week.paid ? { id: 'reopen', label: w.reopen, icon: <Undo2 aria-hidden="true" />, onSelect: () => { box.drop('week', id); go('time') } } : null,
      week?.paid && pays && !(week.payments?.length && weekBalance(box, week).left === 0) ? { id: 'not', label: w.notPaid, icon: <RotateCcw aria-hidden="true" />, onSelect: () => notPaid(box, id) } : null,
      mine ? null : { id: 'page', label: w.page, icon: <UserRound aria-hidden="true" />, onSelect: () => go('people', who) },
    ]} />{does}</>}>
      <div className="py-page py-week">
        <Top figure={worth && !worth.wants ? money(worth.sum) : hm(minutes)} says={worth && !worth.wants ? fill(w.of, { h: hm(minutes), d: weekSpan(monday) }) : fill(w.hoursOf, { d: weekSpan(monday) })}
          line={worth?.wants === 'terms' ? <>{mine ? w.worthNoneYou : fill(w.worthNone, { who: first })}{pays ? <> <a href={to('pay', 'people', who)}>{w.writeIt}</a></> : null}</> : worth?.wants === 'rate' ? <>{fill(w.worthRate, { c: termsOf(box, who).findLast((one) => one.from <= dayAfter(monday, 6))?.in ?? '' })}{pays ? <> <a href={to('pay', 'people', who)}>{w.writeIt}</a></> : null}</> : undefined} />
        {seesWorth(box, me, who) ? <LeftOut says={w.left} /> : null}
        <Stands week={week} moved={changed.length > 0} w={w} name={name} money={money} waits={waits} onBack={(why) => { said(sendBack(box, id, why, w.noticeBack), w.back) }} next={next ? { href: to('time', 'week', ...next.id.split(' ')), who: called(box.one('person', next.who), box.one('house', 'house')?.lang) } : undefined} />
        {worth && week?.state === 'yes' && sees && bal && (!!week.payments?.length || (pays && (!!week.paid || !wrongPay(box, week)))) ? (
          <PayParts
            total={bal.openSum || worth.sum}
            paid={bal.paidSum}
            left={bal.left}
            lines={weekLines(week)}
            canPay={pays && !held}
            name={name}
            onRest={() => { said(payWeek(box, week.id, today, w.noticePaid), w.paidDone) }}
            onPay={(kind, cents, note) => { const wrong = payWeekPart(box, week.id, cents, today, w.noticePaid, { kind, seen: bal.left, ...(note.trim() ? { note } : {}) }); said(wrong, w.paymentAdded); return !wrong }}
            onCorrect={(kind, signed, note) => { const wrong = correctWeekPayment(box, week.id, signed, today, note, w.noticePaid, { kind }); said(wrong, w.paymentAdded); return !wrong }}
          />
        ) : null}
        {changed.length ? <section><h2>{w.changed}</h2><ul className="py-rows py-moves">{changed.map((one) => { const says = movedSays(w, money, { monday }, one, currency, lang); return <li key={`${one.is} ${one.is === 'day' ? one.n : ''}`}><b>{says.what}</b><span><s>{says.was}</s><ArrowRight aria-hidden="true" /><strong>{says.now}</strong></span></li> })}</ul>{waits ? <p className="py-quiet">{w.movedLine}</p> : null}</section> : null}
        <section><h2>{w.days}</h2>{leads ? <p className="py-quiet">{r.press}</p> : null}<ol className="py-days" data-press={leads ? '' : undefined}>{days.map((one) => <DayRow key={one.day} one={one} w={w} money={money} name={(other) => called(box.one('person', other), box.one('house', 'house')?.lang)} sales={days.some((each) => each.sold)} {...(leads && one.day <= today ? { press: fill(r.open, { d: dayName(one.day) }), onPress: () => setRight(one.day) } : {})} />)}</ol></section>
        {worth ? <section><h2>{w.how}</h2>
          <Slip line={{ who, parts: worth.parts, sum: worth.sum, before: 0, due: worth.sum, ...(worth.in ? { in: worth.in } : {}) }} yours={mine} />
          {worth.terms.length || worth.shares ? <p className="py-terms"><b>{mine ? w.yourHow : w.paidHow}</b> {[...worth.terms.flatMap((one) => termsWhole(money, { ...one, ...(worth.in ? { in: worth.in.currency } : {}) }, lang)), ...(worth.shares ?? []).filter(one => !mine || !one.earned).map((one) => shareWhole(t, one, kind, lang, mine))].join(', ')}.</p> : null}
        </section> : null}
        <Drawer open={!!right} onClose={() => setRight(undefined)} title={right ? dayName(right) : ''} closeLabel={r.close}>{right ? <RightDay key={right} person={person} day={right} week={id} shifts={days.find((one) => one.day === right)?.shifts ?? []} onClose={() => setRight(undefined)} /> : null}</Drawer>
        {worth && week?.state === 'sent' && (can || alone) && !changed.length ? <Only week={week} w={w} onWrong={(wrong) => said(wrong, w.set)} /> : null}
      </div>
    </Opened>
  )
}
/** Where it stands, in a sentence, and the quiet things beside it. */
function Stands({ week, moved, w, name, money, waits, onBack, next }: { week: Week | undefined; moved: boolean; w: ReturnType<typeof useW>; name: (id: string | undefined) => string; money: (cents: number) => string; waits: boolean; onBack: (why: string) => void; next?: { href: string; who: string } }) {
  const day = (at: number) => daySays(dayKey(at)), [why, setWhy] = useState(''), yes = week?.state === 'yes', is = moved ? 'moved' : week?.paid ? 'paid' : yes ? 'yes' : week?.state === 'back' ? 'no' : week ? 'asked' : 'draft'
  const says = !week ? [w.notIn] : week.state === 'back' ? [fill(w.isBack, { who: name(week.by), why: week.why ?? '' })] : yes ? [week.by === week.who || !week.saw ? fill(w.isYesOwn, { d: day(week.at) }) : fill(w.isYes, { who: name(week.by), d: day(week.at), saw: [hm(week.saw.minutes), week.saw.cents === undefined ? '' : money(week.saw.cents)].filter(Boolean).join(' · ') }), week.paid ? fill(w.isPaid, { d: daySays(week.paid.on) }) : moved ? w.movedAfter : week.pay && !week.pay.wants ? w.toCome : ''] : [fill(w.isSent, { d: day(week.at) }), moved ? w.moved : '']
  return <div className="py-state" data-is={is}><i aria-hidden="true">{yes && !moved ? <Check /> : null}</i><p>{says.filter(Boolean).join(' ')}</p>
    {waits ? <Pop label={w.back} align="end" trigger={<button type="button" className="ws-quiet"><Undo2 aria-hidden="true" />{w.back}</button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); if (!why.trim()) return; onBack(why); close() }}><Field label={w.backWhy}>{(props) => <Input {...props} autoFocus value={why} onChange={(event) => setWhy(event.target.value)} />}</Field><footer><Button size="sm" type="submit" disabled={!why.trim()}>{w.back}</Button></footer></form>}</Pop> : null}
    {next ? <a className="ws-quiet" href={next.href}>{fill(w.next, { who: next.who })}<ArrowRight aria-hidden="true" /></a> : null}</div>
}
/** A day: when, with whom, what was sold and how long. */
function DayRow({ one, w, money, name, sales, press, onPress }: { /** Puts it right, for whoever leads them. */ press?: string; onPress?: () => void; one: WeekDay; w: ReturnType<typeof useW>; money: (cents: number) => string; name: (id: string) => string; sales: boolean }) {
  const some = one.beside.slice(0, 4).map(name), rest = one.beside.length - some.length, r = useRight(), when = one.shifts.map((each) => nobody(each) ? r.absent : `${clock(each.start)} – ${each.end === undefined ? w.running : clock(each.end)}${each.rest ? `, ${fill(w.break, { n: each.rest })}` : ''}`)
  return (
    <li data-press={onPress ? '' : undefined} data-none={!one.minutes || undefined} data-sales={sales || undefined}>
      <b>{onPress ? <button type="button" aria-label={press} onClick={onPress}>{dayName(one.day)}</button> : dayName(one.day)}</b>
      <span><span>{when.join(' · ') || w.noHours}</span>{one.shifts.map((each) => <Before key={each.id} shift={each} />)}{some.length ? <small>{fill(w.beside, { who: [...some, ...(rest > 0 ? [fill(w.more, { n: rest })] : [])].join(', ') })}</small> : null}</span>
      {sales ? <span className="py-day-sold">{one.sold ? <><span>{money(one.sold)}</span><small>{one.sales === 1 ? w.sold1 : fill(w.sold, { n: formatNumber(one.sales) })}</small></> : null}</span> : null}
      <span className="py-day-long"><strong>{one.minutes ? hm(one.minutes) : '–'}</strong>{one.off ? <small>{fill(w.off, { h: hm(one.off) })}</small> : null}</span>
      {onPress ? <ChevronRight aria-hidden="true" /> : null}
    </li>
  )
}
/** What holds for this one week: their share of what they sold in it, and what is put on or taken off. */
function Only({ week, w, onWrong }: { week: Week; w: ReturnType<typeof useW>; onWrong: (wrong: Parameters<typeof wrongSays>[1]) => void }) {
  const box = useBox(), { currency } = useHouse(), money = useMoney(), [typed, setTyped] = useState(''), [bad, setBad] = useState(false), [words, setWords] = useState(''), [sum, setSum] = useState(''), [less, setLess] = useState(true), once = week.once ?? [], cents = typedCents(sum, currency) ?? 0, ready = !!words.trim() && cents > 0
  const run = (set: Parameters<typeof setWeek>[2]) => { const wrong = setWeek(box, week.id, set); if (wrong) onWrong(wrong); return !wrong }
  const own = week.pay?.shares?.length === 1 ? week.pay.shares[0]!.bps : undefined, now = week.bps ?? own
  return <Fold className="py-more" title={w.only} says={[week.bps === undefined ? '' : `${w.ownShare.split(',')[0]} ${percentSays(week.bps)}`, ...once.map((one) => `${one.words} ${money(one.cents)}`)].filter(Boolean).join(' · ') || undefined} open={week.bps !== undefined || once.length > 0}>
    <form className="py-once" onSubmit={(event) => { event.preventDefault(); const said = typedShare(typed, week.bps); if (said === 'number') return setBad(true); setBad(false); if (typed.trim() && run({ bps: said.bps })) setTyped('') }}>
      <div className="py-line"><Field label={w.ownShare} help={now === undefined ? w.ownShareHint : `${fill(w.ownShareNow, { p: percentSays(now) })}. ${w.ownShareHint}`} {...(bad ? { error: w.notNumber } : {})}>{(props) => <Input {...props} inputMode="decimal" value={typed} placeholder={now === undefined ? '' : percentSays(now)} onChange={(event) => { setTyped(event.target.value); setBad(false) }} />}</Field><Button type="submit" variant="outline">{w.set}</Button>{week.bps === undefined ? null : <button type="button" className="ws-quiet" onClick={() => run({ bps: undefined })}>{w.toRule}</button>}</div>
    </form>
    <form className="py-once" onSubmit={(event) => { event.preventDefault(); if (ready && run({ once: [...once, { id: newId(), who: week.who, words: words.trim(), cents: less ? -cents : cents }] })) { setWords(''); setSum('') } }}>
      {once.length ? <ul>{once.map((one) => <li key={one.id}><span>{one.words} <b>{money(one.cents)}</b></span><button type="button" className="ws-quiet" aria-label={`${w.out}: ${one.words}`} title={w.out} onClick={() => run({ once: once.filter((each) => each.id !== one.id) })}><X aria-hidden="true" /></button></li>)}</ul> : null}
      <SegmentedControl label={w.put} value={less ? 'less' : 'more'} onValueChange={(to) => setLess(to === 'less')} options={[{ value: 'less', label: w.minus }, { value: 'more', label: w.plus }]} />
      <div className="py-pair"><Field label={w.what}>{(props) => <Input {...props} value={words} placeholder={w.whatHint} onChange={(event) => setWords(event.target.value)} />}</Field><MoneyBox label={w.much} value={sum} onValueChange={setSum} currency={currency} /></div>
      <footer><Button type="submit" variant="outline" disabled={!ready}>{w.add}</Button></footer>
    </form>
  </Fold>
}
