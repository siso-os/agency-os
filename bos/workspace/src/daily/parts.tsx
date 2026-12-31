// origin: siso build. What the day's report draws in more than one place: the day it is about with a step to each side, what was seen of it, and a day in words.
import { ChevronLeft, ChevronRight, CircleCheck, ClipboardList, Clock, Hourglass, ListTodo, MessageCircle, PhoneCall, Route, ShoppingBag } from 'lucide-react'
import type { ReactNode } from 'react'
import { getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { TONE } from '../base/glyph.tsx'
import type { Seen, SeenIs, Tone } from '../base/model.ts'
import { dayAfter, dayIn, wall } from '../calendar/times.ts'
import { fill } from '../profit/say.ts'
import { dayWords } from '../fields/values.ts'
import type { Stand } from './day.ts'
import { sawLines, useT, type T } from './say.ts'

const MARK: Record<SeenIs, ReactNode> = { minutes: <Clock />, sold: <ShoppingBag />, answers: <MessageCircle />, calls: <PhoneCall />, lists: <ListTodo />, steps: <Route />, rows: <CircleCheck />, waits: <Hourglass /> }
const LOOK: Record<Stand, Tone> = { todo: 'neutral', missing: 'crit', sent: 'ok', late: 'warn' }
export const dayName = (t: T, day: string, today: string) => (day === today ? t.today : day === dayAfter(today, -1) ? t.yesterday : dayWords(day))
/** The same inside a sentence: "today" is small there, the name of a month keeps its capital. */
export const dayInside = (t: T, day: string, today: string) => { const said = dayName(t, day, today); return said === t.today || said === t.yesterday ? said.toLocaleLowerCase() : said }
/** A moment by the clock of the house: the time alone today, with its day otherwise. */
export function momentSays(at: number, now: number, zone = ''): string { const same = dayIn(at, zone) === dayIn(now, zone); return new Intl.DateTimeFormat(intlLocale(getLocale()), { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', ...(same ? {} : { weekday: 'short', day: 'numeric', month: 'short' }) }).format(wall(at, zone)) }
/** The same with the word that goes before it. */
export const whenSays = (t: T, at: number, now: number, zone = '') => fill(dayIn(at, zone) === dayIn(now, zone) ? t.at : t.on, { x: momentSays(at, now, zone) })
export function Step({ day, today, onDay }: { day: string; today: string; onDay: (day: string) => void }) {
  const t = useT()
  return <div className="dy-step"><button type="button" aria-label={t.before} onClick={() => onDay(dayAfter(day, -1))}><ChevronLeft aria-hidden="true" /></button><b>{dayName(t, day, today)}</b><button type="button" aria-label={t.next} disabled={day >= today} onClick={() => onDay(dayAfter(day))}><ChevronRight aria-hidden="true" /></button></div>
}
export function Saw({ saw, currency }: { saw: Seen[]; currency: string }) {
  const t = useT(); if (!saw.length) return <p className="dy-quiet dy-none"><ClipboardList aria-hidden="true" />{t.nothingSeen}</p>
  return <ul className="dy-saw">{saw.flatMap((one) => sawLines(one, currency, t).map(({ key, says, and, n, under }) => <li key={key} data-under={under}><span aria-hidden="true">{under ? null : MARK[one.is]}</span><span>{says}{and ? <small>{and}</small> : null}</span><b>{n}</b></li>))}</ul>
}
export const Is = ({ is }: { is: Stand }) => { const t = useT(); return <span className="ws-tag" style={TONE[LOOK[is]]}>{t[`s_${is}`]}</span> }
