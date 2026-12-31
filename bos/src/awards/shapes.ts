// origin: siso build
// Geometric medal silhouettes, pleated ribbons, laurel sprigs, guilloche ticks and five-band level shields on a 96x96 box.
import type { AwardShapeKind } from './types.ts'

type Pt = readonly [number, number]
const r1 = (v: number) => Math.round(v * 10) / 10

const polar = (rad: number, deg: number, cx = 48, cy = 48): Pt => [
  cx + rad * Math.sin((deg * Math.PI) / 180),
  cy - rad * Math.cos((deg * Math.PI) / 180),
]

function rounded(pts: readonly Pt[], r: number): string {
  let d = ''
  const len = pts.length
  for (let i = 0; i < len; i++) {
    const prev = pts[(i + len - 1) % len]!
    const curr = pts[i]!
    const next = pts[(i + 1) % len]!
    const pull = (to: Pt): Pt => {
      const dx = to[0] - curr[0]
      const dy = to[1] - curr[1]
      const dist = Math.hypot(dx, dy) || 1
      const k = Math.min(r, dist * 0.48) / dist
      return [curr[0] + dx * k, curr[1] + dy * k]
    }
    const a = pull(prev)
    const b = pull(next)
    d += `${i ? 'L' : 'M'}${r1(a[0])} ${r1(a[1])}Q${r1(curr[0])} ${r1(curr[1])} ${r1(b[0])} ${r1(b[1])}`
  }
  return `${d}Z`
}

const poly = (sides: number, rad: number, turn = 0, cx = 48, cy = 48): Pt[] =>
  Array.from({ length: sides }, (_, i) => polar(rad, turn + (i * 360) / sides, cx, cy))

const starburst = (points: number, outR: number, inR: number, cx = 48, cy = 48): Pt[] =>
  Array.from({ length: points * 2 }, (_, i) => polar(i % 2 ? inR : outR, (i * 180) / points, cx, cy))

function scallop(count: number, rad: number, bump: number, cx = 48, cy = 48): string {
  const pts = poly(count, rad, 180 / count, cx, cy)
  return (
    pts
      .map((p, i) => (i ? `A${bump} ${bump} 0 0 1 ${r1(p[0])} ${r1(p[1])}` : `M${r1(p[0])} ${r1(p[1])}`))
      .join('') + `A${bump} ${bump} 0 0 1 ${r1(pts[0]![0])} ${r1(pts[0]![1])}Z`
  )
}

/** All eight physical medal outlines centred at (48, 48). */
export const MEDAL_SHAPES: Record<AwardShapeKind, string> = {
  disc: 'M48 11a37 37 0 1 0 0 74a37 37 0 1 0 0-74Z',
  seal: scallop(14, 34, 8.2),
  shield:
    'M48 10C58 16.5 68 19.2 78 19.5A3.5 3.5 0 0 1 81.5 23V44.5C81.5 64 68 77.2 50.2 84.4A5.8 5.8 0 0 1 45.8 84.4C28 77.2 14.5 64 14.5 44.5V23A3.5 3.5 0 0 1 18 19.5C28 19.2 38 16.5 48 10Z',
  hex: rounded(poly(6, 39), 7.5),
  octagon: rounded(poly(8, 39, 22.5), 5.5),
  rosette: rounded(starburst(12, 39, 32.5), 3.4),
  crest: rounded(
    [
      [18, 13],
      [78, 13],
      [81, 48],
      [48, 84],
      [15, 48],
    ],
    8.5,
  ),
  diamond: rounded(poly(4, 41), 9),
}

/** Visual center adjustment & relief scale per silhouette so every relief breathes inside its bezel. */
export const SHAPE_FIT: Record<AwardShapeKind, { lift: number; room: number; field: number; ring: number; milled?: boolean }> = {
  disc: { lift: 0, room: 0.96, field: 0.81, ring: 0.67, milled: true },
  seal: { lift: 0, room: 0.88, field: 0.78, ring: 0.65 },
  shield: { lift: -1.5, room: 0.9, field: 0.81, ring: 0.68 },
  hex: { lift: 0, room: 0.92, field: 0.8, ring: 0.66 },
  octagon: { lift: 0, room: 0.94, field: 0.81, ring: 0.67, milled: true },
  rosette: { lift: 0, room: 0.86, field: 0.75, ring: 0.62 },
  crest: { lift: -2.5, room: 0.88, field: 0.79, ring: 0.66 },
  diamond: { lift: 0, room: 0.76, field: 0.74, ring: 0.59 },
}

