// origin: siso build. What a firm may want of a booking beyond an hour and a name. Each stands off until it is pressed, and says what it does.
import { useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { minorDigits, mulRate, parseDecimal, roundHalfUpDiv } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Asking, type Offer, type Otherwise } from '../base/model.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { readNumber } from '../base/number.ts'
import { words } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { hoursOf } from '../inbox/threads.ts'
import { addable } from '../booking/free.ts'
import { Typed } from './front.tsx'
import { Line, OnOff, Usual } from './ways.tsx'
import { DateBox, TimeBox } from '@siso-blocks/bos/ui'

const useT = words(
  { more: 'Only if you want it', ready: 'Time to get ready', min: 'min', none: 'None', day: 'Most in a day', week: 'Most in a week', all: 'No limit', times: 'times', goes: 'Goes together with', again: 'Comes back', never: 'Does not', every: 'Every {n} weeks', every1: 'Every week', weeks: 'weeks', waits: 'Waiting list on full days', asks: 'Questions before they book', ask: 'New question', words: 'What do you want to know?', text: 'In words', yes: 'Yes or no', pick: 'One of these', need: 'Must be answered', option: 'New answer', drop: 'Take it away', deposit: 'Paid ahead', off: 'Nothing', pays: 'How they pay it', paysOr: 'Bank and number, or: cash at the door', priceFirst: 'Say the price first', remind: 'Remind them', before: 'h before', days: 'Days that are different', add: 'Another day', shut: 'Closed', open: 'Open', date: 'Day', from: 'from', until: 'until' },
  { more: 'Chỉ khi bạn cần', ready: 'Thời gian chuẩn bị', min: 'phút', none: 'Không', day: 'Nhiều nhất mỗi ngày', week: 'Nhiều nhất mỗi tuần', all: 'Không giới hạn', times: 'lần', goes: 'Đặt chung với', again: 'Hẹn lặp lại', never: 'Không', every: '{n} tuần một lần', every1: 'Mỗi tuần', weeks: 'tuần', waits: 'Danh sách chờ khi kín ngày', asks: 'Câu hỏi trước khi đặt', ask: 'Câu hỏi mới', words: 'Bạn muốn biết gì?', text: 'Viết trả lời', yes: 'Có hoặc không', pick: 'Chọn một', need: 'Bắt buộc trả lời', option: 'Câu trả lời mới', drop: 'Bỏ đi', deposit: 'Trả trước', off: 'Không', pays: 'Cách trả', paysOr: 'Ngân hàng và số tài khoản, hoặc: tiền mặt tại quầy', priceFirst: 'Hãy ghi giá trước', remind: 'Nhắc khách', before: 'giờ trước', days: 'Ngày khác thường', add: 'Thêm ngày', shut: 'Nghỉ', open: 'Mở', date: 'Ngày', from: 'từ', until: 'đến' },
)
type Words = ReturnType<typeof useT>
/** Days with hours of their own, or none. */
export function OtherDays({ value, or, onKeep }: { value?: Otherwise; /** The hours a day opens with first. */ or: { from: string; until: string }; onKeep: (days: Otherwise | undefined) => void }) {
  const t = useT(), { lang } = useHouse(), today = dayKey(Date.now()), all = Object.entries(value ?? {}).filter(([day]) => day >= today).sort(([a], [z]) => (a < z ? -1 : 1))
  const keep = (day: string, hours: Otherwise[string] | undefined) => { const { [day]: _was, ...rest } = Object.fromEntries(all), next = hours === undefined ? rest : { ...rest, [day]: hours }; onKeep(Object.keys(next).length ? next : undefined) }
  return (
    <div className="ws-out-days">
      {all.map(([day, hours]) => <div key={day}><b>{new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(Date.parse(`${day}T12:00`))}</b>
        <div className="ws-out-chips"><button type="button" aria-pressed={!hours} onClick={() => keep(day, null)}>{t.shut}</button><button type="button" aria-pressed={!!hours} onClick={() => keep(day, hours ?? { from: or.from, until: or.until })}>{t.open}</button></div>
        {hours ? <span className="ws-out-hours"><TimeBox className="ws-out-typed" value={hours.from} aria-label={`${day} ${t.from}`} onChange={(event) => { if (event.target.value) keep(day, { ...hours, from: event.target.value }) }} /><TimeBox className="ws-out-typed" value={hours.until} aria-label={`${day} ${t.until}`} onChange={(event) => { if (event.target.value) keep(day, { ...hours, until: event.target.value }) }} /></span> : null}
        <button type="button" className="ws-out-x" aria-label={`${t.drop}: ${day}`} title={t.drop} onClick={() => keep(day, undefined)}><X aria-hidden="true" /></button></div>)}
      <label className="ws-out-plus"><Plus aria-hidden="true" />{t.add}<DateBox min={today} aria-label={t.add} value="" onChange={(event) => { const day = event.target.value; if (day >= today && !(value && day in value)) keep(day, null) }} /></label>
    </div>
  )
}
function Questions({ t, all, onKeep }: { t: Words; all: Asking[]; onKeep: (all: Asking[]) => void }) {
  const set = (id: string, part: Partial<Asking>) => onKeep(all.map((one) => (one.id === id ? { ...one, ...part } : one)))
  return (
    <div className="ws-out-quiz">
      {all.map((one) => <div key={one.id}>
        <span><Typed label={t.words} or={t.words} value={one.words} onKeep={(said) => set(one.id, { words: (said ?? '').slice(0, 200) })} /><button type="button" className="ws-out-x" aria-label={`${t.drop}: ${one.words}`} title={t.drop} onClick={() => onKeep(all.filter((each) => each.id !== one.id))}><X aria-hidden="true" /></button></span>
        <div className="ws-out-chips" data-small="">{(['text', 'yes', 'pick'] as const).map((kind) => <button key={kind} type="button" aria-pressed={one.kind === kind} onClick={() => set(one.id, { kind, ...(kind === 'pick' && !one.options ? { options: [] } : {}) })}>{t[kind]}</button>)}<button type="button" aria-pressed={!!one.need} onClick={() => set(one.id, { need: one.need ? undefined : true })}>{t.need}</button></div>
        {one.kind === 'pick' ? <div className="ws-out-chips" data-small="">{(one.options ?? []).map((each) => <button key={each} type="button" title={t.drop} aria-label={`${t.drop}: ${each}`} onClick={() => set(one.id, { options: one.options!.filter((other) => other !== each) })}>{each}<X aria-hidden="true" /></button>)}<Fresh label={t.option} onKeep={(said) => { if (!one.options?.includes(said) && (one.options?.length ?? 0) < 12) set(one.id, { options: [...(one.options ?? []), said] }) }} /></div> : null}
      </div>)}
      {all.length < 5 ? <button type="button" className="ws-out-plus" onClick={() => onKeep([...all, { id: newId(), words: '', kind: 'text' }])}><Plus aria-hidden="true" />{t.ask}</button> : null}
    </div>
  )
}
function Fresh({ label, onKeep }: { label: string; onKeep: (said: string) => void }) { const [said, setSaid] = useState(''), keep = () => { if (said.trim()) onKeep(said.trim().slice(0, 60)); setSaid('') }; return <label data-own=""><input value={said} placeholder={label} aria-label={label} onChange={(event) => setSaid(event.target.value)} onBlur={keep} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); keep() } }} /></label> }
/** Convert typed major-unit money text to exact integer minor units without binary float drift. */
export function parseCostMinor(typed: string, decimals: number, lang?: string): number | undefined {
  if (!typed.trim()) return undefined
  const n = readNumber(typed, lang)
  if (!Number.isFinite(n) || n <= 0) return undefined
  const parsed = parseDecimal(n, { maxDecimals: 20, allowNegative: false, name: 'deposit' })
  const scaled = roundHalfUpDiv(parsed.value * 10n ** BigInt(decimals), parsed.scale)
  return scaled > 0n && scaled <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(scaled) : undefined
}
/** Preset deposit amounts (20%, 50%, 100%) in exact integer minor units. */
export function depositParts(price: number): number[] {
  return [mulRate(price, '0.2'), mulRate(price, '0.5'), price]
}
/** Money typed as people type it, kept in the smallest coin. */
function Cost({ value, label, currency, decimals, onKeep }: { value?: number; label: string; currency: string; decimals: number; onKeep: (n: number | undefined) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const shown = value ? typedOf(value, currency) : ''
  const keep = () => { if (typed !== null) onKeep(parseCostMinor(typed, decimals)); setTyped(null) }
  return (
    <span data-own={!!value || undefined} onBlur={keep} onKeyDown={(event) => { if (event.key === 'Enter' && event.target instanceof HTMLElement) event.target.blur() }}>
      <MoneyBox label={label} hideLabel currency={currency} value={typed ?? shown} placeholder="…" onValueChange={(next) => { if (typed !== null || next !== shown) setTyped(next) }} />
    </span>
  )
}
export function Wants({ one, set }: { one: Offer; set: (part: Partial<Offer>) => void }): ReactNode {
  const t = useT(), box = useBox(), house = useHouse(), decimals = minorDigits(house.currency); useAll('offer')
  const others = addable(box, { ...one, with: box.all('offer').map((each) => each.id) }), most = (part: Partial<NonNullable<Offer['most']>>) => { const next = { ...one.most, ...part }; set({ most: next.day || next.week ? { ...(next.day ? { day: next.day } : {}), ...(next.week ? { week: next.week } : {}) } : undefined }) }
  const parts = one.price ? depositParts(one.price) : []
  return (
    <section className="ws-out-wants">
      <h2>{t.more}</h2>
      <div className="ws-out-form">
        {others.length ? <Line label={t.goes}><div className="ws-out-chips">{others.map((each) => <button key={each.id} type="button" aria-pressed={!!one.with?.includes(each.id)} onClick={() => { const next = one.with?.includes(each.id) ? one.with.filter((id) => id !== each.id) : [...(one.with ?? []), each.id]; set({ with: next.length ? next : undefined }) }}>{each.name}</button>)}</div></Line> : null}
        <Line label={t.again}><Usual label={t.again} value={one.again ?? 0} all={[0, 1, 2, 4]} say={(n) => (n ? (n === 1 ? t.every1 : t.every.replace('{n}', String(n))) : t.never)} unit={t.weeks} most={52} onPick={(n) => set({ again: n || undefined })} /></Line>
        <Line label={t.waits}><OnOff name={t.waits} on={!!one.waits} onChange={(on) => set({ waits: on || undefined })} /></Line>
        <Line label={t.remind}><Usual label={t.remind} value={one.remind ?? 0} all={[0, 2, 24, 48]} say={(n) => (n ? `${n} ${t.before}` : t.never)} unit={t.before} most={336} onPick={(n) => set({ remind: n || undefined })} /></Line>
        <Line label={t.deposit}>{one.price ? <div className="ws-out-usual"><button type="button" aria-pressed={!one.deposit} onClick={() => set({ deposit: undefined })}>{t.off}</button>{parts.map((sum, n) => <button key={n} type="button" aria-pressed={one.deposit === sum} onClick={() => set({ deposit: sum })}>{['20%', '50%', '100%'][n]}</button>)}<Cost label={t.deposit} currency={house.currency} decimals={decimals} value={one.deposit && !parts.includes(one.deposit) ? one.deposit : undefined} onKeep={(deposit) => set({ deposit: deposit && Math.min(deposit, one.price!) })} /></div> : <span className="ws-out-hush">{t.priceFirst}</span>}</Line>
        {one.deposit && one.price ? <Line label={t.pays}><Typed long label={t.pays} or={t.paysOr} value={one.pays} onKeep={(pays) => set({ pays: pays || undefined })} /></Line> : null}
        <Line label={t.asks}><Questions t={t} all={one.questions ?? []} onKeep={(all) => set({ questions: all.length ? all : undefined })} /></Line>
        <Line label={t.ready}><Usual label={t.ready} value={one.ready ?? 0} all={[0, 5, 10, 15]} say={(n) => (n ? `${n} ${t.min}` : t.none)} unit={t.min} most={600} onPick={(n) => set({ ready: n || undefined })} /></Line>
        <Line label={t.day}><Usual label={t.day} value={one.most?.day ?? 0} all={[0, 1, 3, 5]} say={(n) => (n ? String(n) : t.all)} unit={t.times} most={500} onPick={(day) => most({ day })} /></Line>
        <Line label={t.week}><Usual label={t.week} value={one.most?.week ?? 0} all={[0, 5, 10, 20]} say={(n) => (n ? String(n) : t.all)} unit={t.times} most={2000} onPick={(week) => most({ week })} /></Line>
        {one.hours ? <Line label={t.days}><OtherDays value={one.hours.other} or={one.hours} onKeep={(other) => { const { other: _was, ...hours } = one.hours!; set({ hours: { ...hours, ...(other ? { other } : {}) } }) }} /></Line> : null}
      </div>
    </section>
  )
}
/** What a house opens with on a day of its own. */
export const usual = (house: Parameters<typeof hoursOf>[0]) => { const { from, until } = hoursOf(house); return { from, until } }
