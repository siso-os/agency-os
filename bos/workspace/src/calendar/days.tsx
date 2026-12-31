// origin: siso build. The head of a calendar and a month of days, for the calendar and for any table with a date. What takes several
// days is one bar. Drag it to another day; press or drag over empty days to begin something there.
import { useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import type { Tone } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { Pop } from '../base/pop.tsx'
import { clock, dayStart, words } from '../base/words.ts'
import { daysOn, mondayOf } from '../time/hours.ts'
import { grip } from './hands.ts'
import { bars, isLong } from './lay.ts'
import { say } from './say.ts'
import { lastMoment } from './times.ts'

const useT = words({ today: 'Today', back: 'Back', on: 'Forward', more: 'more', add: 'Add on' }, { today: 'Hôm nay', back: 'Trước', on: 'Sau', more: 'nữa', add: 'Thêm vào' })
export interface DayItem { id: string; title: string; start: number; end?: number; /** Without an hour: a due date, a day off. */ all?: boolean; tone: Tone; mark?: ReactNode; href?: string; onOpen?: () => void
  line?: string; faces?: ReactNode; /** Asked, and you have not said. */ asked?: boolean; no?: boolean; private?: boolean; /** It stays where it is. */ fixed?: boolean; /** Around its card: what opens at it. */ around?: (card: ReactElement) => ReactNode; /** Another one is at the same time where only one can be. */ clash?: boolean; /** A day and no length: a due date. */ point?: boolean }
interface DaysProps { items: DayItem[]; at: number; onMove?: (id: string, start: number) => void; onAdd?: (start: number, all: boolean, end?: number) => void; /** It has the whole height of the page. */ tall?: boolean }

export function DaysHead({ at, onAt, by, children }: { at: number; onAt: (at: number) => void; by: 'month' | 'week' | 'day'; children?: ReactNode }) {
  const t = useT(), step = (n: number) => { if (by !== 'month') return onAt(daysOn(at, by === 'week' ? n * 7 : n)); const day = new Date(at); day.setDate(1); day.setMonth(day.getMonth() + n); onAt(day.getTime()) }
  return <div className="ws-days-head"><h2>{by === 'day' ? say(at, { day: 'numeric', month: 'long' }) : say(at, { month: 'long' })} <span data-now={by !== 'day' && new Date(at).getFullYear() === new Date().getFullYear() ? '' : undefined}>{by === 'day' ? say(at, { weekday: 'long' }) : new Date(at).getFullYear()}</span></h2><div className="ws-step"><button type="button" aria-label={t.back} onClick={() => step(-1)}><ChevronLeft aria-hidden="true" /></button><button type="button" data-day={new Date().getDate()} onClick={() => onAt(Date.now())}><span>{t.today}</span></button><button type="button" aria-label={t.on} onClick={() => step(1)}><ChevronRight aria-hidden="true" /></button></div>{children}</div>
}
const looks = (item: DayItem) => ({ 'data-all': isLong(item) || undefined, 'data-asked': item.asked || undefined, 'data-no': item.no || undefined, style: TONE[item.tone], title: item.title })
/** One item as a line. */
export function Item({ item, before, after, ...rest }: { item: DayItem; before?: boolean; after?: boolean; onPointerDown?: (event: React.PointerEvent<HTMLElement>) => void; onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void }) {
  const inner = <>{isLong(item) ? null : <time>{clock(item.start)}</time>}{item.private ? <Lock aria-hidden="true" /> : item.mark}<span>{item.title}</span></>, common = { className: 'ws-day-item', 'data-before': before || undefined, 'data-after': after || undefined, draggable: false, ...looks(item), ...rest }
  return item.href ? <a {...common} href={item.href}>{inner}</a> : item.onOpen ? <button {...common} type="button" onClick={item.onOpen}>{inner}</button> : <div {...common}>{inner}</div>
}
export function Month({ items, at, onMove, onAdd, tall }: DaysProps) {
  const t = useT(), now = dayStart(useNow(60_000)), first = new Date(at); first.setDate(1)
  const from = mondayOf(first.getTime()), weeks = Math.ceil((new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate() + ((first.getDay() + 6) % 7)) / 7), days = Array.from({ length: weeks * 7 + 1 }, (_, n) => daysOn(from, n)), most = tall ? Math.max(2, Math.floor(((innerHeight - 200) / weeks - 36) / 24)) : 4
  const page = useRef<HTMLDivElement>(null), [held, setHeld] = useState<{ id: string; days: number } | null>(null), [fresh, setFresh] = useState<[number, number] | null>(null)
  const dayAt = (x: number, y: number) => { const cells = page.current?.querySelectorAll<HTMLElement>('[data-day]') ?? []; for (const cell of cells) { const box = cell.getBoundingClientRect(); if (x >= box.left && x < box.right && y >= box.top && y < box.bottom) return Number(cell.dataset.day) } return undefined }
  const shown = useMemo(() => (held ? items.map((one) => (one.id === held.id ? { ...one, start: daysOn(one.start, held.days), end: one.end === undefined ? undefined : daysOn(one.end, held.days) } : one)) : items), [items, held])
  const take = (item: DayItem) => (event: React.PointerEvent<HTMLElement>) => {
    const begin = dayAt(event.clientX, event.clientY)
    if (!onMove || item.fixed || begin === undefined) return
    let by = 0
    grip(event, { onMove: ({ x, y }) => { const day = dayAt(x, y); if (day === undefined) return; by = Math.round((day - begin) / 86_400_000); setHeld({ id: item.id, days: by }) }, onDrop: () => { setHeld(null); if (by) onMove(item.id, daysOn(item.start, by)) }, onStop: () => setHeld(null) })
  }
  const nudge = (item: DayItem) => (event: KeyboardEvent<HTMLElement>) => { const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]; if (by && onMove && !item.fixed) { event.preventDefault(); onMove(item.id, daysOn(item.start, by)) } }
  const begin = (day: number) => (event: React.PointerEvent<HTMLElement>) => { if (!onAdd || event.pointerType !== 'mouse') return; let span: [number, number] = [day, day]; grip(event, { onMove: ({ x, y }) => { const to = dayAt(x, y); if (to !== undefined) { span = [Math.min(day, to), Math.max(day, to)]; setFresh(span) } }, onDrop: () => { setFresh(null); onAdd(span[0], true, daysOn(span[1], 1)) }, onStop: () => setFresh(null) }) }
  return (
    <div className="ws-month" role="grid" ref={page} style={{ '--weeks': weeks, '--most': most } as object}>
      <div role="row">{days.slice(0, 7).map((day) => <span key={day} role="columnheader">{say(day, { weekday: 'short' })}</span>)}</div>
      {Array.from({ length: weeks }, (_, week) => { const own = days.slice(week * 7, week * 7 + 8), all = bars(shown, own), on = (n: number) => all.filter((one) => one.from <= n && one.from + one.days > n), full = own.slice(0, 7).map((__, n) => on(n).some((one) => one.level >= most)), hides = (one: (typeof all)[number]) => one.level >= most - 1 && full.slice(one.from, one.from + one.days).some(Boolean); return (
        <div role="row" key={week}>
          {own.slice(0, 7).map((day, n) => { const hidden = on(n).filter(hides); return (
            <div role="gridcell" key={day} data-day={day} data-out={new Date(day).getMonth() !== first.getMonth() || undefined} data-today={day === now || undefined} data-rest={n > 4 || undefined} data-over={(fresh && day >= fresh[0] && day <= fresh[1]) || undefined} style={{ gridColumn: n + 1 }} onPointerDown={begin(day)} onClick={(event) => { if (event.target === event.currentTarget) onAdd?.(day, true) }}>
              {onAdd ? <button type="button" className="ws-day-n" aria-label={`${t.add} ${say(day, { day: 'numeric', month: 'long' })}`} onClick={() => onAdd(day, true)}>{new Date(day).getDate()}</button> : <span className="ws-day-n">{new Date(day).getDate()}</span>}
              {hidden.length ? <Pop label={say(day, { day: 'numeric', month: 'long' })} className="ws-day-all" trigger={<button type="button" className="ws-day-more" onPointerDown={(event) => event.stopPropagation()}>+{hidden.length}<span> {t.more}</span></button>}><b>{say(day, { weekday: 'long', day: 'numeric' })}</b>{on(n).map((one) => <Item key={one.item.id} item={one.item} />)}</Pop> : null}
            </div>) })}
          {all.filter((one) => !hides(one)).map((one) => <div key={one.item.id} className="ws-month-bar" data-held={held?.id === one.item.id || undefined} style={{ gridColumn: `${one.from + 1} / span ${one.days}`, gridRow: one.level + 2 }}><Item item={one.item} before={one.before} after={one.after} onPointerDown={take(one.item)} onKeyDown={nudge(one.item)} /></div>)}
        </div>) })}
    </div>
  )
}
/** Everything on one day, from the first. */
export const onDay = (items: DayItem[], day: number) => items.filter((one) => one.start < daysOn(day, 1) && Math.max(one.start, lastMoment(one)) >= day).sort((a, z) => Number(isLong(z)) - Number(isLong(a)) || a.start - z.start)
