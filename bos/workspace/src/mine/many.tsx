// uihub: siso:bos-many-tasks
// origin: siso build. Several tasks in one go: what is late to another day, and what somebody picked on a phone. One press takes the whole of it back.
import { useMemo, useState, type ReactNode } from 'react'
import { CalendarDays, Check } from 'lucide-react'
import { DateBox } from '@siso-blocks/bos/ui'
import { usePicks } from '../base/picked.tsx'
import { Pop } from '../base/pop.tsx'
import { daysTo } from '../base/words.ts'
import { dayAfter, say } from '../calendar/api.ts'
import { dayAt } from '../fields/api.ts'
import { useMany, useManyWords as useT, weekday } from './use-many.ts'
import { canMove, canTick, dayOf, type Heap, type Work } from './work.ts'
import './many.css'

/** The days people mean: today, tomorrow, Monday, or one of their own. */
function Days({ today, late, set }: { today: string; late?: boolean; set: (day: string | null) => void }) {
  const t = useT(), next = dayAfter(today, 8 - weekday(today))
  const days: [string, string][] = [...(late ? [[t.today, today] as [string, string]] : []), [t.tomorrow, dayAfter(today)], [t.next, next]]
  return <ul className="ws-pick">
    {days.map(([name, day]) => <li key={name}><button type="button" onClick={() => set(day)}><CalendarDays aria-hidden="true" /><span>{name}</span><small>{say(dayAt(day), { weekday: 'short', day: 'numeric', month: 'short' })}</small></button></li>)}
    <li><button type="button" onClick={() => set(null)}><CalendarDays aria-hidden="true" /><span>{t.none}</span></button></li>
    <li><label><span>{t.day}</span><DateBox className="ws-box" value="" onChange={(event) => { if (event.target.value) set(event.target.value) }} /></label></li>
  </ul>
}

/** Beside "Late": nobody should have to open twelve calendars after a week away. */
export function MoveAll({ works, today }: { works: Work[]; today: string }) {
  const many = useMany(today), some = works.filter(canMove), [open, setOpen] = useState(false)
  if (many.still || some.length < 2) return null
  return <Pop open={open} onOpen={setOpen} label={many.t.move} align="end" className="ws-mine-move" trigger={<button type="button" className="ws-quiet ws-many-move"><CalendarDays aria-hidden="true" />{many.t.move}</button>}>
    {(close) => <Days late today={today} set={(day) => { many.move(some, day); close() }} />}
  </Pop>
}

/** On a phone the bar at the foot becomes the buttons for what is picked. */
export function usePickedTasks(works: Work[], today: string) {
  const many = useMany(today), rows = useMemo(() => works.map((one) => ({ id: one.key, name: one.title, href: one.href })), [works])
  const picks = usePicks(many.still ? [] : rows, undefined, (chosen, stop) => {
    const keys = new Set(chosen.map((row) => row.id)), picked = works.filter((one) => keys.has(one.key)), ticks = picked.every(canTick), moves = picked.every(canMove)
    return <>
      {ticks ? <button type="button" onClick={() => { many.tick(picked); stop() }}><Check aria-hidden="true" />{many.t.done}</button> : null}
      {moves ? <Pop label={many.t.other} side="top" className="ws-mine-move" trigger={<button type="button" aria-label={many.t.other}><CalendarDays aria-hidden="true" /></button>}>{(close) => <Days late={picked.some((one) => (dayOf(one) ?? '') < today)} today={today} set={(day) => { many.move(picked, day); close(); stop() }} />}</Pop> : null}
    </>
  })
  return picks
}

/** A row while picking: the whole of it is one large tick, and nothing in it can be pressed by mistake. */
export function TaskTick({ one, heap, on, pick }: { one: Work; heap: Heap; on: boolean; pick: () => void }): ReactNode {
  const t = useT(), day = dayOf(one), off = day ? -daysTo(dayAt(day)) : 0
  return <li data-key={one.key} data-picked={on || undefined}><label className="ws-many-row"><input type="checkbox" checked={on} onChange={pick} /><b>{one.title}</b>
    <small>{heap === 'late' ? `${off} ${t.d}` : heap === 'today' || !day ? one.where : say(dayAt(day), { weekday: 'short', day: 'numeric', month: 'short' })}</small></label></li>
}
