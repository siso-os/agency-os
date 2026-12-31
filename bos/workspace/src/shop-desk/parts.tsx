// origin: siso build. The small parts the page "Shop" is made of: a word over its field, a list whose lines can be moved, a photo to choose.
import { useId, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { Switch } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import { cents } from '../money/sums.ts'
import { ctxFor } from '../doors/use-window.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import type { Said } from '../shop/settings.ts'
import { saidElse, saidIn, wordsWith } from './edit.ts'
import { PickPicture } from './pictures.tsx'
import type { T } from './words.ts'

export function Part({ title, line, act, children }: { title: string; line?: string; act?: ReactNode; children: ReactNode }) {
  return <section className="ws-shopd-part"><header><h2>{title}</h2>{act}{line ? <p>{line}</p> : null}</header>{children}</section>
}
/** What is written is kept when the field is left, or with Enter. */
export function Typed({ label, value, or, long, onKeep, kind, hide }: { label: string; value: string | undefined; or?: string; long?: boolean; onKeep: (text: string | undefined) => void; kind?: 'numeric' | 'tel' | 'url'; hide?: boolean }) {
  const id = useId(), [typed, setTyped] = useState<string | null>(null)
  const keep = () => { if (typed !== null && typed.trim() !== (value ?? '')) onKeep(typed.trim() || undefined); setTyped(null) }
  const common = { id, className: 'ws-box', value: typed ?? value ?? '', placeholder: or || undefined, onBlur: keep }
  return <div className="ws-shopd-field"><label htmlFor={id} className={hide ? 'sr-only' : undefined}>{label}</label>{long ? <textarea {...common} rows={3} onChange={(event) => setTyped(event.target.value)} /> : <input {...common} inputMode={kind} autoComplete="off" onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }} />}</div>
}
/** Words in the language somebody writes in now. What the other language says stands there until this one has its own. */
export function Say({ words, lang, or, onKeep, ...rest }: { label: string; words: Said | undefined; lang: Lang; or?: string; long?: boolean; hide?: boolean; onKeep: (words: Said | undefined) => void }) {
  return <Typed key={lang} {...rest} value={saidIn(words, lang)} or={saidElse(words, lang) || or} onKeep={(text) => onKeep(wordsWith(words, lang, text))} />
}
export function Whole({ label, value, least = 0, most = 9999, or, onKeep, hide }: { label: string; value: number | undefined; least?: number; most?: number; or?: string; hide?: boolean; onKeep: (n: number | undefined) => void }) {
  return <Typed label={label} hide={hide} kind="numeric" or={or} value={value === undefined ? '' : String(value)} onKeep={(text) => { if (!text) { onKeep(undefined); return } const n = Math.round(Number(text.replace(',', '.'))); if (Number.isFinite(n)) onKeep(Math.max(least, Math.min(most, n))) }} />
}
export function Price({ label, value, currency, onKeep }: { label: string; value: number | undefined; currency: string; onKeep: (cents: number | undefined) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  return <div className="ws-shopd-field" onBlur={() => { if (typed !== null) { const next = typed.trim() ? cents(typed, currency) : undefined; if (next !== value) onKeep(next) } setTyped(null) }}><MoneyBox label={label} currency={currency} value={typed ?? typedOf(value, currency)} onValueChange={(text) => setTyped((was) => (was === null && text === typedOf(value, currency) ? null : text))} /></div>
}
export function Choose<V extends string | number | undefined>({ label, value, all, onPick, hide }: { label: string; hide?: boolean; value: V; all: readonly { id: V; label: string; icon?: ReactNode }[]; onPick: (id: V) => void }) {
  return <div className="ws-shopd-field">{hide ? null : <span>{label}</span>}<div className="ws-layers" role="group" aria-label={label}>{all.map((one) => <button key={String(one.id)} type="button" aria-pressed={one.id === value} onClick={() => onPick(one.id)}>{one.icon}{one.label}</button>)}</div></div>
}
export function UpDown({ name, first, last, t, onMove }: { name: string; first: boolean; last: boolean; t: T; onMove: (by: 1 | -1) => void }) {
  return <span className="ws-shopd-order"><button type="button" className="ws-quiet" disabled={first} aria-label={`${t.up}: ${name}`} title={t.up} onClick={() => onMove(-1)}><ArrowUp aria-hidden="true" /></button><button type="button" className="ws-quiet" disabled={last} aria-label={`${t.down}: ${name}`} title={t.down} onClick={() => onMove(1)}><ArrowDown aria-hidden="true" /></button></span>
}
export function Away({ label, onClick }: { label: string; onClick: () => void }) { return <button type="button" className="ws-quiet ws-shopd-away" aria-label={label} title={label} onClick={onClick}><X aria-hidden="true" /></button> }
export function Photo({ of }: { of: string | undefined }) { const box = useBox(), [, again] = useState(0), src = of ? ctxFor(box, '', { still: true, again: () => again((n) => n + 1) }).pic(of) : undefined; return src ? <img src={src} alt="" loading="lazy" /> : <i aria-hidden="true" /> }
export function Picture({ label, value, t, onKeep }: { label: string; value: string | undefined; t: T; onKeep: (picture: string | undefined) => void }) {
  return <div className="ws-shopd-field"><span>{label}</span><div className="ws-shopd-photo">{value ? <Photo of={value} /> : null}
    <PickPicture label={label} value={value} onPick={onKeep} />
    {value ? <Away label={`${t.out}: ${label}`} onClick={() => onKeep(undefined)} /> : null}</div></div>
}
export function Flip({ label, on, onChange, hide }: { label: string; hide?: boolean; on: boolean; onChange: (on: boolean) => void }) { return <div className="ws-shopd-flip"><Switch label={hide ? <span className="sr-only">{label}</span> : label} checked={on} onCheckedChange={onChange} /></div> }
