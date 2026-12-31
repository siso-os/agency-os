// origin: siso build. Writing down what is agreed every month, and new terms from a day on. It says back in one sentence what was typed.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, DateField, Field, Input, QuantityStepper, SegmentedControl, toDateKey } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { Monthly, MonthlyTerm, MonthlyUnit } from './kinds.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { PickBuyer } from '../customers/pick.tsx'
import { major } from '../money/sums.ts'
import { dayAt } from '../fields/values.ts'
import { newTerms, nextStart, open, wrongNext, wrongTerms, type DealStop, type Terms } from './acts.ts'
import { PickWho } from './crew.tsx'
import { firstOf, monthOf, termOn } from './deal.ts'
import { termHead, termLines, useSum } from './parts.tsx'
import { stopSays, useT } from './say.ts'

const noon = (day: string) => (day ? new Date(dayAt(day) + 43_200_000) : undefined)
/** So many hours, pieces or visits. Hours are typed as hours and kept as minutes. */
export function Much({ label, unit, word, value, onChange }: { label: string; unit: MonthlyUnit; word?: string | undefined; value: number; onChange: (many: number) => void }) {
  const t = useT(), by = unit === 'hours' ? 60 : 1
  return <div className="ws-ret-much-in"><QuantityStepper label={label} value={value / by} min={0} max={unit === 'hours' ? 10_000 : 10_000} onValueChange={(n) => onChange(Math.round((n ?? 0) * by))} /><span>{unit === 'pieces' ? word || t.u_pieces.toLowerCase() : unit === 'visits' ? t.u_visits.toLowerCase() : t.u_hours.toLowerCase()}</span></div>
}
interface Typed { from: string; unit: MonthlyUnit; many: number; word: string; price: string; rest: MonthlyTerm['rest']; bills: boolean; more: string; notice: string }
const begin = (from: string, was: MonthlyTerm | undefined, currency: string): Typed => ({ from, unit: was?.unit ?? 'hours', many: was?.many ?? 1200, word: was?.word ?? '', price: was ? major(was.cents, currency) : '', rest: was?.rest ?? 'gone', bills: was?.more !== undefined, more: was?.more === undefined ? '' : major(was.more, currency), notice: String(was?.notice ?? 30) })
function read(typed: Typed, currency: string): Terms {
  const care = typed.unit === 'care', notice = Number(typed.notice.trim() || 0)
  return { from: typed.from, unit: typed.unit, many: care ? 0 : typed.many, cents: typedCents(typed.price, currency) ?? Number.NaN, rest: care ? 'gone' : typed.rest, notice, ...(typed.unit === 'pieces' && typed.word.trim() ? { word: typed.word.trim() } : {}), ...(!care && typed.bills ? { more: typedCents(typed.more, currency) ?? Number.NaN } : {}) }
}
function Fields({ typed, set }: { typed: Typed; set: (part: Partial<Typed>) => void }) {
  const t = useT(), { currency } = useHouse()
  return <>
    <Field label={t.unit}>{() => <SegmentedControl label={t.unit} value={typed.unit} onValueChange={(unit) => set({ unit: unit as MonthlyUnit, many: unit === 'hours' ? 1200 : unit === 'pieces' ? 12 : unit === 'visits' ? 4 : 0 })} options={(['hours', 'pieces', 'visits', 'care'] as const).map((one) => ({ value: one, label: t[`u_${one}`] }))} />}</Field>
    {typed.unit === 'care' ? <p className="ws-ret-hint">{t.careLine}</p> : typed.unit === 'pieces' ? <div className="ws-ret-pair"><Much label={t.many} unit={typed.unit} word={typed.word} value={typed.many} onChange={(many) => set({ many })} /><Field label={t.word}>{(props) => <Input {...props} value={typed.word} maxLength={30} placeholder={t.wordHint} onChange={(event) => set({ word: event.target.value })} />}</Field></div> : <Much label={t.many} unit={typed.unit} value={typed.many} onChange={(many) => set({ many })} />}
    <div className="ws-ret-pair"><MoneyBox label={t.price} currency={currency} value={typed.price} onValueChange={(price) => set({ price })} /><DateField label={t.from} value={noon(typed.from)} onChange={(date) => set({ from: date ? toDateKey(date) : '' })} /></div>
    {typed.unit === 'care' ? null : <><Field label={t.rest}>{() => <SegmentedControl label={t.rest} value={typed.rest} onValueChange={(rest) => set({ rest: rest as Typed['rest'] })} options={[{ value: 'gone', label: t.gone_ }, { value: 'once', label: t.once }, { value: 'saved', label: t.saved }]} />}</Field>
      <Field label={t.more_}>{() => <SegmentedControl label={t.more_} value={typed.bills ? 'bill' : 'ask'} onValueChange={(way) => set({ bills: way === 'bill' })} options={[{ value: 'ask', label: t.moreAsk }, { value: 'bill', label: t.moreBill }]} />}</Field></>}
    <div className="ws-ret-pair">{typed.bills && typed.unit !== 'care' ? <MoneyBox label={t[`morePer_${typed.unit}`]} currency={currency} value={typed.more} onValueChange={(more) => set({ more })} /> : null}<Field label={t.notice}>{(props) => <Input {...props} inputMode="numeric" value={typed.notice} onChange={(event) => set({ notice: event.target.value })} />}</Field></div>
  </>
}
/** What was typed, as one would say it. */
function Said({ terms }: { terms: Terms }) { const t = useT(), { lang } = useHouse(), sum = useSum(); return wrongTerms(terms) ? null : <p className="ws-ret-terms" aria-live="polite"><b>{termHead(t, lang, terms as MonthlyTerm, sum)}</b>{termLines(t, terms as MonthlyTerm, sum)}</p> }

