// uihub: siso:bos-nest-plot
// Boxes as large as what is in them. Press one and it opens into its own; the way back stays above. Arc UI's treemap, in the
// business's colours.
import { chartLibrary } from '@siso-blocks/ui'
import { ArcBox, plain, type ArcCommon } from './arc.tsx'

export interface Nest { id: string; label: string; value?: number; /** A second figure that tints the box: growth, margin. */ tint?: number; inside?: Nest[] }
export interface NestPlotProps extends ArcCommon {
  nest: Nest
  /** What the tint says: "Growth". */
  tintLabel?: string
  formatTint?: (value: number) => string
  tintRange?: [number, number]
  height?: number
  onOpen?: (id: string) => void
}
type Node = { id: string; label: string; value?: number; color?: number; children?: Node[] }
const asNode = (one: Nest): Node => ({ id: one.id, label: one.label, value: one.value === undefined ? undefined : Math.max(0, one.value), color: one.tint, children: one.inside?.map(asNode) })
export function NestPlot({ nest, tintLabel, formatTint, tintRange, height = 320, onOpen, format = plain, short, label, ...rest }: NestPlotProps) {
  return <ArcBox {...rest} label={label} kind="nest" height={height}>{() => <chartLibrary.arc.Treemap label={label} height={height} data={asNode(nest)} formatValue={format} formatTile={short} colorLabel={tintLabel} formatColor={formatTint} colorDomain={tintRange} onFocusChange={onOpen} />}</ArcBox>
}
