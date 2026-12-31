// uihub: siso:bos-scatter-plot
// Every customer, product or shop as one dot by two measures, and by a third if the dot has a size: who is far from the rest.
import { formatNumber } from '@siso-blocks/ui'
import { useBosT } from './say.ts'
import { Field } from './field.tsx'
import { PlotBox, coloursOf, type PlotCommon } from './plot.tsx'

export interface ScatterDot { id: string; label: string; x: number; y: number; size?: number; group?: string }
export interface ScatterPlotProps extends Pick<PlotCommon, 'status' | 'why' | 'onRetry' | 'readOnly' | 'className' | 'label' | 'height' | 'format' | 'short' | 'colours'> {
  /** Two thousand at most are drawn. */
  dots: ScatterDot[]
  xLabel: string
  yLabel: string
  /** Lines that cut the field in four: the average, the aim. */
  cross?: { x?: number; y?: number }
  picked?: string | null
  onPick?: (id: string) => void
}

export function ScatterPlot({ dots, xLabel, yLabel, cross, picked, onPick, colours = 'look', label, height = 300, format = formatNumber, short, readOnly, ...rest }: ScatterPlotProps) {
  const t = useBosT(), list = dots.filter((one) => Number.isFinite(one.x) && Number.isFinite(one.y)).slice(0, 2000).sort((a, b) => a.x - b.x), groups = [...new Set(list.map((one) => one.group ?? ''))], set = coloursOf(colours, groups.length)
  const colour = (group = '') => set[groups.indexOf(group) % set.length]!.light[0]!, most = Math.max(1, ...list.map((one) => one.size ?? 0)), sized = list.some((one) => one.size !== undefined)
  const span = (pick: (one: ScatterDot) => number, more?: number): [number, number] => { const all = [...list.map(pick), ...(more === undefined ? [] : [more])]; return [Math.min(...all), Math.max(...all)] }
  return (
    <PlotBox {...rest} label={label} format={format} kind="scatter" height={height + (groups.length > 1 ? 30 : 0)} table={{ head: ['', xLabel, yLabel], total: dots.length, rows: list.slice(0, 50).map((one) => [one.label, one.x, one.y]) }}
      note={dots.length > list.length ? t('plot.first', { shown: formatNumber(list.length), count: formatNumber(dots.length) }) : undefined}>{() => (list.length ? <>
      <Field label={label} height={height} format={format} short={short} xLabel={xLabel} yLabel={yLabel} x={span((one) => one.x, cross?.x)} y={span((one) => one.y, cross?.y)} onOpen={onPick && !readOnly ? onPick : undefined}>{({ x, y, on, left, right, top, bottom, width }) => ({
        drawing: <>
          {cross?.x !== undefined ? <line x1={x(cross.x)} x2={x(cross.x)} y1={top} y2={bottom} className="bos-field-cross" /> : null}{cross?.y !== undefined ? <line x1={left} x2={right} y1={y(cross.y)} y2={y(cross.y)} className="bos-field-cross" /> : null}
          {list.map((one, i) => <circle key={one.id} cx={x(one.x)} cy={y(one.y)} r={sized ? 4 + (width < 440 ? 9 : 16) * Math.sqrt(Math.max(0, one.size ?? 0) / most) : 5} fill={colour(one.group)} stroke={colour(one.group)} className="bos-field-dot" data-on={i === on || one.id === picked || undefined} />)}
        </>,
        marks: list.map((one) => ({ id: one.id, x: x(one.x), y: y(one.y), said: `${one.label}: ${xLabel} ${format(one.x)}, ${yLabel} ${format(one.y)}`, tip: <><b>{one.label}</b><span>{xLabel}<i>{format(one.x)}</i></span><span>{yLabel}<i>{format(one.y)}</i></span></> })),
      })}</Field>
      {groups.length > 1 ? <ul className="bos-field-names">{groups.map((one) => <li key={one}><i style={{ background: colour(one) }} aria-hidden="true" />{one || t('plot.rest')}</li>)}</ul> : null}
    </> : <p className="bos-plot-none">{t('plot.none')}</p>)}</PlotBox>
  )
}
