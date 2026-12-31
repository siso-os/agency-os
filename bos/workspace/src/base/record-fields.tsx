// origin: siso build. Customers, Products and staff Tables share the row editors and column rules.
import { useMayChange } from '../goods/use.ts'
import { allows, blind, limitsOf } from '../roles/rights.ts'
import { Change, Value } from '../tables/fields.tsx'
import { useAll, useBox, useMe, useSaving } from './box.ts'
import type { Field, Row, Table } from './model.ts'

/** Recheck an open record when roles change, before displaying even its title. */
export function usePreviewAccess() {
  const box = useBox(), me = useMe()
  useAll('role')
  const limits = limitsOf(box, me)
  return (row: Row) => {
    const current = box.one('row', row.id), table = box.one('table', row.table)
    if (!me || !current || current.bin || !table || current.table !== table.id) return false
    const name = table.fields[0]
    return allows(box, limits, 'row', current, (kind, item) => !!box.one(kind, item.id)) &&
      !!name && !blind(box, limits, table.id, current)?.has(name.id)
  }
}

/** Only the fields this person sees, with the same per-column permission test as Products. */
export function PreviewFields({ table, row, editable }: { table: Table; row: Row; editable?: (field: Field) => boolean }) {
  const box = useBox(), me = useMe(), may = useMayChange(), saving = useSaving()
  const hidden = blind(box, limitsOf(box, me), table.id, row)
  if (!hidden || !box.one('row', row.id)) return null
  return <dl className="ws-facts">{table.fields.slice(1).filter(field => !hidden.has(field.id)).map(field => {
    const change = !box.still && saving.state !== 'waiting' && (!editable || editable(field)) && may(table, row, field.id)
    return <div key={field.id} data-type={field.type}><dt>{field.name}</dt>
      <dd data-still={!change || undefined}>{change ? <Change make={false} table={table} row={row} field={field} /> : <Value table={table} row={row} field={field} />}</dd>
    </div>
  })}</dl>
}
