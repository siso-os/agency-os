// origin: siso build. Who an invoice or an order can be for: the rows of any table with an email in it, which are people or companies.
import type { Box } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { rowName } from '../base/links.ts'
import type { Pickable } from '../base/pop.tsx'

export const knownTo = (box: Box): Pickable[] => box.all('table').flatMap((table) => { const mail = table.fields.find((one) => one.type === 'email'); return mail ? box.all('row').filter((row) => row.table === table.id && !row.bin).map((row) => ({ id: row.id, label: rowName(box, row.id), line: String(row.values[mail.id] ?? ''), group: table.name, mark: <Glyph icon={table.icon} size={16} /> })) : [] })
