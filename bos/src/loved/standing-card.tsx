// uihub: siso:bos-standing-card
// One person's or one team's standing: the figure that matters in large type and how it moved, two facts under it, their
// place among the rest between laurels, and how full they are as a run of small bars.
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './loved.css'

export interface StandingCardProps extends BosCommon {
  title: string
  /** The stretch it covers, at the end of the head: "All time". */
  span?: ReactNode
  /** Already written out: money, hours, a count. */
  value: string
  label?: string
  /** Against the stretch before: 0.12 is up twelve in a hundred. */
  change?: { by: number; text: string; /** A rise is bad news here: late parcels, waste. */ lessIsBetter?: boolean }
  facts?: { label: string; value: string; note?: string }[]
  place?: { rank: number; of?: number; label?: string }
  meter?: { label: string; value: number; note?: string }
}

/** A branch of laurel, drawn once and turned for the other side. */
const Laurel = ({ turn }: { turn?: boolean }) => (
  <svg viewBox="0 0 26 44" width="26" height="44" aria-hidden="true" className="bos-stand-laurel" data-turn={turn || undefined}>
    <path d="M20 41C10 36 5 27 6 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    {[[7, 9, 8], [4, 17, -28], [11.5, 17, 52], [5, 26, -44], [13, 25.5, 40], [9.5, 34, -58], [17, 32.5, 24]].map(([x, y, r], i) => <ellipse key={i} cx={x} cy={y} rx="2.6" ry="5.2" transform={`rotate(${r} ${x} ${y})`} fill="currentColor" />)}
  </svg>
)

export function StandingCard({ title, span, value, label, change, facts = [], place, meter, status, why, onRetry, className }: StandingCardProps) {
  const t = useBosT(), good = change ? (change.lessIsBetter ? change.by < 0 : change.by > 0) : false, full = Math.min(1, Math.max(0, meter?.value ?? 0)), BARS = 28
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('stand.label')} height={320}>{() => (
      <section className={['bos bos-stand', className].filter(Boolean).join(' ')} aria-label={title}>
        <header><Trunc className="bos-stand-title">{title}</Trunc>{span ? <span className="bos-stand-span">{span}</span> : null}</header>
        <div className="bos-stand-main">
          {label ? <span>{label}</span> : null}
          <b>{value}</b>
          {change ? <p data-tone={change.by === 0 ? 'flat' : good ? 'ok' : 'crit'}>{change.by > 0 ? <ArrowUp aria-hidden="true" /> : change.by < 0 ? <ArrowDown aria-hidden="true" /> : null}<strong>{formatPct(Math.abs(change.by))}</strong> {change.text}</p> : null}
        </div>
        {facts.length ? <dl className="bos-stand-facts">{facts.slice(0, 4).map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd>{fact.note ? <small>{fact.note}</small> : null}</div>)}</dl> : null}
        {place ? <div className="bos-stand-place"><Laurel /><span><b>{t('stand.rank', { rank: formatNumber(place.rank) })}</b><small>{place.label ?? (place.of ? t('stand.of', { count: formatNumber(place.of) }) : '')}</small></span><Laurel turn /></div> : null}
        {meter ? <div className="bos-stand-meter"><span><span>{meter.label}</span><b>{meter.note ?? formatPct(full, 0)}</b></span><div role="meter" aria-label={meter.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(full * 100)}>{Array.from({ length: BARS }, (_, i) => <i key={i} data-on={i < Math.round(full * BARS) || undefined} style={{ ['--at' as string]: `${Math.round((i / (BARS - 1)) * 100)}%` }} />)}</div></div> : null}
      </section>
    )}</BosFrame>
  )
}
