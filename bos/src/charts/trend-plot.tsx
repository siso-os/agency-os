// uihub: siso:bos-trend-plot
// Figures over time, with every way of drawing them that a loved chart library knows: eight fills, three strokes, five curves,
// dots, glow, a pattern behind, a strip to look closer. Left alone it is a calm area in the business's own colours.
import { chartLibrary, formatNumber } from '@siso-blocks/ui'
import { FRAME, PlotBox, legend, sayTick, tableOf, useSeries, brief, type AxisPlot, type Curve, type Dots, type PlotSeries, type Stroke } from './plot.tsx'

export const AREA_FILLS = ['gradient', 'gradient-reverse', 'solid', 'dotted', 'lines', 'hatched'] as const
export type AreaFill = (typeof AREA_FILLS)[number]
export interface TrendSeries extends PlotSeries {
  fill?: AreaFill
  stroke?: Stroke
  /** A soft light around this line (lines only). */
  glow?: boolean
  /** The last stretch is not certain yet, and is drawn dashed (lines only). */
  forecast?: boolean
}
export interface TrendPlotProps extends AxisPlot {
  series: TrendSeries[]
  as?: 'area' | 'line'
  curve?: Curve
  /** Areas on top of each other, or each as a share of the whole. */
  stack?: boolean | 'percent'
  dots?: boolean | Dots
  /** Figures up the side. Off by default: the shape and the card under the finger say it. */
  scale?: boolean | ((value: number) => string)
  /** Lines only: let the side start near the lowest figure (prices), not at nought. */
  fit?: boolean
}

export function TrendPlot({ rows, x, series, as = 'area', curve = 'monotone', stack, dots, scale, fit, sayX = sayTick, zoom, onPick, colours = 'look', names, tip, tipAt, backdrop, intro, label, height = 260, format = formatNumber, short, readOnly, ...rest }: TrendPlotProps) {
  const { data, config, keys, pick } = useSeries(rows, x, series, colours), picks = Boolean(onPick) && !readOnly, line = as === 'line'
  const C: any = line ? chartLibrary.LibLineChart : chartLibrary.LibAreaChart, Part = line ? C.Line : C.Area, side = scale || fit
  return (
    <PlotBox {...rest} label={label} height={height} format={format} kind="trend" drawsLoading table={tableOf(rows, x, series, sayX)}>{(waiting) => (
      <C data={data} config={config} className={FRAME} xDataKey="x" curveType={curve} animationType={intro ?? (data.length > 200 ? 'none' : 'left-to-right')} isLoading={waiting}
        {...(line ? {} : { stackType: stack === 'percent' ? 'expanded' : stack ? 'stacked' : 'default' })} onSelectionChange={picks ? (key: string | null) => onPick?.(pick(key)) : undefined}>
        {backdrop ? <chartLibrary.ChartBackground variant={backdrop} /> : <C.Grid />}
        <C.XAxis dataKey="x" tickFormatter={sayX} />
        {side ? <C.YAxis tickFormatter={typeof scale === 'function' ? scale : brief(format, rows.flatMap((row) => series.map((one) => Number(row[one.key]) || 0)), short)} tickCount={4} width="auto" {...(fit ? { domain: [(low: number) => low - Math.abs(low) * .03, (high: number) => high + Math.abs(high) * .03] } : {})} /> : null}
        {legend(C, names, series.length > 1, picks)}
        <C.Tooltip variant={tip} defaultIndex={tipAt} />
        {zoom ? <C.Brush formatLabel={(value: unknown) => sayX(String(value))} /> : null}
        {keys.map((key, i) => (
          <Part key={key} dataKey={key} isClickable={picks} strokeVariant={series[i]!.stroke ?? 'solid'} {...(line ? { glowing: series[i]!.glow, enableBufferLine: series[i]!.forecast } : { variant: series[i]!.fill ?? 'gradient' })}>
            {dots && data.length <= 60 ? <C.Dot variant={dots === true ? 'border' : dots} /> : null}
            <C.ActiveDot variant="colored-border" />
          </Part>
        ))}
      </C>
    )}</PlotBox>
  )
}
