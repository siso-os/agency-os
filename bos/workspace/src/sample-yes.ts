// origin: siso build. What the made-up company wants a yes for, what waits for one, and what was said to the last ones.
import { dayStart } from './base/words.ts'
import type { Change, Deed, Gate, Held, Kind, Kinds } from './base/model.ts'

const MINUTE = 60_000, DAY = 1440
export function gated(held: Held): { gate: Gate[]; deed: Deed[] } {
  const now = Date.now(), at = (minutes: number) => now - minutes * MINUTE, one = <K extends Kind>(of: K, id: string) => (held[of] as { id: string }[] | undefined)?.find((each) => each.id === id) as Kinds[K] | undefined
  const gate: Gate[] = [
    { id: 'g-budget', on: 'row', table: 'projects', does: 'change', fields: ['budget'], who: 'owner', by: 'ines', at: dayStart(at(60 * DAY)) },
    { id: 'g-send', on: 'send', over: 500_000, who: 'above', by: 'ines', at: dayStart(at(58 * DAY)) },
    { id: 'g-cancel', on: 'cancel', who: ['tom'], two: true, by: 'ines', at: dayStart(at(40 * DAY)) },
    { id: 'g-gone', on: 'row', table: 'companies', does: 'gone', who: ['hana'], by: 'ines', at: dayStart(at(21 * DAY)) },
  ]
  const deed: Deed[] = [], ask = <K extends 'row' | 'bill'>(id: string, by: string, minutes: number, gates: string[], of: K, item: string, turn: (is: Kinds[K]) => [was: Kinds[K], now: Kinds[K]], part: Partial<Deed> = {}) => {
    const is = one(of, item)
    if (!is) return
    const [was, next] = turn(is), change: Change = { id: `${id}-1`, of, item, was, now: next, by, at: at(minutes) }
    deed.push({ id, by, at: at(minutes), tool: 'step', state: 'asks', told: '', changes: [change], gates, needs: 1, ...part })
  }
  const budget = (was: number | undefined, now: number | undefined) => (is: Kinds['row']): [Kinds['row'], Kinds['row']] => [was === undefined ? is : { ...is, values: { ...is.values, budget: was } }, now === undefined ? is : { ...is, values: { ...is.values, budget: now } }]
  const state = (now: Kinds['bill']['state']) => (is: Kinds['bill']): [Kinds['bill'], Kinds['bill']] => [is, { ...is, state: now }]
  ask('y-app', 'leo', 38, ['g-budget'], 'row', 'fieldapp', budget(undefined, 19500), { why: 'Two phones to try it on, and one more week of Linh.' })
  ask('y-lantern', 'hana', 96, ['g-send'], 'bill', 'b10', state('sent'), { why: 'They begin again on the first. Mei has seen the price.' })
  ask('y-fjord', 'priya', 205, ['g-cancel'], 'bill', 'b5', state('void'), { needs: 2, yes: [{ by: 'tom', at: at(170) }], why: 'They were here twice, so one new invoice goes out for both visits.' })
  ask('y-bluebird', 'ines', 64, ['g-cancel'], 'bill', 'b3', state('void'), {})
  ask('y-office', 'marcus', 3 * DAY + 130, ['g-budget'], 'row', 'office', budget(28000, undefined), { state: 'done', said: { by: 'ines', at: at(3 * DAY + 20), words: 'Only this once.' }, why: 'The floor has to be done before the desks come.' })
  ask('y-spring', 'hana', 6 * DAY, ['g-budget'], 'row', 'spring', budget(undefined, 9000), { state: 'no', said: { by: 'ines', at: at(5 * DAY + 300), words: 'First the room. Ask again when we know how large it is.' }, why: 'A band costs more than we thought.' })
  ask('y-site', 'leo', 11 * DAY, ['g-budget'], 'row', 'site', budget(15000, undefined), { state: 'done', said: { by: 'ines', at: at(11 * DAY - 45) }, why: 'The second language was not in it.' })
  return { gate, deed }
}
