// uihub: siso:bos-stream-plot
// How the mix changes: each kind a current, wide when there is much of it, all flowing together. For the feel of a year, not for
// reading a figure off. Arc UI's streamgraph, in the business's colours.
import { chartLibrary } from '@siso-blocks/ui'
import { ArcBox, plain, series as colourAt, type ArcCommon } from './arc.tsx'
import { sayTick, thin, type PlotRow } from './plot.tsx'

export interface StreamPlotProps extends ArcCommon {
  rows: PlotRow[]
  x: string
  series: { key: string; label: string; colour?: string }[]
  /** `wiggle` flows, `silhouette` is even about the middle, `zero` stands on the floor. */
  bed?: 'wiggle' | 'silhouette' | 'zero'
  height?: number
  names?: boolean
  sayX?: (value: string) => string
}
export function StreamPlot({ rows, x, series, bed = 'wiggle', height = 260, names, sayX = sayTick, format = plain, label, ...rest }: StreamPlotProps) {
  return <ArcBox {...rest} label={label} kind="stream" height={height}>{() => <chartLibrary.arc.Streamgraph label={label} height={height} offset={bed} legend={names} directLabels formatValue={(value) => format(value)} series={series.map((one, i) => ({ key: one.key, label: one.label, color: one.colour ?? colourAt(i) }))}
    data={thin(rows, series.map((one) => one.key), 200).map((row, i) => ({ key: `${i}`, label: sayX(String(row[x] ?? '')), values: Object.fromEntries(series.map((one) => [one.key, Math.max(0, Number(row[one.key] ?? 0))])) }))} />}</ArcBox>
}
