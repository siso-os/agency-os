// origin: siso build. A field for an amount or a weight, with keys under it that a finger hits. Typed on a keyboard it reads "4.50"; on the keys
// the digits come in from the right, as on every till: 4, 5, 0.
import type { ReactNode } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { Keypad } from '@siso-blocks/bos'
import { byFinger } from '../base/pop.tsx'
import { cents, major } from '../money/sums.ts'
import { useT } from './said.ts'

export const gramsOf = (typed: string) => { const n = Number(typed.replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0 }
export function SumField({ label, value, onValue, unit, id, start, end }: { label: string; value: string; onValue: (typed: string) => void; /** The money it is in, or "kg". */ unit: string; id: string; /** The cursor stands in it at once. */ start?: boolean; end?: ReactNode }) {
  return <div className="ws-till-field"><label htmlFor={id}>{label}</label><span><input id={id} inputMode="decimal" autoComplete="off" autoFocus={start && !byFinger()} placeholder={unit === 'kg' ? '0.000' : major(0, unit)} value={value} onChange={(event) => onValue(event.target.value)} /><i>{unit}</i>{end}</span></div>
}
export function Keys({ value, onValue, unit }: { value: string; onValue: (typed: string) => void; unit: string }) {
  const t = useT(), kilo = unit === 'kg', n = kilo ? gramsOf(value) : cents(value, unit)
  return <Keypad className="ws-till-keys" label={t.keys} value={n || null} max={kilo ? 999_999 : 99_999_999 * 10 ** (2 - minorDigits(unit) ? 2 : 0)} onValueChange={(next) => onValue(next === null ? '' : kilo ? (next / 1000).toFixed(3) : major(next, unit))} />
}
