// origin: siso build. The pay, live: what a month comes to now, who may see it, and the names a share is given by.
import { useEffectEvent, useLayoutEffect, useMemo, type ReactNode } from 'react'
import { useAll, useBox } from '../base/box.ts'
import type { PayOnce } from '../base/model.ts'
import { kindOf, peopleTables } from '../customers/who.ts'
import { textIn } from '../goods/list.ts'
import { useToday } from '../profit/use.ts'
import { countMonth, pays } from './run.ts'

export function usePays() { const box = useBox(); useAll('role'); useAll('person'); return pays(box, box.me) }
/** What changes what a month comes to. */
export function useMoves() {
  const all = [useAll('person'), useAll('shift'), useAll('week'), useAll('terms'), useAll('share'), useAll('payrun'), useAll('order'), useAll('route'), useAll('payment'), useAll('bill'), useAll('row'), useAll('table'), useAll('trip'), useAll('batch'), useAll('house'), useAll('rate')] as const
  return all
}
const NO: PayOnce[] = []
/** The month as it counts now, with what was put on top of it and is not agreed yet. */
export function useCount(month: string, once: PayOnce[] = NO) { const box = useBox(), today = useToday(), moves = useMoves(); return useMemo(() => countMonth(box, month, once), [box, month, once, today, ...moves]) }
/** Kinds of customers and groups of goods a share can be for. */
export function useScopes(): { kinds: { value: string; label: string }[]; groups: { value: string; label: string }[]; kind: (id: string) => string } {
  const box = useBox(), tables = useAll('table'), rows = useAll('row')
  return useMemo(() => {
    const kinds = peopleTables(box).flatMap((table) => table.fields.find((one) => one.type === 'choice')?.options ?? []).map((one) => ({ value: one.id, label: one.label })), sells = new Map(tables.filter((one) => one.sell?.group).map((one) => [one.id, one])), groups = new Set<string>()
    for (const row of rows) { const table = row.bin ? undefined : sells.get(row.table); if (table) groups.add(textIn(table, row, table.sell!.group)) }
    groups.delete('')
    return { kinds, groups: [...groups].sort((a, z) => a.localeCompare(z)).map((one) => ({ value: one, label: one })), kind: (id) => kinds.find((one) => one.value === id)?.label ?? id }
  }, [box, tables, rows])
}
/** What a view puts into the first row of its page: put there anew when `said` changes, taken out when it goes. */
export function useTold(said: string, shows: () => ReactNode, put: (what: ReactNode) => void) { const tell = useEffectEvent(() => put(shows())); useLayoutEffect(() => { tell(); return () => put(null) }, [said, put]) }
