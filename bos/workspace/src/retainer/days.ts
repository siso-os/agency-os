// origin: siso build. The agreed work in the calendar: the last day of what ends.
import type { Days } from '../calendar/dated.ts'
import { DAY } from '../base/clock.ts'
import { to } from '../base/words.ts'

export default { icon: 'Handshake', between: (box, from, until) => {
  const vi = box.one('house', 'house')?.lang === 'vi'
  return box.all('deal').flatMap((one) => {
    if (!one.ends) return []
    const start = new Date(`${one.ends.day}T00:00`).getTime()
    return start < until && start + DAY > from ? [{ id: `ends-${one.id}`, title: `${one.who}: ${vi ? 'ngày cuối' : 'last day'}`, start, end: start + DAY, all: true, tone: 'warn' as const, href: to('retainer', one.id), who: [one.whose, ...Object.keys(one.crew ?? {})] }] : []
  })
} } satisfies Days