/** Fine reeded/milled coin ticks around a 37px rim for tactile craft. */
export const MILLED_TICKS = (() => {
  let d = ''
  for (let i = 0; i < 36; i++) {
    const a = polar(33.2, i * 10)
    const b = polar(35.8, i * 10)
    d += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`
  }
  return d
})()

/** Subtle concentric engraved sunburst flutes behind the enamel relief. */
export const SUNBURST_FLUTES = (() => {
  let d = ''
  for (let i = 0; i < 16; i++) {
    const a = polar(8, i * 22.5)
    const b = polar(27.5, i * 22.5)
    d += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`
  }
  return d
})()

/** Classic left laurel sprig for ranks, high-band shields and wing medallions (mirror horizontally for right). */
export const LAUREL_LEFT = (() => {
  let d = ''
  for (let i = 0; i < 7; i++) {
    const deg = 196 + i * 17
    const foot = polar(37, deg)
    const tip = polar(44.5, deg + 18)
    const out = polar(47.2, deg + 4)
    const inn = polar(36.2, deg + 15)
    d += `M${r1(foot[0])} ${r1(foot[1])}Q${r1(out[0])} ${r1(out[1])} ${r1(tip[0])} ${r1(tip[1])}Q${r1(inn[0])} ${r1(inn[1])} ${r1(foot[0])} ${r1(foot[1])}Z`
  }
  return d
})()

/** Five-pointed faceted star centred at (cx, cy). */
export const starPath = (cx: number, cy: number, r: number, inner = 0.48) =>
  rounded(
    starburst(5, r, r * inner).map(([x, y]) => [x - 48 + cx, y - 48 + cy] as Pt),
    r * 0.14,
  )

/** Scale transform around the 96x96 box centre. */
export const aboutCenter = (k: number) => `translate(48 48) scale(${k}) translate(-48 -48)`

/** Five distinct shield silhouettes for Level 1..50 (grows richer every ten). */
export const LEVEL_SHIELDS = [
  // Band 0 (1-10): clean chamfered kite shield
  'M48 12C57 17.5 66 20 75 20.5A3 3 0 0 1 78 23.5V46C78 63 65.5 75.2 49.6 82.4A4 4 0 0 1 46.4 82.4C30.5 75.2 18 63 18 46V23.5A3 3 0 0 1 21 20.5C30 20 39 17.5 48 12Z',
  // Band 1 (11-20): notched bronze heater shield
  'M48 10L62 17.5H77A3.5 3.5 0 0 1 80.5 21V31L77 35V46C77 63.5 65 76.2 49.8 83.4A4.2 4.2 0 0 1 46.2 83.4C31 76.2 19 63.5 19 46V35L15.5 31V21A3.5 3.5 0 0 1 19 17.5H34Z',
  // Band 2 (21-30): scalloped silver crest shield
  'M48 9C55 15.5 63.5 18 71.5 16L79.5 19A3.5 3.5 0 0 1 82 22.4V44C82 63.5 68 77.2 50 85A4.6 4.6 0 0 1 46 85C28 77.2 14 63.5 14 44V22.4A3.5 3.5 0 0 1 16.5 19L24.5 16C32.5 18 41 15.5 48 9Z',
  // Band 3 (31-40): peaked regal gold shield
  'M48 7.5C53 13 60 16.5 69 16L79 13.5A3 3 0 0 1 82.8 16.4V45C82.8 64.5 68.5 78.2 50.2 86.4A5 5 0 0 1 45.8 86.4C27.5 78.2 13.2 64.5 13.2 45V16.4A3 3 0 0 1 17 13.5L27 16C36 16.5 43 13 48 7.5Z',
  // Band 4 (41-50): sovereign crowned paladin crest
  'M48 6L55 14.5L67 16L80 11.5A3 3 0 0 1 84 14.3V44C84 64.2 69.2 78.6 50.4 87.2A5.2 5.2 0 0 1 45.6 87.2C26.8 78.6 12 64.2 12 44V14.3A3 3 0 0 1 16 11.5L29 16L41 14.5Z',
] as const

/** Graceful sculpted wing tab for ribboned / winged medals & band-4 shields. */
export const WING_LEFT =
  'M26 37C17 31 9 28 5 30C6 36 12 41 21 43C13 44 8 46 7 49C10 53 16 54 24 52C17 55 14 58 14 61C19 63 26 61 32 56Z'

/** Compact outer circular ring path for progress gauges around medals. */
export const PROGRESS_RING = 'M48 4A44 44 0 1 1 47.9 4Z'
export const PROGRESS_RING_WIDE = 'M48 3A45 45 0 1 1 47.9 3Z'
