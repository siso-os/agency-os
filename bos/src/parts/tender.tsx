// origin: kit build.
// Tender   cash at the counter: what the customer hands over, and the change, in figures big enough to read across the
//          counter. The notes people really hand over are one tap away. It only shows: what is recorded stays the bill.
// Keypad   a number pad for a phone or a touch screen, where a keyboard would cover the order.
import { useId } from 'react'
import { Delete } from '../icons/index.ts'
import { formatDong, formatNumber, parseDong } from './kit.ts'
import { usePartT } from './words.ts'
import './tender.css'

const NOTES = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000]

/** What a customer is likely to hand over for this bill, smallest first: the bill made up to each note. 618.000 gives
 *  620.000, 650.000, 700.000, 800.000, 1.000.000. */
export function likelyCash(bill: number, most = 4): number[] {
  if (!(bill > 0)) return []
  const ups = new Set(NOTES.map((n) => Math.ceil(bill / n) * n).filter((x) => x > bill))
  const all = [...ups].sort((a, b) => a - b)
  // The roundest one is always offered: people without small notes hand over whole five hundreds.
  return all.length <= most ? all : [...all.slice(0, most - 1), ...all.slice(-1)]
}

export function Tender({ bill, given, onGivenChange, label, changeLabel, shortLabel, className }: {
  bill: number
  /** What was handed over; null while nothing is typed. */
  given: number | null
  onGivenChange: (given: number | null) => void
  /** "Khách đưa" */
  label: string
  /** "Thối lại" */
  changeLabel: string
  /** "Còn thiếu" */
  shortLabel: string
  className?: string
}) {
  const id = useId()
  const change = given === null ? null : given - bill
  return (
    <div className={['ds-tender', className].filter(Boolean).join(' ')}>
      <label htmlFor={id}>{label}</label>
      <input id={id} inputMode="numeric" autoComplete="off" enterKeyHint="done" placeholder={formatNumber(bill)} value={given === null ? '' : formatNumber(given)}
        onChange={(e) => onGivenChange(parseDong(e.target.value))} />
      <div className="ds-tender-notes">
        {likelyCash(bill).map((n) => <button key={n} type="button" aria-pressed={given === n} onClick={() => onGivenChange(given === n ? null : n)}>{formatNumber(n)}</button>)}
      </div>
      <p role="status" data-short={change !== null && change < 0 ? '' : undefined}>{change === null ? null : <><span>{change < 0 ? shortLabel : changeLabel}</span><b>{formatDong(Math.abs(change))}</b></>}</p>
    </div>
  )
}

export function Keypad({ value, onValueChange, max = 999_999_999_999, label, className }: { value: number | null; onValueChange: (value: number | null) => void; max?: number; label: string; className?: string }) {
  const t = usePartT()
  const add = (digits: string) => {
    const next = Number(`${value ?? ''}${digits}`)
    if (next <= max) onValueChange(next)
  }
  return (
    <div className={['ds-keys', className].filter(Boolean).join(' ')} role="group" aria-label={label}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'].map((k) => <button key={k} type="button" disabled={k === '000' && !value} onClick={() => add(k)}>{k}</button>)}
      <button type="button" aria-label={t('key.back')} disabled={value === null} onClick={() => onValueChange(value === null || value < 10 ? null : Math.floor(value / 10))}><Delete size={20} aria-hidden="true" /></button>
    </div>
  )
}
