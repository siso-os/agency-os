// origin: siso build. A figure, a sum or a name that is typed over where it stands. It counts once somebody leaves it or presses Enter. Escape puts
// back what stood there, and so does an emptied box: nothing typed is never "nought" or "free".
import { useRef, useState, type KeyboardEvent } from 'react'
import { getLocale, intlLocale, numberFormat } from '@siso-blocks/bos/ui'
import { signOf, typedOf } from './money-box.tsx'
import { sum, typedCents } from './money-say.ts'
import { readNumber } from './number.ts'
import { useMarked } from './use-marked.ts'
import './type-over.css'

/** A figure with what stands behind its point, "0.5": a metre of cable is not always a whole one. */
export const exact = (n: number) => numberFormat(intlLocale(getLocale()), { maximumFractionDigits: 3 }).format(n)

interface Shared { /** What it is, for who cannot see where it stands. */ label: string; /** In a table: only its text shows until somebody goes there. */ cell?: boolean; holder?: string | undefined; wide?: boolean }
interface Kept extends Shared { shown: string; /** The same while it is typed: no sign before it. */ plain?: string; mode?: 'decimal' | 'numeric' | 'text'; keep: (typed: string) => void }
function Typed({ label, cell, holder, wide, shown, plain = shown, mode = 'text', keep }: Kept) {
  const [typed, setTyped] = useState<string | null>(null), dropped = useRef(false), mark = useMarked(), text = typed ?? shown
  const leave = () => { if (!dropped.current && typed !== null && typed.trim() !== plain.trim()) keep(typed); dropped.current = false; setTyped(null) }
  const press = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dropped.current = true; event.currentTarget.blur() }
  }
  return <input className={cell ? 'ws-typed' : 'ws-fill ws-typed-fill'} data-figure={mode === 'text' ? undefined : ''} data-wide={wide ? '' : undefined} aria-label={label} placeholder={holder} inputMode={mode} autoComplete="off" size={Math.max(mode === 'text' ? 6 : 1, text.length || (holder?.length ?? 0))} value={text}
    onFocus={(event) => { const at = event.currentTarget; setTyped(plain); mark(at) }} onChange={(event) => setTyped(event.target.value)} onBlur={leave} onKeyDown={press} />
}

/** How many. Below the least it may be, it stays as it was. */
export function TypedNumber({ value, onSave, least = 0, most = 1_000_000, whole, ...rest }: Shared & { value: number | undefined; onSave: (n: number) => void; least?: number; most?: number; whole?: boolean }) {
  return <Typed {...rest} mode={whole ? 'numeric' : 'decimal'} shown={value === undefined ? '' : exact(value)} keep={(typed) => { const n = readNumber(typed), next = whole ? Math.round(n) : Math.round(n * 1000) / 1000; if (Number.isFinite(next) && next >= least && next !== value) onSave(Math.min(most, next)) }} />
}
/** An amount, in cents. "0" is free, because somebody typed it. */
export function TypedMoney({ value, currency, own, onSave, ...rest }: Shared & { value: number | undefined; currency: string; /** The money this business counts in. */ own?: boolean; onSave: (cents: number) => void }) {
  return <Typed {...rest} holder={rest.holder ?? signOf(currency)} mode="decimal" shown={value === undefined ? '' : sum(value, currency, own)} plain={typedOf(value, currency)} keep={(typed) => { const n = readNumber(typed), next = n >= 0 ? typedCents(typed, currency) : undefined; if (next !== undefined && next !== value) onSave(next) }} />
}
/** A few words. `bare`: it may be emptied. */
export function TypedText({ value, bare, onSave, ...rest }: Shared & { value: string; bare?: boolean; onSave: (words: string) => void }) {
  return <Typed {...rest} shown={value} keep={(typed) => { if (typed.trim() || bare) onSave(typed.trim()) }} />
}
