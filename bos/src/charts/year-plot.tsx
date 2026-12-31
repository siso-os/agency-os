// uihub: siso:bos-year-plot
// A year of days as small squares, darker for more: the quiet weeks and the busy ones at once. Press a day to open it. Arc UI's
// activity heat map, in the business's colours.
import type { ReactNode } from 'react'
import { chartLibrary, getLocale, intlLocale } from '@siso-blocks/ui'
import { ArcBox, type ArcCommon } from './arc.tsx'

export interface YearPlotProps extends Omit<ArcCommon, 'format'> {
  /** Every day once, oldest first: 2026-12-23. */
  days: { date: string; count: number }[]
  /** Finishes the line "1,684 orders in …": "the last year". */
  span: string
  /** What is counted: one order, many orders. */
  unit?: { one: string; other: string }
  picked?: string | null
  onPick?: (date: string) => void
  end?: ReactNode
}
export function YearPlot({ days, span, unit, picked, onPick, end, readOnly, label, ...rest }: YearPlotProps) {
  return <ArcBox {...rest} label={label} kind="year" height={200}>{() => <chartLibrary.arc.ActivityHeatmap label={label} period={span} unit={unit} days={days.slice(-371)} locale={intlLocale(getLocale())} weekStartsOn={1} selectedDate={picked} onSelectDate={readOnly ? undefined : onPick} actions={end} />}</ArcBox>
}
