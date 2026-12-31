// origin: a partner's path of a product to the web, drawn in our own hand. Where every new product stands: how many wait at each step, how long, and the one
// thing that brings it on. Red is what waited longer than the house says.
import { useMemo, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { Button, Field, Input, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Sheet } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { fill } from '../store/words.ts'
import { useMaySupply, useWork } from '../supply/use.ts'
import { hasIt } from '../supply/work.ts'
import { setValues } from '../fields/values.ts'
import { Bar } from '../base/page-bar.tsx'
import { haltSays, useLeftT } from '../goods/left-words.ts'
import { Picture } from '../base/picture.tsx'
import type { Halt } from '../goods/ready.ts'
import { useMayChange, useThings } from '../goods/use.ts'
import { useT } from '../goods/words.ts'
import { STEPS, countWay, daysAt, doneIn, setWay, wayOf, wordsIn, type OnWay, type Step } from './way.ts'
import { useWayT } from './way-words.ts'
import './way.css'

const FEW = 40, upper = (step: Step) => (step[0]!.toUpperCase() + step.slice(1)) as Capitalize<Step>

export default function Way() {
  const w = useWayT(), all = useThings(), house = useHouse(), me = useMe(), copies = useAll('copy'), lists = useAll('supply'), now = useNow(600_000), maySee = useMaySupply(), [step, setStep] = useState<Step>(), [many, setMany] = useState(FEW), [setting, setSetting] = useState(false)
  const way = useMemo(() => wayOf(all, house, copies, now), [all, house, copies, now]), counts = countWay(way), rows = step ? way.filter((one) => one.step === step) : way, done = doneIn(all, house, now), pick = (next: Step) => { setMany(FEW); setStep(step === next ? undefined : next) }
  return (
    <div className="ws-sheet gd-page gw-page">
      <Bar title={w.title} say={w.more} back={{ at: ['goods'], label: w.back }} more={[isOwner(me) && { id: 'days', label: w.set, icon: <CalendarClock aria-hidden="true" />, onSelect: () => setSetting(true) }]} />
      <header className="gw-top"><strong>{formatNumber(way.length)}</strong><p>{way.length === 1 ? w.one : w.on}{done ? <small>{fill(w.done, { n: formatNumber(done) })}</small> : null}</p></header>
      <div className="gw-steps" role="group" aria-label={w.steps}>
        {lists.length && maySee.money ? <Theirs /> : null}
        {STEPS.map((one) => <button key={one} type="button" aria-pressed={step === one} onClick={() => pick(one)}><b>{formatNumber(counts[one].n)}</b><span>{w[one]}</span><small data-late={counts[one].late ? '' : undefined}>{counts[one].late ? fill(w.late, { n: formatNumber(counts[one].late) }) : ''}</small></button>)}
      </div>
      {rows.length ? <ul className="gw-list" aria-label={step ? w[step] : w.all}>{rows.slice(0, many).map((one) => <Line key={one.thing.id} one={one} />)}</ul> : <Nothing scene="all-done" title={step ? w.noneHere : w.none} line={step ? undefined : w.noneWhy} />}
      {rows.length > many ? <Button variant="ghost" className="gw-more" onClick={() => setMany(rows.length)}>+ {formatNumber(rows.length - many)}</Button> : null}
      <Sheet open={setting} onClose={() => setSetting(false)} size="narrow" title={w.set} description={w.setNote}>{setting ? <Days onDone={() => setSetting(false)} /> : null}</Sheet>
    </div>
  )
}
/** Lines of theirs that are none of ours yet, of what they have. They are matched and made on the supplier pages. */
function Theirs() {
  const w = useWayT(), work = useWork(), n = work.theirs.filter((one) => one.heap === 'none' && !one.old && hasIt(one.line) !== false).length
  return <a href={to('supply')}><b>{formatNumber(n)}</b><span>{w.theirs}</span><small>{w.theirsSay}</small></a>
}
function Line({ one }: { one: OnWay }) {
  const box = useBox(), t = useT(), w = useWayT(), l = useLeftT(), may = useMayChange(), { toast } = useToast(), { thing, step, lacks, days, late } = one, sell = thing.table.sell!, field = step === 'details' ? undefined : step === 'shop' ? sell.online : sell[step]
  const why = one.asks ? w.asks : step === 'price' ? (lacks.includes('under') ? w.under : w.noPrice) : step === 'picture' ? w.noPicture : step === 'details' ? fill(w.lacks, { what: lacks.map((each) => haltSays(l, thing.table, each as Halt).toLocaleLowerCase()).join(', ') }) : step === 'words' ? (wordsIn(thing.words) ? w.fewWords : w.noWords) : w.ready
  const run = () => {
    if (step === 'shop') { setValues(box, thing.row, { ...thing.row.values, [sell.online!]: true }); toast({ type: 'success', title: fill(w.put, { n: thing.name }), action: { label: w.undo, onClick: () => { box.undo() } } }); return }
    if (step === 'words') go('words', ...(one.asks ? ['check'] : [])); else go('goods', thing.id)
  }
  return (
    <li>
      <a href={to('goods', thing.id)}><Picture src={thing.pictures[0]} small /><span><b>{thing.name || thing.code || '—'}</b><small>{why}</small></span></a>
      <span className="gw-at">{w[step]}<small data-late={late ? '' : undefined}>{days === 0 ? w.today : days === 1 ? w.day1 : fill(w.days, { n: formatNumber(days) })}</small></span>
      {may(thing.table, thing.row, field) ? <Button size="sm" variant="outline" onClick={run}>{one.asks ? w.goAsks : w[`go${upper(step)}`]}</Button> : <span />}
    </li>
  )
}
function Days({ onDone }: { onDone: () => void }) {
  const box = useBox(), house = useHouse(), w = useWayT(), { toast } = useToast(), [days, setDays] = useState(() => Object.fromEntries(STEPS.map((one) => [one, String(daysAt(house, one))])) as Record<Step, string>), [words, setWords] = useState(String(house.way?.words ?? ''))
  const save = () => { setWay(box, { days: Object.fromEntries(STEPS.map((one) => [one, Number(days[one])])), ...(words.trim() ? { words: Number(words) } : {}) }); toast({ type: 'success', title: w.saved }); onDone() }
  return (
    <form className="gw-days" onSubmit={(event) => { event.preventDefault(); save() }}>
      {STEPS.map((one) => <label key={one}><span>{w[one]}</span><Input inputMode="numeric" aria-label={fill(w.inDays, { step: w[one] })} value={days[one]} onChange={(event) => setDays({ ...days, [one]: event.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>)}
      <Field label={w.wordsN} help={w.wordsNote}>{(control) => <Input {...control} inputMode="numeric" value={words} onChange={(event) => setWords(event.target.value.replace(/\D/g, '').slice(0, 4))} />}</Field>
      <Button type="submit">{w.save}</Button>
    </form>
  )
}
