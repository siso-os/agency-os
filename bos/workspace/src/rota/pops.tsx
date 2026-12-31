// origin: siso build. What opens beside a piece, a gap, a name or a day of the week plan. Everything in them is done as it is pressed.
import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, ChevronDown, Copy, MessageCircle, Minus, Plus, RotateCcw, Trash2, TriangleAlert, UserPlus } from 'lucide-react'
import { Moment } from '../base/art.tsx'
import { useBox, useHouse, useOne } from '../base/box.ts'
import { called } from '../base/called.ts'
import { TONE } from '../base/glyph.tsx'
import { newId, type Need, type Person, type Post } from '../base/model.ts'
import { go, to } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { cents, minor } from '../money/sums.ts'
import { directRoom } from '../talk/rooms.ts'
import { add, agree, change, changed, decline, putBack, takeOut } from './acts.ts'
import { picks } from './fill.ts'
import { HARD, MINUTE, dayAfter, dayAt, hoursOf, lasts, minutesOf, moment, needsOn, seesPay, shown, timeOf, truthOf, type Asked, type Trouble } from './plan.ts'
import { brief, clockOf, sayDay, sayHours, sayTimes } from './say.ts'
import type { Gap } from './shape.tsx'
import type { Week } from './use-week.ts'
import { sayMinutes, sayWhy, sayWrong, useT } from './words.ts'
import { useT as useLogin } from '../logins/say.ts'
import { Locked } from '../logins/sure.tsx'

/** The week on the page, for what opens from a line that is not drawn again when it changes. */
export const WeekNow = createContext<Week | null>(null)
const LONG = { weekday: 'long', day: 'numeric', month: 'long' } as const
/** Everybody for one shift: those who can and why, then those with something in the way. */
export function Picks({ week, asked, onPick, now }: { week: Week; asked: Asked; onPick: (who: string) => void; now?: string }) {
  const t = useT(), { box, duties, monday, lang, zone } = week, all = useMemo(() => picks(box, asked.id ? duties.filter((one) => one.id !== asked.id) : duties, asked, monday, week.mayPlan), [box, duties, monday, asked.id, asked.start, asked.end, asked.post]), [more, setMore] = useState(false), can = all.filter((one) => !one.wrong.length), not = all.filter((one) => one.wrong.length), shown_ = more ? all : [...can.slice(0, 5), ...(can.length < 3 ? not.slice(0, 3 - can.length) : [])]
  return (
    <ul className="ws-rota-picks">
      {shown_.map(({ who, why, wrong }) => <li key={who.id}><button type="button" aria-pressed={now === who.id} data-wrong={wrong[0] ? (HARD.has(wrong[0].what) ? 'hard' : 'soft') : undefined} onClick={() => onPick(who.id)}><Who person={who} size={34} /><span><b>{who.name}</b><small>{why ? sayWhy(why, lang) : wrong[0] ? sayWrong(wrong[0], zone, lang) : ''}</small></span>{now === who.id ? <Check aria-hidden="true" /> : null}</button></li>)}
      {shown_.length < all.length ? <li><button type="button" className="ws-quiet" onClick={() => setMore(true)}>{t.more}<ChevronDown aria-hidden="true" /></button></li> : null}
    </ul>
  )
}
/** "9", "930", "9:30", "18h" or "6pm", as a time of the day. */
const typedTime = (typed: string) => { const [, h, m = '0', half] = /^\s*(\d{1,2})\s*[:.h]?\s*(\d{2})?\s*([ap])?m?\s*$/i.exec(typed) ?? [], hour = Number(h) % (half ? 12 : 24) + (half?.toLowerCase() === 'p' ? 12 : 0); return h === undefined || Number(h) > 24 || Number(m) > 59 ? undefined : timeOf(hour * 60 + Number(m)) }
/** A time that is said once it is whole, not at every key. Up and down move it by a quarter of an hour. */
export function TimeBox({ value, label, onChange }: { value: string; label: string; onChange: (value: string) => void }) {
  return <input key={value} inputMode="numeric" autoComplete="off" className="ws-rota-time" aria-label={label} defaultValue={value} onFocus={(event) => event.target.select()} onBlur={(event) => { const next = typedTime(event.target.value); if (next && next !== value) onChange(next); else event.target.value = value }}
    onKeyDown={(event) => { const box = event.currentTarget; if (event.key === 'Enter') box.blur(); else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); box.value = timeOf(minutesOf(typedTime(box.value) ?? value) + (event.key === 'ArrowUp' ? 15 : -15)) } }} />
}
export function Counter({ value, onChange, label, least = 0 }: { value: number; onChange: (next: number) => void; label: string; least?: number }) {
  const t = useT()
  return <span className="ws-rota-count" role="group" aria-label={label}><button type="button" aria-label="−1" disabled={value <= least} onClick={() => onChange(value - 1)}><Minus aria-hidden="true" /></button><b>{value || t.zero}</b><button type="button" aria-label="+1" onClick={() => onChange(value + 1)}><Plus aria-hidden="true" /></button></span>
}
const Wrongs = ({ list, week }: { list: Trouble[]; week: Week }) => (list.length ? <ul className="ws-rota-wrongs">{list.map((one, n) => <li key={n} data-hard={HARD.has(one.what) || undefined}><TriangleAlert aria-hidden="true" />{sayWrong(one, week.zone, week.lang)}</li>)}</ul> : null)

