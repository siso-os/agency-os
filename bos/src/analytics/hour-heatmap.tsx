// uihub: siso:bos-hour-heatmap
// When the shop sells: 7 weekdays × 24 hours, each cell's shade from its value. One tab stop, arrow keys walk the grid
// (Home/End jump to the row's ends) and each cell reads its day, hour and value; the peak is marked and named under the
// grid. Shading levels follow Evil Charts (MIT) recharts-heatmap-chart.tsx's levelOf pattern (level 0 empty, 1..4 linear
// cuts between the smallest and largest non-zero value), rebuilt on --sys roles; the kit's HeatmapMatrix has no keyboard
// walk or peak.
import { useRef, useState, type KeyboardEvent } from 'react'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { fullValue, shortValue } from './format.ts'
import './analytics.css'

export interface HourHeatmapProps extends BosCommon {
  /** 7 rows (Monday first) of 24 hourly values. Missing cells count as 0. */
  values: number[][]
  money?: boolean
  unit?: string
}

const DAYS = 7
const HOURS = 24
const LEVELS = 4

/** 0 for nothing (or a refund hour), else 1..4 on linear cuts between the smallest and largest positive value. */
export function heatLevel(value: number, min: number, max: number): number {
  if (value <= 0) return 0
  if (max <= min) return LEVELS
  return Math.max(1, Math.min(LEVELS, Math.ceil(((value - min) / (max - min)) * LEVELS)))
}

export function HourHeatmap({ values, money, unit, status, why, onRetry, className }: HourHeatmapProps) {
  const t = useBosT()
  const [focus, setFocus] = useState<[number, number]>([0, 0])
  const cells = useRef<(HTMLDivElement | null)[]>([])
  const total = values.reduce((sum, row) => sum + row.reduce((s, n) => s + Math.max(0, n), 0), 0)
  const effective = status == null || status === 'ready' ? (values.length && total > 0 ? status : 'empty') : status

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const [r, c] = focus
    const back = event.currentTarget.closest('[dir]')?.getAttribute('dir') === 'rtl' ? -1 : 1
    const next: [number, number] | null =
      event.key === 'ArrowRight' ? [r, Math.min(HOURS - 1, c + back)]
        : event.key === 'ArrowLeft' ? [r, Math.max(0, c - back)]
          : event.key === 'ArrowDown' ? [Math.min(DAYS - 1, r + 1), c]
            : event.key === 'ArrowUp' ? [Math.max(0, r - 1), c]
              : event.key === 'Home' ? [r, 0]
                : event.key === 'End' ? [r, HOURS - 1] : null
    if (!next) return
    event.preventDefault()
    setFocus(next)
    cells.current[next[0] * HOURS + next[1]]?.focus()
  }

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('heat.label')} height={232}>
      {() => {
        const day = (i: number) => t(`heat.d${i}` as 'heat.d0')
        const at = (r: number, c: number) => values[r]?.[c] ?? 0
        const positive = values.flat().filter((n) => n > 0)
        const min = positive.length ? Math.min(...positive) : 0
        const max = positive.length ? Math.max(...positive) : 0
        let peak: [number, number] = [0, 0]
        for (let r = 0; r < DAYS; r++) for (let c = 0; c < HOURS; c++) if (at(r, c) > at(peak[0], peak[1])) peak = [r, c]
        return (
          <div className={['bos bos-heat', className].filter(Boolean).join(' ')}>
            <div className="bos-heat-grid" role="grid" aria-label={t('heat.grid')} onKeyDown={move}>
              <div role="row" className="bos-heat-row bos-heat-hours" aria-hidden="true">
                <span />
                {Array.from({ length: HOURS }, (_, c) => <span key={c} className="bos-heat-hour bos-num">{c % 3 === 0 ? c : ''}</span>)}
              </div>
              {Array.from({ length: DAYS }, (_, r) => (
                <div role="row" key={r} className="bos-heat-row">
                  <span role="rowheader" className="bos-heat-day">{day(r)}</span>
                  {Array.from({ length: HOURS }, (_, c) => {
                    const value = at(r, c)
                    const isPeak = peak[0] === r && peak[1] === c && max > 0
                    return (
                      <div
                        key={c}
                        role="gridcell"
                        ref={(el) => { cells.current[r * HOURS + c] = el }}
                        tabIndex={focus[0] === r && focus[1] === c ? 0 : -1}
                        onFocus={() => setFocus([r, c])}
                        className="bos-heat-cell"
                        data-level={heatLevel(value, min, max)}
                        data-neg={value < 0 || undefined}
                        data-peak={isPeak || undefined}
                        aria-label={t('heat.cell', { day: day(r), hour: c, value: value === 0 ? t('heat.none') : fullValue(value, money, unit) })}
                        title={t('heat.cell', { day: day(r), hour: c, value: value === 0 ? t('heat.none') : fullValue(value, money, unit) })}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
            <div className="bos-heat-foot">
              <p className="bos-sub bos-num">{t('heat.peak', { day: day(peak[0]), hour: peak[1], value: shortValue(at(peak[0], peak[1]), money, unit) })}</p>
              <span className="bos-heat-legend" aria-hidden="true">
                <span className="bos-sub">{t('heat.less')}</span>
                {Array.from({ length: LEVELS + 1 }, (_, level) => <span key={level} className="bos-heat-cell" data-level={level} />)}
                <span className="bos-sub">{t('heat.more')}</span>
              </span>
            </div>
          </div>
        )
      }}
    </BosFrame>
  )
}
