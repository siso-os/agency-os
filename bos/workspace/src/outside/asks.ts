// origin: siso build. What waits for our answer. The first page of the house carries this, and no more of the pages outside.
import type { Box } from '../base/box.ts'
import type { Thread, Visit } from '../base/model.ts'

type Here = Pick<Box, 'one' | 'all'>
export const isLive = (one: Visit) => one.state === 'asked' || one.state === 'yes'
/** Its time as the calendar has it now, and whether it is off because the event was taken out there. */
export function standing(box: Here, visit: Visit): Visit {
  const day = box.one('day', visit.day)
  return !isLive(visit) ? visit : day ? { ...visit, start: day.start, end: day.end } : { ...visit, state: 'off', gone: 'us' }
}
export const askedFor = (box: Here): Visit[] => box.all('visit').filter((one) => one.state === 'asked').map((one) => standing(box, one)).filter((one) => one.state === 'asked').sort((a, z) => a.at - z.at)
export const canOpen = (one: Thread) => !!one.who.phone || !!one.who.handle?.includes('@')
/** Out of the calendar, unless others still come. */
export function cleared(box: Box, visit: Visit) { if (!box.all('visit').some((one) => one.id !== visit.id && one.day === visit.day && isLive(one))) box.drop('day', visit.day) }
/** Our yes or no to one that was asked for. */
export function answerVisit(box: Box, visit: Visit, yes: boolean) {
  box.together(() => {
    box.patch('visit', visit.id, { state: yes ? 'yes' : 'no', ...(yes ? {} : { gone: 'us' }) })
    if (yes) box.patch('day', visit.day, { tone: 'action' }); else cleared(box, visit)
  })
}
