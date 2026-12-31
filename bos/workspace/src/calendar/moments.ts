// origin: siso build. The bell, chats and Inbox share the same wall-clock choices.
import { DAY, HOUR, fromWall, wall, wallOf, keyOf } from '../base/clock.ts'

export type Moment = 'hour' | 'evening' | 'tomorrow' | 'monday'
export function moments(now: number, zone = '', today = 18): [id: Moment, at: number][] {
  const shown = wall(now, zone), start = wallOf(keyOf(shown))
  const on = (days: number, hour: number) => fromWall(start + days * DAY + hour * HOUR, zone)
  const monday = (8 - new Date(shown).getUTCDay()) % 7 || 7
  const choices: [Moment, number][] = [['hour', now + HOUR]]
  if (now + HOUR < on(0, today)) choices.push(['evening', on(0, today)])
  choices.push(['tomorrow', on(1, 9)])
  if (monday > 1) choices.push(['monday', on(monday, 9)])
  return choices
}
