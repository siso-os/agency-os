// origin: siso build. A plain field with two axes for the charts we draw ourselves (dots, spreads, prices). It measures its own
// width, so its words stay 12 px on a phone, and it is one tab stop: arrow keys walk the marks.
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { niceTicks } from '../boards/scales.ts'
import { brief, cut } from './plot.tsx'
import { useWidth } from './use-width.ts'

export interface Mark { id: string; x: number; y: number; said: string; tip: ReactNode }
export interface FieldProps {
  label: string
  height: number
  y: [low: number, high: number]
  format: (value: number) => string
  short?: (value: number) => string
  yLabel?: string
  xLabel?: string
  /** Set for a measured axis; names under slots otherwise. */
  x?: [low: number, high: number]
  names?: string[]
  /** No scale at the side: where there is little room, or the marks say their own figure. */
  bare?: boolean
  onOpen?: (id: string) => void
  children: (at: { x: (value: number) => number; y: (value: number) => number; slot: number; on: number | null; left: number; right: number; top: number; bottom: number; width: number }) => { drawing: ReactNode; marks: Mark[] }
}
export function Field({ label, height, y, x, names, format, short, yLabel, xLabel, bare, onOpen, children }: FieldProps) {
  const [ref, width] = useWidth(), [on, setOn] = useState<number | null>(null)
  const ys = niceTicks(...y).ticks, xs = x ? niceTicks(...x, width < 420 ? 3 : 5).ticks : [], say = brief(format, [...ys, ...xs], short, 10), sayAll = ys.map(say), left = bare ? 0 : Math.min(width * .3, Math.max(...sayAll.map((text) => text.length)) * 6.6 + 12), right = bare ? width : width - 12, top = yLabel ? 26 : 10, bottom = height - (xLabel ? 42 : 24)
  const between = (list: number[], from: number, to: number) => (value: number) => from + ((value - list[0]!) / (list.at(-1)! - list[0]! || 1)) * (to - from)
  const slot = (right - left) / Math.max(1, names?.length ?? 1), toX = x ? between(xs, left + 6, right - 6) : (i: number) => left + slot * (i + .5), toY = between(ys, bottom, top)
  const { drawing, marks } = children({ x: toX, y: toY, slot, on, left, right, top, bottom, width }), every = names ? Math.ceil(names.length / Math.max(1, Math.floor((right - left) / 68))) : 1, seen = on === null ? undefined : marks[on]
  const walk = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (step && marks.length) { event.preventDefault(); setOn((at) => (at === null ? 0 : (at + step + marks.length) % marks.length)) }
    else if (event.key === 'Escape') setOn(null)
    else if (event.key === 'Enter' && seen && onOpen) { event.preventDefault(); onOpen(seen.id) }
  }
  const near = (event: { clientX: number; clientY: number; currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect(), px = event.clientX - box.left, py = event.clientY - box.top
    let best = -1, far = x ? 28 ** 2 : Infinity
    marks.forEach((mark, i) => { const away = (mark.x - px) ** 2 + (x ? (mark.y - py) ** 2 : 0); if (away < far) { far = away; best = i } })
    setOn(best < 0 ? null : best); return best
  }
  return (
    <div ref={ref} className="bos-field" style={{ blockSize: height }}>
      <svg width={width} height={height} role="application" tabIndex={marks.length ? 0 : undefined} aria-label={label} onKeyDown={walk} onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setOn((at) => at ?? 0) }} onBlur={() => setOn(null)}
        onPointerMove={near} onPointerDown={near} onPointerLeave={() => setOn(null)} onClick={(event) => { const best = near(event); if (best >= 0) onOpen?.(marks[best]!.id) }} data-opens={onOpen ? '' : undefined}>
        {ys.map((value, i) => bare && value !== 0 ? null : <g key={value}><line x1={left} x2={right} y1={toY(value)} y2={toY(value)} className="bos-field-line" data-nought={value === 0 || undefined} />{bare ? null : <text x={left - 8} y={toY(value) + 4} textAnchor="end">{sayAll[i]}</text>}</g>)}
        {xs.map((value) => <text key={value} x={toX(value)} y={bottom + 17} textAnchor="middle">{say(value)}</text>)}
        {names?.map((name, i) => (i % every === 0 ? <text key={i} x={Math.max(toX(i), cut(name, slot * every - 8).length * 3.2)} y={bottom + 17} textAnchor="middle">{cut(name, slot * every - 8)}</text> : null))}
        {yLabel ? <text x={0} y={12} className="bos-field-axis">{yLabel}</text> : null}{xLabel ? <text x={right} y={height - 4} textAnchor="end" className="bos-field-axis">{cut(xLabel, right)}</text> : null}
        {drawing}
      </svg>
      <p className="sr-only" aria-live="polite">{seen?.said}</p>
      {seen ? <div className="bos-plot-tip" aria-hidden="true" data-under={seen.y < 90 || undefined} style={{ insetInlineStart: Math.max(84, Math.min(width - 84, seen.x)), insetBlockStart: seen.y }}>{seen.tip}</div> : null}
    </div>
  )
}
