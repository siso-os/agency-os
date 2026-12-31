// origin: siso build. The parts of the day by the house's own names and hours, and how many accounts one person has at once. An owner sets it.
import { useState } from 'react'
import { Button, Field, Input, TimeBox } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import type { CoverShift } from '../base/model.ts'
import { KEYS, mostOf, shiftsOf } from './shifts.ts'
import { shiftName, useT } from './words.ts'

export function ShiftSet({ open, onClose }: { open: boolean; onClose: () => void }) { const t = useT(); return <Drawer open={open} onClose={onClose} title={t.set} closeLabel={t.close}>{open ? <Form onDone={onClose} /> : null}</Drawer> }
function Form({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), house = useHouse(), had = shiftsOf(house), [all, setAll] = useState<CoverShift[]>(KEYS.map((id) => had.find((one) => one.id === id) ?? { id, from: '', until: '' })), [most, setMost] = useState(String(mostOf(house)))
  const set = (id: string, part: Partial<CoverShift>) => setAll(all.map((one) => (one.id === id ? { ...one, ...part } : one))), kept = all.filter((one) => one.from && one.until && one.from !== one.until), many = Number(most), sound = kept.length > 0 && Number.isInteger(many) && many > 0
  return <form className="cv-set" onSubmit={(event) => { event.preventDefault(); if (!sound) return; box.patch('house', 'house', { desk: { shifts: kept.map(({ name, ...one }) => ({ ...one, ...(name?.trim() ? { name: name.trim() } : {}) })), most: many } }); onDone() }}>
    <p>{t.setLine}</p>
    {all.map((one) => { const name = shiftName({ id: one.id }, house.lang); return <fieldset key={one.id}><legend className="sr-only">{name}</legend><Input aria-label={`${name}: ${t.shiftName}`} value={one.name ?? ''} placeholder={name} onChange={(event) => set(one.id, { name: event.target.value })} /><TimeBox aria-label={`${name}: ${t.from}`} value={one.from} onChange={(event) => set(one.id, { from: event.target.value })} /><TimeBox aria-label={`${name}: ${t.until}`} value={one.until} onChange={(event) => set(one.id, { until: event.target.value })} /></fieldset> })}
    <Field label={t.most}>{(props) => <Input {...props} type="number" inputMode="numeric" min={1} max={20} value={most} onChange={(event) => setMost(event.target.value)} />}</Field>
    <footer className="ds-foot" data-stick=""><Button type="submit" disabled={!sound}>{t.save}</Button></footer>
  </form>
}
