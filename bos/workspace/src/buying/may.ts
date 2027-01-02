// origin: siso build. What a person may do in Buying. Plain, so the server asks the same.
import type { Box } from '../base/box.ts'
import { buysForSales, forSale, limitsOf, noSupplierDebt, noSupplierListPrices, noSupplierPrices } from '../roles/api.ts'
import { lotOf, tableLot } from '../roles/things.ts'
import type { Buy } from '../base/model.ts'
import { shelves } from './find.ts'

export interface May { /** Sees what a purchase came to. */ money: boolean; /** Sees what of it is still owed. */ owed: boolean; /** Writes purchases and takes them in. */ write: boolean; /** Those an order waits for as well (`forSale`). */ sales: boolean; /** Asks for money for a supplier: that writes a bill, and nothing about the goods. */ pay: boolean }
export function mayBuy(box: Box): May {
  const me = box.one('person', box.me), limits = limitsOf(box, me), tables = shelves(box)
  const costs = !noSupplierPrices(box, limits) && limits.every(({ roles }) => tables.every((table) => roles.some((role) => tableLot(role, table.id).money !== 'hidden')))
  const write = me?.access !== 'guest' && limits.every(({ roles }) => tables.every((table) => roles.some((role) => tableLot(role, table.id).change)))
  return { money: costs || (noSupplierPrices(box, limits) && !noSupplierListPrices(box, limits)), owed: costs || (noSupplierPrices(box, limits) && !noSupplierDebt(box, limits)), pay: costs && me?.access !== 'guest' && limits.every(({ roles }) => roles.some((role) => { const lot = lotOf(role, 'bills'); return lot.sees !== 'none' && !!lot.add })), write, sales: write && buysForSales(box, limits) }
}
/** What they may do with this one: a purchase an order waits for is not everybody's to confirm, take in or change. */
export const mayOn = (may: May, buy: Pick<Buy, 'state' | 'order'>): May => (may.write && !may.sales && forSale(buy) ? { ...may, write: false } : may)
