// origin: siso build. Days as hours: a week, one day, or people beside each other. Drag to move, pull the lower edge to lengthen, drag
// over an empty place to begin something; the arrow keys do the same, with Shift for the length.
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { TONE } from '../base/glyph.tsx'
import { clock, clockSpan, dayStart, words } from '../base/words.ts'
import { daysOn } from '../time/hours.ts'
import { Item, type DayItem } from './days.tsx'
import { grip, stayWith, useOpensAt } from './hands.ts'
import { bars, columns, endOf, isLong } from './lay.ts'
import { elapsed, instant, minutesIn } from './day-grid.ts'
import { say } from './say.ts'
import './calendar.css'

const useT = words({ add: 'Add on', all: 'All day', more: 'more', fewer: 'Fewer', long: 'Pull to change how long it is' }, { add: 'Thêm vào', all: 'Cả ngày', more: 'nữa', fewer: 'Thu gọn', long: 'Kéo để đổi độ dài' })
export interface Column { key: string; day: number; head: ReactNode; items: DayItem[]; /** Nobody works: away, a day off. */ off?: string; rest?: boolean; /** Its own hours, where they are not those of the house. */ work?: { from: number; until: number } }
interface Aim { id: string; key?: string; start: number; end: number }
const STEP = 15, /** As many lines of whole days as are read at a glance; one more only when that is the last. */ LINES = 3
const minuteOf = (at: number) => { const one = new Date(at); return one.getHours() * 60 + one.getMinutes() }
/** That minute of a day on the clock, whatever the clocks did in the night. */
const minuteOn = (day: number, minute: number) => { const one = new Date(day); one.setHours(0, minute, 0, 0); return one.getTime() }
const daysBetween = (a: number, z: number) => Math.round((dayStart(z) - dayStart(a)) / 86_400_000)

