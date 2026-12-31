// uihub: siso:bos-spread-plot
// Not only the usual figure but how far it swings: a box from the lower to the upper quarter, a line at the middle, the odd ones
// as dots. The quarters are worked out here, the same way for everyone.
import { useMemo } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { useBosT } from './say.ts'
import { Field } from './field.tsx'
import { PlotBox, type PlotCommon } from './plot.tsx'

export interface SpreadGroup { label: string; values: number[] }
export interface SpreadPlotProps extends Pick<PlotCommon, 'status' | 'why' | 'onRetry' | 'readOnly' | 'className' | 'label' | 'height' | 'format' | 'short'> { groups: SpreadGroup[]; /** A line to stay under or over. */ aim?: number; colour?: string }

/** Five figures of a group, straight lines between ranks (the way a spreadsheet's QUARTILE does it). Past one and a half boxes away is odd. */
export function spreadOf(values: number[]) {
  const list = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (!list.length) return null
  const at = (share: number) => { const place = (list.length - 1) * share, low = Math.floor(place); return list[low]! + ((list[low + 1] ?? list[low]!) - list[low]!) * (place - low) }
  const q1 = at(.25), median = at(.5), q3 = at(.75), reach = (q3 - q1) * 1.5, inside = list.filter((value) => value >= q1 - reach && value <= q3 + reach)
  return { low: inside[0]!, q1, median, q3, high: inside.at(-1)!, odd: list.filter((value) => value < q1 - reach || value > q3 + reach), count: list.length }
}

export function SpreadPlot({ groups, aim, colour = 'var(--sys-series-1)', label, height = 300, format = formatNumber, short, readOnly: _readOnly, ...rest }: SpreadPlotProps) {
  const t = useBosT(), data = useMemo(() => groups.slice(0, 16).flatMap((group) => { const one = spreadOf(group.values); return one ? [{ label: group.label, ...one }] : [] }), [groups])
  const all = data.flatMap((one) => [one.low, one.high, ...one.odd]).concat(aim ?? []), words = { low: t('plot.low'), usual: t('plot.usual'), high: t('plot.high') }
  return (
    <PlotBox {...rest} label={label} format={format} kind="spread" height={height} table={{ head: ['', words.low, words.usual, words.high], total: data.length, rows: data.map((one) => [one.label, one.q1, one.median, one.q3]) }}>{() => (data.length ? (
      <Field label={label} height={height} format={format} short={short} names={data.map((one) => one.label)} y={[Math.min(...all), Math.max(...all)]}>{({ x, y, slot, on, left, right }) => ({
        drawing: <>
          {aim !== undefined ? <line x1={left} x2={right} y1={y(aim)} y2={y(aim)} className="bos-field-cross" /> : null}
          {data.map((one, i) => {
            const wide = Math.min(44, slot * .52), mid = x(i), from = mid - wide / 2
            return <g key={i} className="bos-field-box" data-on={i === on || undefined} data-off={on !== null && i !== on || undefined} style={{ color: colour }}>
              <line x1={mid} x2={mid} y1={y(one.high)} y2={y(one.q3)} /><line x1={mid} x2={mid} y1={y(one.q1)} y2={y(one.low)} />{[one.high, one.low].map((value, k) => <line key={k} x1={mid - wide / 4} x2={mid + wide / 4} y1={y(value)} y2={y(value)} />)}
              <rect x={from} width={wide} y={y(one.q3)} height={Math.max(2, y(one.q1) - y(one.q3))} rx={5} /><line x1={from} x2={from + wide} y1={y(one.median)} y2={y(one.median)} data-mid="" />
              {one.odd.slice(0, 40).map((value, k) => <circle key={k} cx={mid} cy={y(value)} r={2.5} />)}
            </g>
          })}
        </>,
        marks: data.map((one, i) => ({ id: String(i), x: x(i), y: y(one.high), said: `${one.label}: ${words.usual} ${format(one.median)}, ${words.low} ${format(one.q1)}, ${words.high} ${format(one.q3)}`, tip: <><b>{one.label}</b><span>{words.high}<i>{format(one.q3)}</i></span><span>{words.usual}<i>{format(one.median)}</i></span><span>{words.low}<i>{format(one.q1)}</i></span></> })),
      })}</Field>
    ) : <p className="bos-plot-none">{t('plot.none')}</p>)}</PlotBox>
  )
}
