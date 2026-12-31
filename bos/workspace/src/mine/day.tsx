// origin: siso build. My day: all with my name on it, out of every table, page and checklist, with the hours of the day beside it. Drag
// to put in order, onto another heap for another day, or onto an hour to keep that hour for it.
import { lazy, Suspense, useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CalendarClock, CalendarDays, Check, ChevronDown, Hourglass, ListTree, Repeat as Again, Undo2 } from 'lucide-react'
import { DateBox } from '@siso-blocks/bos/ui'
import { Fold, SwipeRow, useAfter, useMedia, useNow } from '@siso-blocks/bos'
import { asksAre } from '../asks-late.ts'
import * as whole from '../asks.ts'
import { AtWork, NeedRow } from '../home/asks.tsx'
import { Missing } from '../home/first.tsx'
import { HAND, useStill } from '../home/api.ts'
import { useHas } from '../modules.tsx'
import { useQuietSince } from '../base/reading.ts'
import { Unread } from '../base/reading.tsx'
import { rowsInHand } from './busy.ts'
import { late } from '../base/late.ts'
import { useAll, useBox, useHouse, useMe, useSaving } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { hrefOf, rowName } from '../base/links.ts'
import { Faces, Tag } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { clock, dayStart, daysTo, to, words } from '../base/words.ts'
import { grip } from '../calendar/hands.ts'
import { Hours } from '../calendar/hours.tsx'
import { change } from '../calendar/change.ts'
import { workOf as hoursOfHouse } from '../calendar/free.ts'
import { itemOf, useBusy } from '../calendar/parts.tsx'
import { say, upFirst } from '../calendar/say.ts'
import { dayAfter, timeBy, timesIn } from '../calendar/times.ts'
import { ComesBack, NotBefore, useComes } from '../tables/comes.tsx'
import { waitsUntil } from '../fields/comes.ts'
import { Bar } from '../tables/fields.tsx'
import { dayAt, dayKey, doneOf, isDone, list, optionOf } from '../fields/values.ts'
import { shiftItems } from '../rota/own.ts'
import { daysOn } from '../time/hours.ts'
import { type Leave, TaskRow, useReopen, useTaskRows } from './task-row.tsx'
import { PlanButton, usePlan } from './plan-button.tsx'
import { MoveAll, TaskTick, usePickedTasks } from './many.tsx'
import { pickOf, targetOf } from './plan.ts'
import { Jot } from './jot.tsx'
import { HEAPS, agendaOf, suggestions, canMove, dayFor, dayOf, giveHour, heapsOf, insideOf, lengthOf, moveTo, putBefore, tasksTable, whoOf, workOf, type Heap, type Work } from './work.ts'
import { staffOf } from './staff.ts'
import './mine.css'

asksAre(whole)
const WorkEnds = lazy(() => import('@siso-blocks/bos/cards').then(
  m => ({ default: m.WorkEnds }),
  () => ({ default: (props: import('@siso-blocks/bos/cards').WorkEndsProps) => <span>{'line' in props ? props.line : null}</span> }),
))
const reached = new WeakMap<object, string>()
const Team = late(() => import('./team.tsx'))
const useT = words(
  { late: 'Late', today: 'Today', week: 'This week', later: 'Later', none: 'No date', tomorrow: 'Tomorrow', next: 'Next week', day: 'Day', move: 'Another day', done: '{n} done today', more: '{n} more', allDay: 'All day', free: 'Nothing planned yet', due: 'Due', sync: 'Waiting to sync', word: 'Requests', every: 'Show all {n}', fewer: 'Show fewer', part: 'Add a part', back: 'Comes back', mine: 'Mine', team: 'My people', d: 'd', undo: 'Undo' },
  { late: 'Trễ', today: 'Hôm nay', week: 'Tuần này', later: 'Sau đó', none: 'Chưa có ngày', tomorrow: 'Ngày mai', next: 'Tuần sau', day: 'Ngày', move: 'Đổi ngày', done: 'Đã xong {n} việc hôm nay', more: 'Thêm {n} mục', allDay: 'Cả ngày', free: 'Chưa có kế hoạch', due: 'Hạn', sync: 'Chờ đồng bộ', word: 'Yêu cầu', every: 'Xem cả {n}', fewer: 'Thu gọn', part: 'Thêm việc nhỏ', back: 'Lặp lại', mine: 'Của tôi', team: 'Người của tôi', d: 'ngày', undo: 'Hoàn tác' },
)
export default function Mine({ path: [first] }: { path: string[] }) { const box = useBox(); return first === 'team' && staffOf(box, box.me).length ? <Team /> : <Day /> }
export function Turn({ at }: { at: 'mine' | 'team' }) { const box = useBox(), t = useT(); return staffOf(box, box.me).length ? <nav className="ws-two"><a href={to('day')} aria-current={at === 'mine' ? 'page' : undefined}>{t.mine}</a><a href={to('day', 'team')} aria-current={at === 'team' ? 'page' : undefined}>{t.team}</a></nav> : null }

