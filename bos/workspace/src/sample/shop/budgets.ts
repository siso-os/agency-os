// origin: siso build. What the made-up shop allows itself: a budget for each cost it has every month, one that will not do, and one that waits for a yes.
import type { Budget, Held } from '../../base/model.ts'
import { billSum } from '../../money/sums.ts'
import { costsOf } from '../../profit/costs.ts'
import { monthOn } from '../../profit/period.ts'
import type { World } from '../../base/line.ts'
import { dayKey } from '../../fields/values.ts'

export function budgetsFor(held: Held, { now, asks }: { now: number; asks: string }): Budget[] {
  const month = dayKey(now).slice(0, 7), last = monthOn(month, -1), world = { all: (of: keyof Held) => held[of] ?? [], one: (of: keyof Held, id: string) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) } as unknown as World, costs = costsOf(world), by = world.one('house', 'house')!.me, was = new Map<string, number>()
  for (const one of world.all('bill')) if (one.way === 'out' && one.state === 'paid' && one.heap && one.paid?.startsWith(last)) { const place = costs.of(one.heap, one.paid); if (!place.aside && !place.id.startsWith('~')) was.set(place.id, (was.get(place.id) ?? 0) + billSum(one).all) }
  const at = new Date(`${month}-01T09:00`).getTime()
  return [...was].map(([cost, cents], n): Budget => { const round = Math.max(1, Math.round((cents * (n % 2 ? 1.1 : 1)) / 1000)) * 1000; return { id: `${month} ${cost}`, month, cost, cents: round, steps: [{ cents: round, by, at, yes: { by, at } }], ...(cost === 'fees' ? { asks: { cents: round * 3, by: asks, at: now - 7_200_000, why: world.one('house', 'house')!.lang === 'vi' ? 'Tháng này nhiều khách trả thẻ' : 'More people pay by card this month' } } : {}), by, at } })
}
