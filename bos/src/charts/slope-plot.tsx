// uihub: siso:bos-slope-plot
// Then and now: each line runs from what it was to what it is, so a climber and a faller are seen before any figure is read.
// Arc UI's slope chart, in the business's colours.
import { chartLibrary } from '@siso-blocks/ui'
import { ArcBox, plain, type ArcCommon } from './arc.tsx'

export interface SlopePlotProps extends ArcCommon {
  lines: { id: string; label: string; from: number; to: number }[]
  /** "Last year" and "This year". */
  fromLabel: string
  toLabel: string
  /** Show places (1st, 2nd) and not the figures. */
  places?: boolean
  mark?: string | null
  height?: number
}
export function SlopePlot({ lines, fromLabel, toLabel, places, mark, height = 300, format = plain, label, ...rest }: SlopePlotProps) {
  return <ArcBox {...rest} label={label} kind="slope" height={height}>{() => <chartLibrary.arc.SlopeChart label={label} startLabel={fromLabel} endLabel={toLabel} ranks={places} highlightKey={mark} height={height} formatValue={format} data={lines.slice(0, 14).map((one) => ({ key: one.id, label: one.label, start: one.from, end: one.to }))} />}</ArcBox>
}
