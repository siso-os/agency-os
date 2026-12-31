// uihub: siso:bos-mix-plot
// Bars and a line on one chart: what was done each day, and what it should have been or what it came to.
import { chartLibrary, formatNumber } from '@siso-blocks/ui'
import type { BarFill } from './bars-plot.tsx'
import { FRAME, PlotBox, legend, sayTick, slim, tableOf, useSeries, type AxisPlot, type Curve, type Dots, type PlotSeries, type Stroke } from './plot.tsx'

export interface MixPlotProps extends Omit<AxisPlot, 'series' | 'backdrop'> {
  bars: (PlotSeries & { fill?: BarFill; glow?: boolean })[]
  lines: (PlotSeries & { stroke?: Stroke; glow?: boolean })[]
  curve?: Curve
  dots?: boolean | Dots
  spotlight?: boolean
  wide?: boolean
}

export function MixPlot({ rows, x, bars, lines, curve = 'monotone', dots, spotlight, wide, sayX = sayTick, zoom, onPick, colours = 'look', names, tip, tipAt, intro, label, height = 260, format = formatNumber, readOnly, ...rest }: MixPlotProps) {
  const all = [...bars, ...lines], { data, config, keys, pick } = useSeries(rows, x, all, colours, 120), picks = Boolean(onPick) && !readOnly, C: any = chartLibrary.LibComposedChart
  return (
    <PlotBox {...rest} label={label} height={height} format={format} kind="mix" drawsLoading table={tableOf(rows, x, all, sayX)}>{(waiting, width) => (
      <C data={data} config={config} className={FRAME} xDataKey="x" curveType={curve} animationType={intro ?? 'left-to-right'} isLoading={waiting} barGap={2} onSelectionChange={picks ? (key: string | null) => onPick?.(pick(key)) : undefined}>
        <C.Grid />
        <C.XAxis dataKey="x" tickFormatter={sayX} />
        {legend(C, names, true, picks)}
        <C.Tooltip variant={tip} defaultIndex={tipAt} />
        {zoom ? <C.Brush formatLabel={(value: unknown) => sayX(String(value))} /> : null}
        {bars.map((one, i) => <C.Bar key={one.key} dataKey={keys[i]} isClickable={picks} variant={one.fill ?? 'default'} glow={one.glow} enableHoverHighlight={spotlight} barProps={wide ? undefined : { barSize: slim(width, data.length, bars.length) }} />)}
        {lines.map((one, i) => (
          <C.Line key={one.key} dataKey={keys[bars.length + i]} isClickable={picks} strokeVariant={one.stroke ?? 'solid'} glow={one.glow}>
            {dots && data.length <= 60 ? <C.Dot variant={dots === true ? 'border' : dots} /> : null}<C.ActiveDot variant="colored-border" />
          </C.Line>
        ))}
      </C>
    )}</PlotBox>
  )
}
