// origin: a partner's screen, taken over as code and set on the box.
// One value of a product to read, and to write where somebody may: a pencil opens the box, Enter keeps it, Escape leaves it. What was written can be
// taken back like everything else.
import { PriceEdit } from '../prices/editor.tsx'
import { priceField } from '../prices/guard.ts'
import { useState } from 'react'
import { Check, ExternalLink, Pencil, X } from 'lucide-react'
import { Button, DateBox, Input, SearchSelect, Select, Textarea } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Field, Row, Table } from '../base/model.ts'
import { readNumber } from '../base/number.ts'
import { minorDigits } from '@siso-blocks/bos'
import { say, setValue } from '../fields/values.ts'
import { readFact } from './measure.ts'
import { useCursor } from './use.ts'
import { useThingT } from './thing-words.ts'

/** What was typed, as the cell keeps it; `null` when it cannot be read. An empty box empties the cell. */
export function readAs(field: Field, typed: string, currency: string): unknown {
  const text = typed.trim(); if (!text) return undefined
  if (field.fact) return readFact(field, text)
  if (field.type === 'money' || field.type === 'number' || field.type === 'percent') { const n = readNumber(text.replace(/%$/, '')); if (!Number.isFinite(n) || (field.type === 'money' && n < 0)) return null; const by = 10 ** (field.type === 'money' ? minorDigits(field.currency ?? currency) : 6); return Math.round(n * by) / by }
  return text
}
const BOXED: Field['type'][] = ['text', 'long', 'number', 'money', 'percent', 'choice', 'check', 'date', 'url', 'email', 'phone']
export const canType = (field: Field) => BOXED.includes(field.type)

export function Write({ table, row, field, currency, onDone, start }: { table: Table; row: Row; field: Field; currency: string; onDone: () => void; start?: string }) {
  const box = useBox(), t = useThingT(), value = row.values[field.id], [typed, setTyped] = useState(start ?? (value === undefined || value === null || typeof value === 'object' ? '' : String(value))), [wrong, setWrong] = useState(false)
  const at = useCursor<HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement>(true), keep = (next: unknown) => { if (next !== row.values[field.id]) setValue(box, row, field.id, next); onDone() }, save = () => { const next = readAs(field, typed, currency); if (next === null) return setWrong(true); keep(next) }
  const keys = (event: { key: string; shiftKey?: boolean; preventDefault: () => void; stopPropagation: () => void }) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onDone() } if (event.key === 'Enter' && !(field.type === 'long' && event.shiftKey)) { event.preventDefault(); save() } }
  if (priceField(table, field.id)) return <PriceEdit {...{ row, table, field, start, onDone }} />
  if (field.type === 'choice') return (field.options?.length ?? 0) > 6
    ? <span className="gd-write"><SearchSelect label={field.name} hideLabel options={[{ value: '', label: '—' }, ...(field.options ?? []).map((one) => ({ value: one.id, label: one.label }))]} value={String(value ?? '')} onValueChange={(v) => keep(v || undefined)} /><Button variant="ghost" size="icon-sm" aria-label={t.drop} onClick={onDone}><X aria-hidden="true" /></Button></span>
    : <span className="gd-write"><Select ref={at} aria-label={field.name} defaultValue={String(value ?? '')} onKeyDown={keys} onChange={(event) => keep(event.target.value || undefined)}><option value="">—</option>{field.options?.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}</Select><Button variant="ghost" size="icon-sm" aria-label={t.drop} onClick={onDone}><X aria-hidden="true" /></Button></span>
  if (field.type === 'check') return <span className="gd-write"><label><input ref={at} type="checkbox" checked={!!value} onChange={(event) => keep(event.target.checked || undefined)} /> {field.name}</label></span>
  // A day is kept as soon as it is chosen, as a choice is; Enter belongs to the box, which reads "next friday" with it.
  if (field.type === 'date') return <span className="gd-write"><DateBox ref={at} aria-label={field.name} value={typed} onKeyDown={(event) => { if (event.key === 'Escape') keys(event) }} onChange={(event) => keep(event.target.value || undefined)} /><Button variant="ghost" size="icon-sm" aria-label={t.drop} title={t.drop} onClick={onDone}><X aria-hidden="true" /></Button></span>
  const shared = { ref: at, 'aria-label': field.name, value: typed, 'aria-invalid': wrong || undefined, onKeyDown: keys }
  return (
    <span className="gd-write" data-long={field.type === 'long' || undefined}>
      {field.type === 'long' ? <Textarea {...shared} rows={4} onChange={(event) => { setTyped(event.target.value); setWrong(false) }} /> : <Input {...shared} type="text" inputMode={['number', 'money', 'percent'].includes(field.type) ? 'decimal' : undefined} onChange={(event) => { setTyped(event.target.value); setWrong(false) }} />}
      <Button size="icon-sm" aria-label={t.save} title={t.save} onClick={save}><Check aria-hidden="true" /></Button><Button variant="ghost" size="icon-sm" aria-label={t.drop} title={t.drop} onClick={onDone}><X aria-hidden="true" /></Button>
      {wrong ? <em role="alert">{t.wrong}</em> : null}
    </span>
  )
}
/** A name, its value and the pencil. */
export function Fact({ table, row, field, may, name = field.name, currency }: { table: Table; row: Row; field: Field; may: boolean; name?: string; currency: string }) {
  const box = useBox(), t = useThingT(), [open, setOpen] = useState(false), value = row.values[field.id], says = field.type === 'check' ? '' : say(box, table, row, field)
  return (
    <div {...(field.id === table.sell?.code ? { translate: "no", className: "notranslate" } as const : {})} data-field={field.id} data-open={open || undefined}><dt>{name}</dt>
      {open ? <dd><Write table={table} row={row} field={field} currency={currency} onDone={() => setOpen(false)} /></dd> : <><dd data-none={says || value ? undefined : ''}>{field.type === 'check' ? (value ? <Check className="gd-yes" aria-label={field.name} /> : '—') : field.type === 'url' && /^https?:\/\//.test(says) ? <a href={says} target="_blank" rel="noopener noreferrer">{says.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}<ExternalLink aria-hidden="true" /></a> : says || '—'}</dd>
        {may && canType(field) ? <Button variant="ghost" size="icon-sm" className="gd-pencil" aria-label={`${t.edit}: ${name}`} title={t.edit} onClick={() => setOpen(true)}><Pencil aria-hidden="true" /></Button> : null}</>}
    </div>
  )
}
