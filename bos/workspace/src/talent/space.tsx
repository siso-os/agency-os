// origin: siso build. Somebody's own space, made for one hand: what they earned and how it was split, today, the next dates, their papers, and three things
// they do with one press. Nothing here is hidden by the page: the server never sent the rest (who.ts).
import { useState, type ReactNode } from 'react'
import { Banknote, CalendarDays, CalendarOff, ChevronRight, FileText, House as Home, ImagePlus, LogOut, PencilLine, Phone } from 'lucide-react'
import { BottomTabBar, Button, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Moment } from '../base/art.tsx'
import { useAll, useBox, useHouse, useMe, useOne } from '../base/box.ts'
import type { Kept, Talent, TStatement } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { usePath } from '../base/words.ts'
import { dayAfter } from '../base/clock.ts'
import { useKept } from '../files/use-kept.ts'
import { finish, workOf } from '../mine/work.ts'
import type { As } from '../roles/as.ts'
import AsBar from '../roles/bar.tsx'
import { notFree, putUp, sign, stepOn, todayIn } from './acts.ts'
import { keeps, weekdayOf } from './dates.ts'
import { StatementPaper } from './paper.tsx'
import { Act, Line, Portrait, Tag, Words } from './parts.tsx'
import { dayWords, isWords, monthWords, put, spanWords, sum, useT } from './say.ts'
import { useMine } from './say-own.ts'
import { earnedIn, isOf, isSent, mayStep, sayBps, splitOn, sumsOf } from './shares.ts'
import { Strip } from './strip.tsx'
import { useRefused, useSeen } from './use-own.ts'
import './talent.css'
import { called } from '../base/called.ts'

const TABS = ['home', 'dates', 'add', 'money', 'papers'] as const
type Tab = (typeof TABS)[number]
const ICON: Record<Tab, ReactNode> = { home: <Home />, dates: <CalendarDays />, add: <ImagePlus />, money: <Banknote />, papers: <FileText /> }
const here = (tab: Tab, id?: string) => `#/me/${tab}${id ? `/${id}` : ''}`

export default function Space({ as }: { as?: As | null }) {
  const m = useMine(), me = useMe(), one = useOne('talent', me.talent), [at, tab, id] = usePath(), now = useNow(60_000), said = useAll('tstatement'), on: Tab = at === 'me' && TABS.includes(tab as Tab) ? (tab as Tab) : 'home'
  useRefused()
  if (!one) return null
  const waits: Partial<Record<Tab, number>> = { papers: one.papers.filter((each) => each.signs && !each.signed).length, money: said.filter((each) => ['sent', 'answered'].includes(isOf(each))).length }
  return (
    <div className="ws ws-tal-own">{as ? <AsBar as={as} /> : null}
      <header className="tal-own-bar"><Portrait one={one} /><b>{one.stage}</b><nav aria-label={m.nav}>{TABS.map((each) => <a key={each} href={here(each)} aria-current={each === on ? 'page' : undefined}>{m[each]}{waits[each] ? <i>{waits[each]}</i> : null}</a>)}</nav></header>
      <main key={on}>{on === 'home' ? <Today one={one} now={now} /> : on === 'dates' ? <Days one={one} now={now} /> : on === 'add' ? <Add one={one} still={!!as} /> : on === 'money' ? <Money one={one} id={id} now={now} still={!!as} /> : <Papers one={one} id={id} />}</main>
      <BottomTabBar className="tal-own-tabs" placement="inline" aria-label={m.nav} tabs={TABS.map((each) => ({ id: each, label: m[each], icon: ICON[each], render: <a href={here(each)} />, active: each === on, ...(waits[each] ? { badge: waits[each] } : {}) }))} />
    </div>
  )
}
const useKeeper = (one: Talent) => { const house = useHouse(), keeper = useOne('person', one.keeper); return { name: called(keeper, house.lang) || house.name, keeper } }
const Sec = ({ title, children }: { title: string; children: ReactNode }) => <section className="tal-sec"><header><h2>{title}</h2></header>{children}</section>
const hourIn = (now: number, zone: string) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: zone }).format(now))

