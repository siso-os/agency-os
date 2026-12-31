// origin: siso build. What of the work agreed by the month waits for somebody, in the list of things to do. Fetched only where something is agreed.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { dayAt } from '../fields/values.ts'
import { firstOf, monthAfter } from './deal.ts'
import { waitLine, waitSays } from './say.ts'
import { askedOf, waitsOf, type DealWait } from './waits.ts'

const keyOf = (wait: DealWait) => (wait.is === 'ask' ? wait.ask : wait.is === 'hours' ? '' : wait.is === 'month' ? wait.month : wait.is === 'ends' ? wait.day : wait.months[1])
export function asksOf(box: Box, lang: Lang, now = Date.now()): Ask[] {
  return box.all('deal').filter((one) => askedOf(box, one).includes(box.me)).flatMap((one) => waitsOf(box, one, now).map((wait): Ask => ({
    id: `deal ${one.id} ${wait.is} ${keyOf(wait)}`.trim(), at: 'at' in wait ? wait.at : wait.is === 'month' ? dayAt(firstOf(monthAfter(wait.month))) : wait.is === 'quiet' ? dayAt(firstOf(monthAfter(wait.months[1]))) : now, ...(wait.is === 'ends' ? { until: dayAt(wait.day) } : {}),
    title: waitSays(lang, one.who, wait), line: wait.is === 'ask' ? one.asks.find((each) => each.id === wait.ask)?.words ?? '' : waitLine(lang, wait), href: wait.is === 'month' ? to('retainer', one.id, 'send', wait.month) : to('retainer', one.id),
  })))
}
