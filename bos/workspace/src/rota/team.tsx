// origin: siso build. The week of everybody, for whoever plans it. What is not right yet stands large at the top; the shape says where,
// the pieces who. A change stays here until everybody is told.
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Megaphone, Plus, Sparkles, Undo2, Users, X } from 'lucide-react'
import { useMedia } from '@siso-blocks/bos'
import { useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Duty } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { Head } from '../base/parts.tsx'
import { count, go, to } from '../base/words.ts'
import { stayWith } from '../calendar/hands.ts'
import { hasTeam, mineOf } from '../base/teams.ts'
import { zoneOf } from '../calendar/times.ts'
import { Who } from '../agents/face.tsx'
import { cents, minor } from '../money/sums.ts'
import { Bar } from '../tables/fields.tsx'
import { add, ahead, change, changed, copyWeek, newsOf, takeOut, takePuts, tellAll, type News } from './acts.ts'
import { Board } from './board.tsx'
import { fill, usualFor, type Blank, type Put } from './fill.ts'
import { costOf, dayAfter, dayAt, moment, mondayOn, seesPay } from './plan.ts'
import { DayPop, DutyPop, GapPop, PersonPop, WeekNow } from './pops.tsx'
import { SHORT, clockOf, sayDay, sayTimes } from './say.ts'
import { Small, type Gap } from './shape.tsx'
import { Hold, type Held } from './use-hold.ts'
import { across, useWeek, type Item, type Line, type Side, type Week } from './use-week.ts'
import { mayPlan } from './who.ts'
import { sayMinutes, useT, type T } from './words.ts'

