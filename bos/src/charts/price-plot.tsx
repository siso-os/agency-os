// uihub: siso:bos-price-plot
// A price that moves all day: where it opened, how high and low it went, where it closed. Up is good, down is not, and the fill
// says it too: a day that fell is solid, a day that rose is open.
import { formatNumber } from '@siso-blocks/ui'
import { useBosT } from './say.ts'
import { Field } from './field.tsx'
import { PlotBox, sayTick, type PlotCommon } from './plot.tsx'

export interface PriceStep { at: string; open: number; high: number; low: number; close: number }
export interface PricePlotProps extends Pick<PlotCommon, 'status' | 'why' | 'onRetry' | 'readOnly' | 'className' | 'label' | 'height' | 'format' | 'short'> { /** The last 90 are drawn. */ steps: PriceStep[]; sayX?: (value: string) => string }

export function PricePlot({ steps, sayX = sayTick, label, height = 300, format = formatNumber, short, readOnly: _readOnly, ...rest }: PricePlotProps) {
  const t = useBosT(), list = steps.filter((one) => [one.open, one.high, one.low, one.close].every(Number.isFinite)).slice(-90), w = { open: t('plot.open'), high: t('plot.top'), low: t('plot.bottom'), close: t('plot.close') }
  return (
    <PlotBox {...rest} label={label} format={format} kind="price" height={height} table={{ head: ['', w.open, w.high, w.low, w.close], total: steps.length, rows: list.slice(-50).map((one) => [sayX(one.at), one.open, one.high, one.low, one.close]) }}>{() => (list.length ? (
      <Field label={label} height={height} format={format} short={short} names={list.map((one) => sayX(one.at))} y={[Math.min(...list.map((one) => one.low)), Math.max(...list.map((one) => one.high))]}>{({ x, y, slot, on }) => ({
        drawing: list.map((one, i) => { const wide = Math.max(1.5, Math.min(16, slot * .62)), up = one.close >= one.open; return (
          <g key={i} className="bos-field-price" data-up={up || undefined} data-off={on !== null && on !== i || undefined}><line x1={x(i)} x2={x(i)} y1={y(one.high)} y2={y(Math.max(one.open, one.close))} /><line x1={x(i)} x2={x(i)} y1={y(Math.min(one.open, one.close))} y2={y(one.low)} /><rect x={x(i) - wide / 2} width={wide} y={y(Math.max(one.open, one.close))} height={Math.max(1.5, Math.abs(y(one.open) - y(one.close)))} rx={Math.min(3, wide / 3)} /></g>
        ) }),
        marks: list.map((one, i) => ({ id: one.at, x: x(i), y: y(one.high), said: `${sayX(one.at)}: ${w.open} ${format(one.open)}, ${w.high} ${format(one.high)}, ${w.low} ${format(one.low)}, ${w.close} ${format(one.close)}`, tip: <><b>{sayX(one.at)}</b>{(['open', 'high', 'low', 'close'] as const).map((key) => <span key={key}>{w[key]}<i>{format(one[key])}</i></span>)}</> })),
      })}</Field>
    ) : <p className="bos-plot-none">{t('plot.none')}</p>)}</PlotBox>
  )
}
