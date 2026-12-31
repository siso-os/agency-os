// uihub: siso:bos-average-plot
// One figure a day with the usual day drawn across it, and the average said in large. Point at a bar and it takes the place.
// Arc UI's bar chart, in the business's colours.
import { chartLibrary } from '@siso-blocks/ui'
import { brief } from './plot.tsx'
import { ArcBox, plain, type ArcCommon } from './arc.tsx'

export interface AveragePlotProps extends ArcCommon {
  bars: { id: string; label: string; /** Under the bar, when shorter than the label: "M". */ short?: string; value: number }[]
  /** "This week". */
  span: string
  /** Over the large figure: "A usual day". */
  averageLabel?: string
  average?: boolean
  height?: number
}
export function AveragePlot({ bars, span, averageLabel, average = true, height = 190, format = plain, short, label, ...rest }: AveragePlotProps) {
  return <ArcBox {...rest} label={label} kind="average">{() => <chartLibrary.arc.BarChart label={label} period={span} height={height} showAverage={average} averageLabel={averageLabel} formatValue={format} formatTick={brief(format, bars.map((one) => one.value), short)} data={bars.slice(-62).map((one) => ({ key: one.id, label: one.label, axisLabel: one.short, value: one.value }))} />}</ArcBox>
}
