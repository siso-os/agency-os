import { useState } from 'react'
import { Button, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Fact } from './box.tsx'
import type { Thing } from './list.ts'
import { channels, pasteFacts, completeness, missing, type Resolved } from './specs.ts'
import { useSpecT } from './spec-words.ts'
import { useKeep, useMayChange } from './use.ts'
import './specs.css'

export function Focus({ one, facts, need }: { one: Thing; facts: Resolved[]; need?: string }) {
  const box = useBox(), house = useHouse(), s = useSpecT(), may = useMayChange(), { toast } = useToast(), [raw,type] = useState('')
  const [open,toggle] = useKeep<boolean>('other-facts'), { table,row } = one, edit = (id:string) => may(table,row,id)
  const line = ({ field,rule }: Resolved) => <Fact key={field.id} field={field} table={table} row={row} currency={house.currency} may={edit(field.id)}
    name={[field.name,field.fact?.unit,missing(row.values[field.id]) ? channels.some(c => rule[c] === 'need') ? s.need : channels.some(c => rule[c] === 'nice') ? s.nice : s.missing : ''].filter(Boolean).join(' · ')} />
  const main = facts.filter(f => f.focus), rest = facts.filter(f => !f.focus), preview = pasteFacts(table,row,raw,edit), entries = Object.entries(preview.values)
  const fill = () => {
    const current = box.one('row',one.id), latest = box.one('table',table.id)
    if (!current || current.bin || !latest) return
    const { values } = pasteFacts(latest,current,raw,id => may(latest,current,id))
    if (!Object.keys(values).length) return
    box.patch('row',one.id,{ values: { ...current.values,...values }, at: Date.now(), by: box.me })
    type('')
    toast({ type: 'success',title: s.saved,action: { label: s.undo,onClick: () => { box.undo() } } })
  }
  return <section className="gf-paste">
    <div className="gf-bar"><strong>{s.focus} {main[0]?.automatic && <small>· {s.automatic}</small>}</strong>
      {channels.map(c => { const n = completeness(table,row,c); return n.total ? <small key={c}>{s[c]} {n.filled}/{n.total}</small> : null })}</div>
    <dl className="gt-facts">{main.map(line)}</dl>
    {!!rest.length && <details open={open ?? rest.some(r => 'field:' + r.field.id === need)} onToggle={e => toggle(e.currentTarget.open)}><summary>{s.other} · {rest.length}</summary><dl className="gt-facts">{rest.map(line)}</dl></details>}
    {facts.some(f => !f.hidden && edit(f.field.id)) && <details><summary>{s.paste}</summary>
      <Textarea aria-label={s.paste} rows={4} placeholder={s.example} value={raw} onChange={e => type(e.target.value)} />
      {!!entries.length && <ul>{entries.map(([id,value]) => { const field = table.fields.find(f => f.id === id)!; return <li key={id}>{field.name} → {field.options?.find(o => o.id === value)?.label ?? value} {field.type === 'number' && field.fact?.unit}</li> })}</ul>}
      {!!preview.skipped.length && <p role="status">{s.skipped} · {preview.skipped.join(' · ')}</p>}
      <Button disabled={!entries.length} onClick={fill}>{s.fill} · {entries.length}</Button>
    </details>}
  </section>
}
