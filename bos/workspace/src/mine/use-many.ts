// origin: siso build. Moves or finishes several tasks as one step, and takes back that very step.
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, type Box } from '../base/box.ts'
import type { Change } from '../base/model.ts'
import { count, words } from '../base/words.ts'
import { dayAfter, say } from '../calendar/api.ts'
import { dayAt } from '../fields/api.ts'
import { canUndo } from './undo.ts'
import { canMove, finish, moveTo, type Work } from './work.ts'

export const useManyWords = words(
  { move: 'Move all', other: 'Another day', done: 'Done', today: 'Today', tomorrow: 'Tomorrow', next: 'Next week', none: 'No date', day: 'Day', to: '{n} moved to {day}', off: '{n} without a date', task: 'task|tasks', ticked: '{n} done', undo: 'Undo', newer: 'Undo newer changes first.', d: 'd late' },
  { move: 'Dời tất cả', other: 'Đổi ngày', done: 'Xong', today: 'Hôm nay', tomorrow: 'Ngày mai', next: 'Tuần sau', none: 'Chưa có ngày', day: 'Ngày', to: 'Dời {n} sang {day}', off: '{n} chưa có ngày', task: 'việc', ticked: 'Đã xong {n}', undo: 'Hoàn tác', newer: 'Hoàn tác các thay đổi mới hơn trước.', d: 'ngày trễ' },
)
export const weekday = (day: string) => new Date(dayAt(day)).getDay() || 7

/** Runs over all of them as one step, and hands back that very step, whatever else is written meanwhile. */
function together(box: Box, run: () => void) {
  const step: Change[] = [], off = box.heed((changes) => step.push(...changes))
  try { box.together(run, { separate: true }) } finally { off() }
  return step
}

export function useMany(today: string) {
  const box = useBox(), t = useManyWords(), { toast } = useToast()
  const tell = (title: string, step: Change[]) => step.length && toast({ type: 'success', title, duration: 7000, action: { label: t.undo, onClick: () => { if (canUndo(box, step)) box.takeBack(step); else toast({ title: t.newer }) } } })
  const named = (day: string) => day === today ? t.today : day === dayAfter(today) ? t.tomorrow : say(dayAt(day), { weekday: 'long', day: 'numeric', month: 'short' })
  return {
    t, still: box.still,
    move: (works: Work[], day: string | null) => {
      const some = works.filter(canMove), n = count(some.length, t.task)
      tell(day ? t.to.replace('{n}', n).replace('{day}', named(day).toLowerCase()) : t.off.replace('{n}', n), together(box, () => { for (const one of some) moveTo(box, one, day) }))
    },
    tick: (works: Work[]) => tell(t.ticked.replace('{n}', count(works.length, t.task)), together(box, () => { for (const one of works) finish(box, one) })),
  }
}