interface Offer { monday: string; puts: Put[]; left: Blank[] }
interface Open { duty?: string; gap?: Gap; id: string; style: object }
export function Plan({ nav, side, monday, at }: { nav: ReactNode; side: Side; monday: string; at?: string }) {
  const t = useT(), box = useBox(), { toast } = useToast(), narrow = useMedia('(max-width: 720px)'), SPAN = { day: 'numeric', month: narrow ? 'numeric' : 'short' } as const, zone = zoneOf(box), today = dayAt(Date.now(), zone), [hold] = useState(() => new Hold()), board = useRef<HTMLDivElement>(null)
  const [offers, setOffers] = useState<Offer | null>(null), offer = offers?.monday === monday ? offers : null, [open, setOpen] = useState<Open | null>(null), [fresh, setFresh] = useState(''), [told, setTold] = useState(false), [more, setMore] = useState<string[]>([]), /** Tried as it stands now, and nobody could. */ [stuck, setStuck] = useState('')
  const [picked, setDay] = useState(today), day = picked >= monday && picked < dayAfter(monday, 7) ? picked : monday
  const all = useAll('duty'), staff = useAll('person'), house = useHouse(), [near, setNear] = useState(false), team = useMemo(() => (near && staff && house ? mineOf(box, box.me) : undefined), [near, box, staff, house])
  const week = useWeek(monday, side, offer?.puts ?? NONE, { more, team, day: narrow ? day : undefined, still: offer ? idsOf(offer.left) : undefined }), { lang, axis, duties, rules, me, posts } = week
  const link = (next: string) => (side === 'jobs' ? to('rota', 'jobs', next) : next === mondayOn(today) ? to('rota') : to('rota', 'week', next)), [linked, setLinked] = useState<string>()
  // An address of one shift opens it, once.
  if (at && at !== linked) { const item = week.lines.flatMap((one) => one.items).find((one) => one.id === at); setLinked(at); if (item) setOpen({ duty: at, id: at, style: { insetInlineStart: '50%', insetBlockStart: 0, inlineSize: 1, blockSize: 1 } }) }

  const inWeek = (one: Duty) => { const on = (at: number) => { const day = dayAt(at, zone); return day >= monday && day < dayAfter(monday, 7) }; return on(one.start) || (!!one.told && on(one.told.start)) }
  const drafts = all.filter((one) => inWeek(one) && changed(one) && mayPlan(box, me, one.who) && (!one.told || mayPlan(box, me, one.told.who))), gaps = week.lines.flatMap((one) => one.items).filter((one) => one.kind !== 'been' && !one.one.who && one.one.end > week.now)
  const tried = !!stuck && gaps.every((one) => stuck.split(' ').includes(one.hole?.id ?? one.one.id)), missing = week.lines.flatMap((one) => one.items).filter((one) => one.kind === 'duty' && one.truth?.missing && one.truth.now)
  const line = (row: string) => board.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(row)}"]`), pin = (row: string, day: number, from: number, until: number, lane = 0) => { const el = line(row), many = Number(el?.style.getPropertyValue('--lanes') || 1); return { ...across(week, day, from, until), insetBlockStart: (el?.offsetTop ?? 0) + (el ? el.offsetHeight / many * lane : 0), blockSize: el ? el.offsetHeight / many : 40 } }
  const touch = () => { setTold(false); setFresh('') }
  const proposes = () => { touch(); const found = fill(box, duties, week.side === side ? weekDays(monday) : week.days, axis, monday, (who) => mayPlan(box, me, who)); if (found.puts.length) setOffers({ monday, ...found }); else { setStuck(idsOf(found.left)); toast({ title: `${found.left.length} ${t.left_}` }) } }
  const takeOne = (put: Put) => { touch(); setOffers((was) => { const puts = was?.puts.filter((one) => one !== put) ?? []; return was && puts.length ? { ...was, puts } : null }); setFresh(takePuts(box, [put]).join(' ')) }
  const takeAll = () => { const good = offer!.puts.filter((one) => !rules.wrong({ ...one, id: one.into }).length); setTold(false); setFresh(takePuts(box, good).join(' ')); setStuck(idsOf(offer!.left)); setOffers(null) }
  const drop = (held: Held) => {
    const { item, one } = held; touch()
    if (!item) { const usual = one.post ? { post: one.post, place: undefined } : usualFor(duties, posts, one.who, undefined, week.days[held.day]!, zone), made = add(box, { ...one, post: usual.post, place: usual.place }); setFresh(made.id); return setOpen({ duty: made.id, id: made.id, style: pin(held.row, held.day, held.from, held.until) }) }
    if (item.kind === 'hole') { const made = add(box, one); setFresh(made.id); return stayWith(board.current, made.id) }
    if (item.kind === 'put') { const put = item.put!; setOffers((was) => { const puts = was?.puts.filter((each) => each !== put) ?? []; return was && puts.length ? { ...was, puts } : null }); return setFresh(takePuts(box, [{ ...put, ...one, who: one.who ?? put.who }]).join(' ')) }
    if (held.copy) { const { who, start, end, post } = one, made = add(box, { who, start, end, post, place: item.one.place }); setFresh(made.id); return stayWith(board.current, made.id) }
    const { start, end, who, post, told: was } = item.one
    if (start === one.start && end === one.end && who === one.who && post === one.post) return
    change(box, item.id, one); stayWith(board.current, item.id)
    if (was) toast({ title: `${t.moved}: ${was.who ? `${called(box.one('person', was.who))} ${t.stillThinks} ` : ''}${sayTimes(was, zone)}` })
  }
  const opens = (item: Item) => {
    if (item.kind === 'put') return takeOne(item.put!)
    const style = pin(item.row, item.day, item.from, item.until, item.lane)
    setTold(false); setOpen(item.kind === 'hole' ? { gap: { id: item.id, day: item.day, from: item.from, until: item.until, holes: [item.hole!] }, id: item.id, style } : { duty: item.one.id, id: item.id, style })
  }
  const out = (item: Item) => { touch(); if (item.kind === 'put') setOffers((was) => was && { ...was, puts: was.puts.filter((one) => one !== item.put) }); else if (item.kind === 'duty') takeOut(box, item.one) }
  const create = (row: string, n: number) => {
    const usual = usualFor(duties, posts, side === 'people' ? row || undefined : undefined, side === 'jobs' ? row || undefined : undefined, week.days[n]!, zone), on = week.days[n]!, made = (touch(), add(box, { who: side === 'people' ? row || undefined : undefined, start: moment(on, usual.from, zone), end: moment(on, usual.until, zone), post: side === 'jobs' ? row || undefined : usual.post, place: usual.place }))
    setFresh(made.id); setOpen({ duty: made.id, id: made.id, style: pin(row, n, usual.from, usual.until) })
  }
  const shut = () => { const id = open?.id; setOpen(null); if (id) stayWith(board.current, id) }
  const name = (one: Line, shown: ReactNode): ReactNode => (one.person ? <Pop label={one.person.name} className="ws-rota-pop" side="right" trigger={<button type="button" className="ws-rota-name">{shown}</button>}>{(close) => <PersonPop person={one.person!} close={close} />}</Pop> : one.post ? <a className="ws-rota-name" href={to('rota', 'usual')}>{shown}</a> : <span className="ws-rota-name">{shown}</span>)
  const gap = (one: Gap, piece: ReactNode) => <Pop key={one.id} label={t.find} className="ws-rota-pop" align="center" trigger={piece as never}>{(close) => <GapPop week={week} gap={one} close={close} />}</Pop>
  const empty = !week.week.length, before = dayAfter(monday, -7), had = duties.filter((one) => one.start >= moment(before, 0, zone) && one.start < moment(monday, 0, zone)).length, heard = () => { setFresh(drafts.map((one) => one.id).join(' ')); setTold(true) }, tells = drafts.length ? <Tell week={week} drafts={drafts} onTold={heard} /> : null, absent = side === 'people' && !narrow ? box.all('person').filter((one) => !one.left && !one.agent && one.access !== 'guest' && mayPlan(box, me, one.id) && !week.lines.some((each) => each.id === one.id)) : []

  return (
    <WeekNow value={week}>
      <div className="ws-rota-page" data-scroll="">
        <Head title={t.rota}>{nav}{offer ? <Do icon={<Check aria-hidden="true" />} label={`${t.takeAll} ${offer.puts.length}`} onClick={takeAll} /> : gaps.length && (!tried || !drafts.length) ? <Do icon={<Sparkles aria-hidden="true" />} label={t.fill} onClick={proposes} /> : drafts.length ? tells && <TellTab week={week} drafts={drafts} onTold={heard} /> : <Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => create(week.lines[0]?.id ?? '', Math.max(0, week.days.indexOf(today)))} />}</Head>
        <header className="ws-rota-head">
          {offer || gaps.length || posts.some((one) => one.needs.length) ? <h2 data-gaps={(!offer && (gaps.length > 0 || missing.length > 0)) || undefined}>{offer ? <>{offer.puts.length} <small>{t.proposed}</small></> : gaps.length ? <>{gaps.length} <small>{gaps.length === 1 ? t.gap : t.gaps}</small></> : missing.length ? <>{missing.length} <small>{t.notHere}</small></> : t.full}</h2> : null}
          <div className="ws-rota-do">
            <span className="ws-week-step"><button type="button" aria-label={t.before} onClick={() => { location.hash = link(before) }}><ChevronLeft aria-hidden="true" /></button><b>{sayDay(monday, SPAN, lang)} – {sayDay(dayAfter(monday, 6), SPAN, lang)}</b><button type="button" aria-label={t.after} onClick={() => { location.hash = link(dayAfter(monday, 7)) }}><ChevronRight aria-hidden="true" /></button></span>
            <span className="ws-two" role="group" aria-label={t.rota}>{(['people', 'jobs'] as const).map((one) => <button key={one} type="button" aria-pressed={side === one} onClick={() => go('rota', one === 'jobs' ? 'jobs' : 'week', monday)}>{t[one]}</button>)}</span>
          </div>
          <div className="ws-rota-state">
            {side === 'people' && (near || (hasTeam(box, me) && week.lines.some((one) => one.person && one.person.id !== me && mineOf(box, me).has(one.person.id)))) ? <button type="button" className="ws-quiet ws-rota-near" aria-pressed={near} onClick={() => setNear(!near)}><Users aria-hidden="true" />{t.myTeam}</button> : null}
            {missing.map((item) => <Pop key={item.id} label={t.notHere} className="ws-rota-pop" trigger={<button type="button" className="ws-rota-late"><Who person={week.people.get(item.one.who ?? '')} size={30} /><span><b>{called(week.people.get(item.one.who ?? ''))} {t.notHere}</b><small>{clockOf(item.one.start, zone)}, {sayMinutes(item.truth!.late!, lang)} {t.late}</small></span></button>}>{(close) => <DutyPop week={week} id={item.id} close={close} />}</Pop>)}
            <Cost week={week} />
            {offer?.left.length ? <span className="ws-rota-left">{offer.left.length} {t.left_}</span> : null}
            {offer ? <button type="button" className="ws-quiet" onClick={() => setOffers(null)}><X aria-hidden="true" />{t.leaveIt}</button> : null}
            {!offer && had && week.week.length < had / 2 ? <button type="button" className="ws-quiet" data-on="" onClick={() => { touch(); const many = copyWeek(box, before, monday); toast({ title: count(many, lang === 'vi' ? 'ca' : 'shift|shifts') }) }}><Copy aria-hidden="true" />{t.copy}</button> : null}
            {gaps.length && !offer && !tried ? tells : null}
          </div>
        </header>
        {narrow ? <nav className="ws-rota-strip" aria-label={t.rota}>{weekDays(monday).map((one) => <button key={one} type="button" aria-pressed={one === day} onClick={() => { setOpen(null); setDay(one) }}><span>{sayDay(one, { weekday: 'narrow' }, lang)}</span><Small week={week} day={one} posts={posts} /><b data-today={one === today || undefined}>{Number(one.slice(8))}</b></button>)}</nav> : null}
        {posts.length || !empty ? (
          <Board week={week} hold={hold} offer={offer?.puts ?? NONE} board={board} fresh={fresh} told={told} corner={<Corner week={week} t={t} />} gap={gap} name={name} onDrop={drop} onOpen={opens} onOut={out} onNew={create}
            head={(one, shown) => <Pop key={one} label={t.dayNeeds} className="ws-rota-pop" align="center" trigger={<button type="button">{shown}</button>}>{() => <DayPop week={week} day={one} />}</Pop>}
            foot={absent.length ? <Pop label={t.more} trigger={<button type="button" className="ws-quiet ws-rota-more"><Plus aria-hidden="true" />{t.more}</button>}>{(close) => <ul className="ws-rota-picks">{absent.map((one) => <li key={one.id}><button type="button" onClick={() => { setMore((was) => [...was, one.id]); close() }}><Who person={one} size={34} /><span><b>{one.name}</b><small>{one.role}</small></span></button></li>)}</ul>}</Pop> : null}
            pop={open ? <Pop key={open.id} open onOpen={(next) => { if (!next) shut() }} label={t.who} className="ws-rota-pop" align="center" trigger={<button type="button" tabIndex={-1} aria-hidden="true" className="ws-rota-pin" style={open.style} />}>{open.duty ? <DutyPop week={week} id={open.duty} close={shut} /> : <GapPop week={week} gap={open.gap!} close={shut} />}</Pop> : null} />
        ) : <Begin t={t} />}
      </div>
    </WeekNow>
  )
}
const NONE: Put[] = [], idsOf = (list: { id: string }[]) => list.map((one) => one.id).join(' ')
const weekDays = (monday: string) => Array.from({ length: 7 }, (_, n) => dayAfter(monday, n))
/** How many hours are needed, and how many of them somebody has. */
function Corner({ week, t }: { week: Week; t: T }) {
  const { cover, posts } = week; let need = 0, there = 0
  for (const one of cover.posts) for (let n = 0; n < cover.slots; n++) { need += one.need[n]!; there += Math.min(one.in[n]!, one.need[n]!) }
  return <>{need ? <strong>{Math.floor(there / need * 100)}<i>% {t.filled}</i></strong> : null}<ul>{posts.map((one) => <li key={one.id} style={{ '--c': `var(--sys-${one.tone === 'neutral' ? 'ink-muted' : one.tone})` } as Record<string, string>}>{one.name}</li>)}</ul>{need ? null : <a href={to('rota', 'usual')}>{t.noNeed}</a>}</>
}
const Begin = ({ t }: { t: T }) => <a className="ws-rota-begin" href={to('rota', 'usual')}><strong>{t.noNeed}</strong><span>{t.hint}</span><ArrowRight aria-hidden="true" /></a>

