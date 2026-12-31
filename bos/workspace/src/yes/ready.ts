// origin: siso build. What a business is likely to want a yes for first, made from what it has: its own tables, its own money.
import type { Box } from '../base/box.ts'
import { newId, type Gate, type Table } from '../base/model.ts'
import { minorDigits } from '@siso-blocks/bos'
import { kindOf } from './say.ts'

type Draft = Omit<Gate, 'id' | 'by' | 'at'>
export type GateKind = ReturnType<typeof kindOf>
export const GATE_KINDS: GateKind[] = ['send', 'cancel', 'refund', 'off', 'change', 'new', 'gone', 'rights']
const tablesOf = (box: Box) => [...box.all('table')].sort((a, z) => a.order - z.order), figure = (table: Table | undefined) => table?.fields.find((one) => one.type === 'money')
/** A sum that is worth a second look, in the smallest unit of the house's money: a round one, whatever the money. */
const worth = (box: Box) => { const { currency = 'USD', upTo } = box.one('house', 'house') ?? {}, digits = minorDigits(currency); return upTo || (digits ? 1000 * 10 ** digits : 10_000_000) }
export function draftOf(box: Box, kind: GateKind): Draft {
  const all = tablesOf(box)
  if (kind === 'send') return { on: 'send', over: worth(box), who: 'above' }
  if (kind === 'refund') return { on: 'refund', who: 'above' }
  if (kind === 'cancel' || kind === 'off' || kind === 'rights') return { on: kind, who: 'owner' }
  const table = (kind === 'change' ? all.find(figure) : undefined) ?? all[0], field = kind === 'change' ? figure(table) : undefined
  return { on: 'row', does: kind, table: table?.id, ...(field ? { fields: [field.id] } : {}), who: 'owner' }
}
export const addGate = (box: Box, draft: Draft) => box.put('gate', { ...draft, id: newId(), by: box.me, at: Date.now() })
/** Those that are not there yet. */
export function readyGates(box: Box): Draft[] {
  const had = new Set(box.all('gate').map((one) => `${kindOf(one)} ${one.table ?? ''}`))
  return (['send', 'cancel', ...(box.all('order').length ? (['refund', 'off'] as const) : []), 'change', 'gone', 'rights'] as const).map((kind) => draftOf(box, kind)).filter((one) => (one.on !== 'row' || !!one.table) && !had.has(`${kindOf(one)} ${one.table ?? ''}`))
}
