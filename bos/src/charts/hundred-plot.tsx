// uihub: siso:bos-hundred-plot
// A hundred squares: thirty-one of them are the regulars. Easier to believe than a pie. Arc UI's waffle chart, in the
// business's colours.
import { chartLibrary } from '@siso-blocks/ui'
import { ArcBox, plain, series as colourAt, type ArcCommon } from './arc.tsx'

export interface HundredPlotProps extends ArcCommon {
  parts: { id: string; label: string; value: number; colour?: string }[]
  across?: number
  down?: number
  /** The part the chart is about: it stays in colour and the rest step back. */
  mark?: string | null
  names?: boolean
}
export function HundredPlot({ parts, across = 10, down = 10, mark, names, format = plain, label, ...rest }: HundredPlotProps) {
  return <ArcBox {...rest} label={label} kind="hundred">{() => <chartLibrary.arc.WaffleChart label={label} rows={down} columns={across} accentKey={mark} legend={names} formatValue={(value) => format(value)} data={parts.filter((one) => one.value > 0).slice(0, 8).map((one, i) => ({ key: one.id, label: one.label, value: one.value, color: one.colour ?? colourAt(i) }))} />}</ArcBox>
}
