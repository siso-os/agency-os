// uihub: siso:bos-zoom-plot
// A year at the foot, the weeks you care about above it. Drag the window; what happened on a day (a price change, a sale, a
// flood) is pinned to it. Arc UI's brush chart, in the business's colours.
import { chartLibrary, getLocale, intlLocale } from '@siso-blocks/ui'
import { ArcBox, plain, type ArcCommon } from './arc.tsx'

export interface ZoomPlotProps extends ArcCommon {
  /** One figure a day, days as 2026-12-23. */
  days: { date: string; value: number }[]
  notes?: { date: string; label: string; text?: string }[]
  /** First and last day shown at first. The last quarter when left out. */
  start?: [from: string, to: string]
  onRange?: (from: string, to: string) => void
  height?: number
  formatShort?: (value: number) => string
}
const at = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`)
export function ZoomPlot({ days, notes = [], start, onRange, height = 220, format = plain, formatShort, label, ...rest }: ZoomPlotProps) {
  const last = days.length - 1, first = days[Math.max(0, last - Math.max(13, Math.round(last / 4)))], day = (time: number) => new Date(time).toISOString().slice(0, 10), sayDate = (date: Date) => new Intl.DateTimeFormat(intlLocale(getLocale()), { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(date)
  return <ArcBox {...rest} label={label} kind="zoom" height={height + 60}>{() => <chartLibrary.arc.BrushChart label={label} height={height} formatValue={format} formatTick={formatShort} formatDate={sayDate} defaultRange={start ? [at(start[0]), at(start[1])] : first ? [at(first.date), at(days[last]!.date)] : undefined} onRangeChange={onRange && (([from, to]) => onRange(day(from), day(to)))}
    data={days.map((one) => ({ date: at(one.date), value: one.value }))} annotations={notes.map((one) => ({ date: at(one.date), label: one.label, description: one.text }))} />}</ArcBox>
}
