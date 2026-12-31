// origin: siso build. Index the settled debt pieces: split payments, orders without invoices, old debts, and what is on its way already.
import { numberSeries } from '@siso-blocks/bos/ui'
import type { Coming, ComingPiece } from '../debts/owed.ts'

export const DUE_PARTS = ['late', 'soon', 'later', 'undated', 'sent'] as const satisfies readonly ComingPiece['in'][]
const COLOURS: Record<ComingPiece['in'], string> = { late: 'var(--sys-crit)', soon: 'var(--sys-warn)', later: 'var(--sys-action)', undated: 'var(--sys-ink-muted)', sent: 'var(--sys-ok)' }

/** The three parts by date always stand there. What has no day and what was sent stand beside them only while there is some, and at no date. */
export function receivable(owed: Coming, names: Record<ComingPiece['in'], string>) {
  const parts = DUE_PARTS.filter((id) => !['undated', 'sent'].includes(id) || owed[id]).map((id) => ({ id, label: names[id], colour: COLOURS[id] }))
  return numberSeries(owed.pieces, parts, (one) => ({ day: one.in === 'sent' ? undefined : one.due, part: one.in, value: one.owes }), owed.total)
}
