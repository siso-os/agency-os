// origin: siso build. What the pages of the roster draw the same way: a picture of somebody, the one thing to know, the split as a bar, and a small form.
import type { ReactNode } from 'react'
import { Button, Dialog, DialogContent, DialogTitle, DateField, Field, Input, SearchSelect, Textarea } from '@siso-blocks/bos/ui'
import { TONE } from '../base/glyph.tsx'
import type { Lang, Talent, Tone } from '../base/model.ts'
import { usePicture } from '../files/use-kept.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import type { Matter, Stand } from './dates.ts'
import type { Parts } from './shares.ts'
import { dayWords, put, spanWords, sum, useT } from './say.ts'

/** Use only the chosen portrait or the initials of the public stage name. */
export function Portrait({ one, className, soon }: { one: Pick<Talent, 'id' | 'stage' | 'photo'>; className?: string; /** In sight at once. */ soon?: boolean }) {
  const url = usePicture(one.photo)
  return <span className={['tal-pic', className].filter(Boolean).join(' ')} aria-hidden="true">{url ? <img src={url} alt="" loading={soon ? 'eager' : 'lazy'} fetchPriority={soon ? 'high' : undefined} decoding="async" draggable={false} /> : <b>{one.stage.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toLocaleUpperCase()}</b>}</span>
}
export const Tag = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className="tal-word" style={TONE[tone]}>{children}</span>
export const STAND: Record<Stand, Tone> = { first: 'action', later: 'neutral', sure: 'ok', over: 'neutral', lapsed: 'neutral', off: 'neutral' }
export function useMatter(lang: Lang): (one: Matter) => { words: string; tone: Tone } {
  const t = useT()
  return (one) => {
    switch (one.is) {
      case 'paper': return one.over ? { words: put(t.ran, one.title), tone: 'crit' } : { words: put(t.runs, one.title, { day: dayWords(one.until, lang, { day: 'numeric', month: 'short' }) }), tone: 'warn' }
      case 'signs': return { words: put(t.signs, one.n), tone: 'warn' }
      case 'hold': return { words: put(t.holdEnds, one.booking.client || one.booking.title), tone: 'warn' }
      case 'on': return { words: put(t.on, one.booking.title || one.booking.client), tone: 'ok' }
      case 'next': return { words: `${spanWords(one.booking, lang)}: ${one.booking.title || one.booking.client}`, tone: 'neutral' }
      case 'idle': return { words: one.days === null ? t.idleNever : put(t.idle, one.days), tone: 'warn' }
      case 'resting': return { words: t.resting, tone: 'neutral' }
      default: return { words: t.freeWeek, tone: 'ok' }
    }
  }
}
/** Whose part is whose, as one line cut in two. The words say it too. */
export function Split({ parts, currency, theirs, ours }: { parts: Pick<Parts, 'theirs' | 'ours' | 'costs'>; currency: string; theirs: string; ours: string }) {
  const all = Math.max(1, parts.theirs + Math.max(0, parts.ours))
  return <div className="tal-split"><div aria-hidden="true"><i style={{ flexGrow: parts.theirs / all }} /><i style={{ flexGrow: Math.max(0, parts.ours) / all }} /></div><p><span><b>{sum(parts.theirs, currency)}</b> {theirs}</span><span><b>{sum(parts.ours, currency)}</b> {ours}</span></p></div>
}
/** One small act, with its own words and one button. */
export function Act({ open, onOpen, title, line, does, off, onDo, children }: { open: boolean; onOpen: (open: boolean) => void; title: string; line?: string; does: string; off?: boolean; onDo: () => void; children: ReactNode }) {
  const t = useT()
  return <Dialog open={open} onOpenChange={onOpen}><DialogContent className="tal-act"><DialogTitle>{title}</DialogTitle>{line ? <p>{line}</p> : null}
    <form onSubmit={(event) => { event.preventDefault(); if (!off) onDo() }}><div className="tal-act-in">{children}</div><footer><Button type="button" variant="ghost" onClick={() => onOpen(false)}>{t.cancel}</Button><Button type="submit" disabled={off}>{does}</Button></footer></form></DialogContent></Dialog>
}
export const Line = ({ label, value, onChange, hint, wide, ...rest }: { label: string; value: string; onChange: (value: string) => void; hint?: string; wide?: boolean; placeholder?: string; inputMode?: 'decimal' | 'text'; autoFocus?: boolean; type?: string; list?: string }) => <div data-wide={wide || undefined}><Field label={label} {...(hint ? { help: hint } : {})}>{(props) => <Input {...props} {...rest} value={value} maxLength={200} autoComplete="off" onChange={(event) => onChange(event.target.value)} />}</Field></div>
export const Words = ({ label, value, onChange, rows = 3, hint }: { label: string; value: string; onChange: (value: string) => void; rows?: number; hint?: string }) => <div data-wide><Field label={label} {...(hint ? { help: hint } : {})}>{(props) => <Textarea {...props} rows={rows} value={value} maxLength={4000} onChange={(event) => onChange(event.target.value)} />}</Field></div>
export const Day = ({ label, value, onChange }: { label: string; value: string; onChange: (day: string) => void }) => <DateField label={label} value={value ? new Date(dayAt(value)) : undefined} onChange={(day) => onChange(day ? dayKey(day.getTime()) : '')} />
export const Pick = ({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) => <SearchSelect label={label} options={options} value={value} onValueChange={(next) => { if (next !== null) onChange(next) }} />
export const parted = (words: string) => [...new Set(words.split(/[,;\n]/).map((one) => one.trim()).filter(Boolean))].slice(0, 40)
