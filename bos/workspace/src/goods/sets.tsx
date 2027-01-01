import { useState } from 'react'
import { Button, Input, Select, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Field, type Table } from '../base/model.ts'
import { Bar } from '../base/page-bar.tsx'
import { shopTables, type Thing } from './list.ts'
import { units } from './measure.ts'
import { heldBack } from './ready.ts'
import { useSpecT } from './spec-words.ts'
import { canSetFacts, channels, factFields, inGroup, missing, resolveFacts, sections, specError, type Rule } from './specs.ts'
import { useMayShape, useThings } from './use.ts'
import { useT } from './words.ts'
import './specs.css'

export default function Sets() {
  const box = useBox(), me = useMe(), all = useThings(), shape = useMayShape(), t = useT(), s = useSpecT(), [id,pick] = useState('')
  const tables = shopTables(box).filter(table => table.sell?.group && shape(table) && canSetFacts(box,me)), table = tables.find(t => t.id === id) ?? tables[0]
  return <div className="ws-sheet gd-page gf">
    <Bar title={s.sets} say={t.more} back={{ at: ['goods'], label: t.title }} />
    {tables.length > 1 && <Select aria-label={t.title} value={table?.id} onChange={e => pick(e.target.value)}>{tables.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>}
    {table && <Editor key={table.id} table={table} things={all.filter(t => t.table.id === table.id)} />}
  </div>
}
function options(field: Field | undefined, things: Thing[]) {
  if (!field) return []
  const values = new Map(field.options?.map(o => [o.id,o.label]))
  for (const one of things) {
    const v = String(one.row.values[field.id] ?? '')
    if (v && !values.has(v)) values.set(v,v)
  }
  return [...values].map(([id,label]) => ({id,label}))
}
function Editor({ table, things }: { table: Table; things: Thing[] }) {
  const s = useSpecT(), box = useBox(), house = useHouse(), { toast } = useToast()
  const [original,start] = useState(table), [draft,set] = useState(table), [groupId,choose] = useState(''), [kind,apply] = useState(''), [name,typeName] = useState(''), [number,numeric] = useState(false)
  const sell = draft.sell!, specs = sell.specs ?? { rules: [] }, fields = factFields(draft), at = (id?: string) => draft.fields.find(f => f.id === id)
  const groups = options(at(sell.group),things), group = groupId || groups[0]?.id || '', members = things.filter(t => t.row.values[sell.group!] === group)
  const kinds = options(at(specs.kind),members), list = inGroup(specs.rules,group,kind), base = specs.rules.filter(r => r.group === group && !r.kind)
  const change = (rules: Rule[], columns = draft.fields) => set({ ...draft, fields: columns, sell: { ...sell, specs: { ...specs,rules } } })
  const update = (field: string, patch?: Partial<Rule>, columns?: Field[]) => {
    const current = (r: Rule) => r.group === group && (r.kind ?? '') === kind && r.field === field
    const rows = specs.rules.filter(r => !current(r))
    if (patch) rows.push({ group, ...(kind ? {kind} : {}), field, ...specs.rules.find(current), ...patch })
    change(rows,columns)
  }
  const add = () => {
    const id = newId(), field: Field = { id, name: name.trim(), type: number ? 'number' : 'text', fact: { custom: true } }
    update(id, { order: list.length }, [...draft.fields,field]); typeName('')
  }
  const stale = !same(table.sell,original.sell) || !same(table.fields,original.fields), error = specError(draft,original)
  const removed = things.filter(one => {
    const next = resolveFacts(draft,one.row)
    return resolveFacts(original,one.row)?.some(f => !f.hidden && !missing(one.row.values[f.field.id]) && !next?.some(n => !n.hidden && n.field.id === f.field.id))
  }).length
  const impact = things.filter(one => one.online && !heldBack(original,one.row,house) && heldBack(draft,one.row,house)).length
  const save = () => {
    const live = box.one('table',table.id)
    if (stale || error || !same(live?.sell,original.sell) || !same(live?.fields,original.fields)) return
    box.patch('table',table.id,{ fields: draft.fields, sell, by: box.me, at: Date.now() })
    start(draft)
    toast({ type: 'success', title: s.saved, action: { label: s.undo, onClick: () => { box.undo(); start(original); set(original) } } })
  }
  const opts = (all: {id:string;label:string}[]) => all.map(o => <option key={o.id} value={o.id}>{o.label}</option>)
  return <>
    <div className="gf-bar">
      <label>{s.group}<Select value={group} onChange={e => { choose(e.target.value); apply('') }}>{opts(groups)}</Select></label>
      <label>{s.kind}<Select value={specs.kind ?? ''} disabled={specs.rules.some(r => !!r.kind || !!r.only?.length)} onChange={e => { set({ ...draft, sell: { ...sell, specs: { ...specs, kind: e.target.value || undefined } } }); apply('') }}>
        <option value="">{s.none}</option>{draft.fields.filter(f => ['choice','text'].includes(f.type) && !f.fact && f.id !== sell.group && (f.id === specs.kind || fields.includes(f)) && !specs.rules.some(r => r.field === f.id)).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
      </Select></label>
      <label>{s.applies}<Select value={kind} disabled={!base.length || !kinds.length} onChange={e => apply(e.target.value)}><option value="">{s.all}</option>{opts(kinds)}</Select></label>
    </div>
    {specs.kind && <p className="gd-quiet">{s.inShop}</p>}
    <p className="gd-quiet">{list.length ? s.hint : s.fallback}</p>
    <div>{list.map(rule => {
      const f = at(rule.field)
      if (!f) return null
      const own = specs.rules.some(r => r.group === group && r.field === rule.field && r.kind === kind), inherited = base.some(r => r.field === rule.field)
      const edit = (patch: Partial<Rule>) => update(f.id,patch)
      const info = (more: Field['fact']) => change(specs.rules,draft.fields.map(col => col.id === f.id ? { ...f, fact: { ...f.fact,...more } } : col))
      return <section className="gf-fact-rule" key={f.id}>
        <div className="gf-bar"><strong>{f.name} {f.fact?.unit}</strong>{kind && <small>{!own ? s.inherited : inherited ? s.changed : s.added}</small>}
          {!rule.hide && <label><input type="checkbox" checked={!!rule.focus} onChange={e => edit({ focus: e.target.checked })} /> {s.focus}</label>}
          {kind && inherited && !rule.hide && <Button size="sm" variant="ghost" onClick={() => edit({hide:true})}>{s.hide}</Button>}
          {(!kind || own) && <Button size="sm" variant="ghost" onClick={() => update(f.id)}>{kind && inherited ? s.reset : s.remove}</Button>}
        </div>
        {!rule.hide && <><div className="gf-bar">{channels.map(c => <button type="button" key={c} data-level={rule[c] ?? 'off'} onClick={() => edit({ [c]: rule[c] === 'need' ? 'nice' : rule[c] === 'nice' ? 'off' : 'need' })}>{s[c]} · {s[rule[c] ?? 'off']}</button>)}</div>
        <details><summary>{s.manage}</summary><div className="gf-bar">
          <label>{s.section}<Select value={rule.section ?? 'technical'} onChange={e => edit({ section: e.target.value as Rule['section'] })}>{sections.map(k => <option key={k} value={k}>{s[k]}</option>)}</Select></label>
          <label>{s.order}<Input type="number" value={rule.order ?? 0} onChange={e => edit({order:Number(e.target.value)})} /></label>
          {!kind && <><label>{s.aliases}<Input defaultValue={f.fact?.aliases?.join(', ')} onBlur={e => info({aliases:e.target.value.split(',').map(v => v.trim()).filter(Boolean)})} /></label>
          {f.type !== 'choice' && <label>{s.unit}<Select disabled={!!f.fact?.axis} value={f.fact?.unit ?? ''} onChange={e => info({unit:e.target.value || undefined})}><option value="">{s.none}</option>{Object.keys(units).map(u => <option key={u}>{u}</option>)}</Select></label>}
          {f.type === 'number' && <label>{s.axis}<Select value={f.fact?.axis ?? ''} onChange={e => info({axis:(e.target.value || undefined) as 'height' | 'width' | 'depth' | undefined,unit:'cm'})}><option value="">{s.none}</option>{(['height','width','depth'] as const).map(a => <option key={a} value={a}>{s[a]}</option>)}</Select></label>}
          {!!kinds.length && <label>{s.only}<select multiple value={rule.only ?? []} onChange={e => edit({only:[...e.target.selectedOptions].map(o => o.value)})}>{opts(kinds)}</select></label>}</>}
        </div></details></>}
      </section>
    })}</div>
    {!!group && <div className="gf-bar">
      <Select aria-label={s.add} value="" onChange={e => update(e.target.value,{ order: list.length })}><option disabled value="">{s.add}</option>{fields.filter(f => !list.some(r => r.field === f.id)).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</Select>
      <Input aria-label={s.name} placeholder={s.make} value={name} onChange={e => typeName(e.target.value)} />
      <Select aria-label={s.type} value={number ? 'number' : 'text'} onChange={e => numeric(e.target.value === 'number')}><option value="text">{s.text}</option><option value="number">{s.number}</option></Select>
      <Button variant="outline" disabled={!name.trim()} onClick={add}>{s.make}</Button>
    </div>}
    <footer className="gf-bar">{(stale || error) && <span role="alert">{stale ? s.changedElsewhere : s[error!]}</span>}{!!removed && <span>{s.stay} · {removed}</span>}{!!impact && <span>{s.impact} · {impact}</span>}<Button disabled={stale || !!error || same(original,draft)} onClick={save}>{s.save}</Button></footer>
  </>
}