type Over = { heap: Heap; before: string | null } | { hour: number }
interface Hold { one: Work; x: number; y: number; over?: Over }
const inside = (one: Element, x: number, y: number) => { const box = one.getBoundingClientRect(); return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom }
/** What is under the hand: a place in a heap, or a quarter of an hour. */
function overAt(x: number, y: number, key: string, today: number): Over | undefined {
  const day = document.querySelector('.ws-mine-hours [data-col]'), page = document.querySelector('.ws-mine-hours')
  if (day && page && inside(page, x, y)) { const box = day.getBoundingClientRect(), at = new Date(today); at.setHours(0, Math.max(0, Math.min(1425, Math.round((y - box.top) / box.height * 96) * 15)), 0, 0); return { hour: at.getTime() } }
  const heaps = [...document.querySelectorAll<HTMLElement>('.ws-my-day [data-heap]')], heap = heaps.find((one) => inside(one, x, y))
  if (!heap) return undefined
  const next = [...heap.querySelectorAll<HTMLElement>('[data-key]')].find((one) => { const box = one.getBoundingClientRect(); return one.dataset.key !== key && y < box.top + box.height / 2 })
  return { heap: heap.dataset.heap as Heap, before: next?.dataset.key ?? null }
}
function Day() {
  const box = useBox(), t = useT(), has = useHas(), me = useMe(), house = useHouse(), busy = useBusy(), saving = useSaving(), now = useNow(60_000), reopen = useReopen(), { show, leaving } = useTaskRows(), today = dayKey(now), first = dayStart(now), narrow = useMedia('(max-width: 900px)')
  const tables = useAll('table'), rows = useAll('row'), days = useAll('day'), docs = useAll('doc'), rounds = useAll('round'), lists = useAll('list'), [hold, setHold] = useState<Hold | null>(null)
  const jobs = useAll('job'), inHand = useMemo(() => rowsInHand(box), [box, jobs]), work = useMemo(() => workOf(box, me.id, now), [box, me.id, now, tables, rows, days, docs, rounds, lists]), heaps = heapsOf(work.filter((one) => !inHand.has(one.id)), today, me.sort, me.dayPlan)
  const completed = box.still ? [] : rows.filter((row) => { const table = !row.bin && (row.done ?? row.at) >= first ? box.one('table', row.table) : undefined, who = table && whoOf(table); return !!table && !!who && isDone(table, row) && list(row.values[who.id]).includes(me.id) }).sort((a, z) => (z.done ?? z.at) - (a.done ?? a.at)), done = completed.filter(row => !leaving.has(row.id)), left = heaps.get('late')!.length + heaps.get('today')!.length
  // The same list the bell and the first page count: what stands in the heaps below already is not shown twice.
  const [everyAsk, setEveryAsk] = useState(false), needs = useStill(), since = useQuietSince(), here = new Set(work.map((one) => one.id)), asks = needs.stands.filter((one) => !one.task && !here.has(one.id)), waiting = needs.yours.filter((one) => !one.task && !here.has(one.id))
  const times = timesIn(box, first, daysOn(first, 1)).filter((one) => one.people.includes(me.id)), duties = useAll('duty'), shifts = useMemo(() => shiftItems(box, me.id, first, daysOn(first, 1)), [box, me.id, first, duties])
  const [expanded, setExpanded] = useState(false)
  const agenda = agendaOf([
    ...times.map(one => ({ id: 'time-' + one.id, start: one.start, end: one.end, title: one.title, all: !!one.all, href: has('calendar') ? to('calendar', one.id) : undefined })),
    ...shifts.flatMap(one => {
      const told = box.one('duty', one.id)?.told
      return told ? [{ id: 'shift-' + one.id, start: told.start, end: told.end, title: one.name || one.title, all: false, href: has('rota') ? one.href : undefined }] : []
    }),
  ], now, expanded)
  const [moment, setMoment] = useState(false), stamp = me.id + '/' + today
  const main = useMemo(() => tasksTable(tables)?.id, [tables])
  useAfter(moment, 4200, () => setMoment(false))
  const last = (leave: Leave): Leave => (back, next) => {
    leave(back, next)
    if (left === 1 && reached.get(box) !== stamp && since === null) {
      reached.set(box, stamp)
      setMoment(true)
    }
  }
  const drop = (one: Work, over: Over | undefined) => {
    if (!over) return
    box.together(() => {
      if ('hour' in over) { giveHour(box, one, over.hour); if (canMove(one) && one.due !== today && !one.due) moveTo(box, { ...one, hour: undefined }, today); return }
      const same = heaps.get(over.heap)!.some(item => item.key === one.key)
      if (!same) { if (!canMove(one)) return; moveTo(box, one, dayFor(over.heap, today)) }
      const heap = over.heap === 'late' && !same ? 'today' : over.heap; putBefore(box, heaps.get(heap)!, one.key, heap === over.heap ? over.before : null)
    })
  }
  const take = (one: Work) => (event: PointerEvent<HTMLElement>) => {
    if ((event.target as Element).closest('button, input, .ws-jot')) return
    let over: Over | undefined
    grip(event, { onHold: () => setHold({ one, x: event.clientX, y: event.clientY }), onMove: ({ x, y }) => { over = overAt(x, y, one.key, first); setHold({ one, x, y, over }) }, onDrop: () => { setHold(null); drop(one, over) }, onStop: () => setHold(null) })
  }
  const keys = (one: Work, heap: Work[]) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key.toLowerCase() === 's' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.target === event.currentTarget) {
      const button = event.currentTarget.closest('li')?.querySelector<HTMLButtonElement>('.ds-plan')
      if (button) { event.preventDefault(); event.stopPropagation(); button.click() }
      return
    }
    const by = event.altKey ? { ArrowUp: -1, ArrowDown: 1 }[event.key] : undefined
    if (!by) return
    event.preventDefault(); const at = heap.findIndex((other) => other.key === one.key)
    if (by < 0 && at > 0) putBefore(box, heap, one.key, heap[at - 1]!.key); else if (by > 0 && at < heap.length - 1) putBefore(box, heap, one.key, heap[at + 2]?.key ?? null)
  }
  const over = hold?.over, aim = over && 'hour' in over ? [{ id: 'aim', title: hold!.one.title, start: over.hour, end: over.hour + (Math.min(480, lengthOf(hold!.one)) || 60) * 60_000, tone: 'action' as const }] : []
  const empty = !heaps.get('today')!.length && !leaving.size && !completed.length && since === null && !box.still
  const options = empty ? suggestions(heaps, today) : []
  const suggested = new Set(options.map(one => one.key))
  const picks = usePickedTasks(useMemo(() => [...heaps.values()].flat(), [work, inHand, today, me.sort, me.dayPlan]), today)
  const group = (heap: Heap) => { const own = heaps.get(heap)!.filter(one => !suggested.has(one.key)), shown = show(own, heap); return shown.length || heap === 'today' || (hold && canMove(hold.one) && heap !== 'late') ? (
          <section key={heap} data-heap={heap} data-over={(over && 'heap' in over && over.heap === heap && !own.some(item => item.key === hold!.one.key) && canMove(hold!.one)) || undefined} aria-label={t[heap]}><h2 tabIndex={-1}>{t[heap]}{own.length ? <small>{own.length}</small> : null}{heap === 'today' ? picks.button : heap === 'late' && !picks.on ? <MoveAll works={own} today={today} /> : null}</h2>
            {picks.on && own.length ? <ul>{own.map((one) => <TaskTick key={one.key} one={one} heap={heap} on={!!picks.select?.keys.has(one.key)} pick={() => picks.pick(one.key)} />)}</ul> : shown.length ? <ul>{shown.map(({ one, leaving, leave, back, next }) => <Line key={one.key} next={next} main={main} back={back} one={one} heap={heap} today={today} held={hold?.one.key === one.key} aim={!!over && 'heap' in over && over.before === one.key} leaving={leaving} leave={heap === 'today' || heap === 'late' ? last(leave) : leave} onTake={take(one)} onKey={keys(one, own)} />)}</ul> : heap === 'today' && !hold ? <>{since !== null ? <Unread since={since} /> : !completed.length || left ? <p className="ws-mine-clear" role="status">{t.free}</p> : null}
              {options.length ? <ul className="ws-suggest">{options.map(one => <li key={one.key}>
                <a href={one.href}>{one.title}{one.due ? <small>{t.due} {say(dayAt(one.due), { weekday: 'short', month: 'short', day: 'numeric' })}</small> : null}</a>
                <PlanButton quiet target={targetOf(one)} title={one.title} />
              </li>)}</ul> : null}</> : null}</section>) : null }
  const ended = !left && !!completed.length && since === null && !hold
  const caption = t.done.replace('{n}', String(ended ? completed.length : done.length))
  const finished = done.length || ended ? <section className="ws-mine-done" data-end={ended || undefined} data-last={ended && moment || undefined}>
    <details className="ds-fold">
      <summary aria-label={caption}>{ended ? <Suspense fallback={<span>{caption}</span>}>
        <WorkEnds place="day" state="done" complete line={caption} action={null} />
      </Suspense> : <><ChevronDown aria-hidden="true" size={14} /><span>{caption}</span></>}</summary>
      <ul>{done.map(row => <li key={row.id}>
        <i><Check aria-hidden="true" /></i>
        <a href={hrefOf(box, { of: 'row', id: row.id })}>{rowName(box, row.id)}</a>
        <button type="button" className="ws-quiet" aria-label={t.undo + ': ' + rowName(box, row.id)} onClick={() => void reopen(box.one('table', row.table)!, row)}><Undo2 aria-hidden="true" />{t.undo}</button>
      </li>)}</ul>
    </details>
  </section> : null
  return (
    <div className="ws-mine-page" data-held={hold ? '' : undefined}>
      <div className="ws-my-day" data-scroll="">
        <header><h1>{upFirst(say(now, { weekday: 'long' }))}<span>{say(now, { day: 'numeric', month: 'long' })}</span></h1><Turn at="mine" />
          {completed.length + left ? <p><Bar value={completed.length / (completed.length + left) * 100} /><b>{completed.length}</b> / {completed.length + left}</p> : null}</header>
        <Jot big day={today} />
        {saving.state === 'waiting' ? <small role="status">{t.sync}</small> : null}
        {narrow && agenda.items.length ? <div className="ws-next-meeting">
          <ol>{agenda.items.map(one => {
            const line = <><time>{one.all ? t.allDay : clock(one.start)}</time><span>{one.title}</span></>
            return <li key={one.id} data-past={one.end <= now || undefined} data-next={one === agenda.next || undefined}>
              {one.href ? <a href={one.href}>{line}</a> : <div>{line}</div>}
            </li>
          })}</ol>
          {agenda.more ? <button type="button" className="ws-quiet" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? t.fewer : t.more.replace('{n}', String(agenda.more))}</button> : null}
        </div> : null}
        {group('today')}
        {finished}
        {asks.length ? <section className="ws-needs" {...HAND}><Fold title={<>{t.word} <b>{waiting.length}</b></>} says={waiting[0]?.title}><ul>{(everyAsk ? asks : asks.slice(0, 5)).map((one) => <NeedRow key={one.id} one={one} over={needs.over(one.id)} />)}</ul>{asks.length > 5 ? <button type="button" className="ws-needs-all" aria-expanded={everyAsk} onClick={() => setEveryAsk(!everyAsk)}>{everyAsk ? t.fewer : t.every.replace('{n}', String(asks.length))}</button> : null}</Fold></section> : null}
        <Missing />
        {HEAPS.filter((one) => one !== 'today').map(group)}
        <AtWork />
        {picks.bar}
      </div>
      {narrow ? null : <div className="ws-mine-hours"><Hours bare columns={[{ key: 'today', day: first, head: null, items: [...shifts, ...times.map((one) => itemOf(box, one, busy, true)), ...aim] }]} work={hoursOfHouse(house)} onMove={(id, start, end) => { const one = timeBy(box, id); if (one) change(box, one, { start, end }, 'one') }} /></div>}
      {hold ? createPortal(<div className="ws-ghost" style={{ translate: `${hold.x + 10}px ${hold.y - 20}px` }}>{hold.one.icon ? <Glyph icon={hold.one.icon} size={16} /> : null}{hold.one.title}</div>, document.body) : null}
    </div>
  )
}
function Line({ one, main, next, back, heap, today, held, aim, leaving, leave, onTake, onKey }: { one: Work; main?: string; next?: string; back?: () => void; heap: Heap; today: string; held: boolean; aim: boolean; leaving: boolean; leave: Leave; onTake: (event: PointerEvent<HTMLElement>) => void; onKey: (event: KeyboardEvent<HTMLElement>) => void }) {
  const box = useBox(), t = useT(), c = useComes(), [adding, setAdding] = useState(false), waits = !one.hour && !!waitsUntil(one.row, today), day = waits ? one.due : dayOf(one), state = one.table && doneOf(one.table)?.field.id, mark = one.table?.fields.find((field) => field.type === 'choice' && field.id !== state && one.row?.values[field.id]), who = one.table && whoOf(one.table), others = who ? list(one.row!.values[who.id]).filter((id) => id !== box.me) : []
  const plan = usePlan(targetOf(one), one.title, undefined, true), [open, setOpen] = useState(false)
  const origin = one.inside ?? (one.table && one.table.id === main ? undefined : one.where)
  const movable = canMove(one) && !box.still
  const picked = pickOf(box.one('person', box.me), one.key), deadline = (picked || leaving && heap === 'today') && one.due && one.due !== today ? t.due + ' ' + say(dayAt(one.due), { weekday: 'long', ...(Math.abs(daysTo(dayAt(one.due))) >= 7 ? { day: 'numeric', month: 'short' } as const : {}) }) : undefined
  const when: ReactNode = one.hour ? <><CalendarClock aria-hidden="true" />{dayKey(one.hour.start) === today ? '' : `${say(one.hour.start, { weekday: 'short' })} `}{clock(one.hour.start)}</> : one.time ?? (!day ? null : heap === 'late' ? `${-daysTo(dayAt(day))} ${t.d}` : heap === 'today' ? null : day === dayAfter(today) ? t.tomorrow : say(dayAt(day), heap === 'week' ? { weekday: 'long' } : { day: 'numeric', month: 'short' }))
  return (
    <li data-key={one.key} data-task-leaving={leaving || undefined} data-held={held || undefined} data-aim={aim || undefined} data-behind={one.late || undefined} onPointerDown={leaving ? undefined : onTake}>
      <SwipeRow label={one.title} action={movable ? t.move : plan?.label ?? ''} touchOnly commitOnPull readOnly={(!movable && !plan) || leaving} onAction={() => movable ? setOpen(true) : plan?.onChange(!plan.pressed)}>
      <div className="ws-task-line">
      <TaskRow quiet one={one} back={back} leaving={leaving} leave={leave} ring={one.of === 'round' && one.parts ? <Ring part={one.parts.done / Math.max(1, one.parts.of)} /> : undefined}>
      <a href={one.href} draggable={false} onKeyDown={onKey}><b><span className="ws-task-name">{one.title}</span></b><small>{origin && one.icon ? <Glyph icon={one.icon} size={14} /> : null}{origin ? <span data-where="">{origin}</span> : null}{one.parts ? <span>{one.of === 'row' ? <ListTree aria-hidden="true" /> : null}{one.parts.done}/{one.parts.of}</span> : null}{movable && when && !deadline ? <span className="ws-mine-day">{when}</span> : null}{deadline ? <span className="ws-mine-due">{deadline}</span> : null}{next ? <span role="status">{next}</span> : one.row?.again ? <Again aria-hidden="true" /> : null}{waits ? <span><Hourglass aria-hidden="true" />{c.notBefore} {say(dayAt(one.from!), { day: 'numeric', month: 'short' })}</span> : null}</small></a>
      {!leaving && mark ? <span className="ws-mine-mark"><Tag choice={optionOf(mark, one.row!.values[mark.id])} /></span> : null}{!leaving && others.length ? <Faces ids={others} size={24} most={3} /> : null}
      {leaving ? null : movable ? <Pop open={open} onOpen={setOpen} label={t.move} align="end" className="ws-mine-move" trigger={<button type="button" className="ws-quiet ws-mine-when" aria-label={`${t.move}: ${one.title}`}>{when ?? <CalendarDays aria-hidden="true" />}<ChevronDown aria-hidden="true" /></button>}>{(close) => { const set = (to: string | null) => { moveTo(box, one, to); close() }; return <ul className="ws-pick">
        {plan ? <li><PlanButton quiet target={targetOf(one)} title={one.title} label close={close} /></li> : null}
        {([[t.today, today], [t.tomorrow, dayAfter(today)], [t.next, dayFor('later', today)], [t.none, null]] as const).map(([label, to]) => <li key={label}><button type="button" aria-pressed={(one.due ?? null) === to} onClick={() => set(to)}><span>{label}</span><small>{to ? say(dayAt(to), { weekday: 'short', day: 'numeric' }) : ''}</small></button></li>)}
        <li><label><span>{t.day}</span><DateBox className="ws-box" value={one.due ?? ''} onChange={(event) => { if (event.target.value) set(event.target.value) }} /></label></li>
        <li><NotBefore row={one.row!} /></li>
        <li><ComesBack row={one.row!} first={one.row!.again?.start ?? one.due ?? today} trigger={<button type="button"><Again aria-hidden="true" /><span>{t.back}</span></button>} /></li>
        {one.table && insideOf(one.table) ? <li><button type="button" onClick={() => { close(); setAdding(true) }}><ListTree aria-hidden="true" /><span>{t.part}</span></button></li> : null}</ul> }}</Pop> : when ? <time>{when}</time> : null}
      </TaskRow>
      </div>
      </SwipeRow>
      {adding ? <div className="ws-mine-part" onKeyDown={(event) => { if (event.key === 'Escape') setAdding(false) }}><Jot autoFocus inside={one.row} placeholder={t.part} onDone={() => {}} /></div> : null}
    </li>
  )
}
const Ring = ({ part }: { part: number }) => <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.75" /><circle cx="10" cy="10" r="8.75" pathLength="100" strokeDasharray={`${part * 100} 100`} /></svg>
