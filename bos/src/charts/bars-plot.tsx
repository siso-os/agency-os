// uihub: siso:bos-bars-plot
// Amounts side by side. Slim by default, with wide gaps. Six fills, standing or lying, one on another or as shares; or drawn as
// solid blocks, counted squares, needles that open, or bars a line follows.
import { chartLibrary, formatNumber } from '@siso-blocks/ui'
import { useBosT } from './say.ts'
import { FRAME, PlotBox, brief, coloursOf, cut, legend, sayTick, slim, tableOf, useSeries, type AxisPlot, type PlotSeries } from './plot.tsx'

export const BAR_FILLS = ['default', 'gradient', 'hatched', 'duotone', 'duotone-reverse', 'stripped'] as const
export type BarFill = (typeof BAR_FILLS)[number]
export const BAR_SHAPES = ['bar', 'solid', 'squares', 'needles', 'trace'] as const
export interface BarsSeries extends PlotSeries {
  fill?: BarFill
  glow?: boolean
  /** The last bar is not finished (today, this month) and is drawn hatched. */
  forecast?: boolean
}
export interface BarsPlotProps extends AxisPlot {
  series: BarsSeries[]
  /** `bar`: every fill below. The others draw the first series only, and pick out the largest. */
  shape?: (typeof BAR_SHAPES)[number]
  stack?: boolean | 'percent'
  /** Lying down: for names that need room, a dozen at most. */
  lying?: boolean
  /** Fuller bars. Slim is the house way. */
  wide?: boolean
  /** The others step back while one is under the finger. */
  spotlight?: boolean
  /** The row that stands out in `solid`, `squares`, `needles` and `trace`: the largest when left out, null for none. */
  mark?: string | null
  /** Figures up the side of vertical bars. On by default with quiet ticks; pass false to hide. */
  scale?: boolean | ((value: number) => string)
  onOpen?: (row: string) => void
}

export function BarsPlot({ rows, x, series, shape = 'bar', stack, lying, wide, spotlight, mark, scale = true, onOpen, sayX = sayTick, zoom, onPick, colours = 'look', names, tip, tipAt, backdrop, intro, label, height = 260, format = formatNumber, short, readOnly, ...rest }: BarsPlotProps) {
  const t = useBosT(), most = lying ? 24 : 120, list = rows.length > most ? (lying ? rows.slice(0, most) : rows.slice(-most)) : rows
  const { data, config, keys, pick } = useSeries(list, x, series, colours, most), picks = Boolean(onPick) && !readOnly
  const C: any = chartLibrary.LibBarChart, Names = lying ? C.YAxis : C.XAxis
  const first = series[0], own = first?.colour ? [first.colour].flat()[0]! : coloursOf(colours, 1)[0]!.light[0]!
  const values = stack === 'percent' ? [0, 100] : stack ? list.map((row) => series.reduce((sum, one) => sum + (Number(row[one.key]) || 0), 0)) : list.flatMap((row) => series.map((one) => Number(row[one.key]) || 0))
  return (
    <PlotBox {...rest} label={label} height={height} format={format} kind="bars" drawsLoading={shape === 'bar'} table={tableOf(rows, x, series, sayX)}
      note={list.length < rows.length ? t(lying ? 'plot.first' : 'plot.last', { shown: formatNumber(list.length), count: formatNumber(rows.length) }) : undefined}>{(waiting, width) => (shape !== 'bar' && first ? (
      <chartLibrary.LibShapeBars shape={shape} color={own} mark={mark} still={intro === 'none'} tick={sayX} onPick={onOpen && !readOnly ? onOpen : undefined}
        rows={list.map((row) => ({ id: String(row[x] ?? ''), name: String(row[x] ?? ''), value: typeof row[first.key] === 'number' ? (row[first.key] as number) : null }))} />
    ) : (
      <C data={data} config={config} className={FRAME} xDataKey="x" layout={lying ? 'horizontal' : 'vertical'} stackType={stack === 'percent' ? 'percent' : stack ? 'stacked' : 'default'} backgroundVariant={backdrop} isLoading={waiting}
        animationType={intro ?? (data.length > 60 ? 'none' : 'left-to-right')} barRadius={wide ? 6 : 3} barGap={2} {...(wide ? {} : { barCategoryGap: lying ? '30%' : '34%' })} onSelectionChange={picks ? (key: string | null) => onPick?.(pick(key)) : undefined}>
        {backdrop ? null : <C.Grid />}
        <Names dataKey="x" tickFormatter={lying ? (value: string) => cut(sayX(value), width * .36) : sayX} {...(lying ? { width: 'auto' } : {})} />
        {lying ? <C.XAxis hide /> : scale ? <C.YAxis tickFormatter={typeof scale === 'function' ? scale : brief(format, values, short)} tickCount={4} width="auto" /> : null}
        {legend(C, names, series.length > 1, picks)}
        <C.Tooltip variant={tip} defaultIndex={tipAt} />
        {zoom && !lying ? <C.Brush formatLabel={(value: unknown) => sayX(String(value))} /> : null}
        {keys.map((key, i) => <C.Bar key={key} dataKey={key} isClickable={picks} variant={series[i]!.fill ?? 'default'} glowing={series[i]!.glow} bufferBar={series[i]!.forecast} enableHoverHighlight={spotlight} barProps={wide ? undefined : { barSize: lying ? 12 : slim(width, data.length, stack ? 1 : series.length) }} />)}
      </C>
    ))}</PlotBox>
  )
}
