// origin: siso build. What more than one page after a sale shows: how far something is, whether it is under warranty, and which of our things somebody takes.
import { SearchSelect, formatNumber } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import type { Claim, Tone } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { fill } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { sellable } from '../stock/word.ts'
import { stockOf } from '../stock/stock.ts'
import { inCover } from './sold.ts'
import { useT } from './say.ts'
import '../base/state.css'

export const State = ({ said }: { said: { label: string; tone: Tone } }) => <span className="ws-dlv-state" style={TONE[said.tone]}>{said.label}</span>
/** Nobody types this: it is what the sale says. */
export function Covered({ claim: { cover, fault } }: { claim: Pick<Claim, 'cover' | 'fault'> }) {
  const t = useT(), yes = inCover({ cover, fault })
  return <span className="ws-aft-cover" data-yes={yes || undefined}>{fault ? fill(t.fault, { w: fault.why }) : cover.until ? fill(yes ? t.covered : t.over, { d: day(cover.until) }) : t.noCover}</span>
}
/** One of the things we count. */
export function PickThing({ label, value, onValueChange, only }: { label: string; value: string; onValueChange: (id: string) => void; only?: 'sold' }) {
  const box = useBox(), t = useT(), rows = useAll('row'), { lang } = useHouse(), tables = new Map(box.all('table').filter((one) => (only ? !!one.sell : !!stockOf(one))).map((one) => [one.id, one]))
  const options = rows.flatMap((row) => { const table = tables.get(row.table); if (!table || row.bin) return []; const name = rowName(box, row.id), left = stockOf(table) ? sellable(box, table, row) : undefined, code = table.sell?.code ? String(row.values[table.sell.code] ?? '') : ''; return name ? [{ value: row.id, label: name, hint: [code, left === undefined ? '' : fill(t.left, { n: formatNumber(left) })].filter(Boolean).join(' · ') }] : [] })
  return <SearchSelect key={lang} label={label} placeholder={t.find} emptyMessage={t.none} value={value || null} onValueChange={(id) => onValueChange(id ?? '')} options={options} />
}
