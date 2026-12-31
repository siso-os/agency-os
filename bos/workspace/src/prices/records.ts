import type { SeesFn, WritesFn } from '../base/server-kind.ts'
import { limitsOf, seesCell } from '../roles/rights.ts'
import type { PriceRun } from './batch.ts'

export const seesRun: SeesFn<PriceRun> = (me, run, { here, sees, isOwner }) => {
  if (!isOwner(me) && run.by !== me.id) return false
  const limits = limitsOf(here, me)
  return Array.isArray(run.lines) && run.lines.every(line => {
    const row = line && here.one('row', line.row), table = row && here.one('table', row.table)
    return !!row && !!table?.sell && sees(here, me.id, 'row', row) && seesCell(here, limits, row.table, line.field, row) &&
      seesCell(here, limits, row.table, table.sell.price, row)
  })
}
export const writesRun: WritesFn<PriceRun> = ({ me, was, now }) =>
  was || !now ? 'fixed' : me.agent || now.by !== me.id ? 'name' : true