export function Hours({ columns: own, work, onMove, onAdd, days = true, across, opens, tall: high = 54, lasts, press, bare, onOverDay }: { onOverDay?: (day?:number)=>void; columns: Column[]; work: { from: number; until: number }; onMove?: (id: string, start: number, end: number, key?: string) => void; onAdd?: (start: number, end: number, all: boolean, key: string) => void; /** The columns are days, one after the other. */ days?: boolean; /** One day, a column for each person or room: what is held can be put into another one. An item has an id of its own in every column. */ across?: boolean; /** The hour it stands at when it opens. */ opens?: number; /** How many pixels an hour is, where the things in it are short. */ tall?: number; /** How long a thing takes is said elsewhere: its lower edge does not move. */ lasts?: boolean; /** So many minutes for one that begins with a press. */ press?: number; /** One day beside something else: no head. */ bare?: boolean }) {
  const t = useT(), now = useNow(60_000), page = useOpensAt(Math.max(0, opens ?? work.from - 1.25)), grid = useRef<HTMLDivElement>(null), [aim, setAim] = useState<Aim | null>(null), [open, setOpen] = useState(false), today = dayStart(now)
  const single = own.length === 1, base = own[0]?.day ?? today, span = single ? minutesIn(base) : 1440
  const position = (at:number) => single ? elapsed(base,at) : minuteOf(at)
  const timeAt = (day:number, minute:number) => single ? instant(day,minute) : minuteOn(day,minute)
  const moved = (one: DayItem): DayItem => (aim?.id === one.id ? { ...one, start: aim.start, end: aim.end } : one)
  const under = (x: number, y: number) => { const all = [...(grid.current?.querySelectorAll<HTMLElement>('[data-col]') ?? [])], n = Math.max(0, all.findIndex((one, at) => x < one.getBoundingClientRect().right || at === all.length - 1)), box = all[n]!.getBoundingClientRect(); return { column: own[n]!, minute: Math.max(0, Math.min(span, (y - box.top) / box.height * span)) } }
  const snap = (minute: number) => Math.round(minute / STEP) * STEP
  const take = (item: DayItem, edge?: boolean) => (event: PointerEvent<HTMLElement>) => {
    event.stopPropagation()
    if (!onMove || item.fixed) return
    const first = under(event.clientX, event.clientY), length = (item.end ?? endOf(item)) - item.start, grab = first.minute - position(item.start) + (!single && daysBetween(first.column.day, item.start) < 0 ? 1440 : 0)
    const edgeOffset = onOverDay && edge ? first.minute - position(endOf(item)) : 0
    let to: Aim | null = null, last = edge ? endOf(item) : item.start
    const clear = () => { setAim(null); onOverDay?.() }
    grip(event, {
      onHold: () => setAim({id:item.id,start:item.start,end:endOf(item)}),
      onMove: ({ x, y }) => {
        const target = !edge && onOverDay ? document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-on-day]') : null
        const over = target ? Number(target.dataset.onDay) : undefined
        onOverDay?.(over)
        const { column, minute } = under(x, y)
        if (over !== undefined) {
          const start = daysOn(item.start,daysBetween(base,over))
          to = {id:item.id,start,end:start+length}
        } else if (edge) { const end = timeAt(column.day, snap(minute - edgeOffset)); to = { id: item.id, start: item.start, end: Math.max(item.start + STEP * 60_000, end) } }
        else { const start = timeAt(days ? column.day : dayStart(item.start), single ? snap(minute - grab) : Math.max(-720, snap(minute - grab))); to = { id: item.id, start, end: start + length, ...(across ? { key: column.key } : {}) } }
        const next = edge ? to.end : to.start
        if (next !== last && event.pointerType === 'touch') navigator.vibrate?.(6)
        last = next
        setAim(to)
      },
      onDrop: () => { clear(); if (to && (to.start !== item.start || to.end !== (item.end ?? endOf(item)) || (to.key && to.key !== first.column.key))) onMove(item.id, to.start, to.end, to.key) }, onStop: clear,
    })
  }
  const takeLong = (item: DayItem, edge?: boolean) => (event: PointerEvent<HTMLElement>) => {
    event.stopPropagation()
    if (!onMove || item.fixed) return
    const first = under(event.clientX, event.clientY).column.day; let by = 0
    const end = item.end ?? daysOn(item.start, 1)
    grip(event, { onMove: ({ x, y }) => { by = daysBetween(first, under(x, y).column.day); setAim({ id: item.id, start: edge ? item.start : daysOn(item.start, by), end: edge ? Math.max(daysOn(item.start, 1), daysOn(end, by)) : daysOn(end, by) }) }, onDrop: () => { setAim(null); if (by) onMove(item.id, edge ? item.start : daysOn(item.start, by), edge ? Math.max(daysOn(item.start, 1), daysOn(end, by)) : daysOn(end, by)) }, onStop: () => setAim(null) })
  }
  const begin = (column: Column) => (event: PointerEvent<HTMLElement>) => {
    if (!onAdd || event.target !== event.currentTarget) return
    const from = Math.floor(under(event.clientX, event.clientY).minute / STEP) * STEP; let to = { id: 'new', key: column.key, start: timeAt(column.day, from), end: timeAt(column.day, from + (press ?? 60)) }
    let last = from
    grip(event, { onHold: () => setAim(to), onMove: ({ x, y }) => { const at = snap(under(x, y).minute)
      if (at !== last && event.pointerType === 'touch') navigator.vibrate?.(6)
      last = at
      to = { ...to, start: timeAt(column.day, Math.min(from, at)), end: timeAt(column.day, Math.max(from + STEP, at)) }; setAim(to) }, onDrop: () => { setAim(null); onAdd(to.start, to.end, false, column.key) }, onStop: () => setAim(null) })
  }
  const nudge = (item: DayItem, column?: Column) => (event: KeyboardEvent<HTMLElement>) => {
    const down = { ArrowUp: -STEP, ArrowDown: STEP }[event.key], side = { ArrowLeft: -1, ArrowRight: 1 }[event.key], end = item.end ?? endOf(item)
    if ((!down && !side) || !onMove || item.fixed || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    if (across && column && side) { const next = own[own.indexOf(column) + side]; if (next && !next.off) { onMove(item.id, item.start, end, next.key); stayWith(page.current, item.id) } return }
    const by = (at: number) => (isLong(item) ? daysOn(at, side ?? 0) : side ? daysOn(at, side) : at + down! * 60_000)
    if (isLong(item) && down) return
    if (event.shiftKey) { const next = by(end); if (next > item.start && !lasts) onMove(item.id, item.start, next) } else onMove(item.id, by(item.start), by(end))
    stayWith(onOverDay ? page.current?.closest<HTMLElement>('.ws-calendar') ?? null : page.current, item.id)
  }
  const midnights = days ? [...own.map((one) => one.day), daysOn(own.at(-1)!.day, 1)] : [], long = days ? bars([...new Map(own.flatMap((one) => one.items).filter(isLong).map((one) => [one.id, moved(one)])).values()], midnights) : []
  const lines = Math.max(0, ...long.map((one) => one.level + 1)), short = lines > LINES + 1 && !open && !aim, on = short ? long.filter((one) => one.level < LINES) : long, off = own.map((__, n) => (short ? long.filter((one) => one.level >= LINES && one.from <= n && one.from + one.days > n).length : 0))
  return (
    <div className="ws-hour-rail" ref={page} data-scroll="" data-bare={bare || undefined} data-across={across || undefined} data-many={own.length} style={{ '--days': own.length, ...(high === 54 ? {} : { '--hour': `${high}px` }) } as object}>
      {bare && !long.length ? null : <header>{bare ? null : <div className="ws-hours-heads"><i />{own.map((one) => <div key={one.key} data-today={one.day === today || undefined} data-rest={one.rest || undefined}>{one.head}</div>)}</div>}
        {long.length || !days ? <div className="ws-hours-long" data-lines={lines > 2 && !open ? 'one' : undefined} data-empty={(!days && !own.some((one) => one.items.some((item) => isLong(item) && item.start < daysOn(one.day, 1) && endOf(item) > one.day))) || undefined}><i>{t.all}</i>{days ? on.map((one) => <div key={one.item.id} data-held={aim?.id === one.item.id || undefined} style={{ gridColumn: `${one.from + 2} / span ${one.days}`, gridRow: one.level + 1 }}><Item item={one.item} before={one.before} after={one.after} onPointerDown={takeLong(one.item)} onKeyDown={nudge(one.item)} />{one.after || one.item.fixed || one.item.point || !onMove ? null : <s aria-hidden="true" onPointerDown={takeLong(one.item, true)} />}</div>) : own.map((one, n) => <div key={one.key} style={{ gridColumn: n + 2 }}>{one.items.filter((item) => isLong(item) && item.start < daysOn(one.day, 1) && endOf(item) > one.day).map((item) => <Item key={item.id} item={item} />)}</div>)}{off.map((many, n) => (many ? <button key={n} type="button" className="ws-hours-more" style={{ gridColumn: n + 2, gridRow: LINES + 1 }} onClick={() => setOpen(true)}>+{many}<span> {t.more}</span></button> : null))}{open && lines > LINES + 1 ? <button type="button" className="ws-hours-more" style={{ gridColumn: 1, gridRow: lines + 1 }} onClick={() => setOpen(false)}>{t.fewer}</button> : null}</div> : null}</header>}
      <div className="ws-hours-grid" data-hours="" ref={grid} style={{ '--from': work.from, '--until': work.until, blockSize: 'calc(var(--hour) * ' + span / 60 + ')' } as object}>
        {aim && single && <output className="ws-grab-time" style={{top: Math.max(0,position(aim.start)) / span * 100 + '%'}}>{clockSpan(aim.start,aim.end)}</output>}
        <ol aria-hidden="true" style={{gridTemplateRows:'repeat(' + (Math.ceil(span/60)-1) + ',var(--hour))'}}>{Array.from({ length: Math.ceil(span/60)-1 }, (_, n) => <li key={n}>{clock(timeAt(base, (n + 1) * 60)).replace(':00 ', ' ')}</li>)}</ol>
        {own.map((column) => {
          const end = daysOn(column.day, 1), timed = column.items.filter((one) => !isLong(one)), item = aim && (days || (across && (!aim.key || aim.key === column.key))) ? own.flatMap((one) => one.items).find((one) => one.id === aim.id && !isLong(one)) : undefined
          // What is held stands in the column it is over, not in the one it came from.
          const all = [...timed.filter((one) => one.id !== (across ? aim?.id : item?.id)), ...(item ? [item] : []), ...(aim?.id === 'new' && aim.key === column.key ? [{ id: 'new', title: '', start: aim.start, end: aim.end, tone: 'action' as const }] : [])].map(moved).filter((one) => one.start < end && endOf(one) > column.day), side = columns(all)
          return (
            <div key={column.key} data-col="" data-today={column.day === today || undefined} data-rest={column.rest || undefined} data-off={column.off ? '' : undefined} style={column.work ? { '--from': column.work.from, '--until': column.work.until } as object : undefined} onPointerDown={begin(column)} onClick={(event) => { if (event.target === event.currentTarget && onAdd) { const start = timeAt(column.day, Math.floor(under(event.clientX, event.clientY).minute / 30) * 30); onAdd(start, start + (press ?? 60) * 60_000, false, column.key) } }}>
              {column.off ? <em>{column.off}</em> : null}
              {onAdd ? <button type="button" className="sr-only" onClick={() => { const start = minuteOn(column.day, work.from * 60); onAdd(start, start + 3_600_000, false, column.key) }}>{t.add} {say(column.day, { day: 'numeric', month: 'long' })}</button> : null}
              {all.map((one) => { const { at, of, wide } = side.get(one.id)!, top = one.start < column.day ? 0 : position(one.start), stop = endOf(one) >= end ? span : position(endOf(one)), tall = Math.max(STEP, stop - top), left = at / of, room = Math.min(1 - left, wide / of * (of > 3 && at + wide < of ? 1.55 : 1)); return (
                <div key={one.id} className="ws-hours-item" data-held={aim?.id === one.id || undefined} data-tall={tall * high < 2280 ? 's' : tall * high < 3240 ? 'm' : tall * high < 4320 ? 'h' : 'l'} data-long={tall * high >= 5940 || undefined} data-tight={of > 2 || undefined} data-from={one.start < column.day || undefined} data-until={endOf(one) > end || undefined} data-past={endOf(one) <= now || undefined} style={{ insetBlockStart: `${top / span * 100}%`, blockSize: `${Math.min(tall, span - top) / span * 100}%`, insetInlineStart: `${left * 100}%`, inlineSize: `${room * 100}%`, zIndex: at + 2 }}>
                  {(one.around ?? ((card) => card))(<Card item={one} fresh={one.id === 'new' || aim?.id === one.id} onPointerDown={take(one)} onKeyDown={nudge(one, column)} />)}
                  {onMove && !lasts && !one.fixed && !one.point && endOf(one) <= end ? <s aria-hidden="true" title={t.long} onPointerDown={take(one, true)} /> : null}
                </div>) })}
              {onOverDay && column.day === today && <time className="ws-now-clock" style={{top:position(now)/span*100+'%'}}>{clock(now)}</time>}
              {column.day === today ? <hr style={{ insetBlockStart: `${position(now) / span * 100}%` }} /> : null}
            </div>)
        })}
      </div>
    </div>
  )
}
function Card({ item, fresh, ...rest }: { item: DayItem; fresh?: boolean; onPointerDown: (event: PointerEvent<HTMLElement>) => void; onKeyDown: (event: KeyboardEvent<HTMLElement>) => void }) {
  const times = item.end ? clockSpan(item.start, item.end) : clock(item.start), inner = <><b>{item.private ? <Lock aria-hidden="true" /> : null}{item.title}</b><time>{fresh || !item.line ? times : clock(item.start)}{item.line && !fresh ? <span>{item.line}</span> : null}</time>{item.faces}</>, common = { className: 'ws-hour', 'aria-label': item.title + ' · ' + times, 'data-id': item.id, draggable: false, style: TONE[item.tone], title: `${item.title}\n${times}${item.line ? `\n${item.line}` : ''}`, 'data-asked': item.asked || undefined, 'data-no': item.no || undefined, 'data-clash': item.clash || undefined, ...rest }
  return item.href ? <a {...common} href={item.href}>{inner}</a> : item.onOpen ? <button {...common} type="button" onClick={item.onOpen}>{inner}</button> : <div {...common} role="group">{inner}</div>
}
