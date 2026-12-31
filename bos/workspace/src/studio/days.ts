// origin: siso build. The pieces in the calendar: the day each is due, for whoever works on it.
import type { Days } from '../calendar/dated.ts'
import { DAY } from '../base/clock.ts'
import { to } from '../base/words.ts'

export default { icon: 'Clapperboard', between: (box, from, until) => box.all('clip').flatMap((one) => {
  if (!one.due) return []
  const start = new Date(`${one.due.slice(0, 10)}T00:00`).getTime()
  return start < until && start + DAY > from ? [{ id: `due-${one.id}`, title: one.title, start, end: start + DAY, all: true, tone: one.state === 'out' ? 'ok' as const : 'action' as const, href: to('studio', one.id), who: [one.maker, one.filmer, one.cutter, one.checker].filter((who): who is string => !!who) }] : []
}) } satisfies Days
