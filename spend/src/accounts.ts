// Narrow projection of Spend's current month for a single house. Never send notes, charges or access keys.
import type { MonthView } from './view.ts'

export function accountCosts(month: Pick<MonthView, 'today' | 'groups'>) {
  return month.groups.flatMap(group => group.items.flatMap(({ commitment: c }) => {
    if (!c || c.state !== 'active' || c.started_on > month.today) return []
    const monthly = Number(c.monthly.minor)
    if (!Number.isSafeInteger(monthly)) throw new RangeError('Invalid monthly amount')
    return [{ id: c.id, monthly, currency: c.monthly.currency, renew: c.next_on }]
  }))
}
