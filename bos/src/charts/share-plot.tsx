// uihub: siso:bos-share-plot
// Parts of one whole: a ring, a pie, a fan of overlapping petals, rings inside each other, or half a circle. The small parts are
// gathered into one, and the whole stands in the middle.
import { useMemo, type ReactNode } from 'react'
import { chartLibrary, formatNumber } from '@siso-blocks/ui'
import { useBosT } from './say.ts'
import { FRAME, PlotBox, coloursOf, legend, namesRoom, type PlotCommon } from './plot.tsx'

export interface Slice { id: string; label: string; value: number; colour?: string | string[]; /** A soft light around this one. */ glow?: boolean }
export const SHARE_SHAPES = ['ring', 'pie', 'fan', 'petals', 'rings', 'half'] as const
export interface SharePlotProps extends Omit<PlotCommon, 'intro' | 'tipAt'> {
  slices: Slice[]
  as?: (typeof SHARE_SHAPES)[number]
  /** In the middle of the ring: the whole when left out, null for nothing. */
  middle?: ReactNode
  /** Slices drawn on their own; the rest become one. */
  most?: number
  onPick?: (id: string | null) => void
}

const SHAPE = { ring: { innerRadius: '62%', paddingAngle: 2, cornerRadius: 6 }, pie: { innerRadius: 0 }, fan: { innerRadius: '30%', paddingAngle: 4, cornerRadius: 8 }, petals: { innerRadius: '45%', paddingAngle: -14, cornerRadius: 99 } } as const

export function SharePlot({ slices, as = 'ring', middle, most = 6, onPick, colours = 'look', names, tip, backdrop, label, height = 260, format = formatNumber, short, readOnly, ...rest }: SharePlotProps) {
  const t = useBosT()
  const { data, config, whole, list } = useMemo(() => {
    const real = slices.filter((one) => one.value > 0).sort((a, b) => b.value - a.value), kept = real.length > most ? real.slice(0, most - 1) : real, left = real.slice(kept.length)
    const all: Slice[] = left.length ? [...kept, { id: '', label: t('plot.others', { count: formatNumber(left.length) }), value: left.reduce((sum, one) => sum + one.value, 0), colour: 'var(--sys-line-strong)' }] : kept
    const set = coloursOf(colours, all.length), own = all.map((one, i) => (one.colour ? { light: [one.colour].flat(), dark: [one.colour].flat() } : set[i % set.length]!))
    return { list: all, whole: real.reduce((sum, one) => sum + one.value, 0), data: all.map((one, i) => ({ slice: `s${i}`, value: one.value })), config: chartLibrary.makeConfig(all.map((_, i) => `s${i}`), own, Object.fromEntries(all.map((one, i) => [`s${i}`, one.label]))) }
  }, [slices, most, colours, t])
  const round = as === 'rings' || as === 'half', C: any = round ? chartLibrary.LibRadialChart : chartLibrary.LibPieChart, picks = Boolean(onPick) && !readOnly
  const chosen = (one: { dataKey: string } | null) => onPick?.(one === null ? null : list[Number(one.dataKey.slice(1))]?.id || null)
  const middleOf = (room: number) => { const full = format(whole), said = room / (full.length * .6) < 12 && short ? short(whole) : full; return <b style={{ fontSize: Math.round(Math.max(12, Math.min(28, room / (said.length * .6)))) }}>{said}</b> }
  const centre = middle === null || as === 'pie' || as === 'fan' || as === 'rings' || whole <= 0 ? null : <chartLibrary.ChartMiddle half={as === 'half'}>{(room) => middle ?? <>{middleOf(room)}<span>{t('plot.whole')}</span></>}</chartLibrary.ChartMiddle>
  return (
    <PlotBox {...rest} label={label} height={height} format={format} kind="share" taller={names === false ? undefined : (width) => namesRoom(list.map((one) => one.label), width)} drawsLoading table={{ head: ['', label], total: slices.length, rows: slices.slice(0, 50).map((one) => [one.label, one.value]) }}>{(waiting) => (<>
      {list.length || waiting ? null : <p className="bos-plot-none">{t('plot.none')}</p>}
      {round ? (
        <C className={FRAME} data={data} nameKey="slice" config={config} variant={as === 'half' ? 'semi' : 'full'} isLoading={waiting} backgroundVariant={backdrop} onSelectionChange={picks ? chosen : undefined}>
          {legend(C, names, true, picks)}<C.Tooltip variant={tip} /><C.RadialBar dataKey="value" isClickable={picks} />{waiting ? null : centre}
        </C>
      ) : (
        <C className={FRAME} data={data} dataKey="value" nameKey="slice" config={config} isLoading={waiting} onSelectionChange={picks ? chosen : undefined}>
          {backdrop ? <C.Background variant={backdrop} /> : null}{legend(C, names, true, picks)}<C.Tooltip variant={tip} />
          <C.Pie {...SHAPE[as]} isClickable={picks} glowingSectors={list.flatMap((one, i) => (one.glow ? [`s${i}`] : []))} />{waiting ? null : centre}
        </C>
      )}
    </>)}</PlotBox>
  )
}
