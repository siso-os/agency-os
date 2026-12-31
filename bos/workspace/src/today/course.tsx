// origin: siso build. How the sum grew, against the time before: this one a full line that ends where the clock stands, the one before a quiet one under
// it. Calm flat zero baseline and quiet Y-axis figures, with no chart library. Move along it, or go with the arrow keys, and it says both.
import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import type { Point } from './board.ts'

const W = 1000, H = 100
/** A smooth way through the points that never dips below one and rises over the next: a sum only grows. */
export function way(at: [number, number][]): string {
  const n = at.length; if (!n) return ''
  const slope = at.slice(1).map(([x, y], i) => (y - at[i]![1]) / (x - at[i]![0])), lean = at.map((_, i) => { const a = slope[i - 1], b = slope[i]; return a === undefined ? b ?? 0 : b === undefined ? a : a * b <= 0 ? 0 : (2 * a * b) / (a + b) })
  return at.reduce((d, [x, y], i) => { if (!i) return `M${x},${y}`; const [u, v] = at[i - 1]!, third = (x - u) / 3; return `${d}C${u + third},${v + lean[i - 1]! * third} ${x - third},${y - lean[i]! * third} ${x},${y}` }, '')
}
export function Course({ points, label, names, format, sayAt, ticks }: { points: Point[]; label: string; names: { now: string; before: string }; format: (cents: number) => string; /** A place on the line, in words. */ sayAt: (at: string) => string; /** Which places have their name under the line. */ ticks: (at: string, n: number) => string | undefined }) {
  const [on, setOn] = useState<number>(), last = points.length - 1, top = Math.max(1, ...points.map((one) => Math.max(one.now ?? 0, one.before))) * 1.06, low = Math.min(0, ...points.map((one) => Math.min(one.now ?? 0, one.before))) * 1.06
  const x = (n: number) => (last ? (n / last) * W : W / 2), y = (cents: number) => H - ((cents - low) / (top - low)) * H, gone = points.filter((one) => one.now !== undefined), here = gone.length - 1, line = way(gone.map((one, n) => [x(n), y(one.now!)])), seen = on === undefined ? undefined : points[on]
  const move = (event: PointerEvent<HTMLElement>) => { const box = event.currentTarget.getBoundingClientRect(); setOn(Math.max(0, Math.min(last, Math.round(((event.clientX - box.left) / box.width) * last)))) }
  const keys = (event: KeyboardEvent) => { const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0; if (!step) return; event.preventDefault(); setOn((one) => Math.max(0, Math.min(last, (one ?? here) + step))) }
  const pin = (n: number, cents: number) => ({ insetInlineStart: `${x(n) / 10}%`, insetBlockStart: `${y(cents)}%` })
  return (
    <figure className="ws-course">
      <div className="ws-course-plot" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={last} aria-valuenow={on ?? here} aria-valuetext={((one) => (one ? `${sayAt(one.at)}: ${one.now === undefined ? '' : `${format(one.now)}, `}${names.before} ${format(one.before)}` : ''))(points[on ?? here])} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setOn(undefined)} onBlur={() => setOn(undefined)} onKeyDown={keys}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {low < 0 ? <path className="ws-course-zero" d={`M0,${y(0)}H${W}`} /> : null}
          <path className="ws-course-before" d={way(points.map((one, n) => [x(n), y(one.before)]))} />
          {gone.length > 1 ? <g className="ws-course-now" key={points[0]?.at}><path d={line} /></g> : null}
        </svg>
        {here >= 0 ? <i className="ws-course-here" aria-hidden="true" style={pin(here, gone[here]!.now!)} /> : null}
        {seen ? <><i className="ws-course-at" aria-hidden="true" style={{ insetInlineStart: `${x(on!) / 10}%` }} /><div className="ws-course-say" aria-hidden="true" data-end={on! > last * .7 || undefined} style={{ insetInlineStart: `${x(on!) / 10}%` }}><small>{sayAt(seen.at)}</small>{seen.now === undefined ? null : <b>{format(seen.now)}</b>}<span>{names.before} {format(seen.before)}</span></div></> : null}
      </div>
      <div className="ws-course-foot" aria-hidden="true">{points.map((one, n) => { const said = ticks(one.at, n); return said ? <span key={one.at} data-edge={n === 0 ? 'start' : n === last ? 'end' : undefined} style={{ '--at': x(n) / 10 } as CSSProperties}>{said}</span> : null })}</div>
    </figure>
  )
}
