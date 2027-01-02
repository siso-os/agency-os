// origin: a partner's screens, taken over as code and set on the box. What the supplier pages read, live, and what this person may do there.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, type Box } from '../base/box.ts'
import { shelves } from '../buying/find.ts'
import { limitsOf, noSupplierPrices } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import { mayAskToSell } from './sell-ask.ts'
import { withPrices, workOf, type Work } from './work.ts'

/** An old list turns old by the hour, not by the second. */
export function useWork(): Work & { now: number } {
  const box = useBox(), now = useNow(600_000), house = useHouse(), lists = useAll('supply'), pairs = useAll('pair'), rows = useAll('row'), tables = useAll('table'), roles = useAll('role'), people = useAll('person')
  return useMemo(() => { const work = workOf(box, now); return { ...(maySupply(box).money ? withPrices(work) : work), now } }, [box, now, house.lang, lists, pairs, rows, tables, roles, people])
}
export interface May { /** Sees what things cost, so what suppliers ask as well. */ money: boolean; /** Brings lists in and says what a code is. */ write: boolean; /** Asks for a line to be sold, for an owner or a deputy to say yes (`supply/sell-ask.ts`). */ ask: boolean }
export function maySupply(box: Box): May {
  const me = box.one('person', box.me), limits = limitsOf(box, me), tables = shelves(box)
  return { money: !noSupplierPrices(box, limits), write: me?.access !== 'guest' && limits.every(({ roles }) => !tables.length || tables.some((table) => roles.some((role) => tableLot(role, table.id).change))), ask: mayAskToSell(box, me) }
}
export function useMaySupply(): May { const box = useBox(), roles = useAll('role'), people = useAll('person'), tables = useAll('table'); return useMemo(() => maySupply(box), [box, roles, people, tables]) }
