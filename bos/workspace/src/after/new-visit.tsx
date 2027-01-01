// origin: siso build. Planning a visit: what for, to whom and where, when and who goes. Whoever is busy or off then is named at once.
import { useMemo, useState } from 'react'
import { Button, DateField, Field, Input, SearchSelect, Textarea, TimeBox, toDateKey } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import type { Day, Errand, ErrandKind } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { called } from '../base/called.ts'
import { clashes } from '../calendar/free.ts'
import { dayAfter, dayIn, fromWall, HOUR, MINUTE, wall, wallOf, zoneOf } from '../calendar/times.ts'
import { live } from '../checks/rounds.ts'
import { PickBuyer } from '../customers/pick.tsx'
import { fill } from '../base/money-say.ts'
import { dayAt } from '../fields/values.ts'
import { works } from '../base/line.ts'
import { careOf } from './care.ts'
import { anotherDay, goesThere, KINDS_OF, planErrand, whenOf, type ErrandStop } from './errand.ts'
import { kindSays, useT, visitNo } from './say.ts'
import { today } from './sold.ts'
import type { From } from './new-claim.tsx'

export interface Slot { day: string; from: string; until: string; people: string[] }
const clockAt = (at: number, zone: string) => new Date(wall(at, zone)).toISOString().slice(11, 16), minutes = (said: string) => { const [h = 0, m = 0] = said.split(':').map(Number); return h * HOUR + m * MINUTE }
export const spanOf = (slot: Slot, zone: string) => ({ start: fromWall(wallOf(slot.day) + minutes(slot.from), zone), end: fromWall(wallOf(slot.day) + minutes(slot.until), zone) })
const slotOf = (box: Box, day: Day | undefined): Slot => { const zone = zoneOf(box); return day ? { day: dayIn(day.start, zone), from: clockAt(day.start, zone), until: clockAt(day.end, zone), people: day.people } : { day: dayAfter(today(box)), from: '09:00', until: '10:00', people: [box.me] } }
/** The day, the hours and who goes, with a word about whoever cannot. */
function Times({ slot, onChange, not }: { slot: Slot; onChange: (part: Partial<Slot>) => void; not?: string }) {
  const box = useBox(), t = useT(), people = useAll('person').filter((one) => works(one) && !one.agent), days = useAll('day'), away = useAll('leave'), zone = zoneOf(box)
  const found = useMemo(() => { const { start, end } = spanOf(slot, zone); return end > start ? clashes(box, { id: not ?? 'new', title: '', start, end, people: slot.people, tone: 'info', by: box.me }).filter((one) => one.who) : [] }, [box, slot, not, zone, days, away]), name = (id: string) => called(people.find((one) => one.id === id), box.one('house', 'house')?.lang)
  return <>
    <div className="ws-aft-times"><DateField label={t.day} value={new Date(dayAt(slot.day) + 43_200_000)} onChange={(date) => { if (date) onChange({ day: toDateKey(date) }) }} /><Field label={t.from}>{(props) => <TimeBox {...props} value={slot.from} onChange={(event) => { const from = event.target.value; if (from) { const long = Math.max(15 * MINUTE, minutes(slot.until) - minutes(slot.from)), end = Math.min(23 * HOUR + 59 * MINUTE, minutes(from) + long); onChange({ from, until: new Date(end).toISOString().slice(11, 16) }) } }} />}</Field><Field label={t.until}>{(props) => <TimeBox {...props} from={slot.from} value={slot.until} onChange={(event) => { if (event.target.value) onChange({ until: event.target.value }) }} />}</Field></div>
    <Chips label={t.people} multi value={slot.people} onValueChange={(next: readonly string[]) => onChange({ people: [...next] })} options={people.map((one) => ({ value: one.id, label: one.name }))} />
    {found.length ? <p className="ws-dlv-soft text-warn" role="status">{[...new Set(found.map((one) => fill(one.off ? t.away : t.busy, { w: name(one.who!) })))].join(' · ')}</p> : null}
  </>
}
export function Move({ one, onDone }: { one: Errand; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), [slot, setSlot] = useState(() => { const now = slotOf(box, whenOf(box, one)); return { ...now, day: now.day < today(box) ? dayAfter(today(box)) : now.day, people: goesThere(box, one) } }), [no, setNo] = useState<ErrandStop>()
  return <section className="ws-dlv-ask"><Times slot={slot} onChange={(part) => { setSlot((was) => ({ ...was, ...part })); setNo(undefined) }} not={one.day} />{no ? <p className="text-crit" role="alert">{visitNo(lang, no)}</p> : null}<Button size="lg" onClick={() => { const { start, end } = spanOf(slot, zoneOf(box)), stop = anotherDay(box, one.id, start, end, slot.people); if (stop) setNo(stop); else onDone() }}>{t.another}</Button></section>
}
const cell = (box: Box, id: string | undefined, fits: (one: { type: string; name: string }) => boolean) => { const row = box.one('row', id), field = row && box.one('table', row.table)?.fields.find(fits); return field && row.values[field.id] ? String(row.values[field.id]) : '' }
export function NewVisit({ from, onDone }: { from: From; onDone: (id: string) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), lists = live(box)
  const start = useMemo(() => {
    const claim = from.of === 'claim' ? box.one('claim', from.id) : undefined, care = from.of === 'care' ? careOf(box).find((one) => one.id === from.id) : undefined, order = from.of === 'order' ? box.one('order', from.id) : care?.order, row = claim?.row ?? order?.row ?? (from.of === 'who' ? from.id : undefined), piece = claim?.piece
    return { what: (claim ? 'mend' : care ? 'care' : 'fit') as ErrandKind, about: claim?.what ?? care?.what ?? order?.lines[0]?.words ?? '', who: claim?.who ?? order?.who ?? (row ? rowName(box, row) : ''), row, phone: claim?.phone ?? (cell(box, row, (one) => one.type === 'phone') || order?.placed?.phone) ?? '', place: (order?.place || order?.placed?.to || cell(box, row, (one) => /address|địa chỉ/i.test(one.name))) ?? '', note: claim?.words ?? care?.rule.words ?? '', links: { ...(claim ? { claim: claim.id, ...(piece ? { piece } : {}), ...(claim.good ? { good: claim.good } : {}) } : {}), ...(order ? { order: order.id } : {}), ...(care ? { care: care.id } : {}) } }
  }, [box, from.of, from.id])
  const [said, setSaid] = useState(start), [list, setList] = useState(''), [slot, setSlot] = useState(() => slotOf(box, undefined)), [no, setNo] = useState<ErrandStop>(), set = (part: Partial<typeof said>) => { setSaid((was) => ({ ...was, ...part })); setNo(undefined) }
  const write = () => { const made = planErrand(box, { what: said.what, about: said.about, who: said.who, row: said.row, phone: said.phone.trim(), place: said.place, note: said.note.trim(), ...start.links, ...spanOf(slot, zoneOf(box)), people: slot.people, ...(list ? { list } : {}) }); if (typeof made === 'string') setNo(made); else onDone(made.id) }
  return (
    <form className="ws-dlv-form" onSubmit={(event) => { event.preventDefault(); write() }}>
      <Chips label={t.kind} value={said.what} onValueChange={(what) => { if (what) set({ what: what as ErrandKind }) }} options={KINDS_OF.map((value) => ({ value, label: kindSays(lang, value) }))} />
      <Field label={t.about}>{(props) => <Input {...props} value={said.about} maxLength={160} onChange={(event) => set({ about: event.target.value })} />}</Field>
      <Field label={t.who}>{() => (said.who ? <div className="ws-aft-taken"><b>{said.who}</b><Button type="button" variant="ghost" size="sm" onClick={() => set({ who: '', row: undefined })}>{t.undo}</Button></div> : <PickBuyer onTake={(who, row) => set({ who, row, phone: cell(box, row, (one) => one.type === 'phone') || said.phone, place: cell(box, row, (one) => /address|địa chỉ/i.test(one.name)) || said.place })} />)}</Field>
      <Field label={t.place}>{(props) => <Input {...props} value={said.place} maxLength={240} onChange={(event) => set({ place: event.target.value })} />}</Field>
      <Times slot={slot} onChange={(part) => { setSlot((was) => ({ ...was, ...part })); setNo(undefined) }} />
      <div className="ws-dlv-pair"><Field label={t.phone}>{(props) => <Input {...props} type="tel" value={said.phone} onChange={(event) => set({ phone: event.target.value })} />}</Field>{lists.length ? <SearchSelect label={t.list} placeholder={t.listUsual} emptyMessage={t.none} value={list || null} onValueChange={(id) => setList(id ?? '')} options={lists.map((one) => ({ value: one.id, label: one.name }))} /> : null}</div>
      <Field label={t.note} optional>{(props) => <Textarea {...props} rows={2} maxLength={1000} value={said.note} onChange={(event) => set({ note: event.target.value })} />}</Field>
      <ActionFoot stick {...(no ? { note: <span className="text-crit" role="alert">{visitNo(lang, no)}</span> } : {})}><Button type="submit">{t.plan}</Button></ActionFoot>
    </form>
  )
}
