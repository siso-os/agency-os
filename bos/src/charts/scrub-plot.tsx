// uihub: siso:bos-scrub-plot
// Lines you read with a finger: drag along and every figure of that day follows; press a name to take its line away and the
// rest grow to fill the room. Arc UI's line chart, in the business's colours.
import { chartLibrary } from '@siso-blocks/ui'
import { ArcBox, plain, series as colourAt, type ArcCommon } from './arc.tsx'
import { sayTick, thin, type PlotRow } from './plot.tsx'

export interface ScrubPlotProps extends ArcCommon {
  rows: PlotRow[]
  x: string
  series: { key: string; label: string; colour?: string; dashed?: boolean; area?: boolean }[]
  height?: number
  straight?: boolean
  names?: boolean
  sayX?: (value: string) => string
  formatShort?: (value: number) => string
}
export function ScrubPlot({ rows, x, series, height = 220, straight, names, sayX = sayTick, format = plain, formatShort, label, ...rest }: ScrubPlotProps) {
  const kept = thin(rows, series.map((one) => one.key))
  return <ArcBox {...rest} label={label} kind="scrub">{() => <chartLibrary.arc.LineChart label={label} height={height} curve={straight ? 'linear' : 'smooth'} legend={names} formatValue={(value) => format(value)} formatTick={formatShort}
    series={series.map((one, i) => ({ key: one.key, label: one.label, color: one.colour ?? colourAt(i), dashed: one.dashed, area: one.area }))}
    data={kept.map((row, i) => ({ key: `${i}`, label: sayX(String(row[x] ?? '')), values: Object.fromEntries(series.map((one) => [one.key, typeof row[one.key] === 'number' ? (row[one.key] as number) : undefined])) }))} />}</ArcBox>
}