function Today({ one, now }: { one: Talent; now: number }) {
  const m = useMine(), box = useBox(), house = useHouse(), { lang } = house, me = useMe(), { name, keeper } = useKeeper(one), today = todayIn(box, now), all = useAll('booking'), notices = useAll('notice').filter((each) => !each.read && each.to === me.id).sort((a, z) => z.at - a.at).slice(0, 4); useAll('row')
  const week = earnedIn(one, all, dayAfter(today, 1 - weekdayOf(today)), today), month = earnedIn(one, all, dayAfter(today, -30), today), hour = hourIn(now, one.zone), work = workOf(box, me.id, now), ahead = all.filter((each) => each.talent === one.id && keeps(each, now) && each.until >= today).sort((a, z) => (a.from < z.from ? -1 : 1)), on = ahead.find((each) => each.state === 'sure' && each.from <= today), next = ahead.filter((each) => each !== on).slice(0, 4), paper = one.papers.find((each) => each.signs && !each.signed)
  return <>
    <h1>{put(hour < 11 ? m.morning : hour < 18 ? m.noon : m.evening, one.stage.split(' ')[0]!)}</h1>
    <div className="tal-earned">{week.length ? week.map((each) => <div key={each.currency}><p>{m.week}</p><strong>{sum(each.theirs, each.currency)}</strong><small>{put(m.how, '', { fee: sum(each.fee, each.currency), costs: each.costs ? put(m.howCosts, sum(each.costs, each.currency)) : '', theirs: sum(each.theirs, each.currency), ours: sum(Math.max(0, each.ours), each.currency), house: house.name })}</small></div>) : <div><p>{m.none}</p>{month.map((each) => <small key={each.currency}>{put(m.month, sum(each.theirs, each.currency))}</small>)}</div>}</div>
    {paper ? <p><Button className="tal-wide" render={<a href={here('papers', paper.id)} />}><PencilLine aria-hidden="true" />{m.sign}: {paper.title}</Button></p> : null}
    {notices.length ? <Sec title={m.news}><ul className="tal-rows">{notices.map((each) => <li key={each.id}><button type="button" onClick={() => { box.patch('notice', each.id, { read: true }); const to = each.on?.of; location.hash = to === 'tstatement' ? here('money', each.on!.id) : to === 'booking' ? here('dates') : here('home') }}><span><b>{each.words}</b></span><ChevronRight aria-hidden="true" /></button></li>)}</ul></Sec> : null}
    {on ? <Sec title={m.busyToday}><Dates some={[on]} /></Sec> : null}
    {work.length ? <Sec title={m.todo}><ul className="tal-rows">{work.slice(0, 8).map((each) => <li key={each.key}><div><button type="button" className="ws-tick" aria-label={`${m.done}: ${each.title}`} onClick={() => finish(box, each)} /><span><b>{each.title}</b>{each.due ? <small data-wrong={each.late ? '' : undefined}>{dayWords(each.due, lang)}</small> : null}</span></div></li>)}</ul></Sec> : null}
    <Sec title={m.next}>{next.length ? <Dates some={next} /> : <p className="tal-help">{put(m.noNext, name)}</p>}</Sec>
    {keeper ? <p className="tal-own-keeper"><Faces ids={[keeper.id]} size={32} names />{keeper.phone ? <a className="ws-quiet" href={`tel:${keeper.phone.replace(/\s/g, '')}`}><Phone aria-hidden="true" /><span>{put(m.call, name)}</span></a> : null}</p> : null}
    {box.source.leave ? <button type="button" className="ws-quiet tal-back" onClick={() => { void box.source.leave?.().then(() => { location.hash = '#/door'; location.reload() }) }}><LogOut aria-hidden="true" /><span>{m.out}</span></button> : null}
  </>
}
function Dates({ some }: { some: ReturnType<typeof useAll<'booking'>> }) {
  const m = useMine(), t = useT(), { lang } = useHouse()
  return <ul className="tal-rows">{some.map((each) => <li key={each.id}><div><time>{spanWords(each, lang)}</time><span><b>{each.title || each.client}</b><small>{[each.title ? each.client : '', each.place].filter(Boolean).join(' · ')}</small></span><Tag tone={each.state === 'sure' ? 'ok' : 'neutral'}>{each.state === 'sure' ? t.sure : m.held}</Tag></div></li>)}</ul>
}
function Days({ one, now }: { one: Talent; now: number }) {
  const m = useMine(), box = useBox(), { lang } = useHouse(), { toast } = useToast(), { name } = useKeeper(one), today = todayIn(box, now), all = useAll('booking'), [weeks, setWeeks] = useState(6), ahead = all.filter((each) => each.talent === one.id && keeps(each, now) && each.until >= today).sort((a, z) => (a.from < z.from ? -1 : 1)), free = !one.off?.includes(today)
  const turn = (day: string, off: boolean) => { notFree(box, one, day, off); toast({ type: 'success', title: put(off ? m.busyNow : m.freeNow, dayWords(day, lang)), action: { label: m.undo, onClick: () => { box.undo() } } }) }
  return <><h1>{m.dates}</h1><div className="tal-busy"><p><b>{m.busy}</b>{put(m.busyLine, name)}</p><Button variant={free ? 'default' : 'outline'} onClick={() => turn(today, free)}><CalendarOff aria-hidden="true" />{free ? `${m.busy}: ${m.home.toLowerCase()}` : put(m.freeNow, m.home.toLowerCase())}</Button></div>
    <div data-seven=""><Strip one={one} bookings={all} from={dayAfter(today, 1 - weekdayOf(today))} days={weeks * 7} today={today} now={now} onDay={(day, is) => { if (is !== 'sure') turn(day, is !== 'off') }} /></div>{weeks < 20 ? <button type="button" className="ws-quiet" onClick={() => setWeeks(weeks + 6)}>{m.more}</button> : null}
    <Sec title={m.next}>{ahead.length ? <Dates some={ahead} /> : <p className="tal-help">{put(m.noNext, name)}</p>}</Sec></>
}
function Add({ one, still }: { one: Talent; still: boolean }) {
  const m = useMine(), box = useBox(), { toast } = useToast(), { name } = useKeeper(one), me = useMe(), files = useAll('file').filter((each) => each.by === me.id && !each.bin).sort((a, z) => z.at - a.at), [going, setGoing] = useState<{ n: number; all: number } | null>(null), [failed, setFailed] = useState<File[]>([])
  const up = async (some: File[]) => { if (!some.length || still) return; const wrong: File[] = []; setFailed([]); setGoing({ n: 1, all: some.length }); const kept = await putUp(box, some, (n, why) => { if (why !== undefined) wrong.push(some[n]!); setGoing({ n: Math.min(n + 2, some.length), all: some.length }) }); setGoing(null); setFailed(wrong); if (kept.length) toast({ type: 'success', title: put(m.upped, kept.length) }) }
  return <><h1>{m.yours}</h1><label className="tal-drop" data-going={going ? '' : undefined}><ImagePlus aria-hidden="true" /><b>{going ? put(m.upping, going.n, { all: going.all }) : m.put}</b><span>{put(m.putLine, name)}</span><input type="file" className="sr-only" multiple accept="image/*,video/*" disabled={!!going || still} onChange={(event) => { void up([...(event.target.files ?? [])]); event.target.value = '' }} /></label>
    {failed.length ? <p className="tal-clash" data-wrong="" role="alert">{put(m.notUp, failed.map((each) => each.name).join(', '))} <button type="button" className="ws-quiet" onClick={() => void up(failed)}>{m.again}</button></p> : null}
    {files.length ? <ul className="tal-files">{files.map((each) => <Piece key={each.id} one={each} />)}</ul> : <p className="tal-help">{m.noFiles}</p>}</>
}
function Piece({ one }: { one: Kept }) { const url = useKept(one) ?? one.url; return <li>{url && one.type.startsWith('image/') ? <img src={url} alt={one.name} loading="lazy" /> : url && one.type.startsWith('video/') ? <video src={url} controls playsInline preload="metadata" /> : <FileText aria-hidden="true" />}<small>{one.name}</small></li> }

