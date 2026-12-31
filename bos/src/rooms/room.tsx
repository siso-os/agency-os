// origin: siso build
// Renders one isometric room or a single standalone piece from pure shape data.

import type { ReactElement, SVGProps } from 'react'
import { ellPath, iso, path3, sortIso, type IsoShape } from './iso.ts'
import { buildPiece, type PieceName, type PieceOpt } from './pieces.ts'
import { ROOMS, type RoomId, type RoomState } from './rooms.ts'
import './rooms.css'

export const ROOM_VIEWBOX = '-136 -56 286 196'

function mergeShapes(list: readonly IsoShape[]): IsoShape[] {
  const out: IsoShape[] = []
  for (const s of list) {
    const p = out[out.length - 1]
    if (s.k === 'p' && p?.k === 'p' && p.t === s.t && p.o === s.o && p.c === s.c && p.nl === s.nl) {
      out[out.length - 1] = { ...p, d: `${p.d}${s.d}` }
    } else if (s.k === 'l' && p?.k === 'l' && p.t === s.t && p.w === s.w && p.o === s.o && p.c === s.c) {
      out[out.length - 1] = { ...p, d: `${p.d}${s.d}` }
    } else out.push(s)
  }
  return out
}

function ShapeEl({ s }: { s: IsoShape }): ReactElement {
  if (s.k === 'e') return <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} data-t={s.t} data-nl={s.nl ? '' : undefined} opacity={s.o} className={s.c} />
  return <path d={s.d} data-s={s.k === 'l' ? 'l' : undefined} data-t={s.t} data-nl={s.k === 'p' && s.nl ? '' : undefined} strokeWidth={s.k === 'l' ? s.w : undefined} opacity={s.o} className={s.c} />
}

export interface RoomProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  room: RoomId
  people?: number
  state?: RoomState
  label?: string
}

/** One isometric room cutaway. Decorative unless given a `label`. */
export function Room({ room, people = 2, state = 'quiet', label, className, ...rest }: RoomProps): ReactElement {
  const def = ROOMS[room]
  const floor = buildPiece(def.floor, 0, 0, 0, { w: 6, d: 6 })
  const built = def.items.map((it) => buildPiece(it.p, it.x, it.y, it.z ?? 0, it.opt))
  const count = Math.max(0, Math.min(people, def.spots.length))
  for (let i = 0; i < count; i++) {
    const sp = def.spots[i]!
    built.push(buildPiece(sp.p, sp.x, sp.y, sp.z ?? 0, sp.opt))
  }
  const flag = state === 'needs' ? buildPiece('flag', def.flagAt[0], def.flagAt[1], def.flagAt[2], { tone: 'g', anim: 'rm-flag-cloth' }) : null
  const walls = built.filter((b) => b.layer === 'wall')
  const rugs = built.filter((b) => b.layer === 'floor')
  const props = sortIso(built.filter((b) => b.layer === 'prop'))

  const baseShapes = mergeShapes([
    ...floor.shapes,
    ...walls.flatMap((b) => b.shapes),
    ...rugs.flatMap((b) => b.shapes),
  ])
  const propShapes = mergeShapes(props.flatMap((b) => b.shapes))
  const flagShapes = flag ? mergeShapes(flag.shapes) : []

  // Merge all contact shadows into one SVG path node for light DOM and zero jank.
  const shadowD = props.flatMap((b) => b.shadow ?? []).map((s) => (s.k === 'e' ? ellPath(s.cx, s.cy, s.rx, s.ry) : s.d)).join('')
  const slabShadow = path3([[0.16, 0.14, -0.46], [6.18, 0.14, -0.46], [6.18, 6.14, -0.46], [0.16, 6.14, -0.46]])
  const [hx, hy] = iso(0, 0, 0)

  return (
    <svg viewBox={ROOM_VIEWBOX} className={className ? `rm-room ${className}` : 'rm-room'} data-room={room} data-state={state} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false" {...rest}>
      <path d={slabShadow} data-t="sh-soft" data-nl="" transform={`translate(${hx} ${hy + 7})`} />
      {baseShapes.map((s, i) => <ShapeEl key={`b${i}`} s={s} />)}
      {shadowD ? <path d={shadowD} data-t="sh" data-nl="" /> : null}
      {propShapes.map((s, i) => <ShapeEl key={`p${i}`} s={s} />)}
      {flagShapes.map((s, i) => <ShapeEl key={`f${i}`} s={s} />)}
    </svg>
  )
}

export interface PieceProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: PieceName
  opt?: PieceOpt
  size?: number
  label?: string
}

/** Standalone preview SVG for a single isometric piece. */
export function Piece({ name, opt, size = 120, label, className, ...rest }: PieceProps): ReactElement {
  const b = buildPiece(name, 0, 0, 0, opt)
  const xs: number[] = [], ys: number[] = []
  const push = (x: number, y: number) => { xs.push(x); ys.push(y) }
  for (const s of [...(b.shadow ?? []), ...b.shapes]) {
    if (s.k === 'e') { push(s.cx - s.rx, s.cy - s.ry); push(s.cx + s.rx, s.cy + s.ry) }
    else for (const hit of s.d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)) push(Number(hit[1]), Number(hit[2]))
  }
  const minX = (xs.length ? Math.min(...xs) : -24) - 8, maxX = (xs.length ? Math.max(...xs) : 24) + 8
  const minY = (ys.length ? Math.min(...ys) : -24) - 8, maxY = (ys.length ? Math.max(...ys) : 24) + 8
  return (
    <svg viewBox={`${Math.round(minX)} ${Math.round(minY)} ${Math.round(maxX - minX)} ${Math.round(maxY - minY)}`} width={size} height={size} className={className ? `rm-room ${className}` : 'rm-room'} data-piece={name} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false" {...rest}>
      {(b.shadow ?? []).map((s, i) => <ShapeEl key={`s${i}`} s={s} />)}
      {b.shapes.map((s, i) => <ShapeEl key={`p${i}`} s={s} />)}
    </svg>
  )
}
