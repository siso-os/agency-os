// origin: siso build. The made-up company's first days, what it gives for the time people stay, and what they thanked each other for.
import type { Person, Rung, Thanks } from './base/model.ts'
import { dayStart } from './base/words.ts'
import { dayKey } from './fields/values.ts'
import { MARKS } from './wins/marks.ts'

const day = (days: number, hour = 9, minute = 0) => { const at = new Date(dayStart(Date.now())); at.setDate(at.getDate() + days); return at.getTime() + (hour * 60 + minute) * 60_000 }
/** The day they began, so that they come to so many months in so many days. */
const began = (months: number, inDays: number) => { const at = new Date(day(inDays)); at.setMonth(at.getMonth() - months); return dayKey(at.getTime()) }
const SINCE: Record<string, () => string> = { ines: () => began(60, 164), tom: () => began(36, 9), priya: () => began(36, 214), marcus: () => began(12, 0), linh: () => began(12, 143), hana: () => began(24, -13), leo: () => began(6, 41), amara: () => began(6, 5) }
export const begun = (people: Person[]): Person[] => people.map((one) => (SINCE[one.id] ? { ...one, since: SINCE[one.id]!(), ...(one.id === 'hana' ? { gifts: { y2: day(-15, 11) } } : {}) } : one))
export const road: Rung[] = [
  { id: 'w2', days: 14, gives: 'Lunch with the whole team' }, { id: 'm1', months: 1, gives: 'Your own toolbox, your name on it' }, { id: 'm3', months: 3, gives: 'A course you choose' }, { id: 'm6', months: 6, gives: 'An extra day off' }, { id: 'y1', months: 12, gives: 'Two nights by the sea' },
  { id: 'y2', months: 24, gives: 'A month from anywhere' }, { id: 'y3', months: 36, gives: 'Three weeks off, paid' }, { id: 'y5', months: 60, gives: 'A share of the year' },
]
const SAID: [by: string, to: string[], at: number, mark: number, words: string, glad: string[], on?: Thanks['on']][] = [
  ['hana', ['linh'], day(0, 7, 52), 1, 'Drove back at seven in the evening so Orchard could open today.', ['ines', 'priya', 'marcus', 'leo']],
  ['priya', ['leo', 'marcus'], day(-1, 16, 20), 4, 'Two screens instead of nine.', ['hana', 'ines']],
  ['marcus', ['noor'], day(-1, 12, 5), 7, 'First day, and the bench has never been this tidy.', ['priya', 'linh', 'hana']],
  ['leo', ['hana'], day(-2, 10, 40), 0, 'You told an angry customer the truth and she sent flowers.', ['ines', 'tom', 'amara', 'priya', 'marcus']],
  ['ines', ['amara'], day(-3, 9, 15), 3, 'Four people hired in six weeks, and every single one still smiling.', ['tom', 'priya']],
  ['tom', ['priya'], day(-4, 15, 30), 5, 'The server was down, the client was in the room, and you made tea.', ['ines', 'leo', 'marcus', 'hana', 'linh']],
  ['ines', ['marcus'], day(-6, 11, 0), 6, 'Found it. Three weeks, and it was one loose cable.', ['leo']],
  ['linh', ['ines'], day(-8, 8, 25), 7, 'You wrote to my mother when I could not come home for Tết.', ['hana', 'amara', 'priya']],
  ['amara', ['ines', 'tom'], day(-9, 17, 10), 0, 'For asking twice how I was, and waiting for the answer.', ['priya']],
  ['ines', ['hana', 'linh'], day(-13, 14, 45), 2, 'Every message answered before nine, all week.', ['marcus', 'tom']],
  ['priya', ['ines'], day(-16, 10, 0), 5, 'You said no to the big one, and you were right.', ['tom', 'leo']],
  ['ines', ['leo'], day(-20, 9, 30), 4, 'The map on the front page was your idea. Forty enquiries.', ['priya', 'hana']],
]
export const thanked = (): Thanks[] => SAID.map(([by, to, at, mark, words, glad, on], n) => ({ id: `tx${n + 1}`, by, to, at, words, mark: MARKS[mark]!.mark, glad: Object.fromEntries(glad.map((id) => [id, true])), ...(on ? { on } : {}) }))