export function NewDeal({ today, onDone }: { today: string; onDone: (id: string) => void }) {
  const box = useBox(), t = useT(), { lang, currency } = useHouse(), [who, setWho] = useState<{ name: string; row?: string }>({ name: '' }), [whose, setWhose] = useState<string | undefined>(box.me), [typed, setTyped] = useState(() => begin(firstOf(monthOf(today)), undefined, currency)), [until, setUntil] = useState(''), [no, setNo] = useState<DealStop>(), terms = read(typed, currency)
  const write = () => { const one = open(box, { who: who.name, whose: whose ?? '', ...(who.row ? { row: who.row } : {}), ...(until ? { until } : {}), ...terms }); if (typeof one === 'string') setNo(one); else onDone(one.id) }
  return (
    <form className="ws-ret-form" onSubmit={(event) => { event.preventDefault(); write() }}>
      <Field label={t.who}>{() => (who.name ? <div className="ws-ret-taken"><b>{who.name}</b><Button type="button" variant="ghost" size="sm" onClick={() => setWho({ name: '' })}>{t.undo}</Button></div> : <PickBuyer onTake={(name, row) => { setWho({ name, ...(row ? { row } : {}) }); setNo(undefined) }} />)}</Field>
      <Fields typed={typed} set={(part) => { setTyped({ ...typed, ...part }); setNo(undefined) }} />
      <div className="ws-ret-pair"><PickWho label={t.lead} value={whose} onPick={setWhose} /><DateField label={t.until} value={noon(until)} onChange={(date) => setUntil(date ? toDateKey(date) : '')} /></div>
      <Said terms={terms} />
      <ActionFoot stick {...(no ? { note: <span className="text-crit" role="alert">{stopSays(lang, no)}</span> } : {})}><Button type="submit">{t.write}</Button></ActionFoot>
    </form>
  )
}
export function NewTerms({ one, today, onDone }: { one: Monthly; today: string; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang, currency } = useHouse(), sum = useSum(), was = one.terms.at(-1)!, now = termOn(one, today), [typed, setTyped] = useState(() => begin(nextStart(one, today), was, currency)), [no, setNo] = useState<DealStop>(), terms = read(typed, currency)
  return (
    <form className="ws-ret-form" onSubmit={(event) => { event.preventDefault(); const stop = wrongNext(one, terms) ?? newTerms(box, one.id, terms); if (stop) setNo(stop); else onDone() }}>
      <p className="ws-ret-hint">{t.wasSo}: {termHead(t, lang, now, sum)}. {t.termsLine}</p>
      <Fields typed={typed} set={(part) => { setTyped({ ...typed, ...part }); setNo(undefined) }} />
      <Said terms={terms} />
      <ActionFoot stick {...(no ? { note: <span className="text-crit" role="alert">{stopSays(lang, no)}</span> } : {})}><Button type="submit">{t.save}</Button></ActionFoot>
    </form>
  )
}
