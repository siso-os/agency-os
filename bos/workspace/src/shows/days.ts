// origin: siso build. The shows as they stand in the calendar: from the first minute to the last, on the day of everybody who is in them.
import type { Days } from '../calendar/dated.ts'
import { called } from '../base/called.ts'
import { to } from '../base/words.ts'
import { isLiveShow, showOccurrencesIn } from './shows.ts'

export default { icon: 'Video', between: (box, from, until) => {
  const people = new Map(box.all('person').map((one) => [one.id, called(one)]))
  return showOccurrencesIn(box.all('show').filter((one) => one.state !== 'off'), from, until, box.one('house', 'house')!.zone ?? 'UTC').map(({ show, id, start, end, repeated }) => ({
    id, title: show.title, start, end, tone: isLiveShow(show) && !repeated ? 'crit' : 'warn', href: to('shows', show.id), line: show.on.map((one) => people.get(one)).filter(Boolean).join(', ') || undefined, who: [...show.on, ...show.crew.map((one) => one.person)],
  }))
} } satisfies Days
