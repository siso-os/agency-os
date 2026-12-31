// origin: siso build. The next pay day of the partners, in the calendar of who pays them.
import type { Days } from '../calendar/dated.ts'
import { DAY } from '../base/clock.ts'
import { to } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { deskSummary } from './engine.ts'

export default { icon: 'Handshake', between: (box, from, until) => {
  if (!isOwner(box.one('person', box.me))) return []
  const { nextPayDay, rows } = deskSummary(box), due = rows.filter((one) => one.ledger.due > 0), start = nextPayDay ? new Date(`${nextPayDay}T00:00`).getTime() : 0
  if (!due.length || start >= until || start + DAY <= from) return []
  const vi = box.one('house', 'house')?.lang === 'vi'
  return [{ id: `partners-${nextPayDay}`, title: vi ? `Trả ${due.length} đối tác` : due.length === 1 ? `Pay ${due[0]!.name}` : `Pay ${due.length} partners`, start, end: start + DAY, all: true, tone: 'action' as const, href: to('partners'), line: due.map((one) => one.name.split(' ')[0]).join(', '), who: [box.me] }]
} } satisfies Days
