// origin: a partner's day report, drawn anew. What everybody sent for one day, their own words first; who is still to come; and one of them opened.
import { useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Who } from '../agents/face.tsx'
import { Top } from '../base/list.tsx'
import type { Seen } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import { dayAfter } from '../calendar/times.ts'
import { fill } from '../profit/say.ts'
import { dailyId, shutsAt, standOf, teamOn } from './day.ts'
import { Lines } from './mine.tsx'
import { Is, Saw, Step, dayInside, dayName, momentSays, whenSays } from './parts.tsx'
import { manySays, useT } from './say.ts'
import { useClock } from './use.ts'

export function Team({ day: said, among }: { day?: string | undefined; among: Set<string> }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), { now, today, zone } = useClock(), sent = useAll('daily'), people = new Map(useAll('person').map((one) => [one.id, one])), leaves = useAll('leave'), shifts = useAll('shift')
  // It opens on the last day somebody sent theirs for.
  const day = said ?? (Array.from({ length: 8 }, (_, n) => dayAfter(today, -n)).find((each) => sent.some((one) => one.day === each && among.has(one.who))) ?? today), all = useMemo(() => teamOn(box, day, now, (who) => among.has(who)), [box, day, now, among, sent, leaves, shifts])
  const came = all.flatMap((each) => (each.one ? [{ ...each, one: each.one }] : [])).sort((a, z) => Number(!!z.one.hard) - Number(!!a.one.hard) || z.one.at - a.one.at), left = all.filter((each) => !each.one), late = came.filter((each) => each.one.late).length, shuts = shutsAt(box, day), shut = now >= shuts, count = (is: string, n: number, tone: 'ok' | 'warn' | 'crit' | 'neutral', says: string) => ({ id: is, sum: n, shown: String(n), tone, says })
  const few = (saw: Seen[]) => saw.filter((one) => one.is === 'minutes' || one.is === 'sold').map((one) => ({ is: one.is, n: manySays(one, currency) }))
  return (
    <div className="dy-team">
      <Step day={day} today={today} onDay={(next) => go('daily', 'all', next)} />
      {all.length ? <Top figure={fill(t.of, { n: came.length, m: all.length })} says={fill(t.saysSent, { d: dayInside(t, day, today) })} parts={[count('sent', came.length - late, 'ok', t.s_sent.toLocaleLowerCase()), count('late', late, 'warn', t.n_late), count('left', left.length, shut ? 'crit' : 'neutral', t.n_missing)]} line={fill(shut ? t.closed : t.closes, { d: whenSays(t, shuts, now, zone) })} /> : <Nothing card="folded-sunrise" under scene="road-map" title={t.noneDay} line={t.noneDayLine} />}
      {came.length ? <ul className="dy-came">{came.map(({ who, one }) => <li key={who}><a href={to('daily', day, who)}><Who person={people.get(who)} size={40} /><span><b>{people.get(who)?.name}{one.late ? <Is is="late" /> : null}</b>{one.hard ? <em>{one.hard}</em> : null}{one.good ? <small>{one.good}</small> : null}</span><span>{few(one.saw).map((each) => <i key={each.is} data-is={each.is}>{each.n}</i>)}</span><ChevronRight aria-hidden="true" /></a></li>)}</ul> : null}
      {left.length ? <section><h2>{shut ? t.never : t.wait}</h2><ul className="dy-left">{left.map(({ who }) => <li key={who}><a href={to('daily', day, who)}><Who person={people.get(who)} size={28} />{people.get(who)?.name}</a></li>)}</ul></section> : null}
    </div>
  )
}
/** One person's day, opened: read, never written. */
export function One({ who, day }: { who: string; day: string }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), { now, today, zone } = useClock(), sent = useAll('daily'), one = sent.find((each) => each.id === dailyId(who, day)), before = sent.filter((each) => each.who === who && each.day < day).sort((a, z) => (a.day < z.day ? 1 : -1)).slice(0, 7), is = standOf(one, shutsAt(box, day), now)
  return (
    <div className="dy-one">
      <header><b>{dayName(t, day, today)}</b><Is is={is} />{one ? <small>{momentSays(one.at, now, zone)}</small> : null}</header>
      <Lines good={one?.good} hard={one?.hard} />
      {one ? <section><h2>{t.theirs}</h2><Saw saw={one.saw} currency={currency} /></section> : null}
      {before.length ? <section><h2>{t.last}</h2><ul className="dy-was">{before.map((each) => <li key={each.id}><a href={to('daily', each.day, who)}><span><b>{dayName(t, each.day, today)}</b><small>{each.hard || each.good || ''}</small></span>{each.late ? <Is is="late" /> : null}<ChevronRight aria-hidden="true" /></a></li>)}</ul></section> : null}
    </div>
  )
}
