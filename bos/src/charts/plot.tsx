// origin: siso build. What every chart here shares: the reader's rows and series turned into the library's shape, the colour
// sets, one frame with the states, and the same figures as a table for a screen reader.
import { useCallback, useMemo, type ReactNode } from 'react'
import { chartLibrary, formatNumber, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { useSeen } from './use-seen.ts'
import { useWidth } from './use-width.ts'
import './charts.css'

// One by one, never `const { … } = chartLibrary`: taking it apart keeps every chart in the page's download.
const palettes = chartLibrary.palettes, makeConfig = chartLibrary.makeConfig, ChartFormat = chartLibrary.ChartFormat

/** `look`: the business's own five colours. `blend`: each of them running into the next. `one`: steps of the first.
 *  `rise-fall`: good and bad. The rest are fixed sets that stay as they are in every look. */
export const COLOUR_SETS = ['look', 'blend', 'one', 'rise-fall', 'rainbow', 'aurora', 'ocean', 'violet', 'sunset', 'mono'] as const
export type ColourSet = (typeof COLOUR_SETS)[number]
export const PLOT_BACKDROPS = ['dots', 'grid', 'plus', 'cross-hatch', 'diagonal-lines', 'tiny-checkers', 'bubbles', 'overlapping-circles', 'wiggle-lines', 'falling-triangles', '4-pointed-star'] as const
export type PlotBackdrop = (typeof PLOT_BACKDROPS)[number]
export const NAME_MARKS = ['rounded-square', 'square', 'circle', 'circle-outline', 'rounded-square-outline', 'vertical-bar', 'horizontal-bar'] as const
export type NameMark = (typeof NAME_MARKS)[number]
export type Intro = 'left-to-right' | 'right-to-left' | 'center-out' | 'edges-in' | 'none'
export type Curve = 'monotone' | 'natural' | 'bump' | 'step' | 'linear'
export type Stroke = 'solid' | 'dashed' | 'animated-dashed'
export type Dots = 'default' | 'border' | 'colored-border'

export type PlotRow = Record<string, string | number | null | undefined>
export interface PlotSeries {
  /** The key in each row. Any words will do: 'Tiền mặt' is fine. */
  key: string
  label: string
  /** This one's own colour, or several for a run from one to the next. */
  colour?: string | string[]
}
export interface PlotCommon extends BosCommon {
  /** What it shows, read aloud and found by search: "Takings, last 30 days". The card around it draws the title. */
  label: string
  /** px. */
  height?: number
  format?: (value: number) => string
  /** The same figure where there is little room: an axis, a phone. "381 tr". Left out: a long one becomes "381 M". */
  short?: (value: number) => string
  colours?: ColourSet
  /** Names of the series. Left out: shown when there is more than one. */
  names?: boolean | NameMark
  /** The small card under the finger. */
  tip?: 'default' | 'frosted-glass'
  /** The point whose card is open before anyone touches the chart. */
  tipAt?: number
  /** A quiet pattern behind the plot. */
  backdrop?: PlotBackdrop
  intro?: Intro
}
/** Rows along an axis. */
export interface AxisPlot extends PlotCommon {
  rows: PlotRow[]
  /** The key that names each row: a day (2026-12-23), a month (2026-12), or plain words. */
  x: string
  series: PlotSeries[]
  sayX?: (value: string) => string
  /** A strip under the chart to look closer at a stretch of it. */
  zoom?: boolean
  /** One series picked by its name or its line; null when let go. */
  onPick?: (key: string | null) => void
}

const RAMP = [1, 2, 3, 4, 5].map((n) => `var(--sys-series-${n})`), soft = (colour: string, share: number) => `color-mix(in oklab, ${colour} ${share}%, var(--sys-surface))`
const both = (list: string[]) => ({ light: list, dark: list })
/** The colours of `count` series, as the library reads them. */
export function coloursOf(set: ColourSet, count: number) {
  if (set === 'look') return [...RAMP, soft(RAMP[0]!, 55), soft(RAMP[1]!, 55)].map((colour) => both([colour]))
  if (set === 'blend') return RAMP.map((colour, i) => both([colour, RAMP[(i + 1) % RAMP.length]!]))
  if (set === 'one') return Array.from({ length: Math.max(1, count) }, (_, i) => both([soft(RAMP[0]!, Math.round(100 - (i * 68) / Math.max(1, count - 1)))]))
  if (set === 'rise-fall') return [both(['var(--sys-ok)']), both(['var(--sys-crit)'])]
  return palettes[set]
}

const compact = chartLibrary.liveNumber({ notation: 'compact', maximumFractionDigits: 1 })
/** How a row of figures is written side by side: in full while the longest is short, all of them briefly when it is not. */
export function brief(format: (value: number) => string, values: number[], short?: (value: number) => string, most = 8) {
  return values.some((value) => format(value).length > most) ? short ?? ((value: number) => compact.format(value)) : format
}
/** Cut to a room in px, at the 12 px our charts write in. */
export const cut = (text: string, room: number) => { const most = Math.max(3, Math.floor(room / 6.4)); return text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text }

/** A day or a month the way the reader's country writes it on an axis; any other word as it is. */
export function sayTick(value: unknown): string {
  const text = String(value ?? '').replaceAll('\u200b', ''), day = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(text)
  if (!day) return text
  return new Intl.DateTimeFormat(intlLocale(getLocale()), { timeZone: 'UTC', month: 'short', ...(day[3] ? { day: 'numeric' } : {}) }).format(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3] ?? 1)))
}

