// origin: siso build. Putting down what we own, and saying that it is gone. Pure but for the writing.
import type { Box } from '../base/box.ts'
import { newId, type Asset, type Bill } from '../base/model.ts'
import { billSum } from '../money/sums.ts'
import { closedUntil } from '../profit/closed.ts'
import type { Here } from '../profit/earned.ts'

export type Wrong = 'name' | 'much' | 'closed'
/** Bills a thing may have been bought with, or that money came in with when it left: paid, in our money, and of no purchase. The newest first. */
export function billsFor(here: Here, way: Bill['way'], but?: string): Bill[] {
  const { currency } = here.one('house', 'house')!, taken = new Set(here.all('asset').flatMap((one) => (one.id === but ? [] : way === 'in' ? one.gone?.bill ?? [] : [])))
  return here.all('bill').filter((one) => one.way === way && one.state === 'paid' && one.currency === currency && !!one.heap && !one.turns && !taken.has(one.id) && !one.lines.some((line) => line.buy)).sort((a, z) => ((a.paid ?? a.sent) > (z.paid ?? z.sent) ? -1 : 1))
}
export type Said = Pick<Asset, 'name' | 'day' | 'cents' | 'months'> & { bill?: string }
export function wrongThing(here: Here, said: Said, id?: string): Wrong | undefined {
  if (!said.name.trim() || said.cents <= 0 || !Number.isInteger(said.months) || said.months < 1 || said.months > 1200) return 'name'
  const until = closedUntil(here), had = id ? here.one('asset', id) : undefined, day = said.day
  if (until && (day <= until || (had && had.day <= until)) && !(had && had.day === day && had.cents === said.cents && had.months === said.months && had.bill === said.bill)) return 'closed'
  const bill = said.bill ? here.one('bill', said.bill) : undefined, others = bill ? here.all('asset').reduce((n, one) => n + (one.bill === bill.id && one.id !== id ? one.cents : 0), 0) : 0
  return bill && said.cents + others > billSum(bill).net ? 'much' : undefined
}
export function setThing(box: Box, said: Said, id?: string): Wrong | Asset {
  const wrong = wrongThing(box, said, id); if (wrong) return wrong
  const had = id ? box.one('asset', id) : undefined, { bill, ...rest } = said
  return box.put('asset', { ...(had?.gone ? { gone: had.gone } : {}), id: had?.id ?? newId(), ...rest, name: said.name.trim(), ...(bill ? { bill } : {}), by: box.me, at: Date.now() })
}
export function letGo(box: Box, id: string, day: string, bill?: string): Wrong | Asset | undefined {
  const one = box.one('asset', id), until = closedUntil(box); if (!one) return undefined
  if (until && day <= until) return 'closed'; if (day < one.day) return 'name'
  const paper = bill ? box.one('bill', bill) : undefined
  return box.put('asset', { ...one, gone: { day, cents: paper ? billSum(paper).net : 0, ...(paper ? { bill: paper.id } : {}), by: box.me, at: Date.now() }, by: box.me, at: Date.now() })
}
export function dropThing(box: Box, id: string): 'closed' | undefined {
  const one = box.one('asset', id), until = closedUntil(box); if (!one) return undefined
  if (until && (one.day <= until || (one.gone && one.gone.day <= until))) return 'closed'
  box.drop('asset', id)
}
