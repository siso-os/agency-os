// origin: siso build. Short ways to write a made-up business's rows. Nothing here is a real person, customer or figure.
import { major, type Person, type Rec } from '../business.ts'

type Extra = Partial<Pick<Rec, 'paid' | 'time' | 'ends' | 'tag' | 'picture'>>
/** Id, what, who for, with whom, stage, worth in whole pounds, days from today. */
export const rec = (id: string, title: string, who: string, by: string, stage: string, worth: number, day: number, extra: Extra = {}): Rec => ({ id, title, who, by, stage, value: major(worth), day, ...extra })
export const person = (id: string, name: string, role: string, team: string, photo: string | undefined, extra: Partial<Person> = {}): Person => ({ id, name, role, team, photo, ...extra })
export const parts = (rows: [string, number][]): [string, number][] => rows.map(([label, worth]) => [label, major(worth)])
/** Money in on the left, through the business, out on the right. */
export const flow = (home: string, comes: [string, number][], goes: [string, number][]) => ({
  stops: [...comes.map(([label], i) => ({ id: `in${i}`, label })), { id: 'home', label: home }, ...goes.map(([label], i) => ({ id: `out${i}`, label }))],
  links: [...comes.map(([, worth], i) => ({ from: `in${i}`, to: 'home', value: major(worth) })), ...goes.map(([, worth], i) => ({ from: 'home', to: `out${i}`, value: major(worth) }))],
})
