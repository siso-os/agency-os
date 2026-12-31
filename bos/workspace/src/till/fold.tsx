// origin: a partner's screen, taken over as code and set on the box. What most sales do not need: one shut line with its name, and beside it what
// it holds once used. What is typed inside stays, shut or open; it opens by itself when it comes into use.
import { useState, type ReactNode } from 'react'
import { Button, Input } from '@siso-blocks/bos/ui'
import type { Off } from '../base/model.ts'
import { cents, major } from '../money/sums.ts'
import { rateOf } from '../order-rules/order.ts'
import { typedSum, useT } from './said.ts'
import './pos.css'

export function Gap({ name, holds, open = false, children }: { name: ReactNode; holds?: ReactNode; open?: boolean; children: ReactNode }) {
  const [is, setIs] = useState(open), [was, setWas] = useState(open)
  if (open !== was) { setWas(open); if (open) setIs(true) }
  return <details className="ws-pos-gap" open={is} onToggle={(event) => { if (event.target === event.currentTarget) setIs(event.currentTarget.open) }}><summary><span>{name}</span>{holds ? <strong>{holds}</strong> : null}</summary><div className="ws-pos-form">{children}</div></details>
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="ws-pos-field"><span>{label}</span>{children}</label>
/** A sum somebody types: what it is counts as soon as it is one, and it is tidied when they leave it. */
export function Amount({ label, value, currency, empty, onValue }: { label: string; value: number; currency: string; /** Nothing typed is nothing said, not a nought. */ empty?: boolean; onValue: (n: number) => void }) {
  const [draft, setDraft] = useState<string>()
  return <Field label={label}><Input className="ws-pos-num" inputMode="decimal" autoComplete="off" value={draft ?? (empty && !value ? '' : typedSum(value, currency))} onFocus={(event) => event.target.select()} onChange={(event) => { setDraft(event.target.value); onValue(Math.max(0, cents(event.target.value, currency))) }} onBlur={() => setDraft(undefined)} /></Field>
}

export const readOff = (typed: string, currency: string): Off | undefined => { if (typed.includes('%')) { const percent = rateOf(typed); return percent === '0' ? undefined : { percent } } const n = cents(typed, currency); return n ? { cents: n } : undefined }
export const offWords = (off: Off | undefined, currency: string) => (!off ? '' : 'percent' in off ? `${off.percent}%` : major(off.cents, currency))
/** Something off: five, ten or twenty percent with one tap, or as typed, "15%" or "2.50". */
export function Cut({ off, currency, label, onOff }: { off?: Off; currency: string; label: string; onOff: (off?: Off) => void }) {
  const t = useT(), now = offWords(off, currency), [typed, setTyped] = useState(now), read = readOff(typed, currency)
  return <div className="ws-pos-field"><span>{label}</span><div className="ws-pos-cuts" role="group" aria-label={label}>{['5', '10', '20'].map((percent) => { const on = now === `${percent}%`; return <Button key={percent} type="button" size="sm" variant="outline" aria-pressed={on} onClick={() => { const next = on ? undefined : { percent }; setTyped(offWords(next, currency)); onOff(next) }}>{percent}%</Button> })}<Input autoComplete="off" aria-label={label} placeholder={t.offHint} value={typed} onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onOff(read) } }} onBlur={() => { if (offWords(read, currency) !== now) onOff(read) }} /></div></div>
}