/** One shift. */
export function DutyPop({ week, id, find, close }: { week: Week; id: string; find?: boolean; close: () => void }) {
  const t = useT(), { box, zone, lang, posts, now } = week, one = useOne('duty', id), [seeks, setSeeks] = useState(!!find), [handed, setHanded] = useState<string | null>(null)
  if (!one) return null
  const day = dayAt(one.start, zone), post = posts.find((each) => each.id === one.post), person = box.one('person', one.who), at = (from: string, until: string) => { const a = minutesOf(from), z = minutesOf(until); change(box, id, { start: moment(day, a, zone), end: moment(day, z <= a ? z + 1440 : z, zone) }) }, from = clockOf(one.start, zone), until = clockOf(one.end, zone), truth = truthOf(one, box.all('shift'), now), giver = box.one('person', one.give?.by), taker = box.one('person', one.give?.taker), moved = one.told && changed(one)
  if (seeks) return <><header className="ws-rota-pop-top"><button type="button" className="ws-ghost" aria-label={t.who} onClick={() => (find ? close() : setSeeks(false))}><ArrowLeft aria-hidden="true" /></button><h3>{t.find}</h3></header><Picks week={week} asked={{ ...one, who: undefined }} now={one.who} onPick={(who) => { change(box, id, { who }); setSeeks(false) }} />{one.who ? <footer><button type="button" className="ws-quiet" onClick={() => { change(box, id, { who: undefined }); setSeeks(false) }}>{t.leaveOpen}</button></footer> : null}</>
  return (
    <>
      <button type="button" className="ws-rota-whose" onClick={() => setSeeks(true)}>{person ? <Who person={person} size={40} /> : <i><UserPlus aria-hidden="true" /></i>}<span><b>{person?.name ?? t.open}</b><small>{sayDay(day, LONG, lang)}</small></span><ChevronDown aria-hidden="true" /></button>
      <div className="ws-rota-times"><TimeBox label={t.from} value={from} onChange={(next) => at(next, until)} /><i>–</i><TimeBox label={t.until} value={until} onChange={(next) => at(from, next)} /><em>{sayHours(hoursOf(one), lang)} {t.h}</em></div>
      {posts.length ? <div className="ws-rota-as" role="group" aria-label={t.what}>{posts.map((each) => <button key={each.id} type="button" aria-pressed={each.id === one.post} style={TONE[each.tone]} onClick={() => change(box, id, { post: each.id })}>{each.name}</button>)}</div> : null}
      <Wrongs list={week.rules.wrong(one)} week={week} />
      {truth ? <p className="ws-rota-truth" data-bad={truth.missing || undefined}><span>{truth.missing ? `${truth.now ? t.notThere : t.noShow}, ${sayMinutes(truth.late!, lang)}` : [`${truth.now ? t.here : t.came} ${clockOf(truth.from!, zone)}`, truth.late ? `${sayMinutes(truth.late, lang)} ${t.late}` : '', truth.now ? '' : `${t.left} ${clockOf(truth.until!, zone)}`, truth.stayed ? `${t.stayed} ${sayMinutes(truth.stayed, lang)}` : '', truth.early ? `${sayMinutes(truth.early, lang)} ${t.early}` : ''].filter(Boolean).join(', ')}</span>{truth.missing && truth.now && person ? <button type="button" className="ws-quiet" onClick={() => { close(); go('talk', directRoom(box, person.id).id) }}><MessageCircle aria-hidden="true" />{t.write}</button> : null}{truth.missing && truth.now ? <button type="button" className="ws-quiet" data-on="" onClick={() => setSeeks(true)}>{t.findOther}</button> : null}</p> : null}
      {one.give ? <p className="ws-rota-give"><Who person={taker ?? giver} size={26} /><span>{taker ? `${called(taker)} ${t.wants}` : `${called(giver)} ${one.give.cant ? t.cant : t.gives}`}{one.give.why ? <small>{one.give.why}</small> : null}</span>{taker ? <><button type="button" className="ws-quiet" onClick={() => decline(box, id)}>{t.no}</button><button type="button" className="ws-quiet" data-on="" onClick={() => { setHanded(called(taker)); agree(box, id) }}>{t.yes}</button></> : <button type="button" className="ws-quiet" data-on="" onClick={() => setSeeks(true)}>{t.findOther}</button>}</p> : handed ? <p className="ws-rota-give" role="status"><Moment name="shift-handed-over" size={28} tone="ok" playKey={id} /><span>{`${handed} ${t.tookIt}`}</span></p> : null}
      <input className="ws-box" aria-label={t.note} placeholder={t.note} defaultValue={one.note ?? ''} key={one.note} onBlur={(event) => { const note = event.target.value.trim() || undefined; if (note !== one.note) change(box, id, { note }) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      {moved ? <p className="ws-rota-was"><span>{t.wasHere}<b>{sayDay(dayAt(one.told!.start, zone), { weekday: 'short' }, lang)} {sayTimes(one.told!, zone)}{one.told!.who !== one.who ? `, ${called(box.one('person', one.told!.who)) || t.open}` : ''}</b></span><button type="button" className="ws-quiet" onClick={() => putBack(box, one)}><RotateCcw aria-hidden="true" />{t.putBack}</button></p> : null}
      <footer><button type="button" className="ws-quiet" data-danger="" onClick={() => { close(); takeOut(box, one) }}><Trash2 aria-hidden="true" />{t.out}</button><button type="button" className="ws-quiet" onClick={() => { close(); const wall = (at: number) => (shown(at, zone) - shown(moment(day, 0, zone), zone)) / MINUTE, next = dayAfter(day); add(box, { who: one.who, start: moment(next, wall(one.start), zone), end: moment(next, wall(one.end), zone), post: one.post, place: one.place }) }}><Copy aria-hidden="true" />{t.again}</button></footer>
    </>
  )
}

/** Something is missing here: who could, and why them. */
export function GapPop({ week, gap, close }: { week: Week; gap: Gap; close: () => void }) {
  const t = useT(), { box, zone, lang, postBy } = week, [n, setN] = useState(0), holes = [...new Map(gap.holes.map((one) => [`${one.post} ${one.from} ${one.until}`, one])).values()], many = (one: Gap['holes'][number]) => gap.holes.filter((each) => each.post === one.post && each.from === one.from && each.until === one.until).length, hole = holes[Math.min(n, holes.length - 1)]!, day = week.days[gap.day]!, base = shown(moment(day, 0, zone), zone), asked: Asked = { start: moment(day, (hole.from - base) / MINUTE, zone), end: moment(day, (hole.until - base) / MINUTE, zone), post: hole.post }
  const open = week.duties.find((one) => !one.who && one.post === hole.post && one.start < asked.end && one.end > asked.start), put = (who?: string) => { close(); if (open) change(box, open.id, { who }); else add(box, { ...asked, who }) }
  return (
    <>
      <header className="ws-rota-gap-top"><strong>{sayTimes(asked, zone)}</strong><small>{sayDay(day, LONG, lang)}</small></header>
      <div className="ws-rota-as" role="group" aria-label={t.what}>{holes.map((one, i) => <button key={one.id} type="button" aria-pressed={one === hole} style={TONE[postBy.get(one.post)?.tone ?? 'neutral']} onClick={() => setN(i)}>{many(one) > 1 ? `${many(one)} × ` : ''}{postBy.get(one.post)?.name}{holes.some((each) => each !== one && each.post === one.post) ? ` ${brief((one.from - base) / MINUTE, (one.until - base) / MINUTE)}` : ''}</button>)}</div>
      <Picks week={week} asked={asked} onPick={put} />
      {open ? null : <footer><button type="button" className="ws-quiet" onClick={() => put()}><Plus aria-hidden="true" />{t.leaveOpen}</button></footer>}
    </>
  )
}

/** Somebody: how much they work, what on, and what an hour costs, for those who may see that. */
export function PersonPop({ person, close }: { person: Person; close: () => void }) {
  const t = useT(), { box, me, posts } = use(WeekNow)!, lock = useLogin(), wage = useOne('wage', person.id), { currency } = useHouse(), hours = (value: string) => { const n = Math.round(Number(value.replace(',', '.')) * 2) / 2; if (n > 0 && n <= 100) box.patch('person', person.id, { hours: n }) }
  return (
    <>
      <a className="ws-rota-whose" href={to('people', person.id)}><Who person={person} size={40} /><span><b>{person.name}</b><small>{person.role}</small></span></a>
      <div className="ws-rota-sums">
        <label><span>{t.agreed}</span><input className="ws-box" inputMode="decimal" key={person.hours} defaultValue={person.hours ?? 40} onBlur={(event) => hours(event.target.value)} disabled={box.one('person', me)?.access !== 'owner'} /></label>
        {seesPay(box, me, person.id) ? <Locked title={t.pay} small={lock.show}><label><span>{t.pay}</span><input className="ws-box" inputMode="decimal" placeholder={minor(0, currency, true)} key={wage?.cents} defaultValue={wage ? minor(wage.cents, currency, true) : ''} onBlur={(event) => { const n = cents(event.target.value, currency); if (n && n !== wage?.cents) box.put('wage', { id: person.id, cents: n, by: me, at: Date.now() }); else if (!event.target.value.trim() && wage) box.drop('wage', person.id) }} /></label></Locked> : null}
      </div>
      {posts.length ? <div className="ws-rota-as" role="group" aria-label={t.can}>{posts.map((one) => <button key={one.id} type="button" aria-pressed={one.who.includes(person.id)} style={TONE[one.tone]} onClick={() => box.patch('post', one.id, { who: one.who.includes(person.id) ? one.who.filter((id) => id !== person.id) : [...one.who, person.id], by: me, at: Date.now() })}>{one.name}</button>)}</div> : null}
      {person.id === me ? null : <footer><button type="button" className="ws-quiet" onClick={() => { close(); go('talk', directRoom(box, person.id).id) }}><MessageCircle aria-hidden="true" />{t.write}</button></footer>}
    </>
  )
}

/** One line of what is needed: from, until, how many. */
export function NeedLine({ need, post, onChange, onOut, children }: { need: Need; post?: Post; onChange: (part: Partial<Need>) => void; onOut: () => void; children?: ReactNode }) {
  const t = useT()
  return <div className="ws-rota-need" style={post ? TONE[post.tone] : undefined}>{post ? <b>{post.name}</b> : null}<div className="ws-rota-times"><TimeBox label={t.from} value={need.from} onChange={(from) => onChange({ from })} /><i>–</i><TimeBox label={t.until} value={need.until} onChange={(until) => onChange({ until })} /></div><Counter label={t.dayNeeds} value={need.many} onChange={(many) => (many ? onChange({ many }) : onOut())} />{children}</div>
}
/** How many are needed on one date: as every week until something is changed here. */
export function DayPop({ week, day }: { week: Week; day: string }) {
  const t = useT(), { box, me, posts, lang } = week, own = posts.some((one) => one.dates?.[day])
  const keep = (post: Post, list: Need[] | undefined) => { const { [day]: _was, ...rest } = post.dates ?? {}; box.patch('post', post.id, { dates: list ? { ...rest, [day]: list } : rest, by: me, at: Date.now() }) }, copy = (post: Post) => needsOn(post, day).map((one) => ({ ...one, days: [] }))
  return (
    <>
      <header className="ws-rota-gap-top"><strong>{sayDay(day, LONG, lang)}</strong><small>{own ? t.only : t.dayNeeds}</small></header>
      <div className="ws-rota-needs">{posts.map((post) => { const list = needsOn(post, day); return list.length ? [...list].sort((a, z) => lasts(a)[0] - lasts(z)[0]).map((need) => <NeedLine key={`${post.id} ${need.id}`} need={need} post={post} onChange={(part) => keep(post, copy(post).map((one) => (one.id === need.id ? { ...one, ...part } : one)))} onOut={() => keep(post, copy(post).filter((one) => one.id !== need.id))} />) : <div key={post.id} className="ws-rota-need" style={TONE[post.tone]}><b>{post.name}</b><span /><button type="button" className="ws-quiet" onClick={() => keep(post, [{ id: newId(), days: [], from: '09:00', until: '17:00', many: 1 }])}><Plus aria-hidden="true" />{t.added}</button></div> })}</div>
      {own ? <footer><button type="button" className="ws-quiet" onClick={() => box.together(() => { for (const post of posts) if (post.dates?.[day]) keep(post, undefined) })}><RotateCcw aria-hidden="true" />{t.back}</button><a className="ws-quiet" href={to('rota', 'usual')}>{t.usual}</a></footer> : <footer><a className="ws-quiet" href={to('rota', 'usual')}>{t.usual}</a></footer>}
    </>
  )
}
