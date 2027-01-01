// origin: a partner's screen, taken over as code and set on the box.
// What the pages of the store share: the stock as it stands now, anew when a sale, a batch or a slip moves it, and whether this person may move goods.
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useAll, useBox, useMe } from '../base/box.ts'
import type { Store, StoreSlip } from '../base/model.ts'
import { useMayChange, useThings } from '../goods/use.ts'
import { isOwner, putsStockRight } from '../base/line.ts'
import { lyingIn, type Lying } from './lying.ts'
import { storesOf, waysOf } from './stores.ts'

export interface Stock { all: Lying[]; byId: Map<string, Lying>; stores: Store[]; ways: ReadonlyMap<string, StoreSlip>; /** Somebody here may send goods out, count them and carry them. */ may: boolean; owner: boolean; /** They finish a count themselves, and say yes to one that was handed in. */ rights: boolean; /** What things cost arrives here at all. */ costs: boolean }
export function useStock(): Stock {
  const box = useBox(), things = useThings(), slips = useAll('slip'), trips = useAll('trip'), house = useAll('house'), me = useMe(), change = useMayChange()
  const now = useMemo(() => { const stores = storesOf(box), ways = waysOf(box), all = lyingIn(box, things, stores, ways); return { all, stores, ways, byId: new Map(all.map((one) => [one.id, one])), costs: all.some((one) => one.value !== undefined) } }, [box, things, slips, trips, house])
  return { ...now, owner: isOwner(me), rights: putsStockRight(box, me), may: now.all.some((one, n, all) => (n === 0 || all[n - 1]!.thing.table !== one.thing.table) && change(one.thing.table, one.thing.row, one.thing.table.stock!.field)) }
}
/** Names things have been bought from, the most used first. */
export function useSellers(): string[] {
  const batches = useAll('batch'), buys = useAll('buy')
  return useMemo(() => { const n = new Map<string, number>(); for (const name of [...batches.map((one) => one.from), ...buys.map((one) => one.who)]) if (name?.trim()) n.set(name.trim(), (n.get(name.trim()) ?? 0) + 1); return [...n].sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0])).map(([name]) => name) }, [batches, buys])
}
/** Puts the cursor in the number of a line that was just taken, once it stands there. */
export function useLineFocus(list: RefObject<HTMLElement | null>): (id: string) => void {
  const wants = useRef('')
  useEffect(() => { const at = wants.current && list.current?.querySelector<HTMLInputElement>(`[data-line="${CSS.escape(wants.current)}"] input`); if (at) { wants.current = ''; at.focus(); at.select() } })
  return (id) => { wants.current = id }
}
