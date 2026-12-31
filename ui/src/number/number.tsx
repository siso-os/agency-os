// uihub: siso:number-band
import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Maximize2, Minimize2, X } from 'lucide-react'
import { useKitT } from '../i18n/kit.ts'
import { Live, ROLL_MS } from '../touch/index.ts'
import { numberAt, type NumberSelection, type NumberSeries } from './series.ts'
import './number.css'

export { numberAt, numberSeries, type NumberPart, type NumberSelection, type NumberSeries } from './series.ts'

export interface NumberBandProps<T> {
  series: NumberSeries<T>
  selection: NumberSelection
  onSelect: (selection: NumberSelection) => void
  label: string
  axis: string
  today?: string
  format: (value: number) => string
  count: (n: number) => string
  date: (day: string, full: boolean) => string
  art?: ReactNode
  /** Resolved image URL. Null while a local file is being read, undefined for the default illustration. */
  picture?: string | null | undefined
}

/** Leave the last good picture in place until the current request succeeds. */
function Picture({ src, art }: { src: string | null | undefined; art: ReactNode }) {
  const [shown, setShown] = useState<string>()
  return <span className="num-band-picture" aria-hidden="true">
    {src !== undefined && shown ? <img src={shown} alt="" /> : art}
    {src && src !== shown ? <img hidden key={src} src={src} alt="" onLoad={() => setShown(src)} onError={() => setShown(undefined)} /> : null}
  </span>
}

function Spark({ values, at }: { values: number[]; at: number }) {
  const high = Math.max(...values)
  if (values.filter(Boolean).length < 2) return null
  return <svg viewBox={`0 0 ${values.length} 24`} preserveAspectRatio="none" className="num-band-spark" aria-hidden="true">
    {values.map((value, i) => {
      const h = 22 * value / high
      return <rect key={i} x={i + .1} y={23 - h} width=".8" height={h} opacity={at < 0 || i === at ? 1 : .34} />
    })}
    {at >= 0 ? <rect x={at} y={0} width={1} height={24} fill="var(--sys-ink)" opacity=".65" /> : null}
  </svg>
}

