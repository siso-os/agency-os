// origin: siso build. One person's own page: the one thing for this week, and what was looked at. Whoever leads them opens the same page.
import { useMemo, type ReactNode } from 'react'
import { ArrowRight, BookOpen, Mic } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useHouse, useMe, usePeople } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, to, when } from '../base/words.ts'
import { works } from '../base/line.ts'
import { sayDay } from '../rota/say.ts'
import { endFocus, longer } from './acts.ts'
import { isDue, lineOfFocus, sinceOf } from './focus.ts'
import { focusOf, mayLook } from './may.ts'
import { useTitle } from './look.tsx'
import { allStanding, keyIn, resultIn } from './score.ts'
import { useCoach } from './use-coach.ts'
import { isSays, put, useT } from './words.ts'
import { dayAfter, dayIn, zoneOf } from '../base/clock.ts'

const DAY = { weekday: 'long', day: 'numeric', month: 'long' } as const
/** Whoever would look at what this person sends: the one above them first. */
export const looker = (box: Box, who: string) => { const boss = box.one('person', who)?.boss, all = box.all('person').filter((one) => works(one) && !one.agent && mayLook(box, one.id, who)); return all.find((one) => one.id === boss) ?? all[0] }

export function Mine({ nav }: { nav: ReactNode }) { const me = useMe(), t = useT(); return <div className="ws-sheet co-page"><Head title={t.title}>{nav}</Head><Own who={me.id} /></div> }
export function OnePage({ id }: { id?: string }) {
  const { box } = useCoach(), one = usePeople().get(id ?? ''), t = useT(), may = !!one && mayLook(box, box.me, one.id)
  return <Opened open={!!id} onClose={() => go('coach', 'team')} title={may ? one?.name ?? '' : t.gone} description={may ? one?.role : undefined}>{!id ? null : may ? <div className="co-page"><Own who={id} /></div> : <NotHere bare title={t.gone} line={t.goneLine} onBack={() => go('coach', 'team')} backLabel={t.title} />}</Opened>
}
function Own({ who }: { who: string }) {
  const { box, now, beat } = useCoach(), t = useT(), { lang } = useHouse(), people = usePeople(), title = useTitle(), own = who === box.me, name = called(people.get(who)) || '…'
  const { focus, line, since, looks } = useMemo(() => { const focus = focusOf(box, who); return { focus, line: focus && lineOfFocus(box, focus), since: focus && sinceOf(box, focus), looks: allStanding(box, who) } }, [box, who, beat])
  const lesson = focus?.lesson ? box.one('doc', focus.lesson) : undefined
  if (own && !looks.length && !focus) { const boss = looker(box, who); return <Nothing scene="reading-room" title={boss ? t.nothingYet : t.nobodyAbove} line={boss ? t.nothingYetLine : t.nobodyAboveLine}><Button onClick={() => go('coach', 'practice')}><Mic aria-hidden="true" />{t.practice}</Button></Nothing> }
  return <>
    <section className="co-now">{focus && line ? <>
      <p>{own ? t.thisWeek : put(t.theirOne, { who: name })}</p><h2>{line.words}</h2><p className="co-kind">{focus.words}</p>
      <p className="co-since">{since?.marks.length ? <><span className="co-dots" aria-hidden="true">{since.marks.slice(-6).map((ok, n) => <i key={n} data-ok={ok || undefined} />)}</span>{put(t.sinceYes, { n: since.marks.filter(Boolean).length, of: since.marks.length })}. </> : <>{t.sinceNone}. </>}{put(t.until, { day: sayDay(focus.until, DAY, lang) })}</p>
      <div className="co-does">{own ? <Button size="lg" onClick={() => go('coach', 'practice')}><Mic aria-hidden="true" />{t.practiseIt}</Button> : <Due id={focus.id} />}{lesson ? <a className="co-lesson" href={to('docs', lesson.id)}><BookOpen aria-hidden="true" />{lesson.title}</a> : null}</div>
    </> : <><h2>{own ? t.noFocus : put(t.noFocusThem, { who: name })}</h2>{own ? <p>{t.noFocusLine}</p> : null}</>}</section>
    {looks.length ? <section><h3>{t.myLooks}</h3><ul className="co-rows">{looks.slice(0, 20).map((one) => { const it = resultIn(box, one); return <li key={one.id}><a href={to('coach', keyIn(one))}><Who person={people.get(one.judge)} size={36} /><span><b>{one.on.name ?? title(one.on, one.who)}</b><small>{isSays(t, it.is)}, {when(one.done!)}</small></span>{own && !one.seen ? <em>{t.isNew}</em> : null}<span className="co-num">{put(t.of, { n: it.right, of: it.of })}</span><ArrowRight aria-hidden="true" /></a></li> })}</ul></section> : null}
  </>
}
/** The week is up: it got better, or one more week. */
export function Due({ id }: { id: string }) {
  const { box, now } = useCoach(), t = useT(), one = box.one('focus', id); if (!one) return null
  const due = isDue(box, one, now)
  return <span className="co-due"><Button size="sm" variant="secondary" onClick={() => endFocus(box, one, true)}>{t.gotBetter}</Button>{due ? <Button size="sm" variant="ghost" onClick={() => longer(box, one, dayAfter(dayIn(now, zoneOf(box)), 7))}>{t.oneMore}</Button> : null}</span>
}
