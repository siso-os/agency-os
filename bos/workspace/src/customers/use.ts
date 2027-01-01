// origin: siso build. What the customer pages read together, and what whoever looks may do there.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, type Box } from '../base/box.ts'
import type { Row, Table } from '../base/model.ts'
import { mayOrder } from '../order-rules/door.ts'
import { lotOf } from '../roles/api.ts'
import { blind, limitsOf } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import { dayKey } from '../fields/values.ts'
import { knownOf, NOBODY, seenOf, type Known } from './book.ts'
import { stageOf, talkingTo, toldOf, type Stage } from './stage.ts'
import { buyerOf, kindOf, peopleTables, type Buyer } from './who.ts'

export interface Customer extends Buyer { table: Table; kind: string; known: Known; stage: Stage; /** When they last bought, wrote or spoke with us. */ seen?: number }
export function useCustomers(): { list: Customer[]; tables: Table[]; today: string } {
  const box = useBox(), rows = useAll('row'), tables = useAll('table'), orders = useAll('order'), payments = useAll('payment'), bills = useAll('bill'), olds = useAll('openingDebt'), threads = useAll('thread'), calls = useAll('call'), turns = useAll('turn'), now = useNow(60_000), today = dayKey(now)
  const people = useMemo(() => { const all = peopleTables(box), by = new Map(all.map((one) => [one.id, one])); return { tables: all, list: rows.flatMap((row) => { const table = by.get(row.table); if (!table || row.bin) return []; const one = buyerOf(box, table, row); return one.name ? [{ ...one, table, kind: kindOf(table, row)?.label ?? '' }] : [] }) } }, [box, rows, tables, orders]), known = useMemo(() => knownOf(box), [box, orders, payments, bills, olds])
  const seen = useMemo(() => seenOf(box, known), [box, known, threads, calls])
  const told = useMemo(() => toldOf(box), [box, calls]), talks = useMemo(() => talkingTo(box, now), [box, orders, threads, turns, now])
  const list = useMemo(() => people.list.map((one): Customer => { const at = seen.get(one.id), had = known.get(one.id) ?? NOBODY; return { ...one, known: had, stage: stageOf(had, { told: told.get(one.id), talks: talks.has(one.id) }, now), ...(at ? { seen: at } : {}) } }).sort((a, z) => a.name.localeCompare(z.name)), [people, known, seen, told, talks, now])
  return { list, tables: people.tables, today }
}
export interface May { /** Changes who they are, and adds somebody. */ write: boolean; /** Makes orders and quotes for them. */ sell: boolean; /** Takes in what they owe. */ take: boolean; /** Writes down what was said, and answers them. */ speak: boolean; /** Puts two together: only whoever sees everything of both, or some of it would stay behind. */ join: boolean }
export function mayWith(box: Box, table: Table | undefined): May {
  const me = box.one('person', box.me), inside = !!me && me.access !== 'guest'
  const limits = limitsOf(box, me)
  const write = inside && !!table && limits.every(({ roles }) => roles.some(role => tableLot(role, table.id).change))
  const join = write && !!table && !blind(box, limits, table.id)?.size &&
    limits.every(({ roles }) => roles.some(role => role.parts.customers?.change && role.parts.customers.sees !== 'none'))
  // The server asks the same before it takes money in (`roles/rights.ts`, `takesOwed`). Who makes the orders takes what is paid on them.
  const sell = mayOrder(box, box.me), take = sell || (inside && limits.every(({ roles }) => roles.some((role) => (['owed', 'bills'] as const).some((part) => { const lot = lotOf(role, part); return lot.sees === 'all' && lot.add }))))
  return { write, sell, take, speak: inside, join }
}
export function useMay(table: Table | undefined): May { const box = useBox(), roles = useAll('role'), people = useAll('person'); return useMemo(() => mayWith(box, table), [box, table, roles, people]) }
/** What changed between the row and the form, and nothing else. */
export const changed = (row: Row, form: Row['values']): string[] => [...new Set([...Object.keys(row.values), ...Object.keys(form)])].filter((key) => JSON.stringify(row.values[key] ?? '') !== JSON.stringify(form[key] ?? ''))
