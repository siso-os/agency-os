// origin: a partner's screen, set on the box and drawn in our hand. The next thirteen weeks: when the money is lowest, week by week what comes and goes, and
// what this goes by, said in full, because it is a guess.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { to } from '../base/words.ts'
import { AheadViews } from '../books/views.tsx'
import { CourseY } from './parts.tsx'
import { daySays, fill, useSum, useT } from './say.ts'
import { useMore, weekSays, type More } from './say-more.ts'
import { useAhead } from './use-ahead.ts'
import type { Ahead, Coming } from './weeks.ts'
import { useT as useLogin } from '../logins/say.ts'
import { LeftOut } from '../logins/sure.tsx'

const hrefTo = (one: Coming) => (one.is === 'invoice' ? to('debts') : one.is === 'way' ? to('debts', 'way') : one.is === 'buy' ? to('buying', one.id) : one.is === 'bill' ? to('money', one.id) : one.is === 'wages' ? to('rota') : to('profit', 'costs'))
export function Weeks({ path: [said] }: { path: string[] }) {
  const t = useT(), m = useMore(), { closed, ahead } = useAhead(), lock = useLogin(), sum = useSum(), n = Number(said)
  if (closed) return <><div className="ws-profit-when"><AheadViews at="weeks" /></div><ClosedTop says={m.lowest} of={closed} /></>
  if (!ahead) return <><div className="ws-profit-when"><AheadViews at="weeks" /></div><Nothing under scene="road-map" title={m.noOpening} line={m.noOpeningWhy} /></>
  const { weeks, tight, short, opening, takes } = ahead, low = weeks[tight]!, says = sum(low.ends)
  if (said !== undefined && weeks[n]) return <OneWeek week={weeks[n]!} />
  return <>
    <div className="ws-profit-when"><AheadViews at="weeks" /></div>
    <LeftOut says={lock.wages} />
    <section className="ws-profit-big" aria-label={t.ahead}>
      <header><h2>{m.lowest}</h2><strong data-less={low.ends < 0 || undefined} style={{ '--n': says.length } as Record<string, number>}>{says}</strong><p><span data-plain={short ? undefined : ''} data-down={short || undefined}>{fill(short ? m.runsOut : m.inWeek, { d: weekSays(low.from, low.until) })}</span><small>{m.now} {sum(opening)}</small></p></header>
      <CourseY points={weeks.map((one) => ({ at: one.until, now: one.ends, before: opening }))} label={m.weekLine} names={{ now: m.endsAt, before: m.now }} format={sum} sayAt={(day) => daySays(day)} ticks={(day, k) => (k % 3 ? undefined : daySays(day))} />
    </section>
    <section className="ws-profit-lines" data-weeks="" aria-label={t.ahead}>
      <div data-head="" aria-hidden="true"><span>{m.week}</span><span>{m.cameIn}</span><span>{m.goesOut}</span><span>{m.endsAt}</span><span /></div>
      <ul>{weeks.map((one, k) => <li key={one.from}><a href={to('profit', 'ahead', String(k))}><b>{weekSays(one.from, one.until)}{k === tight ? <em data-crit={short || undefined}>{m.tight}</em> : null}</b><small>{one.in ? sum(one.in) : '–'}</small><small>{one.out ? sum(one.out) : '–'}</small><strong data-less={one.ends < 0 || undefined}>{sum(one.ends)}</strong><ChevronRight aria-hidden="true" /></a></li>)}</ul>
    </section>
    <section className="ws-profit-takes"><h3>{m.takes}</h3><ul>{takesSay(m, takes).map((one) => <li key={one}>{one}</li>)}</ul></section>
  </>
}
const takesSay = (m: More, { house, late, costs, wages }: Ahead['takes']) => [m.t_sales, house === undefined ? m.t_due : fill(m.t_habit, { n: house }), late ? fill(m.t_late, { n: late }) : '', costs ? `${fill(m.t_costs, { n: costs })}${wages === 'paid' ? ` ${m.t_paid}` : ''}` : '', wages === 'plan' ? m.t_plan : wages === 'none' ? m.t_none : ''].filter(Boolean)
function OneWeek({ week }: { week: Ahead['weeks'][number] }) {
  const t = useT(), m = useMore(), sum = useSum(), says = sum(week.ends)
  return <>
    <nav className="ws-profit-up" aria-label={t.ahead}><a href={to('profit', 'ahead')}><ChevronLeft aria-hidden="true" />{t.ahead}</a></nav>
    <section className="ws-profit-big" aria-label={weekSays(week.from, week.until)}><header><h2>{weekSays(week.from, week.until)}</h2><strong data-less={week.ends < 0 || undefined} style={{ '--n': says.length } as Record<string, number>}>{says}</strong><p><small>{m.cameIn} {sum(week.in)} · {m.goesOut} {sum(-week.out)}</small></p></header></section>
    {week.rows.length ? <section className="ws-profit-list" data-sales="" aria-label={t.theRows}><ul>{week.rows.map((one) => <li key={one.key}><a href={hrefTo(one)}><span className="ws-profit-name"><b>{one.name || m[`i_${one.is}`]}</b><small>{[daySays(one.day), m[`y_${one.by}`], one.name ? m[`i_${one.is}`] : '', one.number].filter(Boolean).join(' · ')}</small></span><span>{sum(one.cents)}</span></a></li>)}</ul></section> : <Nothing under scene="finding-nothing" title={m.nothing} />}
  </>
}
