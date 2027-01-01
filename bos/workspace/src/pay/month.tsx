// origin: a partner's month of pay, its logic taken over and drawn in our hand. One month for everybody: what it comes to, what to look at first, each person
// with how they come to theirs, and the one step it waits for. What was agreed stands; a change after that is paid by itself.
import { useState, type ReactNode } from 'react'
import { Button, Field, Input, SegmentedControl, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { DataTable, Fold, MoreMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { BadgeCheck, Download, Check, ChevronLeft, ChevronRight, Printer, RotateCcw, Send, Undo2, Wallet, X } from 'lucide-react'
import { Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Top } from '../base/list.tsx'
import { newId, type PayLine, type PayOnce, type PayPart, type PayRun, type Person as Who } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Pop } from '../base/pop.tsx'
import { usePhone } from '../base/turn.ts'
import { go, to } from '../base/words.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { isOwner } from '../base/line.ts'
import { pageOfHref, useHas } from '../modules.tsx'
import { monthOn } from '../profit/period.ts'
import { dayKey } from '../fields/api.ts'
import { agree, askPay, correctRunPayment, keepOnce, payRunPart, payAll, payRunRest, sayNo, unpayAll } from './acts.ts'
import { Faced, PayParts, PayProgress, Slip } from './parts.tsx'
import { agreedIn, lookGroups, monthOf, paidAt, paidLast, paidLines, runBalance, runsOf, standsOf, sumDue, termsOf, visibleLooks, wrongYes, type Count, type Look, type LookGroup } from './run.ts'
import { commissionFile } from './commission-file.ts'
import { overLeftSays } from './seen.ts'
import { daySays, exactly, fill, listSays, monthName, monthSays, termsSays, useMoney, useT } from './say.ts'
import { useCount, useTold } from './use.ts'

export type Does = ReactNode
const sumOf = (line: PayLine, is: PayPart['is'][]) => line.parts.reduce((n, one) => (is.includes(one.is) ? n + one.cents : n), 0)
/** The month as it stands: what is agreed, what is being done about it, and what it comes to now. */
function useMonth(month: string) {
  const box = useBox(); useAll('payrun'); const agreed = agreedIn(box, month), open = runsOf(box, month).find((one) => one.state !== 'yes'), count = useCount(month, open?.once), last = agreed.at(-1)
  return { agreed, open, count, last, lines: open?.state === 'asked' && !last ? open.lines : last ? last.lines : count.lines }
}
export function Month({ month, today, open: at, onDoes }: { month: string; today: string; open: string | null; onDoes: (does: Does) => void }) {
  const box = useBox(), t = useT(), money = useMoney(), people = usePeople(), phone = usePhone(), { toast } = useToast(), { agreed, open, count, last, lines } = useMonth(month), prior = monthOn(month, -1), was = agreedIn(box, prior).at(-1), had = new Map(was?.lines.map((one) => [one.who, one.sum])), owners = [...people.values()].filter((one) => isOwner(one) && !one.left), mine = isOwner(people.get(box.me) ?? null), alone = mine && owners.length === 1, [justPaid, setJustPaid] = useState<string | null>(null)
  const stands = standsOf({ agreed, open, count }), part = (id: string, is: PayPart['is'][], says: string, tone: 'action' | 'info' | 'neutral' | 'warn') => { const sum = lines.reduce((n, one) => n + sumOf(one, is), 0); return { id, sum, shown: money(sum), says, tone } }
  const name = (id: string | undefined) => people.get(id ?? '')?.name ?? '…', wrong = open?.state === 'asked' ? wrongYes(box, open, box.me) : undefined, moves = sumDue(count.lines), comes = open?.state === 'asked' || !last ? stands.due : moves, moved = last ? count.lines.filter((one) => one.due) : [], running = month >= monthOf(today)
  const ask = (then?: boolean, why = open?.why) => { if (askPay(box, count, open?.once ?? [], why)) return; if (then) yes(`${month}.${count.n}`); else toast({ type: 'success', title: t.proposed }) }
  const yes = (id: string) => { if (!agree(box, id, Date.now(), t.noticeYes)) { toast({ type: 'success', title: t.agreed }); go('pay', month) } }
  const unpaid = agreed.filter((one) => !one.paid)
  // One press pays all of them, so all of them stand by the sum beforehand; and one press takes the same ones back.
  const goes = unpaid.map((one) => ({ n: one.n, left: runBalance(one).left })).filter((one) => one.left), taken = paidLast(agreed)
  // Once there is nothing left to pay the whole month stands there, and that it was paid: a bare nought says neither.
  const over = !stands.due && stands.paid > 0, many = over ? lines.filter((one) => one.sum).length : stands.many
  // One step at a time: the button at the top is the one it waits for.
  const runBal = last ? runBalance(last) : undefined, partPaid = unpaid.some((one) => runBalance(one).paid > 0)
  const step = !lines.length ? null : open?.state === 'asked' ? (wrong === 'moved' || (wrong && count.lines.length && JSON.stringify(count.lines) !== JSON.stringify(open.lines)) ? 'recount' : wrong ? null : 'agree') : !last || (open && moved.length) ? (alone ? 'both' : 'propose') : unpaid.length ? 'paid' : null
  // While the month runs, what ends it is no more than possible.
  // Money is agreed to by a button that says the sum: what is still due, as the question on the first page has it, and not what was paid by the week. In the bar of a phone there is only room for a picture, so there it stands in the page.
  const early = running && !last && (step === 'both' || step === 'propose'), agrees = early ? undefined : step === 'agree' ? () => yes(open!.id) : step === 'both' && !last ? () => ask(true) : undefined, does = early || (phone && agrees) ? null : step === 'recount' ? <Do icon={<RotateCcw aria-hidden="true" />} label={t.recount} onClick={() => ask()} /> : agrees ? <Do icon={<BadgeCheck aria-hidden="true" />} label={fill(t.agree, { sum: money(comes) })} onClick={agrees} /> : step === 'propose' && !last ? <Do icon={<Send aria-hidden="true" />} label={t.propose} onClick={() => ask()} /> : step === 'paid' ? <Do icon={<Wallet aria-hidden="true" />} label={partPaid ? fill(t.payRest, { v: money(stands.due) }) : goes.length > 2 ? fill(t.paidAll, { n: goes.length }) : goes.length > 1 ? t.paidBoth : t.paidNow} onClick={() => { if (!payAll(box, unpaid.map((one) => one.id), today)) setJustPaid(last!.id) }} /> : null
  const exportable = mine && !running && !!last && !open && lines.some(line => line.parts.some(p => p.is === 'share' || p.is === 'back'))
  const download = async () => {
    const csv = commissionFile(box,box.me,month,today)
    if (csv) (await import('../print/here.ts')).saveAs(new TextEncoder().encode(csv),`${month}-commission.csv`,'text/csv;charset=utf-8')
  }
  const shows = () => (<>{taken.length || early || exportable ? <MoreMenu label={t.more} items={[...(exportable ? [{ id:'commission',label:t.commissionFile,icon:<Download aria-hidden="true" />,onSelect:() => void download() }] : []), ...(early ? [{ id: 'early', label: alone ? fill(t.agree, { sum: money(comes) }) : t.propose, icon: <Send aria-hidden="true" />, onSelect: () => ask(alone) }] : []), ...(taken.length ? [{ id: 'not', label: taken.length === agreed.length ? t.notPaid : fill(t.notPaidSum, { v: money(taken.flatMap(paidAt).reduce((n, one) => n + one.cents, 0)) }), icon: <Undo2 aria-hidden="true" />, onSelect: () => { setJustPaid(null); unpayAll(box, taken.map((one) => one.id), today, t.notPaid) } }] : [])]} /> : null}{does}</>), said = `${phone} ${exportable} ${step} ${month} ${open?.id} ${open?.at} ${taken.map((one) => `${one.id} ${one.paid!.at}`).join()} ${unpaid.map((one) => one.id).join()} ${runBal?.paid ?? 0} ${stands.due} ${comes} ${count.lines.map((one) => one.sum).join()}`
  useTold(said, shows, onDoes)
  const progressFor = (one: PayLine) => {
    if (last && runBal) {
      const p = runBal.byPerson.get(one.who)
      return p && p.paid > 0 && p.left > 0 ? { paid: p.paid, total: p.due } : undefined
    }
    return one.weeks && one.weeks > 0 && one.due > 0 ? { paid: one.weeks, total: one.sum } : undefined
  }
  return (
    <section className="py-view">
      <div className="py-step"><button type="button" aria-label={t.prev} title={t.prev} onClick={() => go('pay', prior)}><ChevronLeft aria-hidden="true" /></button><b aria-live="polite">{monthSays(month)}</b><button type="button" aria-label={t.next} title={t.next} disabled={running} onClick={() => go('pay', monthOn(month, 1))}><ChevronRight aria-hidden="true" /></button></div>
      {lines.length ? <>
        <Top figure={money(over ? stands.all : stands.due)} says={<>{fill(over ? (last?.paid ? (many === 1 ? t.paidOn1 : t.paidOn) : many === 1 ? t.paidWeeks1 : t.paidWeeks) : many === 1 ? t.toPay1 : t.toPay, { n: formatNumber(many), m: monthSays(month), d: last?.paid ? daySays(last.paid.on) : '' })}{!over && stands.paid > 0 ? <small className="py-whole">{fill(t.ofWhole, { all: money(stands.all), m: monthName(month), paid: money(stands.paid), left: money(stands.all - stands.paid) })}</small> : null}{step === 'paid' && goes.length > 1 ? <small className="py-whole">{fill(t.paysAll, { n: goes.length, list: listSays(goes.map((one) => fill(one.n > 1 ? t.ofFix : t.ofMonth, { v: money(one.left), n: one.n - 1 }))) })}</small> : null}</>} parts={[part('hours', ['hours', 'over', 'off'], t.hours, 'action'), part('month', ['month'], t.fixed, 'info'), part('share', ['share', 'back'], t.share, 'warn'), part('extra', ['always', 'once'], t.extra, 'neutral')]} line={was ? fill(t.against, { v: money(was.lines.reduce((n, one) => n + one.sum, 0)) }) : undefined} />
        <State yes={phone && !last && agrees ? <Button data-yes="" onClick={agrees}><BadgeCheck aria-hidden="true" />{fill(t.agree, { sum: money(comes) })}</Button> : null} run={(last?.paid ? unpaid.at(-1) : undefined) ?? last ?? open} fresh={!!last?.paid && justPaid === last.id} running={running} who={name} me={box.me} moved={!last && step === 'recount'} waits={owners.filter((one) => one.id !== open?.by || owners.length === 1).map((one) => one.name).join(', ')} />
        {last && (open || moved.length) ? <Changed count={count} run={open} moves={moves} moved={moved} alone={alone} step={step} name={name} onAsk={(why) => ask(alone, why)} onYes={() => yes(open!.id)} waits={owners.filter((one) => one.id !== open?.by).map((one) => one.name).join(', ')} /> : null}
        <Looks all={last ? [] : count.looks} name={name} />
        <DataTable<PayLine> label={monthSays(month)} rows={lines.filter((one) => one.sum || one.parts.length)} columns={columnsFor(t, money, (id) => people.get(id), had, (who) => { const one = termsOf(box, who).at(-1); return one ? termsSays(t, money, one) : '' }, progressFor)} openIn="who" rowKey={(one) => one.who} columnFilters={false} maxHeight="none" pageSize={50} onOpen={(one) => go('pay', month, one.who)} activeKey={at} />
      </> : <Nothing under scene="road-map" title={t.none} line={t.noneLine}><Button size="sm" onClick={() => go('pay', 'people')}>{t.writeDown}</Button></Nothing>}
    </section>
  )
}
function columnsFor(t: ReturnType<typeof useT>, money: (cents: number) => string, person: (id: string) => Who | undefined, had: Map<string, number>, paid: (who: string) => string, progressFor: (one: PayLine) => { paid: number; total: number } | undefined): DeskColumn<PayLine>[] {
  const sum = (cents: number) => (cents ? money(cents) : <span className="py-quiet">–</span>), hours = (one: PayLine) => one.parts.reduce((n, each) => (each.is === 'hours' || each.is === 'over' || each.is === 'off' ? n + (each.n ?? 0) : n), 0) / 100
  return [
    { id: 'who', header: t.person, value: (one) => person(one.who)?.name ?? '', cell: (one) => { const prog = progressFor(one); return <Faced person={person(one.who)} under={prog ? <PayProgress compact paid={prog.paid} total={prog.total} /> : paid(one.who)} /> } },
    { id: 'hours', header: t.hoursCol, numeric: true, sortable: true, priority: 3, value: hours, cell: (one) => (hours(one) ? exactly(hours(one)) : <span className="py-quiet">–</span>) },
    { id: 'base', header: t.base, numeric: true, sortable: true, priority: 3, value: (one) => sumOf(one, ['hours', 'over', 'off', 'month']), cell: (one) => sum(sumOf(one, ['hours', 'over', 'off', 'month'])) },
    { id: 'share', header: t.shareCol, numeric: true, sortable: true, priority: 2, value: (one) => sumOf(one, ['share', 'back']), cell: (one) => sum(sumOf(one, ['share', 'back'])) },
    { id: 'extra', header: t.extraCol, numeric: true, sortable: true, priority: 3, value: (one) => sumOf(one, ['always', 'once']), cell: (one) => sum(sumOf(one, ['always', 'once'])) },
    { id: 'last', header: t.last, numeric: true, sortable: true, priority: 2, value: (one) => had.get(one.who) ?? null, cell: (one) => <span className="py-quiet">{had.has(one.who) ? money(had.get(one.who)!) : '–'}</span> },
    { id: 'sum', header: t.total, numeric: true, sortable: true, phone: 'end', value: (one) => one.sum, cell: (one) => <b className="py-sum">{money(one.sum)}</b> },
  ]
}
/** Where the month stands, in a sentence, and the quiet things that can be done with it. */
function State({ yes, run, fresh, running, who, me, waits, moved }: { yes: ReactNode; run: PayRun | undefined; /** Paid just now, by a press on this page. */ fresh: boolean; running: boolean; who: (id: string | undefined) => string; me: string; waits: string; moved: boolean }) {
  const box = useBox(), t = useT(), owner = isOwner(box.one('person', me)), said = run?.state === 'yes' ? 'yes' : run?.state === 'asked' ? 'asked' : run?.state === 'no' ? 'no' : 'draft'
  const words = said === 'yes' ? [fill(t.isYes, { who: who(run!.said?.by), d: daySays(dayKey(run!.said?.at ?? run!.at)) }), run!.paid ? fill(t.isPaid, { d: daySays(run!.paid.on) }) : ''] : said === 'asked' ? [fill(t.isAsked, { who: who(run!.by), d: daySays(dayKey(run!.at)) }), moved ? t.isMoved : run!.by === me && waits ? fill(t.waits, { who: waits }) : ''] : said === 'no' ? [fill(t.isNo, { who: who(run!.said?.by), why: run!.said?.why ?? '' })] : [running ? t.isRunning : t.isDraft]
  return <div className="py-state" data-is={moved ? 'moved' : run?.paid ? 'paid' : said}>{fresh ? <Moment name="paid" size={28} tone="ok" playKey={run!.id} /> : <i aria-hidden="true">{said === 'yes' ? <Check /> : null}</i>}<p>{words.filter(Boolean).join(' ')}</p>{yes}
    {said === 'asked' && run!.by === me ? <button type="button" className="ws-quiet" onClick={() => box.put('payrun', { id: run!.id, month: run!.month, n: run!.n, state: 'draft', once: run!.once, lines: [], ...(run!.why ? { why: run!.why } : {}), by: me, at: Date.now() })}><Undo2 aria-hidden="true" />{t.undo}</button> : null}
    {said === 'asked' && owner && run!.by !== me ? <SendBack id={run!.id} /> : null}</div>
}
function SendBack({ id }: { id: string }) {
  const box = useBox(), t = useT(), [why, setWhy] = useState('')
  return <Pop label={t.back} align="end" trigger={<button type="button" className="ws-quiet"><Undo2 aria-hidden="true" />{t.back}</button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); if (!sayNo(box, id, why, t.noticeNo)) close() }}><Field label={t.why}>{(props) => <Input {...props} autoFocus value={why} onChange={(event) => setWhy(event.target.value)} />}</Field><footer><Button size="sm" type="submit" disabled={!why.trim()}>{t.send}</Button></footer></form>}</Pop>
}
/** Something is different from what was agreed: what it comes to, why, and the step it waits for. */
function Changed({ count, run, moves, moved, alone, step, name, onAsk, onYes, waits }: { count: Count; run: PayRun | undefined; moves: number; moved: PayLine[]; alone: boolean; step: string | null; name: (id: string) => string; onAsk: (why: string) => void; onYes: () => void; waits: string }) {
  const t = useT(), money = useMoney(), [why, setWhy] = useState(run?.why ?? ''), box = useBox(), asked = run?.state === 'asked', lines = asked ? run.lines.filter((one) => one.due) : moved, sum = asked ? sumDue(run.lines) : moves
  return <section className="py-changed"><h2>{asked ? fill(t.correction, { n: count.n - 1 }) : t.changed}</h2><p>{lines.length === 1 ? fill(t.changedLine1, { v: money(sum), who: name(lines[0]!.who) }) : fill(t.changedLine, { v: money(sum), n: lines.length })}. {asked ? `${fill(t.isAsked, { who: name(run.by), d: daySays(dayKey(run.at)) })} ${run.why ?? ''}` : t.corrects}</p>
    {asked ? <div>{step === 'recount' ? <><span>{t.isMoved}</span><Button size="sm" variant="outline" onClick={() => onAsk(run.why ?? '')}>{t.recount}</Button></> : step === 'agree' ? <Button size="sm" onClick={onYes}>{fill(t.agree, { sum: money(sum) })}</Button> : <span>{fill(t.waits, { who: waits })}</span>}{run.by !== box.me && isOwner(box.one('person', box.me)) ? <SendBack id={run.id} /> : null}</div>
      : lines.length ? <form onSubmit={(event) => { event.preventDefault(); if (why.trim()) onAsk(why) }}><Field label={t.whyMore} help={t.whyMoreHint}>{(props) => <Input {...props} value={why} onChange={(event) => setWhy(event.target.value)} />}</Field><Button type="submit" size="sm" variant="outline" disabled={!why.trim()}>{alone ? fill(t.agree, { sum: money(sum) }) : t.correct}</Button></form> : null}</section>
}
function hrefFor(one: Look): string {
  switch (one.is) {
    case 'none':
    case 'rate': return to('pay', 'people', one.who)
    case 'cost': return to('goods', 'left')
    case 'moved':
    case 'week': return to('time', 'week', one.who, one.monday)
    case 'clock': return to('time', 'everyone')
  }
}
function labelFor(t: ReturnType<typeof useT>, group: LookGroup, name: (id: string) => string): { says: string; under?: string } {
  if (group.grouped) {
    const under = group.who.map(name).join(', ')
    if (group.is === 'clock') return { says: fill(t.lookClocks, { n: group.many }), under }
    if (group.is === 'week') return { says: fill(t.lookWeeks, { n: group.many }), under }
    if (group.is === 'none') return { says: fill(t.lookNones, { n: group.many }), under }
    if (group.is === 'rate') return { says: fill(t.lookRates, { n: group.many }), under }
    return { says: fill(t.lookMoveds, { n: group.many }), under }
  }
  const one = group.first
  if (one.is === 'none') return { says: fill(t.lookNone, { who: name(one.who) }) }
  if (one.is === 'clock') return { says: fill(t.lookClock, { who: name(one.who) }) }
  if (one.is === 'cost') return { says: one.many === 1 ? t.lookCost1 : fill(t.lookCost, { n: one.many }) }
  if (one.is === 'rate') return { says: fill(t.lookRate, { c: one.currency, who: name(one.who) }) }
  if (one.is === 'moved') return { says: fill(t.lookMoved, { who: name(one.who) }) }
  return { says: fill(group.many === 1 ? t.lookWeek1 : t.lookWeek, { n: group.many, who: name(one.who) }) }
}
function Looks({ all, name }: { all: Look[]; name: (id: string) => string }) {
  const t = useT(), has = useHas(), [expanded, setExpanded] = useState(false), groups = lookGroups(all), { shown, more } = visibleLooks(groups, expanded)
  if (!groups.length) return null
  return (
    <section className="py-looks">
      <h2>{t.look}</h2>
      <ul>{shown.map((group) => { const { says, under } = labelFor(t, group, name), href = hrefFor(group.first), target = pageOfHref(href), open = !target || has(target), body = <span className="py-look-text"><b>{says}</b>{under ? <span className="py-look-who">{under}</span> : null}</span>; return <li key={group.id}>{open ? <a href={href}>{body}<small>{t.open}</small><ChevronRight aria-hidden="true" /></a> : <div>{body}</div>}</li> })}</ul>
      {more > 0 ? <button type="button" className="ws-quiet py-looks-more" onClick={() => setExpanded(true)}>{t.showAll} ({groups.length})</button> : null}
    </section>
  )
}
/** One person's month: how it came to be, and what is put on top or taken off, for this month only. */
export function Person({ who, month }: { who: string; month: string }) {
  const box = useBox(), t = useT(), { currency, lang } = useHouse(), people = usePeople(), { toast } = useToast(), { count, open, last, lines } = useMonth(month), once = open?.once ?? [], own = once.filter((one) => one.who === who), [words, setWords] = useState(''), [typed, setTyped] = useState(''), [less, setLess] = useState(false), cents = typedCents(typed, currency) ?? 0, moved = last ? count.lines.find((one) => one.who === who && one.due) : undefined
  const put = (next: PayOnce[]) => keepOnce(box, count, next), ready = words.trim() && cents
  const personBal = last ? runBalance(last).byPerson.get(who) : undefined
  const personPayments = (last ? paidLines(last) : []).filter((one) => one.who === who)
  const name = (id: string | undefined) => people.get(id ?? '')?.name ?? '…'
  const today = dayKey(Date.now())
  const report = (wrong: ReturnType<typeof payRunPart>) => {
    if (!wrong) { toast({ type: 'success', title: t.paymentAdded }); return true }
    toast({ type: 'warning', title: wrong === 'over' || wrong === 'raced' ? overLeftSays(personBal?.left ?? 0, currency, lang, wrong === 'raced') : wrong === 'why' ? t.payWhyNeed : wrong === 'under' ? t.payUnder : t.isMoved })
    return false
  }
  return (
    <div className="py-person">
      <Slip line={lines.find((one) => one.who === who)} />
      {last?.lines.some((one) => one.who === who) ? <a className="ws-quiet py-print" href={to('print', 'payrun', last.id, who)}><Printer aria-hidden="true" />{t.print}</a> : null}
      {last && personBal && (personBal.due > 0 || personPayments.length > 0) ? (
        <PayParts
          total={personBal.due}
          paid={personBal.paid}
          left={personBal.left}
          lines={personPayments}
          canPay
          name={name}
          onRest={() => { report(payRunRest(box, last.id, who, today, { seen: personBal.left })) }}
          onPay={(kind, amount, note) => report(payRunPart(box, last.id, who, amount, today, { kind, note, seen: personBal.left }))}
          onCorrect={(kind, signed, note) => report(correctRunPayment(box, last.id, who, signed, today, note, { kind }))}
        />
      ) : null}
      {moved ? <><h3>{t.changed}</h3><Slip line={moved} /></> : null}
      <Fold className="py-more" title={t.addOnce} open={own.length > 0}><form className="py-once" onSubmit={(event) => { event.preventDefault(); if (!ready) return; put([...once, { id: newId(), who, words: words.trim(), cents: less ? -cents : cents }]); setWords(''); setTyped('') }}>
        {own.length ? <ul>{own.map((one) => <li key={one.id}><span>{one.words}</span><button type="button" className="ws-quiet" aria-label={`${t.out}: ${one.words}`} title={t.out} onClick={() => put(once.filter((each) => each.id !== one.id))}><X aria-hidden="true" /></button></li>)}</ul> : null}
        <SegmentedControl label={t.addOnce} value={less ? 'less' : 'more'} onValueChange={(to) => setLess(to === 'less')} options={[{ value: 'more', label: t.plus }, { value: 'less', label: t.minus }]} />
        <div className="py-pair"><Field label={t.whatFor}>{(props) => <Input {...props} value={words} placeholder={t.whatForHint} onChange={(event) => setWords(event.target.value)} />}</Field><MoneyBox label={t.much} value={typed} onValueChange={setTyped} currency={currency} /></div>
        <footer>{open?.state === 'asked' ? <small>{t.willDraft}</small> : null}<Button type="submit" variant="outline" disabled={!ready}>{t.add}</Button></footer>
      </form></Fold>
    </div>
  )
}
