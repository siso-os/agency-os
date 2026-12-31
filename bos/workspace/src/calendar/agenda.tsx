// origin: siso build. The calendar on a phone: a strip of days on top and one day after the other under it. Press and hold something, then
// let it go on another day.
import { useRef, useState, type HTMLAttributes, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Lock } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { TONE } from '../base/glyph.tsx'
import { clock, dayStart, words } from '../base/words.ts'
import { daysOn, mondayOf } from '../time/hours.ts'
import { onDay, type DayItem } from './days.tsx'
import { swipe } from './day-grid.ts'
import { grip } from './hands.ts'
import { isLong } from './lay.ts'
import { say } from './say.ts'

const useT = words({ today: 'Today', tomorrow: 'Tomorrow', free: 'Nothing', now: 'Now', next: 'Two more weeks' }, { today: 'Hôm nay', tomorrow: 'Ngày mai', free: 'Trống', now: 'Bây giờ', next: 'Hai tuần nữa' })
export function Agenda({ items, at, onAt, onMove, firstStatus }: { firstStatus?: React.ReactNode; items: DayItem[]; at: number; onAt: (at: number) => void; onMove: (id: string, start: number) => void }) {
  const t = useT(), now = useNow(60_000), today = dayStart(now), first = dayStart(at), page = useRef<HTMLDivElement>(null), [held, setHeld] = useState<{ id: string; title: string; x: number; y: number; over?: number } | null>(null)
  const gesture = useDaySwipe(first,onAt)
  const list = Array.from({ length: 14 }, (_, n) => daysOn(first, n)).filter((day) => day === first || day === today || onDay(items, day).length)
  const take = (item: DayItem, day: number) => (event: PointerEvent<HTMLElement>) => {
    if (item.fixed) return
    let over: number | undefined
    const under = (x: number, y: number) => { for (const one of page.current?.querySelectorAll<HTMLElement>('[data-on-day]') ?? []) { const box = one.getBoundingClientRect(); if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return Number(one.dataset.onDay) } return undefined }
    grip(event, { onHold: () => setHeld({ id: item.id, title: item.title, x: event.clientX, y: event.clientY }), onMove: ({ x, y }) => { over = under(x, y); setHeld({ id: item.id, title: item.title, x, y, over }) }, onDrop: () => { setHeld(null); const by = over === undefined ? 0 : Math.round((over - day) / 86_400_000); if (by) onMove(item.id, daysOn(item.start, by)) }, onStop: () => setHeld(null) })
  }
  return (
    <div className="ws-agenda" ref={page} {...gesture}>
      <DateStrip items={items} at={at} onAt={onAt} over={held?.over} />
      <div className="ws-agenda-days" data-scroll="">{list.map((day) => { const some = onDay(items, day); return (
        <section key={day} data-on-day={day} data-over={held?.over === day || undefined}><h3>{day === today ? t.today : day === daysOn(today, 1) ? t.tomorrow : say(day, { weekday: 'long' })}<span>{say(day, { day: 'numeric', month: 'long' })}</span></h3>
          {some.length ? <ul>{some.map((one) => { const on = !isLong(one) && one.start <= now && (one.end ?? one.start) > now, body = <><b>{one.private ? <Lock aria-hidden="true" /> : one.mark}{one.title}</b>{on || one.line ? <span>{on ? `${t.now}${one.line ? ' · ' : ''}` : ''}{one.line}</span> : null}</>; return <li key={one.id} data-held={held?.id === one.id || undefined} data-on={on || undefined} data-past={(!isLong(one) && (one.end ?? one.start) <= now) || undefined} data-asked={one.asked || undefined} data-no={one.no || undefined} style={TONE[one.tone]} onPointerDown={take(one, day)}><time>{isLong(one) ? null : one.start < day ? <>…<small>{one.end ? clock(one.end) : ''}</small></> : <>{clock(one.start)}<small>{one.end ? clock(one.end) : ''}</small></>}</time>{one.href ? <a href={one.href} draggable={false}>{body}</a> : <div>{body}</div>}{one.faces}</li> })}</ul> : day === first && firstStatus ? firstStatus : <p>{t.free}</p>}
        </section>) })}<button type="button" className="ws-quiet" onClick={() => onAt(daysOn(first, 14))}>{t.next}</button></div>
      {held ? createPortal(<div className="ws-ghost" style={{ translate: `${Math.min(held.x - 60, innerWidth - 256)}px ${held.y - 64}px` }}>{held.title}</div>, document.body) : null}
    </div>
  )
}

export function DateStrip({items, at, onAt, over}: {items: DayItem[]; at: number; onAt: (day:number)=>void; over?:number}) {
  const today = dayStart(useNow(60_000)), first = dayStart(at)
  return <ol className="ws-strip">{Array.from({ length: 7 }, (_, n) => daysOn(mondayOf(at), n)).map((day) => { const some = onDay(items, day); return <li key={day}><button type="button" data-on-day={day} data-today={day === today || undefined} data-over={over === day || undefined} aria-pressed={day === first} aria-label={say(day, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => onAt(day)}><span>{say(day, { weekday: 'narrow' })}</span><b>{new Date(day).getDate()}</b><i aria-hidden="true">{some.slice(0, 3).map((one) => <i key={one.id} style={TONE[one.tone]} />)}</i></button></li> })}</ol>
}

export function useDaySwipe(day:number,onAt:(day:number)=>void):HTMLAttributes<HTMLDivElement> {
  const start = useRef<{x:number;y:number} | null>(null)
  return {
    onTouchStart(e) {
      const point = e.touches[0]!
      start.current = e.touches.length === 1 ? {x:point.clientX,y:point.clientY} : null
    },
    onTouchMove() { if (document.body.dataset.held !== undefined) start.current = null },
    onTouchCancel() { start.current = null },
    onTouchEnd(e) {
      const from = start.current, point = e.changedTouches[0]!
      start.current = null
      if (!from) return
      const by = swipe(point.clientX - from.x,point.clientY - from.y)
      if (by) onAt(daysOn(day, by))
    },
  }
}
