// origin: siso build. Everybody's days on one board: people down, days across. A booking is carried to another day by hand, and what stands in the way there
// is said before it is let go. On a phone each person has two weeks under their name instead.
import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import type { Booking, Talent } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { Nothing } from '../base/nothing.tsx'
import { usePhone } from '../base/turn.ts'
import { go, to } from '../base/words.ts'
import { dayAfter } from '../base/clock.ts'
import { billIn, longer, todayIn } from './acts.ts'
import { OneBooking } from './booking.tsx'
import { clashOf, keeps, lanes, lengthOf, moveTo, rankOf, standOf, warns, weekdayOf, type Span } from './dates.ts'
import { Holding, useClashWords } from './holding.tsx'
import { Portrait } from './parts.tsx'
import { dayWords, put, spanWords, useT } from './say.ts'
import { isMade } from './shares.ts'
import { Strip } from './strip.tsx'
import { useDrag } from './use-drag.ts'
import { useWeeks } from './use-width.ts'

const NAMES = 184, DAYS = 34, LETTER = 7.4
type New = { talent?: string } & Partial<Span>
export function Dates({ nav, at }: { nav: ReactNode; at?: string }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), phone = usePhone(), now = useNow(60_000), today = todayIn(box, now), monday = dayAfter(today, 1 - weekdayOf(today)), all = useAll('booking'), people = useAll('talent').filter((one) => one.state !== 'left' && one.state !== 'asked').sort((a, z) => a.stage.localeCompare(z.stage))
  const [weeks, setWeeks] = useState(0), [making, setMaking] = useState<New | null>(null), width = useWeeks(NAMES, DAYS), count = phone ? 14 : width.days, from = dayAfter(monday, weeks * 7), until = dayAfter(from, count - 1)
  const soon = all.filter((one) => warns(one, now)).sort((a, z) => a.lapses! - z.lapses!)[0], step = (by: number) => setWeeks((was) => was + by)
  if (!people.length) return <div className="ws-sheet tal"><Head title={t.dates}>{nav}</Head><Nothing scene="stage-before-show" title={t.empty} line={t.emptyLine}><Button onClick={() => go('talent')}>{t.roster}</Button></Nothing></div>
  return (
    <div className="ws-sheet tal">
      <Head title={t.dates}>{nav}<Do icon={<Plus aria-hidden="true" />} label={t.newHold} onClick={() => setMaking({})} /></Head>
      <div className="tal-when"><b>{spanWords({ from, until }, lang)}</b><span><button type="button" className="ws-icon-button" aria-label={t.earlier} onClick={() => step(-1)}><ChevronLeft aria-hidden="true" /></button>{weeks ? <button type="button" className="ws-quiet" onClick={() => setWeeks(0)}>{t.today}</button> : null}<button type="button" className="ws-icon-button" aria-label={t.laterDays} onClick={() => step(1)}><ChevronRight aria-hidden="true" /></button></span>
        {soon ? <p><a href={to('talent', 'dates', soon.id)}>{put(t.holdEnds, `${box.one('talent', soon.talent)?.stage ?? ''}, ${soon.client || soon.title}`)}</a><button type="button" className="ws-quiet" onClick={() => longer(box, soon)}>{t.longer}</button></p> : <p className="tal-key" aria-hidden="true"><i data-is="sure" />{t.sure}<i data-is="hold" />{t.first}<i data-is="off" />{t.offDay}</p>}
      </div>
      <div ref={width.at}>{phone
        ? <ul className="tal-hand">{people.map((one) => <li key={one.id}><a href={to('talent', one.id)}><Portrait one={one} /><b>{one.stage}</b></a><Strip one={one} bookings={all} from={from} today={today} now={now} onDay={(day, _is, booking) => (booking ? go('talent', 'dates', booking.id) : setMaking({ talent: one.id, from: day, until: day }))} /></li>)}</ul>
        : <Board people={people} all={all} from={from} count={count} today={today} now={now} onNew={setMaking} />}</div>
      {making ? <Holding {...making} onDone={(made) => { setMaking(null); if (made) go('talent', 'dates', made.id) }} /> : null}
      {at ? <OneBooking key={at} id={at} /> : null}
    </div>
  )
}
function Board({ people, all, from, count, today, now, onNew }: { people: Talent[]; all: Booking[]; from: string; count: number; today: string; now: number; onNew: (one: New) => void }) {
  const t = useT(), { lang } = useHouse(), days = Array.from({ length: count }, (_, n) => dayAfter(from, n)), until = days.at(-1)!
  return (
    <div className="tal-board" style={{ '--n': count, '--names': `${NAMES}px` } as CSSProperties}>
      <div className="tal-days" aria-hidden="true"><span />{days.map((day) => <span key={day} data-today={day === today || undefined} data-end={weekdayOf(day) > 5 || undefined}><small>{dayWords(day, lang, { weekday: 'narrow' })}</small><b>{Number(day.slice(8))}</b></span>)}</div>
      {people.map((one) => <Lane key={one.id} one={one} own={all.filter((each) => each.talent === one.id && keeps(each, now) && each.from <= until && each.until >= from)} all={all} days={days} today={today} now={now} onNew={onNew} />)}
      <p className="tal-help">{t.drag}</p>
    </div>
  )
}
function Lane({ one, own, all, days, today, now, onNew }: { one: Talent; own: Booking[]; all: Booking[]; days: string[]; today: string; now: number; onNew: (one: New) => void }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), { toast } = useToast(), says = useClashWords(), from = days[0]!, until = days.at(-1)!, wide = () => (document.querySelector('.tal-days > span:last-child')?.getBoundingClientRect().width ?? 34)
  const can = (each: Booking) => each.until >= today && !isMade(each, billIn(box))
  /** What it would tread on there. A hold may stand behind another; it is only told so. */
  const there = (each: Booking, by: number) => { const span = moveTo(each, dayAfter(each.from, by)), clash = clashOf(one, { ...span, id: each.id, at: each.at }, all, now), rank = each.state === 'hold' ? rankOf({ ...each, ...span }, all, now) : 1, no = clash.off.length > 0 || clash.sure.length > 0 || (each.state === 'sure' && clash.held.length > 0) || span.from < today; return { span, no, rank, words: no ? says(clash) || t.over : rank > 1 ? put(t.becomes, rank) : '' } }
  const move = (each: Booking, by: number) => { if (!by || !can(each)) return; const { span, no, words } = there(each, by); if (no) { toast({ type: 'info', title: put(t.saysNo, words) }); return } box.patch('booking', each.id, span); toast({ type: 'success', title: put(t.move, spanWords(span, lang)), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  const drag = useDrag(wide, ({ id, by }) => { const each = own.find((some) => some.id === id); if (each) move(each, by) }), at = lanes(own), high = Math.max(1, ...[...at.values()].map((n) => n + 1))
  const key = (event: KeyboardEvent, each: Booking) => { const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0; if (by) { event.preventDefault(); move(each, by) } }
  const place = (span: Span) => { const start = Math.max(0, lengthOf({ from, until: span.from }) - 1), end = Math.min(days.length, lengthOf({ from, until: span.until })); return { '--from': start, '--long': Math.max(1, end - start) } as CSSProperties }
  /** A name too long for its days stands beside them, when nothing else is there. */
  const beside = (each: Booking, name: string, span: Span) => { const end = lengthOf({ from, until: span.until }), px = name.length * LETTER + 18, room = Math.ceil(px / DAYS); return px > (end - Math.max(0, lengthOf({ from, until: span.from }) - 1)) * DAYS + 8 && end + room <= days.length && !own.some((other) => other.id !== each.id && at.get(other.id) === at.get(each.id) && other.from > span.until && other.from <= dayAfter(span.until, room)) }
  return (
    <div className="tal-lane" style={{ '--lanes': high } as CSSProperties}>
      <a className="tal-lane-who" href={to('talent', one.id)}><Portrait one={one} /><b>{one.stage}</b></a>
      <div className="tal-lane-days">{days.map((day) => <button key={day} type="button" tabIndex={-1} aria-label={`${t.newHold}: ${one.stage}, ${dayWords(day, lang)}`} disabled={day < today} data-today={day === today || undefined} data-end={weekdayOf(day) > 5 || undefined} data-off={one.off?.includes(day) || undefined} title={one.off?.includes(day) ? t.offDay : undefined} onClick={() => onNew({ talent: one.id, from: day, until: day })}><Plus aria-hidden="true" /></button>)}
        {own.map((each) => { const held = drag.held?.id === each.id ? there(each, drag.held.by) : undefined, span = held?.span ?? each, stand = standOf(held ? { ...each, ...span } : each, all, now, today); if (span.until < from || span.from > until) return null
          const name = each.client || each.title, long = `${stand === 'later' ? '1. ' : ''}${name}`
          return <a key={each.id} href={to('talent', 'dates', each.id)} draggable={false} className="tal-bar" data-is={stand} data-held={held ? '' : undefined} data-beside={beside(each, long, span) || undefined} data-no={held?.no || undefined} data-soon={warns(each, now) || undefined} data-can={can(each) || undefined} style={{ ...place(span), '--lane': at.get(each.id) ?? 0 } as CSSProperties} title={`${each.title || name}, ${spanWords(each, lang)}`} aria-label={`${name}, ${spanWords(each, lang)}, ${stand === 'later' ? put(t.later, rankOf(each, all, now)) : t[stand]}`} {...(can(each) ? drag.on(each.id) : {})} onKeyDown={(event) => key(event, each)} onClick={(event) => { if (drag.moved()) event.preventDefault() }}><b>{stand === 'later' ? `${rankOf(held ? { ...each, ...span } : each, all, now)}. ` : ''}{name}</b>{held?.words ? <em role="status">{held.words}</em> : null}</a> })}
      </div>
    </div>
  )
}
