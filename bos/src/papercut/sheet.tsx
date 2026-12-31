// origin: own build. Something to do as a sheet of paper with a lamp behind it: a hole for each time it asks for, and light falls through those that are done. The lamp
// follows the pointer, so the light moves in the holes and the paper has a thickness. Shapes, places and colours are in `cuts.ts`.
import { useId, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { CUTS, HIGH, holesFor, MOST, MOST_SMALL, paperOf, WIDE, type Cut } from './cuts.ts'
import '../scenery/living.css'
import './sheet.css'

const lean = (event: PointerEvent<HTMLElement>) => { if (event.pointerType !== 'mouse') return; const at = event.currentTarget, box = at.getBoundingClientRect(); at.style.setProperty('--x', String((event.clientX - box.left) / box.width - .5)); at.style.setProperty('--y', String((event.clientY - box.top) / box.height - .5)) }
const back = (event: PointerEvent<HTMLElement>) => { event.currentTarget.style.removeProperty('--x'); event.currentTarget.style.removeProperty('--y') }

/** The back wall of the arch: every hole, and the light in those that are done. More than can be cut is one hole the light rises in. */
function Holes({ cut, need, have, most }: { cut: Cut; need: number; have: number; most: number }) {
  const id = useId(), all = holesFor(need, most), many = need > most, lit = many ? all : all.slice(0, have), path = CUTS[cut], level = many ? have / need : 1, top = many ? all[0]!.y + all[0]!.size / 2 - all[0]!.size * level : 0
  const put = ({ x, y, size }: { x: number; y: number; size: number }) => `translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})`
  const each = (some: typeof all) => some.map((one, n) => <path key={n} d={path} transform={put(one)} fillRule="evenodd" />)
  return <svg className="qs-holes" viewBox={`0 0 ${WIDE} ${HIGH}`} aria-hidden="true">
    <defs><radialGradient id={`${id}l`}><stop offset="0" className="qs-l1" /><stop offset=".38" className="qs-l2" /><stop offset="1" className="qs-l3" /></radialGradient>
      <clipPath id={`${id}c`}>{lit.map((one, n) => <path key={n} d={path} transform={put(one)} clipRule="evenodd" />)}</clipPath></defs>
    <g className="qs-shut">{each(many ? all : all.slice(have))}</g>
    {lit.length && level > 0 ? <><g className="qs-spill">{each(lit)}</g><g className="qs-lip">{each(lit)}</g>
      <g clipPath={`url(#${id}c)`} className="qs-open">{many ? <rect width={WIDE} height={HIGH} className="qs-dark" /> : null}<circle className="qs-lamp" cx={WIDE / 2} cy={HIGH / 2} r="150" fill={`url(#${id}l)`} style={many ? { clipPath: `inset(${Math.max(0, top - (HIGH / 2 - 150))}px 0 0 0)` } : undefined} /><g className="qs-edge">{each(lit)}</g></g>
      {many ? null : <g className="qs-pieces">{lit.map((one, n) => <g key={n} style={{ '--n': n } as CSSProperties}><path d={path} transform={put(one)} fillRule="evenodd" /></g>)}</g>}</> : null}
  </svg>
}
const Shape = ({ cut }: { cut: Cut }) => <svg viewBox="0 0 100 100" aria-hidden="true"><path d={CUTS[cut]} fillRule="evenodd" /></svg>
/** One in a list: its shape, small, on its own paper. */
export const CutMark = ({ cut }: { cut: Cut }) => <span className="qs-mark" style={{ '--paper': paperOf(cut) } as CSSProperties}><Shape cut={cut} /></span>
/** Every shape there is, to pick one by looking. A new one in `cuts.ts` stands here by itself; `names` says each aloud. */
export function CutPick({ value, onPick, label, names }: { value: Cut; onPick: (to: Cut) => void; label: string; names: Record<Cut, string> }) {
  const group = useId()
  return <fieldset className="qs-pick"><legend>{label}</legend>{(Object.keys(CUTS) as Cut[]).map((id) => <label key={id} title={names[id]} style={{ '--paper': paperOf(id) } as CSSProperties}><input type="radio" name={group} aria-label={names[id]} checked={id === value} onChange={() => onPick(id)} /><Shape cut={id} /></label>)}</fieldset>
}
/** The sheet itself. `children`: what stands on the calm paper at its foot. */
export function PaperSheet({ cut, need, have, is = 'open', small, children }: { cut: Cut; need: number; have: number; is?: 'done' | 'looked' | 'again' | 'open' | 'unknown'; small?: boolean; children?: ReactNode }) {
  return <span className="qs-sheet" data-is={is} data-small={small || undefined} style={{ '--paper': paperOf(cut) } as CSSProperties} onPointerMove={lean} onPointerLeave={back}>
    <span className="qs-arch"><span><Holes cut={cut} need={need} have={is === 'done' || is === 'looked' ? need : have} most={small ? MOST_SMALL : MOST} /></span></span>
    {children ? <span className="qs-foot">{children}</span> : null}
  </span>
}
