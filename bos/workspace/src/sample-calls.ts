// origin: siso build. Who was rung lately in the made-up company, and what they said.
import type { Call } from './base/model.ts'
import { dayKey } from './fields/values.ts'
import { dayStart } from './base/words.ts'
import { daysOn } from './time/hours.ts'

const at = (days: number, hour: number, minute = 0) => daysOn(dayStart(Date.now()), days) + (hour * 60 + minute) * 60_000, on = (days: number) => dayKey(at(days, 12))
export const called = (): Call[] => {
  const one = (id: string, to: string, name: string, by: string, when: number, why: string, part: Partial<Call>): Call => ({ id, to, name, by, at: when, why, how: 'spoke', ...part })
  return [
    one('ca-mei', 'lantern', 'Lantern Foods', 'ines', at(-6, 10, 20), 'late', { words: 'The invoice sat with the wrong person. Sent it again.', again: on(-4), word: true }),
    one('ca-jonas', 'mira', 'Mira Print', 'ines', at(-3, 15, 5), 'still', { words: 'Wants to see samples first. They come this week.', again: on(0) }),
    one('ca-ravi', 'aldgate', 'Aldgate Studio', 'priya', at(-2, 11), 'paper', { words: 'Happy with the plan. The second week suits them better.' }),
    one('ca-ada', 'orchard', 'Orchard Clinic', 'hana', at(-1, 9, 40), 'still', { how: 'missed' }),
    one('ca-karim', 'bluebird', 'Bluebird Travel', 'ines', Math.min(at(0, 9, 12), Date.now() - 60_000), 'waits', { words: 'He needs the pictures for print by the tenth.' }),
  ]
}
