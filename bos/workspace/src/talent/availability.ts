// origin: siso build. The roster count and the hold button use the same dates and active commitments.
import type { Booking, Talent } from './kinds.ts'
import { clashOf, goodSpan, isClear, keeps, type Span } from './dates.ts'
import { dayAfter } from '../base/clock.ts'

export const rosterOf = (people: Talent[], lang: string) =>
  people.filter(one => one.state !== 'left').sort((a, b) => a.stage.localeCompare(b.stage, lang))

export function availability(one: Talent, span: Span, all: Booking[], now: number, today: string) {
  const jobs = all.filter(job => job.talent === one.id && keeps(job, now) && job.until >= today).sort((a, b) => a.from.localeCompare(b.from))
  const clash = clashOf(one, span, jobs, now)
  const working = one.state === 'working'
  const free = working && span.from >= today && goodSpan(span) && isClear(clash)
  let next = span.from
  if (working && !free && goodSpan(span) && span.from >= today) {
    const off = new Set(one.off)
    while (true) {
      const covers = jobs.find(job => job.from <= next && next <= job.until)
      if (covers) next = dayAfter(covers.until)
      else if (off.has(next)) next = dayAfter(next)
      else break
    }
  }
  return { free, clash, jobs, next: working && next > span.from ? next : undefined }
}

export function weekOf(one: Talent, jobs: Booking[], today: string, span: Span) {
  const start = span.from > dayAfter(today, 6) ? span.from : today
  return Array.from({ length: 7 }, (_, index) => {
    const day = dayAfter(start, index)
    const job = jobs.find(item => item.from <= day && day <= item.until)
    return { day, job, selected: day >= span.from && day <= span.until, off: one.state !== 'working' || one.off?.includes(day) }
  })
}

export const UNDO_MS = 8_000
export function canUndoHold(current: Booking | undefined, made: Booking, me: string, deadline: number, now: number): current is Booking {
  return now < deadline && current?.id === made.id && current.state === 'hold' && keeps(current, now) &&
    current.by === me && current.talent === made.talent && current.from === made.from && current.until === made.until
}
