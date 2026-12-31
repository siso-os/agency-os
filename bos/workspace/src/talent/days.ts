// origin: siso build. The bookings as they stand in the calendar: whole days, green once they are sure.
import type { Days } from '../calendar/dated.ts'
import { dayAfter } from '../base/clock.ts'
import { to } from '../base/words.ts'

const midnight = (day: string) => new Date(`${day}T00:00`).getTime()
export default { icon: 'Star', between: (box, from, until) => {
  const names = new Map(box.all('talent').map((one) => [one.id, one.stage]))
  return box.all('booking').filter((one) => one.state !== 'off').flatMap((one) => {
    const start = midnight(one.from), end = midnight(dayAfter(one.until, 1))
    return start < until && end > from ? [{ id: one.id, title: `${names.get(one.talent) ?? ''}: ${one.title || one.client}`, start, end, all: true, tone: one.state === 'sure' ? 'ok' as const : 'neutral' as const, href: to('talent', 'dates', one.id), line: one.place }] : []
  })
} } satisfies Days