/** At most `max` rows with the shape kept: from each stretch the row with the lowest and the row with the highest figure. */
export function thin<T extends PlotRow>(rows: T[], keys: string[], max = 360): T[] {
  if (rows.length <= max) return rows
  const size = Math.ceil(rows.length / Math.floor(max / 2)), kept: T[] = []
  for (let from = 0; from < rows.length; from += size) {
    const part = rows.slice(from, from + size), sum = (row: T) => keys.reduce((total, key) => total + Number(row[key] ?? 0), 0)
    let low = 0, high = 0
    part.forEach((row, i) => { if (sum(row) < sum(part[low]!)) low = i; if (sum(row) > sum(part[high]!)) high = i })
    for (const i of [...new Set([low, high])].sort((a, b) => a - b)) kept.push(part[i]!)
  }
  return kept
}

/** The library names a CSS variable after each series, so its keys must be plain: s0, s1. The reader's words stay as labels. */
export function useSeries(rows: PlotRow[], x: string, series: PlotSeries[], colours: ColourSet, max?: number) {
  return useMemo(() => {
    const shown = thin(rows, series.map((one) => one.key), max), set = coloursOf(colours, series.length), seen = new Map<string, number>()
    // Two rows with one name would be drawn on top of each other: the second gets marks nobody sees.
    const apart = (name: string) => { const times = seen.get(name) ?? 0; seen.set(name, times + 1); return name + '\u200b'.repeat(times) }
    const data = shown.map((row) => ({ x: apart(String(row[x] ?? '')), ...Object.fromEntries(series.map((one, i) => [`s${i}`, row[one.key] ?? null])) }))
    const own = series.map((one, i) => (one.colour ? both([one.colour].flat()) : set[i % set.length]!))
    const config = makeConfig(series.map((_, i) => `s${i}`), own, Object.fromEntries(series.map((one, i) => [`s${i}`, one.label])))
    return { data, config, keys: series.map((_, i) => `s${i}`), pick: (key: string | null) => (key === null ? null : series[Number(key.slice(1))]?.key ?? null) }
  }, [rows, x, series, colours, max])
}

