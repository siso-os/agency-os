// origin: siso build. A table small enough to hold in the hand. It stands among all tables, and on the first page of a business that has more
// tables than pages.
import { useBox } from '../base/box.ts'
import { Glyph, TONE } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import type { Field, Row, Table } from '../base/model.ts'
import { Ground } from '../base/parts.tsx'
import { count, to } from '../base/words.ts'
import { doneOf, optionOf, say } from '../fields/api.ts'

/** Those worth a place on the first page: starred, then where work moves from one state to the next, then the fullest. */
export const foremost = (tables: Table[], rows: Row[], most: number): Table[] => {
  const many = new Map<string, number>(); for (const row of rows) if (!row.bin) many.set(row.table, (many.get(row.table) ?? 0) + 1)
  return tables.filter((one) => many.get(one.id)).sort((a, z) => Number(!!z.star) - Number(!!a.star) || Number(!!doneOf(z)) - Number(!!doneOf(a)) || many.get(z.id)! - many.get(a.id)! || a.order - z.order).slice(0, Math.max(0, most))
}

const rightOf = (table: Table, first?: Field, choice?: Field): Field | undefined => {
  const rest = table.fields.filter((one) => one.id !== first?.id && one.id !== choice?.id)
  const by = (types: string[]) => rest.find((one) => types.includes(one.type))
  return by(['money']) ?? by(['date']) ?? by(['percent']) ?? choice ?? by(['number', 'live', 'sum']) ?? by(['text', 'email', 'phone', 'url', 'link'])
}

/** A table small enough to hold in the hand: the cover somebody picked for it, or else its real column names and first rows. */
export function TableCard({ table, rows }: { table: Table; rows: Row[] }) {
  const box = useBox(), first = table.fields[0], choice = table.fields.find((one) => one.type === 'choice'), right = rightOf(table, first, choice)
  const shown = [...rows].sort((a, z) => a.order - z.order).slice(0, 4)
  return (
    <a className="ws-table-card" href={to('tables', table.id)}>
      {table.cover ? <Ground cover={table.cover} className="ws-tbl-cover" /> : <span className="ws-tbl-peek" aria-hidden="true">
        <span className="ws-tbl-peek-sheet">
          <span className="ws-tbl-peek-head"><span>{first?.name ?? table.name}</span>{right ? <span>{right.name}</span> : null}</span>
          {shown.map((row) => {
            const pick = choice ? optionOf(choice, row.values[choice.id]) : undefined
            const value = right && right.id !== choice?.id ? say(box, table, row, right) : ''
            return (
              <span key={row.id} className="ws-tbl-peek-row">
                <span className="ws-tbl-peek-name">{choice && right?.id !== choice.id ? <i className="ws-tbl-peek-dot" style={pick ? TONE[pick.tone] : undefined} /> : null}<span>{rowName(box, row.id)}</span></span>
                {right?.id === choice?.id ? (pick ? <em className="ws-tbl-peek-pill" style={TONE[pick.tone]}>{pick.label}</em> : <span />) : value ? <span className="ws-tbl-peek-val">{value}</span> : null}
              </span>
            )
          })}
        </span>
      </span>}
      <span><Glyph icon={table.icon} size={18} tile /><b>{table.name}</b><small>{count(rows.length, `${table.one.toLowerCase()}|${table.name.toLowerCase()}`)}</small></span>
    </a>
  )
}
