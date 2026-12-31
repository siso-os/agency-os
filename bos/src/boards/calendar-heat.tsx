// uihub: siso:bos-calendar-heat
// A full year of days (Monday-first 52–53 week grid) shaded with 5 intensity steps mixed from --sys-action, peak day
// highlighted and named, month labels across the top, and roving arrow-key navigation with live value readout.
import { useMemo, useState, type KeyboardEvent } from 'react'
import { formatNumber, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { chartValue } from './scales.ts'
import './boards.css'

export interface CalendarHeatDay {
  /** ISO date YYYY-MM-DD. */
  date: string
  value: number
}

export interface CalendarHeatProps extends BosCommon {
  title: string
  subtitle?: string
  /** Daily records for the period. Missing days inside the year show as level 0. */
  days: readonly CalendarHeatDay[]
  /** End date YYYY-MM-DD (defaults to the latest date in `days`). */
  endDate?: string
  /** Number of weeks to show (default 52). */
  weeks?: number
  money?: boolean
  unit?: string
}

interface GridCell {
  date: string
  value: number | null
  level: 0 | 1 | 2 | 3 | 4
  isPeak: boolean
  isNeg: boolean
}

const iso = (d: Date) => d.toISOString().slice(0, 10)
const parseIso = (s: string) => new Date(`${s}T12:00:00Z`)

export function CalendarHeat({
  title,
  subtitle,
  days,
  endDate,
  weeks = 52,
  money,
  unit,
  status,
  why,
  onRetry,
  className,
}: CalendarHeatProps) {
  const t = useBosT()
  const [focused, setFocused] = useState<string | null>(null)
  const effective = status == null || status === 'ready' ? (days.length ? status : 'empty') : status
  const fmt = (v: number) => chartValue(v, { money, unit })
  const locale = intlLocale(getLocale())

  const model = useMemo(() => {
    const map = new Map<string, number>()
    let maxPos = 0
    let minPos = Infinity
    let peakDate = ''
    let peakVal = -Infinity
    let total = 0
    let activeDays = 0
    for (const d of days) {
      map.set(d.date, d.value)
      if (Number.isFinite(d.value)) {
        total += d.value
        if (d.value > 0) {
          activeDays++
          if (d.value > maxPos) maxPos = d.value
          if (d.value < minPos) minPos = d.value
        }
        if (d.value > peakVal) { peakVal = d.value; peakDate = d.date }
      }
    }

    const latest = endDate ?? (days.length ? days.reduce((a, b) => (a.date > b.date ? a : b)).date : '2026-12-23')
    const end = parseIso(latest)
    // Align end to Sunday so Monday-first columns are complete.
    const endDow = (end.getUTCDay() + 6) % 7
    const lastSunday = new Date(end.getTime() + (6 - endDow) * 86400_000)
    const totalWeeks = Math.max(8, Math.min(54, weeks))
    const startMonday = new Date(lastSunday.getTime() - (totalWeeks * 7 - 1) * 86400_000)

    const levelOf = (v: number | null): 0 | 1 | 2 | 3 | 4 => {
      if (v == null || v <= 0 || maxPos <= 0) return 0
      const span = maxPos - (Number.isFinite(minPos) ? minPos : 0)
      if (span <= 0) return 4
      const ratio = (v - minPos) / span
      if (ratio < 0.25) return 1
      if (ratio < 0.5) return 2
      if (ratio < 0.78) return 3
      return 4
    }

    const cols: GridCell[][] = []
    const months: { col: number; label: string }[] = []
    const monthFmt = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
    let lastMonth = -1
    let lastLabelCol = -10

    for (let c = 0; c < totalWeeks; c++) {
      const col: GridCell[] = []
      for (let r = 0; r < 7; r++) {
        const dt = new Date(startMonday.getTime() + (c * 7 + r) * 86400_000)
        const key = iso(dt)
        const m = dt.getUTCMonth()
        if (r === 0 && m !== lastMonth) {
          if (c - lastLabelCol >= 4) {
            months.push({ col: c, label: monthFmt.format(dt) })
            lastLabelCol = c
          }
          lastMonth = m
        }
        const val = map.has(key) ? map.get(key)! : null
        col.push({
          date: key,
          value: val,
          level: levelOf(val),
          isPeak: key === peakDate && peakVal > 0,
          isNeg: val != null && val < 0,
        })
      }
      cols.push(col)
    }

    return { cols, months, total, activeDays, peakDate, peakVal, totalWeeks }
  }, [days, endDate, weeks, locale])

  const dayFmt = useMemo(() => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), [locale])
  const weekdayLabels = useMemo(() => {
    const f = new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' })
    // 2026-01-05 is a Monday.
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(Date.UTC(2026, 0, 5 + i, 12))))
  }, [locale])

  const activeCell = useMemo(() => {
    if (!focused) return null
    for (const col of model.cols) {
      for (const cell of col) if (cell.date === focused) return cell
    }
    return null
  }, [focused, model.cols])

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, c: number, r: number) => {
    let nc = c
    let nr = r
    if (e.key === 'ArrowRight') nc = Math.min(model.cols.length - 1, c + 1)
    else if (e.key === 'ArrowLeft') nc = Math.max(0, c - 1)
    else if (e.key === 'ArrowDown') nr = Math.min(6, r + 1)
    else if (e.key === 'ArrowUp') nr = Math.max(0, r - 1)
    else return
    e.preventDefault()
    const next = model.cols[nc]?.[nr]
    if (!next) return
    setFocused(next.date)
    const grid = e.currentTarget.closest('[role="grid"]')
    grid?.querySelector<HTMLButtonElement>(`[data-date="${next.date}"]`)?.focus()
  }

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('yearheat.label')} height={180}>
      {() => (
        <figure className={['bos bos-yheat', className].filter(Boolean).join(' ')} aria-label={title}>
          <figcaption className="bos-chart-head">
            <div>
              <h3>{title}</h3>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
            <div className="bos-chart-total">
              <strong className="bos-num">{activeCell ? (activeCell.value == null ? '—' : fmt(activeCell.value)) : fmt(model.total)}</strong>
              <span>
                {activeCell
                  ? dayFmt.format(parseIso(activeCell.date))
                  : t('yearheat.summary', { days: formatNumber(model.activeDays) })}
              </span>
            </div>
          </figcaption>

          <div className="bos-yheat-scroll">
            <div className="bos-yheat-inner" style={{ '--weeks': model.totalWeeks } as React.CSSProperties}>
              <div className="bos-yheat-months" aria-hidden="true">
                {model.months.map((m) => (
                  <span key={`${m.col}-${m.label}`} style={{ gridColumnStart: m.col + 2 }}>{m.label}</span>
                ))}
              </div>
              <div className="bos-yheat-body">
                <div className="bos-yheat-days" aria-hidden="true">
                  {weekdayLabels.map((lbl, i) => (
                    <span key={i}>{i % 2 === 0 ? lbl : ''}</span>
                  ))}
                </div>
                <div className="bos-yheat-grid" role="grid" aria-label={title}>
                  {model.cols.map((col, c) => (
                    <div key={c} className="bos-yheat-col" role="row">
                      {col.map((cell, r) => (
                        <button
                          key={cell.date}
                          type="button"
                          role="gridcell"
                          data-date={cell.date}
                          data-level={cell.level}
                          data-peak={cell.isPeak || undefined}
                          data-neg={cell.isNeg || undefined}
                          className="bos-yheat-cell"
                          tabIndex={focused ? (focused === cell.date ? 0 : -1) : (cell.isPeak || (c === model.cols.length - 1 && r === 0) ? 0 : -1)}
                          aria-label={`${dayFmt.format(parseIso(cell.date))}: ${cell.value == null ? t('yearheat.noData') : fmt(cell.value)}`}
                          onFocus={() => setFocused(cell.date)}
                          onPointerEnter={() => setFocused(cell.date)}
                          onPointerLeave={() => setFocused(null)}
                          onKeyDown={(e) => onKeyDown(e, c, r)}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="bos-yheat-foot">
            {model.peakDate && model.peakVal > 0 ? (
              <span className="bos-yheat-peak">
                {t('yearheat.peak', { date: dayFmt.format(parseIso(model.peakDate)), value: fmt(model.peakVal) })}
              </span>
            ) : <span />}
            <span className="bos-yheat-legend" aria-hidden="true">
              <small>{t('yearheat.less')}</small>
              {[0, 1, 2, 3, 4].map((lv) => <i key={lv} className="bos-yheat-cell" data-level={lv} />)}
              <small>{t('yearheat.more')}</small>
            </span>
          </div>
        </figure>
      )}
    </BosFrame>
  )
}
