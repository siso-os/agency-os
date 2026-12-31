// origin: siso build. What a person may do in Buying. Plain, so the server asks the same.
import type { Box } from '../base/box.ts'
import { limitsOf, noSupplierPrices } from '../roles/api.ts'
import { lotOf, tableLot } from '../roles/things.ts'
import { shelves } from './find.ts'

export interface May { /** Sees what things cost. */ money: boolean; /** Writes purchases and takes them in. */ write: boolean; /** Asks for money for a supplier: that writes a bill, and nothing about the goods. */ pay: boolean }
export function mayBuy(box: Box): May {
  const me = box.one('person', box.me), limits = limitsOf(box, me), tables = shelves(box)
  const money = !noSupplierPrices(box, limits) && limits.every(({ roles }) => tables.every((table) => roles.some((role) => tableLot(role, table.id).money !== 'hidden')))
  return { money, pay: money && me?.access !== 'guest' && limits.every(({ roles }) => roles.some((role) => { const lot = lotOf(role, 'bills'); return lot.sees !== 'none' && !!lot.add })), write: me?.access !== 'guest' && limits.every(({ roles }) => tables.every((table) => roles.some((role) => tableLot(role, table.id).change))) }
}
