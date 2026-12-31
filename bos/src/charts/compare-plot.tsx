// uihub: siso:bos-compare-plot
// Two or three people, shops or months on the same few measures, laid over each other: where the shapes part is where they differ.
import { chartLibrary, formatNumber } from '@siso-blocks/ui'
import { FRAME, PlotBox, legend, tableOf, useSeries, type PlotCommon, type PlotRow, type PlotSeries } from './plot.tsx'

export interface ComparePlotProps extends Omit<PlotCommon, 'intro' | 'tipAt'> {
  /** One row a measure, all on the same scale (0 to 100): five to eight of them. */
  rows: PlotRow[]
  measure: string
  series: (PlotSeries & { glow?: boolean })[]
  fill?: 'filled' | 'lines'
  web?: 'polygon' | 'circle'
  most?: number
  onPick?: (key: string | null) => void
}

/** A long name breaks once, at the space nearest its middle; a line still too long is cut. */
export function twoLines(text: string, most = 14): string[] {
  const cut = (line: string) => (line.length > most ? `${line.slice(0, most - 1)}…` : line)
  if (text.length <= 9 || !text.includes(' ')) return [cut(text)]
  const middle = [...text.matchAll(/ /g)].map((one) => one.index).sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0]!
  return [cut(text.slice(0, middle)), cut(text.slice(middle + 1))]
}
const Measure = ({ x, y, textAnchor, payload }: any) => {
  const lines = twoLines(String(payload?.value ?? ''))
  return <text x={x} y={y} textAnchor={textAnchor} fontSize={12} fill="currentColor"><title>{payload?.value}</title>{lines.map((line, i) => <tspan key={i} x={x} dy={i ? 14 : 4 - (lines.length - 1) * 7}>{line}</tspan>)}</text>
}

export function ComparePlot({ rows, measure, series, fill = 'filled', web = 'polygon', most, onPick, colours = 'look', names, tip, backdrop, label, height = 300, format = formatNumber, readOnly, ...rest }: ComparePlotProps) {
  const list = rows.slice(0, 10), { data, config, keys, pick } = useSeries(list, measure, series, colours), picks = Boolean(onPick) && !readOnly, C: any = chartLibrary.LibRadarChart
  // How far the web can reach: down to the names above and below, and in from the longest line of each name at its side.
  const reach = (width: number) => list.reduce((most, row, i) => {
    const side = Math.abs(Math.sin((2 * Math.PI * i) / list.length)), wide = Math.max(...twoLines(String(row[measure] ?? '')).map((line) => line.length)) * 6.4
    return side < .1 ? most : Math.min(most, (width / 2 - wide - 14) / side)
  }, (height - (series.length > 1 ? 96 : 64)) / 2)
  return (
    <PlotBox {...rest} label={label} height={height} format={format} kind="compare" drawsLoading table={tableOf(rows, measure, series, String)}>{(waiting, width) => (
      <C data={data} config={config} className={FRAME} isLoading={waiting} backgroundVariant={backdrop} chartProps={{ outerRadius: Math.max(48, reach(width)) }} onSelectionChange={picks ? (key: string | null) => onPick?.(pick(key)) : undefined}>
        <C.PolarGrid gridType={web} />
        {most ? <C.PolarRadiusAxis domain={[0, most]} tick={false} /> : null}
        <C.PolarAngleAxis dataKey="x" tick={Measure} />
        {legend(C, names, series.length > 1, picks)}
        <C.Tooltip variant={tip} />
        {keys.map((key, i) => <C.Radar key={key} dataKey={key} variant={fill} isGlowing={series[i]!.glow} isClickable={picks}><C.Dot variant="colored-border" /></C.Radar>)}
      </C>
    )}</PlotBox>
  )
}
