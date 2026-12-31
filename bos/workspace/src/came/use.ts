// origin: siso build. What the pages of `came/` read of the box, worked out once for as long as nothing of it changes.
import { useMemo } from 'react'
import { useAll, useBox } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { channelIn, sourcesOf, type Counts, type Reader } from './source.ts'

export function useSources(counts: Counts = 'last'): Reader { const box = useBox(), adverts = useAll('advert'), routes = useAll('route'), threads = useAll('thread'), rows = useAll('row'), evenings = useAll('evening'); return useMemo(() => sourcesOf(box, counts), [box, counts, adverts, routes, threads, rows, evenings]) }
const real = (one: Order) => one.state !== 'draft' && one.state !== 'cancelled' && !one.quote
/** The orders each link brought. */
export function useByRoute(): ReadonlyMap<string, Order[]> { const orders = useAll('order'), from = useSources(); return useMemo(() => { const out = new Map<string, Order[]>(); for (const one of orders) { const id = real(one) ? from.of(one).route : undefined; if (id) out.set(id, [...(out.get(id) ?? []), one]) } return out }, [orders, from]) }
/** The way in of one sale, by the number of its order. A paper without an order has none. */
export function useSourceOf(): (sale: string) => string { const box = useBox(), orders = useAll('order'), from = useSources(); return useMemo(() => { const kept = new Map<string, string>(); return (id) => { const had = kept.get(id); if (had !== undefined) return had; const order = box.one('order', id), one = order ? from.of(order) : undefined, said = one ? channelIn(one, box.one('route', one.route)) : ''; kept.set(id, said); return said } }, [box, orders, from]) }
