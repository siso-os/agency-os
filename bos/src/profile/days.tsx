// uihub: siso:bos-your-days
// The time somebody spent at it, for themselves: today, the shape of this week in front of their usual one, and a year as small squares
// to run a finger over. No target, no percentage, no comparison with anybody. A day at rest is an empty square and nothing more.
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import './days.css'

export interface DaysWeekDay { day: string; name: string; /** Not there when it is still to come. */ minutes: number | null; usual: number | null; today?: boolean; /** "3 h 10 min, usually 4 h". */ says: string }
export interface DaysYearDay { day: string; /** 0 to 1 of a usual day of theirs. */ share: number; says: string }
export interface YourDaysProps {
  label: string
  /** "3 h 12 min" and "today, since 8:41". */ now: { big: string; line: string }
  week: DaysWeekDay[]; weekSays?: string
  /** Oldest first, from a Monday. */ year: DaysYearDay[]; months: { at: number; name: string }[]; yearLabel: string
  /** What the line over the year says while no day is under the finger: the best stretch. */ rest: ReactNode
  /** Said by the press that opens the year, where there is little room, and what is in it in a few words. Without it the year is there. */ fold?: { title: string; says?: string }
  /** Who sees this, and the switch for it. */ seen?: ReactNode
}
export function YourDays({ label, now, week, weekSays, year, months, yearLabel, rest, fold, seen }: YourDaysProps) {
  const [open, setOpen] = useState(false), id = useId()
  const most = Math.max(60, ...week.map((one) => Math.max(one.minutes ?? 0, one.usual ?? 0))), known = week.some((one) => one.usual !== null)
  return (
    <div className="bos-days" role="group" aria-label={label}>
      <p className="bos-days-now"><b>{now.big}</b><span>{now.line}</span></p>
      <div className="bos-days-week">
        <ol>{week.map((one) => <li key={one.day} data-today={one.today ? '' : undefined} aria-label={one.says} title={one.says}>
          <span className="bos-days-bar">{one.usual !== null ? <i style={{ blockSize: `${(one.usual / most) * 100}%` }} /> : null}{one.minutes ? <b style={{ blockSize: `max(4px, ${(one.minutes / most) * 100}%)` }} /> : null}</span>
          <small aria-hidden="true">{one.name}</small></li>)}</ol>
        {known && weekSays ? <p className="bos-days-key"><i />{weekSays}</p> : null}
      </div>
      {fold ? <button type="button" className="bos-days-fold" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><ChevronRight aria-hidden="true" /><span>{fold.title}</span>{fold.says && !open ? <small>{fold.says}</small> : null}</button> : null}
      {!fold || open ? <YearSquares id={id} year={year} months={months} label={yearLabel} rest={rest} /> : null}
      {seen ? <div className="bos-days-seen">{seen}</div> : null}
    </div>
  )
}
/** Four steps up to a usual day of theirs: a short one, half of one, nearly one, one. A longer day looks like a usual one. */
const stepOf = (share: number) => (share <= 0 ? undefined : share < .35 ? 1 : share < .65 ? 2 : share < .9 ? 3 : 4)
/** So many weeks stand on a phone. The same number is in days.css. */
const HALF = 27
/** A year of days, a column for each week. The finger, the pointer or the arrow keys pick one and the line above says what it was. */
export function YearSquares({ id, year, months, label, rest }: { id?: string; year: DaysYearDay[]; months: { at: number; name: string }[]; label: string; rest: ReactNode }) {
  const grid = useRef<HTMLDivElement>(null), [at, setAt] = useState<number | null>(null), weeks = Math.ceil(year.length / 7), one = at === null ? undefined : year[at]
  const under = (event: PointerEvent) => { const box = grid.current!.getBoundingClientRect(), week = Math.floor(((event.clientX - box.left) / box.width) * weeks), day = Math.floor(((event.clientY - box.top) / box.height) * 7), n = Math.min(weeks - 1, Math.max(0, week)) * 7 + Math.min(6, Math.max(0, day)); setAt(Math.min(year.length - 1, n)) }
  const key = (event: KeyboardEvent) => { const by = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key]; if (by === undefined) { if (event.key === 'Escape') setAt(null); return } event.preventDefault(); setAt((was) => Math.min(year.length - 1, Math.max(0, (was ?? year.length - 1) + (was === null ? 0 : by)))) }
  // The squares are drawn once; only the ring moves with the finger.
  const squares = useMemo(() => year.map((each) => <i key={each.day} data-n={stepOf(each.share)} />), [year])
  return (
    <div id={id} className="bos-days-year">
      <p className="bos-days-says" aria-live="polite">{one ? one.says : rest}</p>
      <div className="bos-days-wide" style={{ '--weeks': weeks } as never}>
        <div ref={grid} className="bos-days-grid" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={year.length - 1} aria-valuenow={at ?? year.length - 1} aria-valuetext={one?.says ?? label} onPointerDown={under} onPointerMove={under} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
          {squares}{at !== null ? <u style={{ gridColumn: Math.floor(at / 7) + 1, gridRow: (at % 7) + 1 }} /> : null}
        </div>
        <div className="bos-days-months" aria-hidden="true">{months.map((month) => { const week = Math.floor(month.at / 7); return <span key={month.at} data-half={week >= weeks - HALF ? '' : undefined} style={{ gridColumnStart: week + 1 }}>{month.name}</span> })}</div>
      </div>
    </div>
  )
}
