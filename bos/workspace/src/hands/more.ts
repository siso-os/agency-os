// origin: siso build. The rest of a business that stands ready, said the way an agent says it to `outside` and `chart`: what customers see
// and can book, a first board of numbers and a goal. The page for customers stays shut until a person opens it.
import type { Box } from '../base/box.ts'
import type { Drawn, Table, Test } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { newGoal } from '../numbers/goals.ts'
import { drawnBy, questionOf, type Told } from '../numbers/say.ts'
import { addCard, newPanel, panelsOf } from '../numbers/start.ts'
import { siteOf } from '../doors/keys.ts'
import { dayKey } from '../fields/values.ts'
import { outside } from './outside.ts'

export interface SaidCard extends Told { name?: string; as?: Drawn; where?: unknown[]; goal?: { to: number; until?: string; every?: 'week' | 'month' } }
export interface SaidMore { outside?: Record<string, unknown>[]; numbers?: SaidCard[] }

export function layMore(box: Box, { outside: doors = [], numbers = [] }: SaidMore, testsOf: (table: Table, given: unknown) => Test[]): string[] {
  const told: string[] = [], held = new Set(box.all('offer').filter((one) => !one.bin).map((one) => fold(one.name))), offers = doors.filter((one) => one.book && !held.has(fold(String(one.book)))), front = siteOf(box, 'front') ? undefined : doors.find((one) => one.page)
  for (const one of offers) outside(box, one)
  if (front) outside(box, front)
  if (offers.length) told.push(`Made ${offers.length} things customers can book`)
  if (front) told.push('Wrote the front page. It is shut until a person opens it')
  if (!numbers.length) return told
  const charts = numbers.filter((one) => one.by || (one.each && !one.goal)).length, wide = charts === 4 ? 6 : 4, name = panelsOf(box).length ? box.one('house', 'house')!.name : 'Overview', panel = newPanel(box, name).id, row = numbers.filter((one) => !one.by).length > 3 ? 3 : 4
  for (const { goal, ...one } of [...numbers.filter((each) => !each.by), ...numbers.filter((each) => each.by)]) {
    const ask = questionOf(box, one, (table) => testsOf(table, one.where))
    if (goal) {
      const bare = { ...ask, by: undefined, step: undefined, many: undefined }, from = dayKey(Date.now())
      const { to, ...till } = goal, made = newGoal(box, { name: one.name ?? '', ask: bare, from, ...till, start: 0, to, who: box.me })
      box.patch('card', addCard(box, panel, { ask: bare, as: 'number', goal: made.id }).id, { wide: row }); continue
    }
    const as = one.as ?? drawnBy(box, ask, undefined) ?? 'number', card = addCard(box, panel, { ask, as, ...(one.name ? { name: one.name } : {}) })
    box.patch('card', card.id, { wide: one.by ? wide : row })
  }
  told.push(`Made ${name} in Numbers, ${numbers.length} cards`)
  return told
}
