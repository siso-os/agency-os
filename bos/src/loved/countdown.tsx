// uihub: siso:bos-countdown
// The time left until something that matters: the doors open, a price ends, a shift is due. Each figure rolls as it turns.
// Give it words and it is the whole "not open yet" page, with a place to leave an address.
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useAfter, useNow } from '../hooks/time.ts'
import { Check } from 'lucide-react'
import { Button, Input, getLocale, intlLocale, zoneFormat } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT, type BosKey } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './loved.css'

export type CountUnit = 'days' | 'hours' | 'minutes' | 'seconds'
const SIZE: Record<CountUnit, number> = { days: 86_400, hours: 3_600, minutes: 60, seconds: 1 }

/** What is left, whole units, the largest taking the rest. Nothing is ever less than none. */
export function timeLeft(to: Date | string, now: Date, units: readonly CountUnit[] = ['days', 'hours', 'minutes', 'seconds']): { unit: CountUnit; value: number }[] {
  let left = Math.max(0, Math.ceil((new Date(to).getTime() - now.getTime()) / 1000))
  if (!Number.isFinite(left)) left = 0
  return units.map((unit) => { const value = Math.floor(left / SIZE[unit]); left -= value * SIZE[unit]; return { unit, value } })
}

export interface CountdownProps extends BosCommon {
  /** The moment, with its offset: "2027-01-12T09:00:00+07:00". */
  to: string | Date
  /** Fixed time, for a picture or a test. Left out, it is now and it runs. */
  now?: Date
  units?: CountUnit[]
  /** `bare`: figures and colons. `tiles`: each figure on its own tile. */
  look?: 'bare' | 'tiles'
  size?: 'sm' | 'md' | 'lg'
  /** Words make it a page's centre rather than a row of figures. */
  title?: string
  lead?: string
  /** A small line over the title: "Opening soon". */
  chip?: string
  /** Leave an address and be told. Resolves when it is kept. */
  onNotify?: (email: string) => void | Promise<void>
  /** Drawn behind the page: a `Backdrop`, a picture. */
  behind?: ReactNode
  /** Shown once it is over; "It is time" when left out. */
  done?: ReactNode
  onDone?: () => void
}

function Roll({ digit }: { digit: string }) {
  return <span className="bos-until-slot"><span key={digit} className="bos-until-digit">{digit}</span></span>
}

export function Countdown({ to, now: fixed, units = ['days', 'hours', 'minutes', 'seconds'], look = 'bare', size, title, lead, chip, onNotify, behind, done, onDone, status, why, onRetry, readOnly, className }: CountdownProps) {
  const t = useBosT(), id = useId()
  const tick = useNow(1000, !fixed && new Date(to).getTime() > Date.now())
  const [email, setEmail] = useState(''), [kept, setKept] = useState<'no' | 'sending' | 'yes' | 'failed'>('no')
  const at = fixed ?? new Date(tick), end = new Date(to), over = end.getTime() <= at.getTime()
  useAfter(over, 0, () => onDone?.())

  const parts = timeLeft(end, at, units), page = Boolean(title || lead || onNotify), sized = size ?? (page ? 'lg' : 'md')
  const spoken = parts.filter((p) => p.unit !== 'seconds' || units.length === 1).map((p) => `${p.value} ${t(`count.${p.unit}` as BosKey)}`).join(', ')
  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!onNotify || !/^\S+@\S+\.\S+$/.test(email.trim())) { setKept('failed'); return }
    setKept('sending')
    try { await onNotify(email.trim()); setKept('yes') } catch { setKept('failed') }
  }
  const clock = over && done !== undefined ? <div className="bos-until-over">{done}</div> : (
    <div className="bos-until-row" role="timer" aria-label={over ? t('count.over') : spoken}>
      {parts.map((part, i) => (
        <span key={part.unit} className="bos-until-part" aria-hidden="true">
          {i && look === 'bare' ? <span className="bos-until-colon">:</span> : null}
          <span className="bos-until-unit"><b>{[...String(part.value).padStart(2, '0')].map((digit, place, all) => <Roll key={all.length - place} digit={digit} />)}</b><small>{t(`count.${part.unit}` as BosKey)}</small></span>
        </span>
      ))}
    </div>
  )
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('count.label')} height={page ? 360 : 90}>{() => (
      <section className={['bos bos-until', className].filter(Boolean).join(' ')} data-look={look} data-size={sized} data-page={page || undefined} data-behind={behind ? '' : undefined} data-over={over || undefined} aria-label={title ?? t('count.label')}>
        {behind ? <div className="bos-until-behind" aria-hidden="true">{behind}</div> : null}
        {page ? <div className="bos-until-words">
          {chip ? <span className="bos-until-chip">{chip}</span> : null}
          {title ? <h1>{title}</h1> : null}
          {lead ? <p>{lead}</p> : null}
        </div> : null}
        {clock}
        {page ? <p className="bos-until-when">{over ? t('count.over') : zoneFormat(intlLocale(getLocale()), { dateStyle: 'full', timeStyle: 'short' }).format(end)}</p> : null}
        {onNotify && !over && !readOnly ? kept === 'yes'
          ? <p className="bos-until-kept" role="status"><Check aria-hidden="true" />{t('count.kept', { email: email.trim() })}</p>
          : <form className="bos-until-form" noValidate onSubmit={(event) => void send(event)}>
              <label className="sr-only" htmlFor={id}>{t('count.email')}</label>
              <Input id={id} className="h-[42px] px-4 max-sm:h-[46px]" type="email" autoComplete="email" placeholder={t('count.email')} value={email} aria-invalid={kept === 'failed' || undefined} aria-describedby={kept === 'failed' ? `${id}-why` : undefined} onChange={(e) => { setEmail(e.target.value); if (kept === 'failed') setKept('no') }} />
              <Button type="submit" className="h-[42px] px-5 max-sm:h-[46px]" disabled={kept === 'sending'}>{t('count.notify')}</Button>
              {kept === 'failed' ? <p id={`${id}-why`} role="alert">{t('count.badEmail')}</p> : null}
            </form> : null}
      </section>
    )}</BosFrame>
  )
}
