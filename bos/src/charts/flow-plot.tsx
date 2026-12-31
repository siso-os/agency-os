// uihub: siso:bos-flow-plot
// Where it comes from and where it goes: money, stock or people as ribbons between stops, each as wide as what runs through it.
import { useMemo } from 'react'
import { chartLibrary, formatNumber } from '@siso-blocks/ui'
import { FRAME, PlotBox, brief, coloursOf, cut, type PlotCommon } from './plot.tsx'

export interface FlowStop { id: string; label: string; colour?: string }
export interface FlowLink { from: string; to: string; value: number }
export interface FlowPlotProps extends Omit<PlotCommon, 'intro' | 'tipAt' | 'names'> {
  stops: FlowStop[]
  links: FlowLink[]
  /** A ribbon in one colour, in the colour of where it starts, or running from one stop's into the next. */
  ribbon?: 'gradient' | 'source' | 'solid'
  /** The words inside wide stops, or beside narrow ones. */
  words?: 'outside' | 'inside'
  onPick?: (id: string | null) => void
}

/** Ribbons that would hang the drawing are left out: nothing or less, to itself, to a stop that is not there, or round in a circle. */
export function cleanLinks(stops: FlowStop[], links: FlowLink[]): FlowLink[] {
  const known = new Set(stops.map((one) => one.id)), out = new Map<string, Set<string>>(), kept: FlowLink[] = []
  const reaches = (from: string, to: string): boolean => from === to || [...(out.get(from) ?? [])].some((next) => reaches(next, to))
  for (const one of links) {
    if (!(one.value > 0) || !known.has(one.from) || !known.has(one.to) || reaches(one.to, one.from)) continue
    kept.push(one); out.set(one.from, (out.get(one.from) ?? new Set()).add(one.to))
  }
  return kept
}

export function FlowPlot({ stops, links, ribbon = 'gradient', words = 'outside', short, onPick, colours = 'look', tip, backdrop, label, height = 320, format = formatNumber, readOnly, ...rest }: FlowPlotProps) {
  const { data, config, used, kept, columns, tall } = useMemo(() => {
    const kept = cleanLinks(stops, links).slice(0, 80), used = stops.filter((one) => kept.some((link) => link.from === one.id || link.to === one.id)), at = new Map(used.map((one, i) => [one.id, i])), set = coloursOf(colours, used.length)
    const own = used.map((one, i) => (one.colour ? { light: [one.colour], dark: [one.colour] } : set[i % set.length]!))
    // How many stops the longest way on from here still has, and how many stops share each of those columns.
    const known = new Map<string, number>(), step = (id: string): number => { if (!known.has(id)) known.set(id, 1 + Math.max(0, ...kept.filter((link) => link.from === id).map((link) => step(link.to)))); return known.get(id)! }
    const steps = used.map((one) => step(one.id)), tall = Math.max(1, ...steps.map((one) => steps.filter((other) => other === one).length))
    return { used, kept, columns: Math.max(2, ...steps), tall, data: { nodes: used.map((_, i) => ({ name: `s${i}` })), links: kept.map((one) => ({ source: at.get(one.from)!, target: at.get(one.to)!, value: one.value })) }, config: chartLibrary.makeConfig(used.map((_, i) => `s${i}`), own, Object.fromEntries(used.map((one, i) => [`s${i}`, one.label]))) }
  }, [stops, links, colours])
  const C: any = chartLibrary.LibSankeyChart, picks = Boolean(onPick) && !readOnly, name = (id: string) => stops.find((one) => one.id === id)?.label ?? id
  const gap = Math.min(words === 'inside' ? 14 : 24, (height * .5) / tall)
  return (
    <PlotBox {...rest} label={label} height={height} format={format} kind="flow" drawsLoading table={{ head: ['', '', label], total: links.length, rows: kept.slice(0, 50).map((one) => [name(one.from), name(one.to), one.value]) }}>{(waiting, width) => (
      <C data={waiting ? { nodes: [], links: [] } : data} config={config} className={FRAME} isLoading={waiting} nodeWidth={words === 'inside' ? 96 : 8} nodePadding={gap} backgroundVariant={backdrop}
        onSelectionChange={picks ? (one: { dataKey: string } | null) => onPick?.(one === null ? null : used[Number(one.dataKey.slice(1))]?.id ?? null) : undefined}>
        <C.Tooltip variant={tip} />
        <C.Link variant={ribbon} verticalPadding={words === 'inside' ? 8 : 0} />
        <C.Node radius={words === 'inside' ? 8 : 3} isClickable={picks}><C.NodeLabel position={words} showValues gap={gap} valueFormatter={brief(format, kept.map((one) => one.value), short, width < 480 ? 8 : 16)} most={words === 'inside' ? 13 : Math.max(5, Math.floor((width / (columns - 1) / 2 - 14) / 6.4))} /></C.Node>
      </C>
    )}</PlotBox>
  )
}