const nameOf = (names: PlotCommon['names'], many: boolean) => (names === undefined ? many : names !== false)
/** The library's own Legend, set up the same way in every chart. */
export function legend(C: any, names: PlotCommon['names'], many: boolean, picks: boolean) {
  return nameOf(names, many) ? <C.Legend variant={typeof names === 'string' ? names : undefined} isClickable={picks} align="left" /> : null
}

/** How much taller a chart must be for its names, when a phone breaks them over several lines. */
export function namesRoom(names: string[], width: number) {
  let lines = 1, along = 0
  for (const name of names) { const wide = Math.min(width, name.length * 6.6 + 30); if (along && along + wide > width) { lines += 1; along = 0 } along += wide }
  return (lines - 1) * 22
}

export interface PlotTable { head: string[]; rows: (string | number | null | undefined)[][]; total: number }
/** The states, the figures' format, the box, and the table behind the picture. `drawsLoading`: the chart has its own waiting face. */
export function PlotBox({ status, why, onRetry, className, label, height = 260, format = formatNumber, kind, taller, drawsLoading, table, note, children }:
  Pick<PlotCommon, 'status' | 'why' | 'onRetry' | 'className' | 'label' | 'height' | 'format'> & { kind: string; taller?: (width: number) => number; drawsLoading?: boolean; table?: PlotTable; note?: ReactNode; children: (waiting: boolean, width: number) => ReactNode }) {
  const t = useBosT(), waiting = Boolean(drawsLoading && status === 'loading'), [box, width] = useWidth(640), [sight, seen] = useSeen()
  const at = useCallback((el: HTMLDivElement | null) => { box(el); sight(el) }, [box, sight])
  const say = (value: string | number | null | undefined) => (value === null || value === undefined ? '–' : typeof value === 'number' ? format(value) : value)
  return (
    <BosFrame status={waiting ? 'ready' : status} why={why} onRetry={onRetry} label={label} height={height}>{() => (
      <ChartFormat.Provider value={format}>
        <figure className={['bos bos-plot kit-chart', className].filter(Boolean).join(' ')} data-kind={kind} aria-label={label} aria-busy={waiting || undefined}>
          <div ref={at} className="bos-plot-box" style={{ blockSize: height + (taller?.(width) ?? 0) }}>{seen || waiting ? children(waiting, width) : null}</div>
          {waiting ? <p className="sr-only" role="status">{t('core.loading', { label })}</p> : null}
          {note ? <p className="bos-plot-note">{note}</p> : null}
          {table && !waiting ? (
            <div className="sr-only"><table><caption>{label}</caption><thead><tr>{table.head.map((cell, i) => <th key={i} scope="col">{cell}</th>)}</tr></thead>
              <tbody>{table.rows.map((row, i) => <tr key={i}>{row.map((cell, k) => (k === 0 ? <th key={k} scope="row">{say(cell)}</th> : <td key={k}>{say(cell)}</td>))}</tr>)}
                {table.total > table.rows.length ? <tr><td colSpan={table.head.length}>{t('plot.more', { count: formatNumber(table.total - table.rows.length) })}</td></tr> : null}</tbody></table></div>
          ) : null}
        </figure>
      </ChartFormat.Provider>
    )}</BosFrame>
  )
}
/** The first fifty rows of an axis chart, as the table behind it. */
export const tableOf = (rows: PlotRow[], x: string, series: PlotSeries[], sayX: (value: string) => string): PlotTable => ({
  head: ['', ...series.map((one) => one.label)], total: rows.length, rows: rows.slice(0, 50).map((row) => [sayX(String(row[x] ?? '')), ...series.map((one) => row[one.key])]),
})
export const FRAME = 'kit-chart-plot'
/** A slim bar in the room there is: half the slot stays empty, 14 px at most. */
export const slim = (width: number, slots: number, side = 1) => Math.max(2, Math.min(14, Math.round((width * .52) / Math.max(1, slots) / Math.max(1, side))))
