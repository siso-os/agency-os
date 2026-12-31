// origin: siso build. A bill that repeats, as one sentence. Every coloured word of it can be pressed and says what else it could be.
import { useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { Button, Field, Input, QuantityStepper } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { newId, type Bill } from '../base/model.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { readNumber } from '../base/number.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { DayFill, Keep, Says } from '../base/says.tsx'
import { PickBuyer } from '../customers/pick.tsx'
import { buyersOf } from '../customers/who.ts'
import { to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import type { Every, Repeat } from './kinds.ts'
import { daySays, put, useT } from './say.ts'
import { EVERY } from './terms.ts'

type Line = Bill['lines'][number]
export type Said = Pick<Repeat, 'who' | 'lines' | 'tax' | 'every' | 'due' | 'send' | 'currency'> & Partial<Pick<Repeat, 'row' | 'email' | 'address' | 'taxIn' | 'behind' | 'until' | 'stopAt'>>
export const useSum = (currency?: string) => { const house = useHouse(), of = currency ?? house.currency; return (cents: number) => minor(cents, of, of === house.currency) }

/** What is asked for, and how much. A plan that runs already asks from when the change counts: the next bill, or today with the rest of the time on it. */
export function LineBox({ line, currency, gap, onSave, onDrop, saves }: { line: Line; currency: string; gap?: ((next: Line) => number) | undefined; onSave: (next: Line, now: boolean) => void; onDrop?: (() => void) | undefined; saves?: string }) {
  const t = useT(), sum = useSum(currency), [what, setWhat] = useState(line.words), [price, setPrice] = useState(line.price ? typedOf(line.price, currency) : ''), [many, setMany] = useState(line.count), cents = typedCents(price, currency), next = { ...line, words: what.trim(), price: cents ?? 0, count: many }, ready = !!next.words && !!cents && many > 0, more = ready && gap ? gap(next) : 0
  return (
    <form className="ws-rep-line" onSubmit={(event) => { event.preventDefault(); if (ready) onSave(next, false) }}>
      <Field label={t.words}>{(props) => <Input {...props} value={what} maxLength={200} autoComplete="off" onChange={(event) => setWhat(event.target.value)} />}</Field>
      <div className="ws-rep-sum"><MoneyBox label={t.price} value={price} currency={currency} onValueChange={setPrice} /><QuantityStepper label={t.many} value={many} min={1} max={10_000} onValueChange={(n) => setMany(n ?? 1)} /></div>
      {more ? <small>{put(more > 0 ? t.gapMore : t.gapLess, { sum: sum(Math.abs(more)) })}</small> : null}
      <footer>{onDrop ? <Button type="button" variant="ghost" onClick={onDrop}>{t.take}</Button> : null}{more ? <Button type="button" variant="ghost" onClick={() => onSave(next, true)}>{t.fromNow}</Button> : null}<Button type="submit" disabled={!ready}>{gap ? t.fromNext : saves ?? t.ready}</Button></footer>
    </form>
  )
}
/** Mail cannot leave yet: what happens until it can. */
export function NoWay() { const t = useT(); return <p className="ws-rep-no" role="status">{t.noWay} <a href={to('settings', 'ways')}>{t.join}</a></p> }
const DUE = [0, 7, 14, 30, 45, 60], LATE = [1, 2, 3]
/** `when`: the words between how often and what for, up to the full stop: they are others before it begins than after. */
export function Sentence({ one, set, when, gap, onLines, today }: { one: Said; set: (part: Partial<Said>) => void; when: ReactNode; gap?: (lines: Line[]) => number; onLines: (lines: Line[], now: boolean) => void; today: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), sum = useSum(one.currency), tax = Number(one.tax) || 0
  const pick = (who: string, row?: string) => { const known = row ? buyersOf(box).find((each) => each.id === row) : undefined; set({ who, row, email: known?.email || one.email, ...(known?.email ? {} : { send: one.send && !!one.email }) }) }
  const mended = (line: Line) => (next: Line) => one.lines.map((each) => (each.id === line.id ? next : each))
  const mail = <Fill label={t.mail} said={one.email || t.noMail}>{(close) => <Mail value={one.email ?? ''} onSave={(email) => { set({ email: email || undefined }); close() }} />}</Fill>
  return (
    <Says>
      {t.bill}{' '}<Fill label={t.pickWho} said={one.who || t.whom}>{(close) => <div className="ws-rep-who"><PickBuyer autoFocus onTake={(who, row) => { pick(who, row); close() }} /></div>}</Fill>{' '}
      {one.lines.map((line, n) => { const saves = mended(line); return <span key={line.id}>{n ? ` ${n === one.lines.length - 1 ? t.and : ','} ` : null}<Fill label={t.what} said={line.price ? sum(line.price * line.count) : t.noSum}>{(close) => <LineBox line={line} currency={one.currency} gap={gap ? (next) => gap(saves(next)) : undefined} onSave={(next, now) => { onLines(saves(next), now); close() }} onDrop={one.lines.length > 1 ? () => { onLines(one.lines.filter((each) => each.id !== line.id), false); close() } : undefined} />}</Fill>{` ${t.forWhat} `}<Fill label={t.what} said={line.words ? `${line.count === 1 ? '' : `${line.count} × `}${line.words}` : t.noWhat}>{(close) => <LineBox line={line} currency={one.currency} gap={gap ? (next) => gap(saves(next)) : undefined} onSave={(next, now) => { onLines(saves(next), now); close() }} />}</Fill></span> })}
      {one.lines[0]?.price ? <>{' '}<Pop label={t.addLine} trigger={<button type="button" className="ws-fill ws-rep-more" aria-label={t.addLine} title={t.addLine}><Plus aria-hidden="true" /></button>}>{(close) => <LineBox line={{ id: newId(), words: '', count: 1, price: 0 }} currency={one.currency} gap={gap ? (next) => gap([...one.lines, next]) : undefined} onSave={(next, now) => { onLines([...one.lines, next], now); close() }} />}</Pop></> : null}{' '}
      {t.every}{' '}<Fill label={t.pickEvery} said={t[one.every]} items={EVERY.map((id) => ({ id, label: t[id] }))} chosen={[one.every]} onPick={(id) => set({ every: id as Every })} />{when}{' '}
      {t.payFor}{' '}<Keep><Fill label={t.pickSide} said={one.behind ? t.behind : t.ahead} items={[{ id: '', label: t.ahead }, { id: 'behind', label: t.behind }]} chosen={[one.behind ? 'behind' : '']} onPick={(id) => set({ behind: id ? true : undefined })} />{','}</Keep>{one.taxIn ? ` ${t.taxIn}. ` : <>{' '}{t.plus.toLowerCase()}{' '}<Rate value={tax} label={t.tax} onSave={(next) => set({ tax: String(next) })} />{' % '}{lang === 'vi' ? 'thuế' : 'tax'}{'. '}</>}
      {t.eachIs}{' '}<Keep><Fill label={t.pickSend} said={one.send ? t.byItself : t.asDraft} items={[{ id: 'send', label: t.byItself }, { id: '', label: t.asDraft }]} chosen={[one.send ? 'send' : '']} onPick={(id) => set({ send: !!id })} />{one.send ? '' : ','}</Keep>{one.send ? <>{' '}{t.toMail}{' '}<Keep>{mail}{','}</Keep></> : null}{' '}
      {t.withDays}{' '}<Keep><Fill label={t.pickDue} said={one.due ? put(t.days, { n: one.due }) : t.atOnce} items={[...new Set([...DUE, one.due])].sort((a, z) => a - z).map((n) => ({ id: String(n), label: n ? put(t.days, { n }) : t.atOnce }))} chosen={[String(one.due)]} onPick={(id) => set({ due: Number(id) })} />{'.'}</Keep>{' '}
      {t.until}{' '}<DayFill label={t.pickUntil} said={one.until ? put(t.untilDay, { day: daySays(lang, one.until, today) }) : t.forever} day={one.until} least={today} onPick={(until) => set({ until })}>{(close) => <><PickList label={t.pickUntil} find={false} items={[{ id: '', label: t.forever }]} chosen={one.until ? [] : ['']} onPick={() => { set({ until: undefined }); close() }} /><small>{t.orDay}</small></>}</DayFill>{' '}
      {t.and2}{' '}<Keep><Fill label={t.pickRest} said={one.stopAt ? put(t.rest, { n: one.stopAt }) : t.neverRests} items={[...LATE.map((n) => ({ id: String(n), label: put(t.rest, { n }) })), { id: '', label: t.neverRests }]} chosen={[one.stopAt ? String(one.stopAt) : '']} onPick={(id) => set({ stopAt: id ? Number(id) : undefined })} />{'.'}</Keep>
    </Says>
  )
}
function Mail({ value, onSave }: { value: string; onSave: (email: string) => void }) {
  const t = useT(), [typed, setTyped] = useState(value), good = !typed.trim() || /^\S+@\S+\.\S+$/.test(typed.trim())
  return <form className="ws-rep-line" onSubmit={(event) => { event.preventDefault(); if (good) onSave(typed.trim()) }}><Field label={t.mail}>{(props) => <Input {...props} type="email" value={typed} autoComplete="off" onChange={(event) => setTyped(event.target.value)} />}</Field><footer><Button type="submit" disabled={!good}>{t.ready}</Button></footer></form>
}
function Rate({ value, label, onSave }: { value: number; label: string; onSave: (rate: number) => void }) {
  const [typed, setTyped] = useState(String(value)), save = () => { const rate = readNumber(typed); if (Number.isFinite(rate) && rate >= 0 && rate <= 100) { if (rate !== value) onSave(rate); setTyped(String(rate)) } else setTyped(String(value)) }
  return <input className="ws-fill ws-rep-rate" inputMode="decimal" aria-label={label} value={typed} style={{ inlineSize: `calc(${Math.max(2, typed.length)}ch + 22px)` }} onChange={(event) => setTyped(event.target.value)} onBlur={save} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
}