function Money({ one, id, now, still }: { one: Talent; id?: string; now: number; still: boolean }) {
  const m = useMine(), box = useBox(), house = useHouse(), { lang } = house, today = todayIn(box, now), all = useAll('tstatement').filter((each) => each.talent === one.id && isSent(each)).sort((a, z) => (a.month > z.month ? -1 : 1)), open = all.find((each) => each.id === id), split = splitOn(one.splits, today)
  if (open) return <Statement key={open.id} one={open} talent={one} still={still} />
  return <><h1>{m.money}</h1>{split ? <p className="tal-help">{put(m.split, sayBps(split.bps, lang), { day: dayWords(split.from, lang, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p> : null}
    {all.length ? <ul className="tal-rows">{all.map((each) => { const { net } = sumsOf(each.lines); return <li key={each.id}><a href={here('money', each.id)}><span><b>{monthWords(each.month, lang)}</b><small>{put(isOf(each) === 'settled' ? (net < 0 ? m.didPay : m.gotPaid) : net < 0 ? m.youPay : m.toPay, house.name)}</small></span><Tag tone={isOf(each) === 'settled' ? 'ok' : 'neutral'}>{isWords(isOf(each), lang)}</Tag><strong>{sum(Math.abs(net), each.currency)}</strong><ChevronRight aria-hidden="true" /></a></li> })}</ul> : <Nothing scene="payday" title={m.noMoney} line={m.noMoneyLine} />}</>
}
function Statement({ one, talent, still }: { one: TStatement; talent: Talent; still: boolean }) {
  const m = useMine(), box = useBox(), { toast } = useToast(), { name } = useKeeper(talent), [asking, setAsking] = useState(false), [words, setWords] = useState('')
  useSeen(one, !still)
  return <><a className="ws-quiet tal-back" href={here('money')}>{m.back}</a><StatementPaper one={one} talent={talent} mine />{mayStep(one, 'asked', 'them') || mayStep(one, 'claimed', 'them') ? <ThingFoot>{mayStep(one, 'asked', 'them') ? <Button variant="outline" onClick={() => setAsking(true)}>{m.ask}</Button> : null}{mayStep(one, 'claimed', 'them') ? <Button onClick={() => { stepOn(box, one, 'claimed'); toast({ type: 'success', title: put(m.paidSaid, name) }) }}>{m.iPaid}</Button> : null}</ThingFoot> : null}
    {asking ? <Act open onOpen={setAsking} title={m.ask} line={put(m.askLine, name)} does={m.send} off={!words.trim()} onDo={() => { stepOn(box, one, 'asked', words); setAsking(false); setWords(''); toast({ type: 'success', title: m.asked }) }}><Words label={m.ask} value={words} onChange={setWords} /></Act> : null}</>
}
function Papers({ one, id }: { one: Talent; id?: string }) {
  const m = useMine(), t = useT(), box = useBox(), { lang, zone } = useHouse(), { name } = useKeeper(one), [typed, setTyped] = useState(''), [just, setJust] = useState(false), paper = one.papers.find((each) => each.id === id), file = useOne('file', paper?.file), url = useKept(file) ?? file?.url, when = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: one.zone || zone || 'UTC' })
  if (paper) return <div className="tal-read"><a className="ws-quiet tal-back" href={here('papers')}>{m.back}</a>{just ? <Moment name="signed" size={96} /> : null}<h1>{paper.title}</h1>{paper.words ? <p className="tal-words">{paper.words}</p> : null}{url ? <a className="ws-quiet" href={url} target="_blank" rel="noreferrer"><FileText aria-hidden="true" /><span>{m.open}: {file?.name}</span></a> : null}
    {paper.signed ? <p className="tal-signed"><em>{paper.signed.name}</em><small>{just ? put(m.signedDone, name) : m.signed}, {when.format(paper.signed.at)}</small></p> : paper.signs ? <form onSubmit={(event) => { event.preventDefault(); if (typed.trim().length > 1) { sign(box, one, paper, typed); setJust(true) } }}><Line label={m.yourName} hint={m.signLine} value={typed} onChange={setTyped} />{typed.trim() ? <p className="tal-signed" aria-hidden="true"><em>{typed}</em></p> : null}<Button type="submit" className="tal-wide" disabled={typed.trim().length < 2}><PencilLine aria-hidden="true" />{m.signIt}</Button></form> : null}</div>
  const some = [...one.papers].sort((a, z) => Number(!!a.signed) - Number(!!z.signed) || z.at - a.at)
  return <><h1>{m.papers}</h1>{some.length ? <ul className="tal-rows">{some.map((each) => <li key={each.id}><a href={here('papers', each.id)}><span className="tal-mark"><FileText aria-hidden="true" /></span><span><b>{each.title}</b><small>{each.signed ? `${m.signed}, ${when.format(each.signed.at)}` : each.until ? put(t.keepsTo, dayWords(each.until, lang, { day: 'numeric', month: 'short', year: 'numeric' })) : ''}</small></span>{each.signs && !each.signed ? <Tag tone="warn">{m.sign}</Tag> : null}<ChevronRight aria-hidden="true" /></a></li>)}</ul> : <p className="tal-help">{m.noPapers}</p>}</>
}
