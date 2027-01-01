// origin: siso build. Only accept the projected snapshot, never the server's unrestricted Box.
import { Box } from '../base/box.ts'
import { KINDS, type Held } from '../base/model.ts'
import { dayKey } from '../fields/api.ts'
import { closedTo, roleSees } from '../roles/sees.ts'
import { cameIn, eyesOf, owedLate, ownMoney, shelfOf, sinceOf, type Overview, type Span } from '../today/board.ts'
import { salesIn, salesOf } from '../today/api.ts'
import { insteadIn } from '../money/moved.ts'

type Daily = Pick<Overview, 'owed' | 'shelf' | 'badges'>
type Previous = { day: string; held: Held; daily: Daily }

// Keep only the last projection per server. Even at one log position two people
// may see different records. Compare the projected objects, including their order.
// The house gets a fresh copy containing the current operator on every request.
function sameView(before: Held, next: Held) {
  return JSON.stringify(before.house) === JSON.stringify(next.house) && KINDS.every(kind => {
    if (kind === 'house') return true
    const a = before[kind], b = next[kind]
    return a === b || (!!a && !!b && a.length === b.length && a.every((one, i) => one === b[i]))
  })
}
export function overviewReader() {
  let last: Previous | undefined
  return {
    clear() { last = undefined },
    read(held: Held, now: number) {
      const day = dayKey(now)
      const daily = last?.day === day && sameView(last.held, held) ? last.daily : undefined
      const result = overview(held, now, daily)
      last = result && { day, held, daily: { owed: result.owed, shelf: result.shelf, badges: result.badges } }
      return result
    },
  }
}

export function overview(held: Held, now: number, cached?: Daily): Overview | undefined {
  const here = new Box({ read: async () => held, write: async () => { throw new Error('Read only') } }, held)
  const me = here.one('person', here.me)
  if (!me || me.access === 'guest' || me.agent || me.talent || roleSees(here, me, ['order', 'payment', 'bill']) !== 'all') return
  const orders = here.all('order')
  if (!(orders.length || here.all('bill').length || here.all('payment').length)) return
  if (!(orders.length || here.all('row').length || here.all('drawer').length || here.all('table').length > 1)) return
  const currency = ownMoney(here), today = dayKey(now), yesterday = new Date(now).setHours(0, 0, 0, 0) - 1
  // Orders and invoices in one sum, for whoever may read both whole.
  const all = closedTo(here, here.me, ['order', 'bill'], 'money') ? [] : salesOf(here), since = sinceOf(now), sells = all.some((one) => one.at >= since && one.at <= now)
  const zeroSale = () => ({ sold: { cents: 0, many: 0 }, was: { cents: 0, many: 0 }, course: [], others: 0 })
  const sales = (at: number, span: Span = 'day') => {
    if (!orders.length && !sells) return zeroSale()
    return salesIn(all, currency, at, span)
  }
  // Cutoffs in the course and cash figures move even without a write.
  const { cents, bills, who } = cached?.owed ?? owedLate(here, currency, today)
  const shelf = cached?.shelf ?? shelfOf(here, today)
  return {
    now, currency, zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    sales: { last: sales(yesterday), day: sales(now), week: sales(now, 'week'), month: sales(now, 'month') },
    came: cameIn(here.all('payment'), currency, now, insteadIn(here)), last: cameIn(here.all('payment'), currency, yesterday, insteadIn(here)),
    owed: { cents, bills, who }, shelf,
    badges: cached?.badges ?? eyesOf(here, now, shelf).map(({ id, page, many, cents, tone }) => ({ id, page, many, cents, tone })),
  }
}
