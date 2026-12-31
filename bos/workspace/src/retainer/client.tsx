// origin: siso build. One customer we work for by the month: how the month stands, what was done, what is under way, what they asked for, the months before, and what is agreed.
import { useState } from 'react'
import { CalendarOff, Eye, Link2, PencilLine, ReceiptText, RotateCcw, UserRound, Users, Lock, LockOpen } from 'lucide-react'
import { Button, DateField, Field, Input, Textarea, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { Drawer, MoreMenu } from '@siso-blocks/bos/desk'
import type { MomentName } from '@siso-blocks/bos/moments'
import { Moment } from '../base/art.tsx'
import { useBox, useHouse } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { NotHere } from '../base/nothing.tsx'
import type { Monthly, MonthlyAsk } from './kinds.ts'
import { Faces } from '../base/parts.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { go, to } from '../base/words.ts'
import { linkOf } from '../bespoke/use.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { dayAt } from '../fields/values.ts'
import { answerAsk, endOn, leaveOut, newAsk, soonestEnd, takeIn, type DealStop } from './acts.ts'
import { FromSigned } from './from-signed.tsx'
import { Crew } from './crew.tsx'
import { dueMonth, monthOf, nextTerm, startOf, tallies, termOn } from './deal.ts'
import { Much } from './new.tsx'
import { Bar, Key, termHead, termLines, toneOf, useNames, useSum } from './parts.tsx'
import { amount, daySays, fill, monthSays, paceSays, stopSays, useT } from './say.ts'
import type { useDeals } from './use.ts'
import { linesOf, underWay, type Line } from './work.ts'

type Asks = { is: 'out'; line: Line } | { is: 'no'; ask: MonthlyAsk } | { is: 'end' } | { is: 'crew' } | { is: 'wish' }
export function ClientPage({ id, deals }: { id: string; deals: ReturnType<typeof useDeals> }) {
  const t = useT(), line = deals.lines.find((each) => each.one.id === id)
  return line ? <Whole line={line} deals={deals} /> : <NotHere bare title={t.gone} onBack={() => go('retainer')} backLabel={t.title} />
}
function Whole({ line: { one, work, tally, pace }, deals: { today } }: { line: ReturnType<typeof useDeals>['lines'][number]; deals: ReturnType<typeof useDeals> }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), sum = useSum(), names = useNames(), { toast } = useToast(), [asks, setAsks] = useState<Asks>(), [just, setJust] = useState<MomentName>()
  const term = termOn(one, today), next = nextTerm(one, today), counted = term.unit !== 'care', says = (n: number) => amount(lang, term, n), did = linesOf(tally?.work ?? []), out = (tally?.work ?? []).filter((each) => each.aside), way = underWay(box, one), due = dueMonth(one, today), wishes = [...one.asks].reverse(), months = tallies(one, work, monthOf(today)).filter((each) => each.month !== monthOf(today)).reverse()
  const day = (at: number) => daySays(lang, dayIn(at, zoneOf(box))), copy = () => { if (!one.open) box.patch('deal', one.id, { open: true }); void navigator.clipboard?.writeText(linkOf(box, one.key)).then(() => toast({ type: 'success', title: t.pageCopied })) }
  const order = one.repeat && box.one('bill', one.repeat + '.' + one.terms[0]!.from)?.order
  const letter = order && box.all('letter').find(each => each.signed && each.on.of === 'order' && each.on.id === order)
  const piece = order && box.all('commission').find(each => each.order === order)
  const yes = (ask: MonthlyAsk) => { const stop = answerAsk(box, one.id, ask.id, true); if (stop) toast({ type: 'error', title: stopSays(lang, stop) }); else setJust('approved') }
  return (
    <div className="ws-ret-one">
      <header>
        {tally ? <><p className="ws-ret-big"><b data-tone={tally.over ? 'crit' : undefined}>{!counted ? did.length : says(tally.over || tally.left)}</b><span>{!counted ? t.done : tally.over ? t.leftNo : t.left}</span></p>
          {counted ? <><Bar tally={tally} pace={pace} today={today} tall /><p className="ws-ret-pace" style={TONE[toneOf(pace)]} data-tone={toneOf(pace)}>{paceSays(lang, pace, term)}</p><Key tally={tally} pace={pace} /></> : null}</> : <p className="ws-ret-big"><b>{daySays(lang, startOf(one))}</b><span>{fill(t.begins, { d: daySays(lang, startOf(one), true) })}</span></p>}
        {just ? <Moment key={just} name={just} size={72} className="ws-ret-moment" /> : null}
      </header>
      {letter ? <FromSigned source={{ of: 'letter', id: letter.id }} /> : piece ? <FromSigned source={{ of: 'commission', id: piece.id }} /> : null}
      <div className="ws-ret-two">
        <div>
          {wishes.some((ask) => !ask.said) ? <section><h2>{t.asked}</h2><ul className="ws-ret-lines">{wishes.filter((ask) => !ask.said).map((ask) => <li key={ask.id} className="ws-ret-wish"><span><b>{ask.words}</b><small>{[day(ask.at), ask.many && counted ? fill(t.wouldUse, { a: says(ask.many) }) : '', ask.by ? names(ask.by) : ''].filter(Boolean).join(' · ')}</small></span><span className="ws-ret-acts"><Button variant="ghost" size="sm" onClick={() => setAsks({ is: 'no', ask })}>{t.no}</Button><Button variant="outline" size="sm" onClick={() => yes(ask)}>{t.yes}</Button></span></li>)}</ul></section> : null}
          <section><h2>{t.what}</h2>
            {did.length ? <ul className="ws-ret-lines">{did.map((each) => <li key={each.words || '-'}><span><b>{each.words || t.without}</b><small>{[daySays(lang, each.day), each.waits ? `${each.waits === each.many ? '' : `${says(each.waits)} `}${t.waits}` : ''].filter(Boolean).join(' · ')}</small></span>{each.who.length ? <Faces ids={each.who} size={24} most={3} /> : null}{counted ? <b className="ws-ret-n" data-waits={(each.waits > 0 && each.waits === each.many) || undefined}>{each.many ? says(each.many) : ''}</b> : null}<MoreMenu label={`${t.more}: ${each.words || t.without}`} items={[{ id: 'out', label: t.leaveOut, onSelect: () => setAsks({ is: 'out', line: each }) }]} /></li>)}</ul> : <p className="ws-ret-none"><b>{t.whatNone}</b>{t.whatLine}</p>}
            {out.length ? <><h3>{t.out}</h3><ul className="ws-ret-lines" data-quiet>{out.map((each) => <li key={each.id}><span><b>{each.words || t.without}</b><small>{each.aside}</small></span>{counted ? <b className="ws-ret-n">{each.many ? says(each.many) : ''}</b> : null}<Button variant="ghost" size="sm" onClick={() => takeIn(box, one.id, each.id)}>{t.takeIn}</Button></li>)}</ul></> : null}
          </section>
          {way.length ? <section><h2>{t.under}</h2><ul className="ws-ret-lines">{way.map((each) => <li key={each.id}><a href={each.of === 'row' ? to('tables', box.one('row', each.id)?.table, 'row', each.id) : to('bespoke', each.id)}><b>{each.words}</b><small>{[each.key ? t.theirTurn : '', each.due ? fill(t.by, { d: daySays(lang, each.due) }) : ''].filter(Boolean).join(' · ')}</small></a>{each.who ? <Faces ids={[each.who]} size={24} /> : null}</li>)}</ul></section> : null}
        </div>
        <aside>
          <section><h2>{t.terms}</h2><p className="ws-ret-terms"><b>{termHead(t, lang, term, sum)}</b>{termLines(t, term, sum)} {fill(t.since, { d: daySays(lang, term.from, true) }).replace(/^./, (first) => first.toUpperCase())}.</p>
            {next && next.id !== term.id ? <p className="ws-ret-terms"><b>{fill(t.next, { d: daySays(lang, next.from, true) })}</b>{termHead(t, lang, next, sum)}. {termLines(t, next, sum)}</p> : null}
            {one.ends ? <p className="ws-ret-terms"><b>{fill(one.ends.day < today ? t.wasLast : t.lastDay, { d: daySays(lang, one.ends.day, true) })}</b>{one.ends.why}</p> : null}
            <p className="ws-ret-crew"><Faces ids={[one.whose]} size={28} names /><small>{t.leads}</small></p>
            {Object.entries(one.crew ?? {}).filter(([, n]) => n).map(([who, n]) => <p key={who} className="ws-ret-crew"><Faces ids={[who]} size={28} names /><small>{n} {t.half}</small></p>)}
          </section>
          {months.length ? <section><h2>{t.months}</h2><ul className="ws-ret-months">{months.map((each) => <li key={each.month}><a href={each.sent ? to('retainer', one.id, each.month) : to('retainer', one.id, 'send', each.month)}><span>{monthSays(lang, each.month, true)}</span>{each.term.unit === 'care' ? null : <span className="ws-ret-mini" aria-hidden="true"><i data-over={each.over ? '' : undefined} style={{ inlineSize: `${each.had ? Math.min(100, (each.used / each.had) * 100) : 0}%` }} /></span>}<small>{each.term.unit === 'care' ? '' : each.over ? fill(t.overBy, { a: amount(lang, each.term, each.over) }) : amount(lang, each.term, each.used)}</small><small data-due={each.month === due || undefined}>{each.sent ? fill(t.sent, { d: day(each.sent.at) }) : t.notSent}</small></a></li>)}</ul></section> : null}
          {wishes.some((ask) => ask.said) ? <section><h2>{t.asked}</h2><ul className="ws-ret-lines" data-quiet>{wishes.filter((ask) => ask.said).map((ask) => { const task = ask.row ? box.one('row', ask.row) : undefined; const body = <span><b>{ask.words}</b><small>{[ask.said!.yes ? t.saidYes : t.saidNo, ask.said!.why].filter(Boolean).join(' · ')}</small></span>; return <li key={ask.id}>{task ? <a href={to('tables', task.table, 'row', task.id)}>{body}</a> : body}</li> })}</ul></section> : null}
        </aside>
      </div>
      <Drawer open={!!asks} onClose={() => setAsks(undefined)} title={asks?.is === 'out' ? t.leaveOut : asks?.is === 'end' ? t.end : asks?.is === 'crew' ? t.crew : asks?.is === 'wish' ? t.writeAsk : t.no} closeLabel={t.close}>{asks?.is === 'crew' ? <Crew one={one} onDone={() => setAsks(undefined)} /> : asks ? <Small key={asks.is} one={one} asks={asks} today={today} onDone={() => setAsks(undefined)} /> : null}</Drawer>
      <ThingFoot>
        <MoreMenu label={t.more} items={[
          { id: 'link', label: t.page, icon: <Link2 aria-hidden="true" />, onSelect: copy },
          !!one.open && { id: 'see', label: t.pageSee, icon: <Eye aria-hidden="true" />, onSelect: () => go('outside', 'see', one.key) },
          { id: 'open', label: one.open ? t.pageShut : t.pageOpen, icon: one.open ? <Lock aria-hidden="true" /> : <LockOpen aria-hidden="true" />, onSelect: () => { box.patch('deal', one.id, { open: one.open ? undefined : true }); toast({ type: 'success', title: one.open ? t.pageOff : t.pageOn }) } },
          !!one.row && { id: 'who', label: t.customer, icon: <UserRound aria-hidden="true" />, onSelect: () => go('customers', one.row) },
          { id: 'crew', label: t.crew, icon: <Users aria-hidden="true" />, separated: true, onSelect: () => setAsks({ is: 'crew' }) },
          { id: 'wish', label: t.writeAsk, icon: <PencilLine aria-hidden="true" />, onSelect: () => setAsks({ is: 'wish' }) },
          !one.ends && { id: 'terms', label: t.newTerms, icon: <ReceiptText aria-hidden="true" />, onSelect: () => go('retainer', one.id, 'terms') },
          one.ends ? one.ends.day >= today && { id: 'on', label: t.endUndo, icon: <RotateCcw aria-hidden="true" />, separated: true, onSelect: () => box.patch('deal', one.id, { ends: undefined }) } : { id: 'end', label: t.end, icon: <CalendarOff aria-hidden="true" />, separated: true, onSelect: () => setAsks({ is: 'end' }) }]} />
        {due ? <Button onClick={() => go('retainer', one.id, 'send', due)}>{fill(t.send, { m: monthSays(lang, due) })}</Button> : <Button variant="outline" onClick={copy}><Link2 aria-hidden="true" />{t.page}</Button>}
      </ThingFoot>
    </div>
  )
}
/** What wants a sentence before it is done. */
function Small({ one, asks, today, onDone }: { one: Monthly; asks: Exclude<Asks, { is: 'crew' }>; today: string; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), term = termOn(one, today), first = soonestEnd(one, today), [why, setWhy] = useState(''), [day, setDay] = useState(first), [many, setMany] = useState(0), [no, setNo] = useState<DealStop>()
  const save = () => {
    let stop: DealStop | undefined
    if (asks.is === 'out') { if (!why.trim()) stop = 'why'; else box.together(() => { for (const each of asks.line.items) stop ??= leaveOut(box, one.id, each.id, why) }) }
    else if (asks.is === 'no') stop = answerAsk(box, one.id, asks.ask.id, false, why)
    else if (asks.is === 'end') stop = endOn(box, one.id, day, why)
    else if (!why.trim()) stop = 'empty'; else box.patch('deal', one.id, { asks: [...one.asks, newAsk(why, many, box.me, Date.now())] })
    if (stop) setNo(stop); else onDone()
  }
  return (
    <form className="ws-ret-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      {asks.is === 'end' ? <><p className="ws-ret-hint">{fill(t.endLine, { n: term.notice, d: daySays(lang, first, true) })}</p><DateField label={t.endDay} value={new Date(dayAt(day) + 43_200_000)} onChange={(date) => setDay(date ? toDateKey(date) : first)} /></> : null}
      <Field label={asks.is === 'out' ? t.leaveWhy : asks.is === 'no' ? t.noWhy : asks.is === 'end' ? t.endWhy : t.askWords}>{(props) => (asks.is === 'wish' || asks.is === 'no' ? <Textarea {...props} rows={3} value={why} maxLength={1000} onChange={(event) => { setWhy(event.target.value); setNo(undefined) }} /> : <Input {...props} value={why} maxLength={200} onChange={(event) => { setWhy(event.target.value); setNo(undefined) }} />)}</Field>
      {asks.is === 'wish' && term.unit !== 'care' ? <Much label={t.askMany} unit={term.unit} word={term.word} value={many} onChange={setMany} /> : null}
      {no ? <p className="text-crit" role="alert">{stopSays(lang, no)}</p> : null}
      <div className="ws-ret-acts"><Button type="button" variant="ghost" onClick={onDone}>{t.cancel}</Button><Button type="submit">{asks.is === 'end' ? t.end : t.save}</Button></div>
    </form>
  )
}
