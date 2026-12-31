// origin: siso build. Who they are, every field to change: on top what is asked for every day, the rest shut. "Save changes" writes only what changed.
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ActionFoot, Fold, PickOne } from '@siso-blocks/bos/desk'
import { Button, Field as Labelled, Input, Textarea, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import type { Field } from '../base/model.ts'
import { Today } from '../where/today.tsx'
import { Change } from '../tables/fields.tsx'
import { empty, say, setValues } from '../fields/values.ts'
import { go } from '../base/words.ts'
import { fill } from '../till/said.ts'
import { useT } from './said.ts'
import { changed, type Customer, type May } from './use.ts'
import { faceOf, whoHas } from './who.ts'

const TYPED = ['text', 'email', 'phone', 'url']
export function Profile({ one, may, onDone }: { one: Customer; may: May; onDone: () => void }) {
  const box = useBox(), house = useHouse(), t = useT(), { toast } = useToast(), people = usePeople(), { table, row } = one, face = useMemo(() => faceOf(table), [table]), [edits, setEdits] = useState<Record<string, unknown>>({}), [wrong, setWrong] = useState(false), off = !may.write
  useAll('row')
  const values = { ...row.values, ...edits }, now = { ...row, values }, dirty = changed(row, values).length > 0, text = (field?: Field) => String((field && values[field.id]) ?? '')
  const was = String((face.phone && row.values[face.phone.id]) ?? ''), typed = text(face.phone), twin = face.phone && typed.trim() !== was.trim() ? whoHas(box, typed, { but: row.id, table: table.id }) : undefined, kept = !!was && !typed.trim()
  const set = (field: Field, value: unknown) => { setEdits((was) => ({ ...was, [field.id]: value === '' ? undefined : value })); setWrong(false) }
  const save = (event: FormEvent) => { event.preventDefault(); if (face.name && !text(face.name).trim()) return setWrong(true); if (twin) return go('customers', twin.id); if (!dirty) { onDone(); return } setValues(box, row, Object.fromEntries(Object.entries(kept ? { ...values, [face.phone!.id]: was } : values).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]))); setEdits({}); toast({ type: 'success', title: t.saved }); onDone() }
  const input = (field: Field | undefined, label: string, more: Record<string, unknown> = {}) => field && <Labelled label={label} {...(field === face.name && wrong ? { error: t.needName } : {})}>{(part) => <Input {...part} {...more} autoComplete="off" disabled={off} value={text(field)} onChange={(event) => set(field, event.target.value)} />}</Labelled>
  const any = (field: Field): ReactNode => <div key={field.id}>{TYPED.includes(field.type) ? input(field, field.name, field.type === 'email' ? { type: 'email' } : field.type === 'phone' ? { type: 'tel', inputMode: 'tel' } : {}) : <Labelled label={field.name}>{() => <div className="ws-cust-box">{off ? say(box, table, row, field) || t.notSaid : <Change table={table} row={now} field={field} onChange={(value) => set(field, value)} />}</div>}</Labelled>}</div>
  const terms = face.rest.filter((field) => !empty(values[field.id])).map((field) => { const said = say(box, table, now, field); return TYPED.includes(field.type) ? said : `${field.name} ${said}` }).join(' · ')
  return (
    <form className="ws-cust-form" aria-label={t.profile} onSubmit={save}>
      {off ? <p className="ws-cust-line ws-cust-soft" role="status">{t.readonly}</p> : null}
      <div className="ws-cust-fields">
        {input(face.name, t.name, { 'aria-required': true })}
        <div>{input(face.phone, t.phone, { type: 'tel', inputMode: 'tel' })}{twin ? <p role="status" className="ws-cust-line">{fill(t.phoneTaken, { name: twin.name })}</p> : kept ? <p className="ws-cust-soft">{t.phoneStays}</p> : null}</div>
        {face.kind ? <Labelled label={face.kind.name}>{(part) => <PickOne id={part.id} label={face.kind!.name} value={text(face.kind)} disabled={off} onChange={(value) => set(face.kind!, value)} empty={t.notSaid} options={(face.kind!.options ?? []).map(({ id, label }) => ({ value: id, label }))} />}</Labelled> : null}
        {face.person ? <Labelled label={face.person.name}>{(part) => <PickOne id={part.id} label={face.person!.name} value={[values[face.person!.id]].flat().map(String).find((id) => people.has(id)) ?? ''} disabled={off} onChange={(value) => set(face.person!, value ? [value] : undefined)} empty={t.nobody} options={[...people.values()].filter((each) => !each.agent && !each.left).map((each) => ({ value: each.id, label: each.name }))} />}</Labelled> : null}
      </div>
      {input(face.address, face.address?.name ?? t.address)}
      {face.address && !off ? <Today place={text(face.address)} currency={house.currency} onUse={(now) => set(face.address!, now)} /> : null}
      {face.note ? <Labelled label={t.note}>{(part) => <Textarea {...part} rows={3} disabled={off} value={text(face.note)} onChange={(event) => set(face.note!, event.target.value)} />}</Labelled> : null}
      {face.rest.length ? <div className="ds-folds"><Fold title={t.terms} says={terms || t.notSaid}><div className="ws-cust-fields">{face.rest.map(any)}</div></Fold></div> : null}
      {off ? null : <ActionFoot stick>{dirty ? <Button type="button" variant="outline" onClick={() => setEdits({})}>{t.undo}</Button> : null}<Button type="submit">{twin ? fill(t.openThem, { name: twin.name }) : t.save}</Button></ActionFoot>}
      <span className="sr-only" role="status">{wrong ? t.needName : ''}</span>
    </form>
  )
}