/** What the week costs, against what it may: only for who sees what people are paid. */
function Cost({ week }: { week: Week }) {
  const t = useT(), { box, me } = week, wages = useAll('wage'), { currency } = useHouse(), most = useOne('wage', 'week'), sum = costOf(box, me, week.week, wages), whole = (n: number) => minor(Math.round(n / 100) * 100, currency, true)
  if (!sum || (!sum.cents && sum.most === undefined)) return null
  const over = sum.most !== undefined && sum.cents > sum.most, body = <><span>{t.costs}</span><b data-over={over || undefined}>{whole(sum.cents)}</b>{sum.most === undefined ? null : <><Bar value={sum.cents / sum.most * 100} tone={over ? 'crit' : 'action'} /><small>{t.of} {minor(sum.most, currency, true)}</small></>}</>
  if (!seesPay(box, me, 'week')) return <span className="ws-rota-cost">{body}</span>
  return <Pop label={t.costs} className="ws-rota-pop" trigger={<button type="button" className="ws-rota-cost" aria-label={`${t.costs} ${whole(sum.cents)}`}>{body}</button>}><header className="ws-rota-gap-top"><strong>{whole(sum.cents)}</strong><small>{t.costs}{sum.blank ? `, ${sum.blank} ${t.blank}` : ''}</small></header><div className="ws-rota-sums"><label><span>{t.most}</span><input className="ws-box" inputMode="decimal" key={most?.cents} defaultValue={most ? minor(most.cents, currency, true) : ''} onBlur={(event) => { const n = cents(event.target.value, currency); if (n && n !== most?.cents) box.put('wage', { id: 'week', cents: n, by: me, at: Date.now() }); else if (!event.target.value.trim() && most) box.drop('wage', 'week') }} /></label></div></Pop>
}

