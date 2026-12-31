// origin: siso build. A field, new or old: its name, its kind, and what that kind needs. Made another kind, it first shows what
// becomes of the values that are in it.
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, ChevronDown, EyeOff, Plus, Trash2, X } from 'lucide-react'
import { Button, formatNumber, Select, Switch } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { newId, type Field, type FieldType, type Row, type Table, type View } from '../base/model.ts'
import { TONE, TONES } from '../base/glyph.tsx'
import { readNumber } from '../base/number.ts'
import { isOwner } from '../base/line.ts'
import { keepTurned, turn, type Turned } from './carry.ts'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { Value } from './fields.tsx'
import { LIVE } from '../fields/live.ts'
import { setView } from './menus.tsx'
import { useTableWords } from './table-words.ts'
import { kindOf, rename } from '../fields/api.ts'
import { WriteFormula } from './write-formula.tsx'

const TYPES: FieldType[] = ['text', 'long', 'number', 'money', 'percent', 'date', 'choice', 'choices', 'person', 'check', 'link', 'rating', 'picture', 'file', 'url', 'email', 'phone', 'sum', 'live']
const same = (a: Field, z: Field) => a.type === z.type && (a.type !== 'link' || a.to === z.to)

export function FieldForm({ table, field, view, onDone }: { table: Table; field?: Field; view?: View; onDone: () => void }) {
  const box = useBox(), t = useTableWords(), tables = useAll('table'), [draft, setDraft] = useState<Field>(field ?? { id: newId(), name: '', type: 'text' }), set = (part: Partial<Field>) => setDraft({ ...draft, ...part })
  const [kinds, setKinds] = useState(!field), Now = FIELD_ICON[draft.type], owner = isOwner(box.one('person', box.me))
  const first = !!field && table.fields[0]?.id === field.id, types = first ? (['text', 'long', 'number', 'date', 'sum'] as FieldType[]) : TYPES, called = draft.type === 'live' ? t[draft.live ?? 'hours'] : t[draft.type], name = draft.name.trim() || called, options = draft.options ?? []
  const turned = useMemo(() => (field && !same(field, draft) ? turn(box, table, field, { ...draft, options: field.type.startsWith('choice') ? draft.options : [] }) : null), [box, table, field, draft])
  const budgets = table.fields.filter((one) => (draft.live === 'hours' || !draft.live ? one.type === 'number' : one.type === 'money' || one.type === 'number'))
  const save = () => {
    const now: Field = { ...draft, name, options: draft.options?.filter((one) => one.label.trim()), ...(draft.type === 'live' ? {} : { live: undefined, rate: undefined, of: undefined }) }
    box.together(() => {
      if (field && field.name !== name) rename(box, table, name, field)
      if (field && turned) keepTurned(box, table, field, { ...turned, field: { ...now, options: turned.field.options } })
      else { const { fields } = box.one('table', table.id) ?? table; box.patch('table', table.id, { fields: field ? fields.map((one) => (one.id === field.id ? now : one)) : [...fields, now] }) }
    })
    onDone()
  }
  const choose = (type: FieldType) => { setKinds(false); set({ type, ...((type === 'choice' || type === 'choices') && !options.length && !field ? { options: [{ id: newId(), label: '', tone: 'info' }] } : {}), ...(type === 'link' && !draft.to ? { to: tables.find((one) => one.id !== table.id)?.id } : {}), ...(type === 'live' && !draft.live ? { live: 'hours' } : {}) }) }
  return (
    <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <input autoFocus className="ws-box" value={draft.name} placeholder={called} aria-label={t.name} onChange={(event) => set({ name: event.target.value })} />
      {kinds ? <div className="ws-kinds" role="radiogroup" aria-label={t.kind}>{types.map((type) => { const Icon = FIELD_ICON[type]; return <button key={type} type="button" role="radio" aria-checked={draft.type === type} onClick={() => choose(type)}><Icon aria-hidden="true" />{t[type]}</button> })}</div> : <button type="button" className="ws-kind-now" aria-expanded={false} aria-label={`${t.kind}: ${t[draft.type]}`} onClick={() => setKinds(true)}><Now aria-hidden="true" />{t[draft.type]}<ChevronDown aria-hidden="true" /></button>}
      {(draft.type === 'choice' || draft.type === 'choices') && !(turned && !field?.type.startsWith('choice')) ? <div className="ws-options">{options.map((one, index) => <div key={one.id}><button type="button" className="ws-dot" data-tone={one.tone} style={TONE[one.tone]} aria-label={one.tone} onClick={() => set({ options: options.map((other) => (other.id === one.id ? { ...one, tone: TONES[(TONES.indexOf(one.tone) + 1) % TONES.length]! } : other)) })} /><input className="ws-in" value={one.label} placeholder={`${t.value} ${index + 1}`} aria-label={`${t.value} ${index + 1}`} onChange={(event) => set({ options: options.map((other) => (other.id === one.id ? { ...one, label: event.target.value } : other)) })} /><button type="button" aria-label={t.drop} onClick={() => set({ options: options.filter((other) => other.id !== one.id) })}><X aria-hidden="true" /></button></div>)}<button type="button" className="ws-quiet" onClick={() => set({ options: [...options, { id: newId(), label: '', tone: TONES[(options.length % 5) + 1]! }] })}><Plus aria-hidden="true" />{t.addChoice}</button></div> : null}
      {draft.type === 'link' ? <label className="ws-line">{t.to}<Select className="ws-box" value={draft.to} onChange={(event) => set({ to: event.target.value })}>{tables.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label> : null}
      {draft.type === 'live' ? <>
        <div className="ws-lives" role="radiogroup" aria-label={t.live}>{LIVE.filter((one) => owner || one === 'hours').map((one) => <button key={one} type="button" role="radio" aria-checked={(draft.live ?? 'hours') === one} onClick={() => set({ live: one, of: one === 'left' ? draft.of ?? table.fields.find((other) => other.type === 'money')?.id : undefined })}>{t[one]}</button>)}</div>
        {draft.live === 'cost' || draft.live === 'left' ? <label className="ws-line">{t.rate}<Rate label={t.rate} value={draft.rate} onChange={(rate) => set({ rate })} /></label> : null}
        {budgets.length ? <label className="ws-line">{t.against}<Select className="ws-box" value={draft.of ?? ''} onChange={(event) => set({ of: event.target.value || undefined })}>{draft.live === 'left' ? null : <option value="">{t.none}</option>}{budgets.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label> : null}
      </> : null}
      {draft.type === 'money' || (draft.type === 'sum' && draft.sum && kindOf(box, table, draft) === 'figure') ? <label className="ws-line">{t.currency}<input className="ws-box" value={draft.currency ?? ''} maxLength={3} placeholder={draft.type === 'sum' ? '' : box.one('house', 'house')?.currency} onChange={(event) => set({ currency: event.target.value.toUpperCase() || undefined })} /></label> : null}
      {draft.type === 'date' ? <span className="ws-line"><Switch label={t.deadline} checked={!!draft.due} onCheckedChange={(due: boolean) => set({ due })} /></span> : null}
      {draft.type === 'date' ? <span className="ws-line"><Switch label={t.hour} checked={!!draft.hour} onCheckedChange={(hour: boolean) => set({ hour: hour || undefined })} /></span> : null}
      {draft.type === 'sum' ? <WriteFormula table={table} field={draft} onChange={(sum) => set({ sum })} /> : null}
      {turned && field && draft.type !== 'sum' && draft.type !== 'live' ? <Becomes table={table} was={field} turned={turned} /> : null}
      {first ? <small>{t.first}</small> : null}
      <footer><Button size="sm" type="submit">{turned?.many ? t.change : t.save}</Button>
        {field && view ? <><button type="button" className="ws-quiet" onClick={() => { setView(box, table, view, { sort: [{ field: field.id }] }); onDone() }}><ArrowUp aria-hidden="true" />{t.up}</button><button type="button" className="ws-quiet" onClick={() => { setView(box, table, view, { sort: [{ field: field.id, down: true }] }); onDone() }}><ArrowDown aria-hidden="true" />{t.down}</button></> : null}
        {field && view && !first ? <><button type="button" className="ws-quiet" onClick={() => { setView(box, table, view, { hidden: [...view.hidden, field.id] }); onDone() }}><EyeOff aria-hidden="true" />{t.hide}</button><button type="button" className="ws-quiet" data-danger="" onClick={() => { box.patch('table', table.id, { fields: table.fields.filter((one) => one.id !== field.id) }); onDone() }}><Trash2 aria-hidden="true" />{t.remove}</button></> : null}
      </footer>
    </form>
  )
}
function Rate({ label, value, onChange }: { label: string; value?: number; onChange: (value: number | undefined) => void }) {
  const [said, setSaid] = useState(value === undefined ? '' : String(value))
  return <input className="ws-box" aria-label={label} inputMode="decimal" value={said} onChange={(event) => { setSaid(event.target.value); const n = readNumber(event.target.value); onChange(Number.isFinite(n) ? n : undefined) }} />
}
/** The first real values, before beside after, and how many cannot come along. */
function Becomes({ table, was, turned: { field, seen, many, lost } }: { table: Table; was: Field; turned: Turned }) {
  const t = useTableWords(), box = useBox()
  if (!many) return <p className="ws-recast-none">{t.nobody}</p>
  return (
    <section className="ws-recast">
      <header><b>{formatNumber(many - lost)}</b><span>{t.comes}</span>{lost ? <><b data-lost="">{formatNumber(lost)}</b><span data-lost="">{t.stays}</span></> : null}</header>
      <span className="ws-recast-bar" aria-hidden="true"><i style={{ inlineSize: `${((many - lost) / many) * 100}%` }} /></span>
      <ul>{seen.map((one) => { const row = box.one('row', one.id) as Row, after = one.now === undefined || (Array.isArray(one.now) && !one.now.length); return <li key={one.id} data-lost={one.whole ? undefined : ''}><span><Value table={table} row={row} field={was} plain /></span><ArrowRight aria-hidden="true" /><span>{after ? '—' : <Value table={{ ...table, fields: table.fields.map((other) => (other.id === field.id ? field : other)) }} row={{ ...row, values: { ...row.values, [field.id]: one.now } }} field={field} plain />}</span></li> })}</ul>
    </section>
  )
}
