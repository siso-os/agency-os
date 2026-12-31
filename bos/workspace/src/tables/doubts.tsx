// origin: siso build. What nothing in a sheet settles, asked about in one line each: whether 03/04 is in April or in March, whether 1.234 is more than a
// thousand, and what a column is that is nearly all of one kind.
import { formatCount, formatNumber } from '@siso-blocks/bos/ui'
import { Chips } from '@siso-blocks/bos/desk'
import { readNumber } from '../base/number.ts'
import { fill } from '../store/words.ts'
import type { IntoT } from './into-words.ts'
import type { Column } from '../sheets-in/study.ts'
import { useTableWords } from './table-words.ts'
import { dayWords, readDay, type DayOrder } from '../fields/api.ts'

/** The two ways a doubtful column can be read, as what is written over it then. */
export function answersOf(column: Column): { id: string; to: Partial<Column> }[] {
  const { doubt } = column; if (!doubt) return []
  if (doubt.of === 'order') return [{ id: 'dmy', to: { order: 'dmy' } }, { id: 'mdy', to: { order: 'mdy' } }]
  if (doubt.of === 'unit') return [{ id: 'part', to: { share: 'part' } }, { id: 'percent', to: { share: 'percent' } }]
  return doubt.of === 'point' ? [{ id: ',', to: { point: ',' } }, { id: '.', to: { point: '.' } }] : [{ id: doubt.or, to: { type: doubt.or } }, { id: column.type, to: { type: column.type } }]
}
export function Doubts({ columns, off, t, onSay }: { columns: readonly Column[]; off?: (n: number) => boolean; t: IntoT; onSay: (n: number, to: Partial<Column>) => void }) {
  const w = useTableWords(), all = columns.map((column, n) => ({ column, n })).filter(({ column, n }) => column.doubt && !off?.(n)); if (!all.length) return null
  const label = (column: Column, id: string): string => { const { doubt } = column; if (!doubt) return ''; if (doubt.of === 'kind') return w[id as 'text']; if (doubt.of === 'unit') { const n = readNumber(doubt.said, 'en', column.point); return `${formatCount(id === 'part' ? Math.round(n * 1e10) / 1e8 : n, 3)}%` } if (doubt.of === 'order') return dayWords(readDay(doubt.said, id as DayOrder) ?? '') || doubt.said; const figure = doubt.said.replace(/[^\d.,]/g, ''), [whole = '', rest = ''] = figure.split(/[.,]/), dots = figure.includes('.') ? '.' : ','; return dots === id ? formatCount(Number(`${whole}.${rest}`), 3) : formatNumber(Number(whole + rest)) }
  return (
    <section className="ws-into-doubts"><h3>{t.doubts}</h3>
      <ul>{all.map(({ column, n }) => { const { doubt } = column, asks = doubt!.of === 'kind' ? fill(t.kind, { n: formatNumber(doubt!.n), all: formatNumber(doubt!.all), c: column.name, k: w[doubt!.or] }) : fill(t[doubt!.of], { s: doubt!.said, c: column.name }); return (
        <li key={n}><p>{asks}</p><Chips label={asks} value="" onValueChange={(id) => { const one = answersOf(column).find((each) => each.id === id); if (one) onSay(n, one.to) }} options={answersOf(column).map(({ id }) => ({ value: id, label: label(column, id) }))} /></li>) })}</ul>
    </section>
  )
}
