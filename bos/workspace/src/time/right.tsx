// origin: siso build. A day of somebody put right, by whoever leads them: from, until, the break and why. And what stood before, for everybody who reads the week.
import { useState } from 'react'
import { Button, Field, Input, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { ArrowRight } from 'lucide-react'
import { useBox, usePeople } from '../base/box.ts'
import { newId, type Person, type Shift } from '../base/model.ts'
import { clock } from '../base/words.ts'
import { dayName, fill } from '../pay/week-say.ts'
import { hoursFrom, nobody, putRight, type Hours, type WrongDay } from './right.ts'
import { useRight } from './right-say.ts'
import './right.css'
import { called } from '../base/called.ts'

const hhmm = (at: number | undefined) => (at === undefined ? '' : `${String(new Date(at).getHours()).padStart(2, '0')}:${String(new Date(at).getMinutes()).padStart(2, '0')}`)
const spanSays = (one: Hours) => `${clock(one.start)} – ${one.end === undefined ? '…' : clock(one.end)}`

/** What stood before, struck out, then who changed it and why. The hours that hold stand above it. */
export function Before({ shift }: { shift: Shift }) {
  const w = useRight(), people = usePeople()
  if (!shift.fixes?.length) return null
  return <>{shift.fixes.map((one) => <small key={one.id} className="tr-before"><s aria-label={`${w.was}: ${one.was ? spanSays(one.was) : w.none}`}>{one.was ? spanSays(one.was) : w.none}</s> <span>{people.get(one.by)?.name ?? '…'}: {one.why}</span></small>)}</>
}
export function RightDay({ person, day, week, shifts, onClose }: { person: Person; day: string; /** Its address, for whoever is told. */ week: string; shifts: Shift[]; onClose: () => void }) {
  const box = useBox(), w = useRight(), { toast } = useToast(), first = called(person, box.one('house', 'house')?.lang), [picked, setPicked] = useState(shifts[0]?.id ?? ''), shift = shifts.find((one) => one.id === picked), empty = !!shift && nobody(shift)
  const [from, setFrom] = useState(empty ? '' : hhmm(shift?.start)), [until, setUntil] = useState(empty ? '' : hhmm(shift?.end)), [rest, setRest] = useState(shift?.rest !== undefined ? String(shift.rest) : ''), [gone, setGone] = useState(false), [why, setWhy] = useState(''), [bad, setBad] = useState('')
  const pick = (id: string) => { const one = shifts.find((each) => each.id === id), none = !one || nobody(one); setPicked(id); setFrom(none ? '' : hhmm(one.start)); setUntil(none ? '' : hhmm(one.end)); setRest(one?.rest !== undefined ? String(one.rest) : ''); setGone(false); setBad('') }
  const says = (wrong: WrongDay) => (typeof wrong === 'object' ? fill(w.w_clash, { h: spanSays(wrong.clash) }) : w[`w_${wrong}`])
  const save = () => {
    const hours = gone ? undefined : hoursFrom(day, from, until), hasRest = rest.trim() !== '', off = hasRest ? Math.max(0, Math.min(600, Math.round(Number(rest) || 0))) : undefined
    if (!gone && !hours) return setBad(w.w_slip)
    const wrong = putRight(box, { id: newId(), who: person.id, ...(shift ? { shift } : {}), ...(hours ? { hours: { ...hours, ...(off === undefined ? {} : { rest: off }) } } : {}), why, words: fill(w.told, { d: dayName(day), why: why.trim() }), on: week })
    if (wrong) return setBad(says(wrong))
    onClose(); toast({ type: 'success', title: fill(w.done, { who: first }) })
  }
  return (
    <form className="tr-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      {shifts.length ? <fieldset><legend>{w.which}</legend>{[...shifts.map((one) => ({ id: one.id, says: nobody(one) ? w.absent : spanSays(one) })), { id: '', says: w.more }].map((one) => <label key={one.id}><input type="radio" name="which" checked={picked === one.id} onChange={() => pick(one.id)} /><span>{one.says}</span></label>)}</fieldset> : null}
      <div className="tr-hours" data-off={gone || undefined}><Field label={w.from}>{(props) => <TimeBox {...props} required={!gone} disabled={gone} value={from} onChange={(event) => { setFrom(event.target.value); setBad('') }} />}</Field><Field label={w.until}>{(props) => <TimeBox {...props} required={!gone} disabled={gone} value={until} onChange={(event) => { setUntil(event.target.value); setBad('') }} />}</Field><Field label={w.rest}>{(props) => <Input {...props} inputMode="numeric" disabled={gone} value={rest} placeholder="0" onChange={(event) => setRest(event.target.value.replace(/\D/g, ''))} />}</Field></div>
      {shift && !empty ? <label className="tr-gone"><input type="checkbox" checked={gone} onChange={(event) => { setGone(event.target.checked); setBad('') }} /><span>{fill(w.gone, { who: first })}</span></label> : null}
      <Field label={w.why} {...(bad ? { error: bad } : {})}>{(props) => <Input {...props} required maxLength={200} value={why} placeholder={w.whyHint} onChange={(event) => { setWhy(event.target.value); setBad('') }} />}</Field>
      {shift?.fixes?.length ? <div className="tr-had"><Before shift={shift} /></div> : null}
      <p>{fill(w.keeps, { who: first })}</p>
      <footer className="ds-foot" data-stick=""><Button type="button" variant="outline" onClick={onClose}>{w.cancel}</Button><Button type="submit" disabled={!why.trim() || (!gone && (!from || !until))}>{w.save}<ArrowRight aria-hidden="true" /></Button></footer>
    </form>
  )
}
