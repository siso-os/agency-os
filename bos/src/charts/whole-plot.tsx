// uihub: siso:bos-whole-plot
// A ring that answers: point at a part and the middle says it, press its name and it leaves, and the rest close up. Arc UI's
// donut, in the business's colours.
import { useMemo } from 'react'
import { chartLibrary, formatNumber } from '@siso-blocks/ui'
import { useBosT } from './say.ts'
import { ArcBox, plain, series as colourAt, type ArcCommon } from './arc.tsx'

export interface WholePlotProps extends ArcCommon {
  parts: { id: string; label: string; value: number; colour?: string }[]
  /** Said under the whole: "All orders". */
  wholeLabel?: string
  /** px across. */
  size?: number
  thickness?: number
  most?: number
  picked?: string | null
  onPick?: (id: string | null) => void
}
export function WholePlot({ parts, wholeLabel, size = 200, thickness, most = 6, picked, onPick, readOnly, format = plain, label, ...rest }: WholePlotProps) {
  // The largest forty stand on their own; the chart folds them further into the slices it draws.
  const t = useBosT(), list = useMemo(() => {
    const real = parts.filter((one) => one.value > 0); if (real.length <= 40) return real
    const sorted = [...real].sort((a, b) => b.value - a.value), left = sorted.slice(39)
    return [...sorted.slice(0, 39), { id: '', label: t('plot.others', { count: formatNumber(left.length) }), value: left.reduce((sum, one) => sum + one.value, 0) }]
  }, [parts, t])
  return <ArcBox {...rest} label={label} kind="whole">{() => <chartLibrary.arc.DonutChart label={label} totalLabel={wholeLabel} size={size} thickness={thickness} maxSegments={most} formatValue={format} legendAction={onPick && !readOnly ? 'select' : 'toggle'} {...(picked !== undefined ? { activeKey: picked } : {})} onActiveChange={readOnly ? undefined : onPick}
    data={list.map((one, i) => ({ key: one.id, label: one.label, value: one.value, color: one.colour ?? colourAt(i) }))} />}</ArcBox>
}
