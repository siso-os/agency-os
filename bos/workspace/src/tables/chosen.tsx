// origin: siso build. Several rows at once: how many are chosen, the one or two things that can be changed for all of them, away with them.
import { Trash2, X } from 'lucide-react'
import { ToolRow } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Table } from '../base/model.ts'
import { words } from '../base/words.ts'
import { usePicked } from '../chat/use-around.ts'
import { Change } from './fields.tsx'
import { setMany } from '../fields/api.ts'

const useT = words({ chosen: 'chosen', bin: 'Throw away', drop: 'Stop choosing' }, { chosen: 'đã chọn', bin: 'Bỏ vào thùng rác', drop: 'Bỏ chọn' })
export function Chosen({ table, ids, onDone }: { table: Table; ids: ReadonlySet<string>; onDone: () => void }) {
  const box = useBox(), t = useT(), nobody = { id: '', table: table.id, order: 0, by: '', at: 0, made: 0, values: {} }
  usePicked(table.id, ids)
  return (
    <ToolRow className="ws-chosen" label={`${ids.size} ${t.chosen}`}><b>{ids.size} {t.chosen}</b>
      {table.fields.filter((one) => one.type === 'choice' || one.type === 'person').slice(0, 2).map((field) => <span key={field.id}><small>{field.name}</small><Change table={table} row={nobody} field={field} onChange={(value) => setMany(box, new Map([...ids].flatMap((id) => { const row = box.one('row', id); return row ? [[id, { ...row.values, [field.id]: value }] as const] : [] })))} /></span>)}
      <button type="button" onClick={() => { const bin = Date.now(); box.together(() => { for (const id of ids) box.patch('row', id, { bin }) }); onDone() }}><Trash2 aria-hidden="true" />{t.bin}</button><button type="button" aria-label={t.drop} onClick={onDone}><X aria-hidden="true" /></button>
    </ToolRow>
  )
}
