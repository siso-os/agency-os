// origin: siso build. What a product needs before it stands in the online shop: the house ticks it once, and may let what is ready go there by itself.
import { useState } from 'react'
import { Button, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Sheet } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import type { Table } from '../base/model.ts'
import { fill } from '../store/words.ts'
import { haltSays, useLeftT } from './left-words.ts'
import type { Thing } from './list.ts'
import { asksOf, haltsOf, needsOf, setNeeds, type Ask } from './ready.ts'

export function NeedsSheet({ tables, things, open, onClose }: { tables: Table[]; things: Thing[]; open: boolean; onClose: () => void }) {
  const l = useLeftT(); return <Sheet open={open} onClose={onClose} title={l.needs} description={l.needsLine}>{open ? <div className="gl-needs">{tables.map((table) => <Needs key={table.id} table={table} many={tables.length > 1} things={things.filter((one) => one.table.id === table.id)} onDone={onClose} />)}</div> : null}</Sheet>
}
function Needs({ table, things, many, onDone }: { table: Table; things: Thing[]; many: boolean; onDone: () => void }) {
  const box = useBox(), l = useLeftT(), house = useHouse(), { toast } = useToast(), [needs, setPicked] = useState<Ask[]>(() => needsOf(table)), [self, setSelf] = useState(!!table.sell!.self)
  const next: Table = { ...table, sell: { ...table.sell!, needs } }, lacks = (one: Thing) => haltsOf(next, one.row, house).length > 0, out = things.filter((one) => one.online && !one.halts.length && lacks(one)).length, ready = self && !table.sell!.self ? things.filter((one) => !one.online && !one.row.stood && !lacks(one)).length : 0
  const save = () => { setNeeds(box, table.id, { needs, self }); toast({ type: 'success', title: l.kept, action: { label: l.undo, onClick: () => { box.undo() } } }); onDone() }
  return (
    <section>
      {many ? <h3>{table.name}</h3> : null}
      <ul>{asksOf(table).map((ask) => <li key={ask}><label><input type="checkbox" checked={needs.includes(ask)} onChange={(event) => setPicked(event.target.checked ? [...needs, ask] : needs.filter((one) => one !== ask))} />{haltSays(l, table, ask)}</label></li>)}</ul>
      {table.sell!.online ? <label><input type="checkbox" checked={self} onChange={(event) => setSelf(event.target.checked)} /><span>{l.self}<small>{l.selfWhy}</small></span></label> : null}
      {out || ready ? <p role="status">{[out ? fill(l.wouldGo, { n: formatNumber(out) }) : '', ready ? fill(l.selfNow, { n: formatNumber(ready) }) : ''].filter(Boolean).join(' ')}</p> : null}
      <Button onClick={save}>{l.keep}</Button>
    </section>
  )
}
