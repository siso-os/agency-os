// origin: siso build. The team as a whole: what goes well, what keeps being missed, what to teach on Monday. A few sentences, one chart, and nobody's name on either.
import { useMemo, type ReactNode } from 'react'
import { ArrowRight, CalendarPlus, Check } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useHouse } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { to } from '../base/words.ts'
import { sayDay } from '../rota/say.ts'
import { teachOn } from './acts.ts'
import { lessonFor, lineOfFocus, monday, teamNow, type Share } from './focus.ts'
import { focusOf } from './may.ts'
import { useCoach } from './use-coach.ts'
import { lower, put, useT } from './words.ts'

const LONG = { weekday: 'long', day: 'numeric', month: 'long' } as const, SHORT = { weekday: 'short', day: 'numeric', month: 'short' } as const
export function TeamPage({ nav }: { nav: ReactNode }) {
  const { box, now, beat } = useCoach(), t = useT(), { lang } = useHouse(), { toast } = useToast(), days = useAll('day'), team = useMemo(() => teamNow(box, box.me, now), [box, now, beat]), { good, miss, up, lines } = team, on = monday(box, now)
  const said = (words: string, one: Share) => { const [before, after] = put(words, { line: '\u0000' }).split('\u0000'); return <>{before}<b>{lower(one.line.words)}</b>{after}</> }
  const title = miss ? put(t.teachTitle, { line: lower(miss.line.words) }) : '', planned = days.find((one) => one.title === title && one.start > now), lesson = miss && lessonFor(box, box.me, `${miss.line.words} ${miss.line.miss}`)
  const teach = () => { if (!miss) return; teachOn(box, on, title, miss.line.miss, team.people); toast({ type: 'success', title: put(t.teachDone, { day: sayDay(on, LONG, lang) }), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  const shown = lines.length > 9 ? [...lines.slice(0, 6), ...lines.slice(-3)] : lines, seen = new Set(box.all('score').map((one) => one.who)), crew = team.people.filter((one) => !one.agent && (seen.has(one.id) || focusOf(box, one.id))).sort((a, z) => Number(!!focusOf(box, z.id)) - Number(!!focusOf(box, a.id)) || a.name.localeCompare(z.name))
  return <div className="ws-sheet co-page"><Head title={t.title}>{nav}</Head>
    {lines.length ? <div className="co-team"><section className="co-now">
      {good ? <h2>{said(t.teamGood, good)}</h2> : null}{miss ? <h2>{said(t.teamMiss, miss)}</h2> : null}{up ? <p>{said(t.teamUp, up)}</p> : null}
      {miss ? <><p className="co-kind">{miss.line.miss}</p><div className="co-does">{planned ? <a className="co-lesson" href={to('calendar', planned.id)}><Check aria-hidden="true" />{put(t.teachDone, { day: sayDay(on, LONG, lang) })}</a> : <Button size="lg" onClick={teach}><CalendarPlus aria-hidden="true" />{t.teach}</Button>}{lesson ? <a className="co-lesson" href={to('docs', lesson.id)}>{lesson.title}</a> : null}</div></> : null}
    </section>
    <figure className="co-chart"><figcaption><h3>{t.chart}</h3><small>{put(t.chartLine, { n: team.looks })}{lines.some((one) => one.was !== undefined) ? ` ${t.chartWas}.` : ''}</small></figcaption>
      <ul>{shown.map((one) => <li key={`${one.rubric.id} ${one.line.id}`} data-miss={one === miss || undefined}><span>{one.line.words}</span><span className="co-bar" aria-hidden="true"><i style={{ inlineSize: `${Math.max(1, one.share * 100)}%` }} />{one.was === undefined ? null : <s style={{ insetInlineStart: `${one.was * 100}%` }} />}</span><b className="co-num">{put(t.timesOf, { n: one.right, of: one.of })}</b></li>)}</ul></figure></div>
      : <Nothing scene="team-table" title={t.teamFew} line={t.teamFewLine} />}
    {crew.length ? <section><h3>{t.whoOn}</h3><ul className="co-rows co-crew">{crew.map((one) => { const focus = focusOf(box, one.id), line = focus && lineOfFocus(box, focus); return <li key={one.id}><a href={to('coach', 'who', one.id)}><Who person={one} size={40} /><span><b>{one.name}</b><small>{line ? line.words : t.nothingNow}</small></span>{focus ? <small>{put(t.again, { day: sayDay(focus.until, SHORT, lang) })}</small> : null}<ArrowRight aria-hidden="true" /></a></li> })}</ul></section> : null}
  </div>
}
