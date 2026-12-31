// origin: siso build. What the made-up shop needs for its books: a few things it owns, and what it meant to sell, way by way, in the months behind it and this one.
import type { Asset, Held, House, Lang, SalesPlan } from '../../base/model.ts'
import { planId } from '../../books/plan.ts'
import { CHANNELS } from '../../order-rules/sales.ts'
import type { World } from '../../base/line.ts'
import { earnedOf } from '../../profit/earned.ts'
import { monthOn } from '../../profit/period.ts'
import { dayKey } from '../../fields/values.ts'
import { coins } from './goods.ts'

/** What was meant, beside what came: not one of them hits it. */
const MEANT: [cents: number, many: number][] = [[1.06, 1.02], [0.93, 0.97], [1.1, 1.04], [0.96, 1.05], [1.03, 0.95], [1, 1]]
export function ledgerOf(held: Held, { now, lang, currency }: { now: number; lang: Lang; currency: string }): Pick<Held, 'house' | 'asset' | 'plan'> {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), house = (held.house ?? []) as House[], by = house[0]!.me, month = dayKey(now).slice(0, 7), at = new Date(`${monthOn(month, -13)}-02T09:00`).getTime()
  const own = (id: string, name: string, back: number, dollars: number, months: number): Asset => ({ id, name, day: `${monthOn(month, -back)}-04`, cents: coins(dollars, currency), months, by, at })
  const world = { all: (of: keyof Held) => held[of] ?? [], one: (of: keyof Held, id: string) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) } as unknown as World, sold = new Map<string, { cents: number; n: number }>()
  for (const one of earnedOf(world, { costs: false }).facts) { const id = planId(one.day.slice(0, 7), one.channel), had = sold.get(id) ?? { cents: 0, n: 0 }; had.cents += one.net; had.n += one.n; sold.set(id, had) }
  // This month is not over: what it came to so far, for all of its days.
  const gone = new Date(now).getDate(), days = new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 0).getDate()
  const ten = coins(10, currency), plan = [-2, -1, 0, 1].flatMap((on) => CHANNELS.flatMap((channel, n): SalesPlan[] => { const mark = monthOn(month, on), was = sold.get(planId(on < 0 || gone > 7 ? monthOn(month, Math.min(on, 0)) : monthOn(month, -1), channel)), all = on >= 0 && gone > 7 ? days / gone : 1; if (!was || was.cents <= 0 || was.n <= 0) return []; const [cents, many] = MEANT[(n + on + 2) % MEANT.length]!; return [{ id: planId(mark, channel), month: mark, channel, cents: Math.max(1, Math.round((was.cents * all * cents) / ten)) * ten, n: Math.max(1, Math.round(was.n * all * many)), by, at: new Date(`${mark}-01T09:00`).getTime() > now ? now : new Date(`${mark}-01T09:00`).getTime() }] }))
  return { house: house.map((one) => ({ ...one, misaItem: { code: 'DEMO', name: 'Tổng giá trị chứng từ' }, ledger: { on: true as const, ...(lang === 'vi' ? { list: 'vn' as const, own: { more: { no: '711' }, till: { no: '711-R' }, parted: { no: '711-A' }, lost: { no: '632-L' } } } : {}) } })), asset: [own('a-van', t('Delivery van', 'Xe giao hàng'), 26, 14_400, 60), own('a-shelves', t('Shelves in the back store', 'Kệ kho'), 19, 3_600, 60), own('a-tills', t('Two tills and card readers', 'Hai máy tính tiền và máy quẹt thẻ'), 14, 1_980, 36)], plan }
}
