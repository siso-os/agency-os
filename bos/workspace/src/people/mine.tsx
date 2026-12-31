// origin: siso build. Your people: what each is on this minute, what is late with them, and how full their week is. Whoever has people
// of their own opens up; closed, their row carries the sum of them.
import { useMemo, useState } from 'react'
import { ChevronRight, UsersRound } from 'lucide-react'
import { getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { Face, useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { hrefOf, rowName } from '../base/links.ts'
import { Pop } from '../base/pop.tsx'
import { clock, count, to, words } from '../base/words.ts'
import { Bar } from '../tables/bar.tsx'
import { dayAt } from '../fields/api.ts'
import { hm } from '../time/hours.ts'
import { awayNow, below, isOwner, under, works } from '../base/line.ts'
import { topsOf } from './chart.ts'
import { pulseOf, sumOf, type Pulse } from './pulse.ts'
import './people.css'

const useT = words(
  { yours: 'Your people', since: 'at work since', free: 'Not on the clock', until: 'Away until', to: 'until', holiday: 'Holiday', sick: 'Sick', late: 'late', of: 'of', people: 'person|people', open: 'Show their people', week: 'this week', chart: 'Chart', now: 'Today', hours: 'This week', lates: 'Late', none: 'Nothing is late' },
  { yours: 'Người của bạn', since: 'đang làm từ', free: 'Chưa vào ca', until: 'Vắng đến', to: 'đến', holiday: 'Nghỉ phép', sick: 'Nghỉ ốm', late: 'trễ', of: 'trên', people: 'người', open: 'Hiện người của họ', week: 'tuần này', chart: 'Sơ đồ', now: 'Hôm nay', hours: 'Tuần này', lates: 'Trễ', none: 'Không có gì trễ' },
)
/** Everybody's pulse, worked out again when something changes or a minute has gone by. */
function usePulse() {
  const people = useAll('person'), tables = useAll('table'), rows = useAll('row'), shifts = useAll('shift'), leaves = useAll('leave'), now = useNow(60_000)
  return useMemo(() => pulseOf(people.filter(works), { tables, rows, shifts, leaves }, now), [people, tables, rows, shifts, leaves, now])
}
const dayName = (day: string) => new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'short', day: 'numeric', month: 'short' }).format(dayAt(day))
function useSays() { const box = useBox(), t = useT(); return (one: Person, is: Pulse) => { const away = awayNow(box, one); return is.is === 'on' ? (is.on && rowName(box, is.on)) || `${t.since} ${clock(is.since!)}` : away ? is.kind && is.kind !== 'other' ? `${t[is.kind]}, ${t.to} ${dayName(away.until)}` : `${t.until} ${dayName(away.until)}` : t.free } }

export function YourPeople({ of, title }: { of: Person; title?: string }) {
  const box = useBox(), t = useT(), pulse = usePulse(), all = useAll('person'), own = under(box, of.id).filter(works), staff = isOwner(of) ? [...own, ...topsOf(all).loose.filter((one) => works(one) && !isOwner(one))] : own
  if (!staff.length) return null
  // A small company stands there whole; a large one opens where you press.
  const whole = below(box, of.id).filter(works).length <= 14, sum = sumOf([...new Set([...staff, ...staff.flatMap((one) => below(box, one.id))])].map((one) => pulse.get(one.id)).filter((one) => !!one))
  return (
    <section aria-label={title ?? t.yours} data-wide=""><h2>{title ? null : <UsersRound aria-hidden="true" />}{title ?? t.yours}{sum.late ? <small data-late="">{sum.late} {t.late}</small> : null}<a href={to('people', 'chart')}>{t.chart}</a></h2>
      <ul className="ws-mine">{staff.map((one) => <Mine key={one.id} person={one} pulse={pulse} whole={whole} deep={0} />)}</ul></section>
  )
}
function Mine({ person, pulse, whole, deep }: { person: Person; pulse: Map<string, Pulse>; whole: boolean; deep: number }) {
  const box = useBox(), t = useT(), says = useSays(), [open, setOpen] = useState(whole), is = pulse.get(person.id), own = under(box, person.id).filter(works)
  if (!is) return null
  const all = own.length && !open ? sumOf(below(box, person.id).map((one) => pulse.get(one.id)).filter((one) => !!one)) : undefined
  return (
    <>
      <li data-is={is.is} style={{ '--deep': deep } as Record<string, number>}>
        <a href={to('people', person.id)}><Face name={person.name} src={person.photo} size={38} /><span><b>{person.name}</b><small>{says(person, is)}</small></span></a>
        {own.length ? <button type="button" className="ws-mine-open" aria-expanded={open} aria-label={`${t.open}: ${person.name}`} onClick={() => setOpen(!open)}>{all ? <>{count(own.length, t.people)}{all.late ? <em>{all.late} {t.late}</em> : null}</> : null}<ChevronRight aria-hidden="true" /></button> : <i />}
        <Late of={is} name={person.name} />
        <span className="ws-mine-week" title={`${hm(is.minutes)} ${t.of} ${is.of / 60}`}><Bar value={is.minutes / is.of * 100} tone={is.minutes > is.of * 1.1 ? 'warn' : undefined} /><b>{hm(is.minutes)}</b></span>
      </li>
      {open ? own.map((one) => <Mine key={one.id} person={one} pulse={pulse} whole={whole} deep={deep + 1} />) : null}
    </>
  )
}
function Late({ of, name }: { of: Pulse; name: string }) {
  const box = useBox(), t = useT()
  return of.late.length ? <Pop label={`${name}, ${t.late}`} align="end" trigger={<button type="button" className="ws-mine-late">{of.late.length} {t.late}</button>}>{(close) => <ul className="ws-late-list">{of.late.slice(0, 12).map((row) => <li key={row.id}><a href={hrefOf(box, { of: 'row', id: row.id })} onClick={close}>{rowName(box, row.id)}</a></li>)}</ul>}</Pop> : <i />
}
/** One person, for whoever is above them: the three things a manager asks. */
export function HowIsIt({ person }: { person: Person }) {
  const box = useBox(), t = useT(), says = useSays(), is = usePulse().get(person.id)
  if (!is) return null
  return (
    <dl className="ws-how-is">
      <div data-is={is.is}><dt>{t.now}</dt><dd>{is.is === 'on' && is.on && rowName(box, is.on) ? <a href={hrefOf(box, { of: 'row', id: is.on })}>{says(person, is)}</a> : says(person, is)}</dd></div>
      <div><dt>{t.hours}</dt><dd>{hm(is.minutes)}<small>{t.of} {is.of / 60}</small></dd><Bar value={is.minutes / is.of * 100} /></div>
      <div data-late={is.late.length || undefined}><dt>{t.lates}</dt>{is.late.length ? <dd>{is.late.length}<ul>{is.late.slice(0, 3).map((row) => <li key={row.id}><a href={hrefOf(box, { of: 'row', id: row.id })}>{rowName(box, row.id)}</a></li>)}</ul></dd> : <dd>0</dd>}</div>
    </dl>
  )
}