export function NumberBand<T>({ series, selection, onSelect, label, axis, today, format, date, count, picture, art }: NumberBandProps<T>) {
  const t = useKitT(), [big, setBig] = useState(false)
  const { parts } = series, { day, part } = selection
  const chosen = numberAt(series, selection), text = format(chosen.value), group = parts.find(one => one.id === part)
  const days = group ? series.days.filter(d => group.byDay.has(d)) : series.days, at = day ? days.indexOf(day) : -1
  const [drag, setDrag] = useState(false)
  const words = (d: string) => series.weekly ? t('number.week', { day: date(d, false) }) : date(d, false)
  const reset = [group?.label, day && words(day)].filter(Boolean).join(', ')
  const boundary = today ? days.filter(d => d < today).length : 0
  const digits = (amount: string) => drag || amount === '–' ? amount : <Live>{amount}</Live>
  const say = [day && (series.weekly ? words(day) : date(day, true)), count(chosen.rows.length), text].filter(Boolean).join(', ')
  const totals = days.map(key => (group ?? series).byDay.get(key)?.value ?? 0), high = Math.max(0, ...totals)
  const chart = days.length > 1 && high > 0
  const pick = (id: string) => onSelect({ ...(day ? { day } : {}), ...(part === id ? {} : { part: id }) })
  function move(i: number) {
    const next = days[Math.max(0, Math.min(i, days.length - 1))]
    if (next && next !== day) onSelect({ ...selection, day: next })
  }
  function scrub(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    move(Math.floor((event.clientX - box.left) * days.length / box.width))
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const last = days.length - 1
    switch (event.key) {
      case 'ArrowRight': case 'ArrowUp': move(at + 1); break
      case 'ArrowLeft': case 'ArrowDown': move(at < 0 ? last : at - 1); break
      case 'Home': move(0); break
      case 'End': move(last); break
      case 'Escape': onSelect({}); break
      default: return
    }
    event.preventDefault()
  }
  const slices = parts.map(one => day ? one.byDay.get(day)?.value ?? 0 : one.all.value)
  return <section className="kit-number" aria-label={label} data-big={big || undefined}>
    <div className="num-band-top">
      <div className="num-band-head" data-long={text.length > 11 || undefined}>
        <div className="num-band-title">{label}{day || part ? <button type="button" onClick={() => onSelect({})}>{reset}<X size={14} aria-hidden="true" /></button> : null}</div>
        <div className="num-band-amount">{digits(text)}</div>
        <div className="num-band-note">{count(chosen.rows.length)}</div>
        <Picture src={picture} art={art} />
      </div>
      {chart ? <div className="num-band-plot">
        <div className="num-band-caption"><span>{series.weekly ? t('number.weekly', { axis }) : axis}</span>
          {boundary > 0 && boundary < days.length ? <span className="num-band-today" style={{ left: `clamp(49%, ${boundary * 100 / days.length}%, calc(100% - 74px))` }}>{t('number.today')}</span> : null}
          <button type="button" aria-expanded={big} aria-label={t(big ? 'number.smaller' : 'number.bigger')} onClick={() => setBig(!big)}>{big ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
        </div>
        <div className="num-band-graph" role="slider" tabIndex={0} aria-label={axis} aria-valuemin={0} aria-valuemax={days.length} aria-valuenow={at + 1} aria-valuetext={say} onKeyDown={key}
          onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); setDrag(true); scrub(event) }}
          onLostPointerCapture={() => setDrag(false)}
          onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) scrub(event) }}>
          {boundary > 0 && boundary < days.length ? <i className="num-band-rule" style={{ left: `${boundary * 100 / days.length}%` }} aria-hidden="true" /> : null}
          {days.map((d, i) => <span key={d} className="num-band-slot" data-at={d === day || undefined} data-dim={day && d !== day || undefined} aria-hidden="true">
            <span className="num-band-stack" style={{ height: `${100 * totals[i]! / high}%` }}>
              {parts.map(one => {
                const value = one.byDay.get(d)?.value
                return value && (!part || part === one.id) ? <i key={one.id} style={{ flex: value, background: one.colour }} /> : null
              })}
            </span>
          </span>)}
        </div>
        <div className="num-band-axis" aria-hidden="true">{day ? <b style={{ left: `${100 * (at + .5) / days.length}%`, translate: `-${100 * (at + .5) / days.length}% 0` }}>{words(day)}</b> : <><span>{date(days[0]!, false)}</span><span>{date(days[days.length - 1]!, false)}</span></>}</div>
      </div> : null}
    </div>
    {series.all.value > 0 ? <>
      <div className="num-band-split">{parts.map((one, i) => {
        const value = part && part !== one.id ? 0 : slices[i]!
        // Stable, zero-width tracks let parts enter and leave without changing the scale mid-roll.
        const share = chosen.value ? value / chosen.value : 0
        return <span key={one.id} style={{ flexGrow: share, color: one.colour, transitionDuration: ROLL_MS + 'ms' }}>
          {value > 0 ? <button type="button" aria-label={one.label + ' ' + format(value)} aria-pressed={part === one.id} onClick={() => pick(one.id)} /> : null}
        </span>
      })}</div>
      <div className="num-band-keys" style={{ gridTemplateColumns: `repeat(${parts.length}, minmax(0, 1fr))` }}>{parts.map((one, i) => {
        const amount = day && !slices[i] ? '–' : format(slices[i]!)
        return <button type="button" key={one.id} disabled={!!day && !slices[i] && part !== one.id} aria-pressed={part === one.id} onClick={() => pick(one.id)} data-long={amount.length > 11 || undefined}>
          <span><span className="num-band-name"><i style={{ background: one.colour }} />{one.label}</span><span className="num-band-value" data-empty={amount === '–' || undefined}>{digits(amount)}</span></span>
          {chart ? <span className="num-band-mini" style={{ color: one.colour }}><Spark at={at} values={days.map(d => one.byDay.get(d)?.value ?? 0)} /></span> : null}
        </button>
      })}</div>
    </> : null}
  </section>
}
