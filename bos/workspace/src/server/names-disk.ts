// origin: siso build. What the kept book of names (`masks/kept.ts`) asks of the disk. A record is read past everything held at hand, as it stands there now.
import type { Disk } from '../masks/kept.ts'
import type { BigTables } from './big-tables.ts'

export const bookDisk = (big: BigTables, settled: () => boolean): Disk => ({
  last: () => big.logN(),
  hand: () => big.hand(),
  since: (n, most) => big.changes(n, most),
  page: (of, after, many) => big.page(of, after, many),
  one: (of, id) => big.queryWhere(of, 'id = ?', id)[0],
  rowsIn: (table, most) => { if (big.countWhere('row', "json_extract(value, '$.table') = ?", table) > most) return undefined; return big.idsBy('row', 'table', table) },
  settled,
})
