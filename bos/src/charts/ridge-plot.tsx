// uihub: siso:bos-ridge-plot
// A range of hills, one for each shop, month or person: where most of its figures lie, and how wide they spread. Arc UI's
// ridgeline, in the business's colours.
import { chartLibrary } from '@siso-blocks/ui'
import { niceTicks } from '../boards/scales.ts'
import { brief } from './plot.tsx'
import { ArcBox, plain, type ArcCommon } from './arc.tsx'

export interface RidgePlotProps extends ArcCommon {
  /** Every single figure of each group: minutes per order, amount per bill. Twenty or more make a hill. */
  groups: { id: string; label: string; values: number[] }[]
  unit?: string
  from?: number
  to?: number
  rowHeight?: number
  picked?: string | null
  onPick?: (id: string | null) => void
}
export function RidgePlot({ groups, unit, from, to, rowHeight = 34, picked, onPick, readOnly, format = plain, short, label, ...rest }: RidgePlotProps) {
  // The hills are smoothed, and smoothing would reach past the figures: the field ends where they do.
  const all = groups.flatMap((one) => one.values), ends = !all.length ? { min: 0, max: 1 } : niceTicks(from ?? Math.min(...all), to ?? Math.max(...all))
  return <ArcBox {...rest} label={label} kind="ridge">{() => <chartLibrary.arc.Ridgeline label={label} unit={unit} rowHeight={rowHeight} formatValue={format} formatTick={brief(format, [ends.min, ends.max], short)} domain={all.length ? [ends.min, ends.max] : undefined} {...(picked !== undefined ? { active: picked } : {})} onActiveChange={readOnly ? undefined : onPick}
    series={groups.slice(0, 24).map((one) => ({ id: one.id, label: one.label, values: one.values }))} />}</ArcBox>
}