interface TellProps { week: Week; drafts: Duty[]; onTold: () => void }
const Tell = (props: TellProps) => { const t = useT(); return <Pop label={t.hears} className="ws-rota-pop ws-rota-news" align="end" trigger={<button type="button" className="ws-quiet ws-rota-tell-do"><Megaphone aria-hidden="true" />{t.tell}<b>{props.drafts.length}</b></button>}>{(close) => <Hears {...props} close={close} />}</Pop> }
const TellTab = (props: TellProps) => { const t = useT(); return <Pop label={t.hears} className="ws-rota-pop ws-rota-news" align="end" trigger={<Do icon={<Megaphone aria-hidden="true" />} label={t.tell} />}>{(close) => <Hears {...props} close={close} />}</Pop> }
/** Each person, and only what is different for them: before, and from now on. */
function Hears({ week, drafts, onTold, close }: TellProps & { close: () => void }) {
  const t = useT(), { box, zone, lang, people, monday, postBy } = week, news = ahead(newsOf(drafts)), open = drafts.filter((one) => !one.off && !one.who && one.end > week.now), say = (one: { start: number; end: number }) => <>{sayDay(dayAt(one.start, zone), SHORT, lang)} <b>{sayTimes(one, zone)}</b></>
  const row = ({ who, lines }: News) => <li key={who}><Who person={people.get(who)} size={34} /><div><strong>{people.get(who)?.name}</strong>{lines.slice(0, 4).map(({ id, was, now }) => <p key={id}>{was ? <s>{say(was)}</s> : null}{was && now ? <ArrowRight aria-hidden="true" /> : null}{now ? <span>{was && dayAt(was.start, zone) === dayAt(now.start, zone) ? <b>{sayTimes(now, zone)}</b> : say(now)}{now.post && now.post !== was?.post ? ` ${postBy.get(now.post)?.name ?? ''}` : ''}</span> : null}</p>)}{lines.length > 4 ? <p>+{lines.length - 4}</p> : null}</div></li>
  return (
    <>
      <h3>{t.hears}</h3>
      {news.length ? <ul>{news.map(row)}</ul> : <p className="ws-faint">{t.nobodyHears}</p>}
      {open.length ? <p className="ws-rota-openly">{t.openTo}: {open.length}</p> : null}
      <footer><button type="button" className="ws-do" onClick={() => { close(); tellAll(box, drafts, monday); onTold() }}><Megaphone aria-hidden="true" />{news.length ? `${t.tells} ${count(news.length, lang === 'vi' ? 'người' : 'person|people')}` : t.tell}</button><button type="button" className="ws-quiet" onClick={() => { close(); box.together(() => { for (const one of drafts) if (one.told) { const { told } = one; box.patch('duty', one.id, { who: told.who, start: told.start, end: told.end, post: told.post, place: told.place, note: told.note, off: undefined }) } else box.drop('duty', one.id) }) }}><Undo2 aria-hidden="true" />{t.undoAll}</button></footer>
    </>
  )
}
