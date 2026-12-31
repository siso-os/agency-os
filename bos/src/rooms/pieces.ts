// origin: siso build
// Isometric piece library: 62 architectural, office, retail, warehouse, studio, and figure pieces as data.

import { box, cyl, ell3, faceX, faceY, flat, gridLines, hbox, isoRing, line3, lines3, mirrorShapes, poly3, shadowAt, type Bounds, type IsoShape, type Tone } from './iso.ts'

export type PieceLayer = 'floor' | 'wall' | 'prop'
export interface PieceOut { bounds: Bounds; layer: PieceLayer; shadow?: IsoShape[]; shapes: IsoShape[] }
export interface PieceOpt { w?: number; d?: number; h?: number; flip?: boolean; tone?: 'a' | 'g' | 'p' | 's' | 'i' | 'ok'; anim?: string }
export type PieceFn = (x: number, y: number, z: number, opt?: PieceOpt) => PieceOut

const P = poly3, F = flat, FY = faceY, FX = faceX, L = line3, LS = lines3, E = ell3, B = hbox, C = cyl, R = isoRing
const mk = (x: number, y: number, z: number, w: number, d: number, h: number, shapes: IsoShape[], layer: PieceLayer = 'prop', shadow?: IsoShape[]): PieceOut => ({ bounds: [x, y, z, x + w, y + d, z + h], layer, shadow, shapes })
const prop = (x: number, y: number, z: number, w: number, d: number, h: number, shapes: IsoShape[], noSh = false) => mk(x, y, z, w, d, h, shapes, 'prop', noSh ? undefined : [shadowAt(x, y, w, d, z)])
const wall = (x: number, y: number, z: number, w: number, d: number, h: number, shapes: IsoShape[]) => mk(x, y, z, w, d, h, shapes, 'wall')
const flr = (x: number, y: number, z: number, w: number, d: number, shapes: IsoShape[]) => mk(x, y, z, w, d, 0.01, shapes, 'floor')
const an = (s: IsoShape[], c?: string): IsoShape[] => (c ? s.map((it) => ({ ...it, c })) : s)

const fl = (top: Tone, seam: Tone, step: number, o: number): PieceFn => (x, y, z, opt) => {
  const w = opt?.w ?? 6, d = opt?.d ?? 6
  return flr(x, y, z, w, d, [...box(x, y, -0.45, w, d, 0.45, top, 's-l', 's-r'), gridLines(x, y, w, d, step, seam, o)])
}

const tbl = (x: number, y: number, z: number, w: number, d: number, h: number, top: 'p' | 'g' | 'a' | 's'): IsoShape[] => [
  LS([[[x + 0.1, y + 0.1, z], [x + 0.1, y + 0.1, z + h - 0.12]], [[x + w - 0.1, y + 0.1, z], [x + w - 0.1, y + 0.1, z + h - 0.12]], [[x + 0.1, y + d - 0.1, z], [x + 0.1, y + d - 0.1, z + h - 0.12]], [[x + w - 0.1, y + d - 0.1, z], [x + w - 0.1, y + d - 0.1, z + h - 0.12]]], 'i-r', 2.2),
  ...B(x, y, z + h - 0.14, w, d, 0.14, top),
]

const scr = (x: number, y: number, z: number, w = 0.74, c?: string): IsoShape[] => [
  L([[x + w * 0.5, y + 0.04, z], [x + w * 0.5, y + 0.04, z + 0.24]], 'i-r', 2.8),
  ...B(x, y - 0.02, z + 0.22, w, 0.08, 0.5, 'i'),
  FY(x + 0.05, y + 0.06, z + 0.27, w - 0.1, 0.4, 'scr', undefined, c, true),
]

const raw = {
  // Floors & architecture (11)
  floorWood: fl('g-soft', 'g-deep', 2, 0.22),
  floorTile: fl('p-top', 's-r', 2, 0.2),
  floorConcrete: fl('s-top', 's-r', 2, 0.2),
  floorCarpet: fl('a-soft', 'a-deep', 3, 0.15),
  wallBackLeft: (x, y, z, opt) => {
    const d = opt?.d ?? 6, h = opt?.h ?? 2.35
    return wall(x, y, z, 0.22, d, h, [...box(-0.22, y - 0.22, z, 0.22, d + 0.22, h, 'w-top', 'w-l', 'w-l'), FX(0, y, z, d, 0.14, 's-l', 0.45, undefined, true)])
  },
  wallBackRight: (x, y, z, opt) => {
    const w = opt?.w ?? 6, h = opt?.h ?? 2.35
    return wall(x, y, z, w, 0.22, h, [...box(x - 0.22, -0.22, z, w + 0.22, 0.22, h, 'w-top', 'w-r', 'p-r'), FY(x, 0, z, w, 0.14, 's-r', 0.35, undefined, true)])
  },
  glassWall: (x, y, z, opt) => {
    const w = opt?.w ?? 2.2, h = opt?.h ?? 2.05
    return prop(x, y, z, w, 0.12, h, [...B(x, y, z, w, 0.12, 0.09, 'i'), FY(x + 0.08, y + 0.06, z + 0.09, w - 0.16, h - 0.17, 'glass'), L([[x + 0.35, y + 0.06, z + 0.3], [x + 0.85, y + 0.06, z + h - 0.22]], 'scr-hi', 2, 0.55), ...B(x, y, z + h - 0.08, w, 0.12, 0.08, 'i')], true)
  },
  door: (x, y, z, opt) => {
    const w = opt?.w ?? 1.0, h = opt?.h ?? 1.95
    return wall(x, y, z, w, 0.12, h, [FY(x, y + 0.02, z, w, h, 'g-deep'), FY(x + 0.09, y + 0.04, z, w - 0.18, h - 0.09, 'g-l'), E(x + w - 0.22, y + 0.06, z + h * 0.45, 2.2, 2.2, 'g-top')])
  },
  window: (x, y, z, opt) => {
    const w = opt?.w ?? 1.7, h = opt?.h ?? 1.1
    return wall(x, y, z + 0.85, w, 0.14, h, [...B(x, y, z + 0.8, w, 0.12, 0.09, 'p'), FY(x + 0.08, y + 0.05, z + 0.89, w - 0.16, h, 'glass'), LS([[[x + w * 0.5, y + 0.05, z + 0.89], [x + w * 0.5, y + 0.05, z + 0.89 + h]], [[x + 0.22, y + 0.06, z + 1.1], [x + 0.56, y + 0.06, z + 0.89 + h - 0.18]]], 'scr-hi', 1.7, 0.65)])
  },
  shopWindow: (x, y, z, opt) => {
    const w = opt?.w ?? 2.6, h = opt?.h ?? 1.5
    return wall(x, y, z, w, 0.18, h + 0.55, [...B(x, y, z, w, 0.14, 0.42, 'a'), FY(x + 0.1, y + 0.06, z + 0.42, w - 0.2, h, 'glass'), L([[x + 0.35, y + 0.07, z + 0.68], [x + 0.9, y + 0.07, z + h + 0.18]], 'scr-hi', 2.2, 0.6), ...B(x - 0.04, y + 0.02, z + h + 0.34, w + 0.08, 0.34, 0.22, 'a'), LS([0.36, 0.96, 1.56, 2.16].map((o) => [[x + o, y + 0.36, z + h + 0.34], [x + o, y + 0.36, z + h + 0.56]]), 'scr-hi', 2, 0.45)])
  },
  lowDivider: (x, y, z, opt) => prop(x, y, z, opt?.w ?? 1.8, opt?.d ?? 0.14, 0.95, B(x, y, z, opt?.w ?? 1.8, opt?.d ?? 0.14, 0.95, opt?.tone ?? 'a')),

  // Soft furnishings & decor (8)
  rug: (x, y, z, opt) => {
    const w = opt?.w ?? 2.4, d = opt?.d ?? 1.8
    return flr(x, y, z, w, d, [F(x, y, z + 0.02, w, d, opt?.tone === 'g' ? 'g-mid' : 'a-soft'), F(x + 0.2, y + 0.2, z + 0.025, w - 0.4, d - 0.4, opt?.tone === 'g' ? 'g-soft' : 'a-top', 0.55, undefined, true)])
  },
  rugRound: (x, y, z, opt) => {
    const r = (opt?.w ?? 2.0) * 0.5
    return flr(x, y, z, r * 2, r * 2, [E(x + r, y + r, z + 0.02, r * 26, r * 13, opt?.tone === 'g' ? 'g-mid' : 'a-soft'), E(x + r, y + r, z + 0.025, r * 18.5, r * 9.2, 'p-top', 0.45, undefined, true)])
  },
  plant: (x, y, z) => prop(x, y, z, 0.56, 0.56, 0.92, [...C(x + 0.28, y + 0.28, z, 0.19, 0.36, 'g-deep', 'g-l', 'g-r'), E(x + 0.28, y + 0.28, z + 0.54, 10.8, 7.6, 'ok-r'), E(x + 0.21, y + 0.24, z + 0.72, 9, 6.4, 'ok-l'), E(x + 0.33, y + 0.2, z + 0.78, 6.4, 4.8, 'ok-top', undefined, undefined, true)]),
  plantTall: (x, y, z) => prop(x, y, z, 0.62, 0.62, 1.72, [...C(x + 0.31, y + 0.31, z, 0.22, 0.46, 'g-deep', 'p-l', 'p-r'), L([[x + 0.31, y + 0.31, z + 0.42], [x + 0.31, y + 0.31, z + 1.15]], 'g-deep', 2.4), E(x + 0.36, y + 0.3, z + 1.05, 11, 7.5, 'ok-r'), E(x + 0.23, y + 0.28, z + 1.3, 11.5, 7.8, 'ok-l'), E(x + 0.31, y + 0.24, z + 1.5, 8.8, 6, 'ok-top', undefined, undefined, true)]),
  plantBed: (x, y, z, opt) => {
    const w = opt?.w ?? 1.8, d = opt?.d ?? 0.65
    return prop(x, y, z, w, d, 0.85, [...B(x, y, z, w, d, 0.48, 'g'), F(x + 0.08, y + 0.08, z + 0.48, w - 0.16, d - 0.16, 'g-deep', undefined, undefined, true), E(x + w * 0.24, y + d * 0.5, z + 0.64, 11, 7, 'ok-l'), E(x + w * 0.5, y + d * 0.48, z + 0.72, 12, 7.5, 'ok-top'), E(x + w * 0.76, y + d * 0.5, z + 0.62, 10, 6.5, 'ok-r')])
  },
  lamp: (x, y, z) => prop(x, y, z, 0.48, 0.48, 1.82, [E(x + 0.24, y + 0.24, z + 0.01, 32, 16, 'lamp', undefined, 'rm-lamp-pool', true), ...C(x + 0.24, y + 0.24, z, 0.17, 0.07, 'i-top', 'i-l', 'i-r'), L([[x + 0.24, y + 0.24, z + 0.07], [x + 0.24, y + 0.24, z + 1.38]], 'i-r', 2.1), ...C(x + 0.24, y + 0.24, z + 1.32, 0.25, 0.38, 'g-top', 'g-l', 'g-r', 'rm-lamp-shade')], true),
  lampDesk: (x, y, z) => prop(x, y, z, 0.38, 0.38, 0.66, [...C(x + 0.14, y + 0.14, z, 0.12, 0.05, 'i-top', 'i-l', 'i-r'), L([[x + 0.14, y + 0.14, z + 0.05], [x + 0.08, y + 0.08, z + 0.38], [x + 0.32, y + 0.32, z + 0.56]], 'i-r', 2), ...C(x + 0.34, y + 0.34, z + 0.46, 0.11, 0.12, 'g-top', 'g-l', 'g-r', 'rm-lamp-shade')], true),
  flag: (x, y, z, opt) => prop(x, y, z, 0.5, 0.3, 1.75, [...C(x + 0.14, y + 0.14, z, 0.12, 0.08, 'i-top', 'i-l', 'i-r'), L([[x + 0.14, y + 0.14, z + 0.08], [x + 0.14, y + 0.14, z + 1.68]], 'i-r', 2.2), P([[x + 0.14, y + 0.14, z + 1.1], [x + 1.05, y + 0.14, z + 1.36], [x + 0.14, y + 0.14, z + 1.66]], opt?.tone === 'a' ? 'a-l' : 'warn', undefined, opt?.anim ?? 'rm-flag-cloth')], true),

  // Desks, tables & seating (10)
  deskOne: (x, y, z, opt) => prop(x, y, z, 1.65, 0.9, 1.45, [...tbl(x, y, z, 1.65, 0.9, 0.72, 'g'), ...scr(x + 0.46, y + 0.2, z + 0.72, 0.76, opt?.anim), F(x + 0.5, y + 0.46, z + 0.73, 0.62, 0.26, 'p-r', 0.85)]),
  deskTwo: (x, y, z, opt) => prop(x, y, z, 2.0, 0.96, 1.48, [...tbl(x, y, z, 2.0, 0.96, 0.72, 'g'), ...scr(x + 0.18, y + 0.2, z + 0.72, 0.74, opt?.anim), ...scr(x + 1.04, y + 0.2, z + 0.72, 0.74, opt?.anim), F(x + 0.6, y + 0.52, z + 0.73, 0.78, 0.24, 'i-top', 0.75)]),
  deskPlain: (x, y, z, opt) => prop(x, y, z, opt?.w ?? 1.5, opt?.d ?? 0.82, 0.74, tbl(x, y, z, opt?.w ?? 1.5, opt?.d ?? 0.82, 0.72, opt?.tone === 'p' ? 'p' : 'g')),
  meetingTable: (x, y, z, opt) => {
    const w = opt?.w ?? 2.4, d = opt?.d ?? 1.25
    return prop(x, y, z, w, d, 0.78, [...tbl(x, y, z, w, d, 0.74, 'g'), F(x + 0.35, y + 0.48, z + 0.75, w - 0.7, 0.28, 'i-top', 0.48, undefined, true)])
  },
  workbench: (x, y, z) => prop(x, y, z, 2.0, 0.9, 1.08, [...B(x, y, z + 0.2, 2.0, 0.85, 0.08, 's'), ...tbl(x, y, z, 2.0, 0.9, 0.82, 'g'), ...B(x + 0.2, y + 0.25, z + 0.82, 0.36, 0.32, 0.22, 'i'), ...B(x + 1.38, y + 0.28, z + 0.82, 0.42, 0.32, 0.26, 'a')]),
  chair: (x, y, z, opt) => prop(x, y, z, 0.56, 0.56, 0.96, [LS([[[x + 0.28, y + 0.28, z], [x + 0.28, y + 0.28, z + 0.44]], [[x + 0.08, y + 0.28, z + 0.04], [x + 0.48, y + 0.28, z + 0.04]]], 'i-r', 2), ...B(x + 0.04, y + 0.04, z + 0.42, 0.48, 0.48, 0.1, opt?.tone === 'a' ? 'a' : 'i'), ...B(x + 0.04, y + 0.04, z + 0.52, 0.48, 0.1, 0.42, opt?.tone === 'a' ? 'a' : 'i')]),
  chairLounge: (x, y, z, opt) => {
    const t = opt?.tone === 'g' ? 'g' : 'a'
    return prop(x, y, z, 0.86, 0.82, 0.84, [...B(x, y, z + 0.08, 0.86, 0.82, 0.34, t), ...B(x, y, z + 0.42, 0.86, 0.2, 0.42, t), ...B(x, y + 0.2, z + 0.42, 0.14, 0.62, 0.22, t), ...B(x + 0.72, y + 0.2, z + 0.42, 0.14, 0.62, 0.22, t)])
  },
  stool: (x, y, z) => prop(x, y, z, 0.44, 0.44, 0.68, [LS([[[x + 0.1, y + 0.1, z], [x + 0.18, y + 0.18, z + 0.58]], [[x + 0.34, y + 0.1, z], [x + 0.26, y + 0.18, z + 0.58]], [[x + 0.1, y + 0.34, z], [x + 0.18, y + 0.26, z + 0.58]]], 'i-r', 1.8), ...C(x + 0.22, y + 0.22, z + 0.54, 0.19, 0.11, 'g-top', 'g-l', 'g-r')]),
  sofa: (x, y, z, opt) => {
    const t = opt?.tone === 'g' ? 'g' : 'a'
    return prop(x, y, z, 1.9, 0.86, 0.88, [...B(x, y, z + 0.08, 1.9, 0.86, 0.34, t), ...B(x, y, z + 0.42, 1.9, 0.22, 0.46, t), ...B(x, y + 0.22, z + 0.42, 0.16, 0.64, 0.24, t, { noRight: true }), ...B(x + 1.74, y + 0.22, z + 0.42, 0.16, 0.64, 0.24, t), L([[x + 0.95, y + 0.24, z + 0.43], [x + 0.95, y + 0.84, z + 0.43]], 'a-deep', 1, 0.5)])
  },
  counterTill: (x, y, z, opt) => prop(x, y, z, 2.0, 0.86, 1.38, [...B(x, y, z, 2.0, 0.86, 0.92, 'p'), ...B(x - 0.03, y - 0.02, z + 0.92, 2.06, 0.9, 0.08, 'g'), ...B(x + 0.68, y + 0.2, z + 1.0, 0.56, 0.42, 0.16, 'i'), FY(x + 0.72, y + 0.26, z + 1.16, 0.48, 0.32, 'scr', undefined, opt?.anim), ...B(x + 1.42, y + 0.34, z + 1.0, 0.26, 0.2, 0.12, 'a')]),

  // Storage & warehouse (10)
  shelfEmpty: (x, y, z) => prop(x, y, z, 1.7, 0.66, 1.95, [LS([[[x + 0.06, y + 0.06, z], [x + 0.06, y + 0.06, z + 1.9]], [[x + 1.64, y + 0.06, z], [x + 1.64, y + 0.06, z + 1.9]], [[x + 0.06, y + 0.6, z], [x + 0.06, y + 0.6, z + 1.9]], [[x + 1.64, y + 0.6, z], [x + 1.64, y + 0.6, z + 1.9]]], 'i-r', 2), ...B(x, y, z + 0.22, 1.7, 0.66, 0.07, 's'), ...B(x, y, z + 0.96, 1.7, 0.66, 0.07, 's'), ...B(x, y, z + 1.7, 1.7, 0.66, 0.07, 's')]),
  shelfFull: (x, y, z) => prop(x, y, z, 1.7, 0.66, 1.95, [LS([[[x + 0.06, y + 0.06, z], [x + 0.06, y + 0.06, z + 1.9]], [[x + 1.64, y + 0.06, z], [x + 1.64, y + 0.06, z + 1.9]]], 'i-r', 2), ...B(x, y, z + 0.22, 1.7, 0.66, 0.07, 's'), ...B(x + 0.14, y + 0.1, z + 0.29, 0.64, 0.46, 0.46, 'g'), ...B(x + 0.88, y + 0.12, z + 0.29, 0.58, 0.44, 0.36, 'a'), ...B(x, y, z + 0.96, 1.7, 0.66, 0.07, 's'), ...B(x + 0.22, y + 0.1, z + 1.03, 0.56, 0.44, 0.44, 'a'), ...B(x + 0.88, y + 0.1, z + 1.03, 0.64, 0.46, 0.4, 'g'), ...B(x, y, z + 1.7, 1.7, 0.66, 0.07, 's')]),
  crate: (x, y, z) => prop(x, y, z, 0.78, 0.72, 0.64, [...B(x, y, z, 0.78, 0.72, 0.64, 'g'), LS([[[x, y + 0.72, z + 0.24], [x + 0.78, y + 0.72, z + 0.24]], [[x, y + 0.72, z + 0.44], [x + 0.78, y + 0.72, z + 0.44]]], 'g-deep', 1.1, 0.5)]),
  parcels: (x, y, z) => prop(x, y, z, 1.05, 0.86, 0.78, [...B(x, y + 0.12, z, 0.58, 0.54, 0.46, 'g'), F(x + 0.22, y + 0.12, z + 0.46, 0.14, 0.54, 'p-top', 0.85, undefined, true), ...B(x + 0.52, y, z, 0.48, 0.46, 0.36, 'g'), ...B(x + 0.14, y + 0.2, z + 0.46, 0.38, 0.34, 0.3, 'a')]),
  trolley: (x, y, z, opt) => prop(x, y, z, 1.15, 0.72, 1.05, an([R(x + 0.22, y + 0.68, z + 0.16, 0.15, 'i-r', 'x'), R(x + 0.88, y + 0.68, z + 0.16, 0.15, 'i-r', 'x'), ...B(x + 0.06, y + 0.08, z + 0.18, 0.98, 0.56, 0.1, 's'), L([[x + 0.12, y + 0.12, z + 0.28], [x + 0.12, y + 0.12, z + 1.02], [x + 0.12, y + 0.6, z + 1.02], [x + 0.12, y + 0.6, z + 0.28]], 'i-r', 2.1), ...B(x + 0.3, y + 0.14, z + 0.28, 0.64, 0.44, 0.44, 'g')], opt?.anim)),
  pallet: (x, y, z) => prop(x, y, z, 1.35, 1.05, 0.96, [...B(x, y, z, 1.35, 1.05, 0.16, 'g'), ...B(x + 0.08, y + 0.08, z + 0.16, 0.58, 0.46, 0.46, 'g'), ...B(x + 0.7, y + 0.08, z + 0.16, 0.56, 0.46, 0.42, 'a'), ...B(x + 0.22, y + 0.18, z + 0.62, 0.5, 0.4, 0.32, 'p')]),
  van: (x, y, z) => prop(x, y, z, 2.3, 1.08, 1.4, [R(x + 0.48, y + 1.04, z + 0.24, 0.22, 'i-r', 'x'), R(x + 1.82, y + 1.04, z + 0.24, 0.22, 'i-r', 'x'), ...B(x, y + 0.06, z + 0.24, 1.48, 0.96, 1.12, 'p'), FY(x + 0.12, y + 1.02, z + 0.66, 1.26, 0.18, 'a-l', undefined, undefined, true), ...B(x + 1.48, y + 0.08, z + 0.24, 0.76, 0.92, 0.72, 'a'), F(x + 1.56, y + 0.16, z + 0.96, 0.52, 0.74, 'glass'), P([[x + 1.52, y + 1.0, z + 0.58], [x + 2.02, y + 1.0, z + 0.58], [x + 1.92, y + 1.0, z + 0.88], [x + 1.52, y + 1.0, z + 0.88]], 'glass'), E(x + 2.24, y + 0.72, z + 0.44, 3.2, 2.2, 'g-top')]),
  safe: (x, y, z) => prop(x, y, z, 0.92, 0.82, 1.15, [...B(x, y, z, 0.92, 0.82, 1.15, 'i'), FY(x + 0.1, y + 0.82, z + 0.12, 0.72, 0.91, 'i-top', 0.42), R(x + 0.46, y + 0.83, z + 0.58, 0.16, 'g-top', 'x'), E(x + 0.46, y + 0.84, z + 0.58, 2.2, 2.2, 'i-r', undefined, undefined, true)]),
  filingCabinet: (x, y, z) => prop(x, y, z, 0.78, 0.66, 1.38, [...B(x, y, z, 0.78, 0.66, 1.38, 's'), LS([[[x + 0.08, y + 0.66, z + 0.46], [x + 0.7, y + 0.66, z + 0.46]], [[x + 0.08, y + 0.66, z + 0.92], [x + 0.7, y + 0.66, z + 0.92]]], 'i-r', 0.9, 0.5), LS([0.24, 0.7, 1.15].map((h) => [[x + 0.3, y + 0.66, z + h], [x + 0.48, y + 0.66, z + h]]), 'i-r', 2)]),
  clothesRail: (x, y, z) => prop(x, y, z, 1.5, 0.54, 1.72, [L([[x + 0.08, y + 0.27, z], [x + 0.08, y + 0.27, z + 1.65], [x + 1.42, y + 0.27, z + 1.65], [x + 1.42, y + 0.27, z]], 'i-r', 2), ...B(x + 0.24, y + 0.14, z + 0.66, 0.24, 0.24, 0.84, 'a'), ...B(x + 0.58, y + 0.14, z + 0.56, 0.26, 0.24, 0.94, 'p'), ...B(x + 0.94, y + 0.14, z + 0.72, 0.26, 0.24, 0.78, 'g')]),

  // Tech, studio & office equipment (15)
  coffeeMachine: (x, y, z, opt) => prop(x, y, z, 0.95, 0.68, 1.28, [...B(x, y, z, 0.95, 0.68, 0.72, 'g'), ...B(x + 0.14, y + 0.1, z + 0.72, 0.54, 0.44, 0.5, 'i'), ...B(x + 0.22, y + 0.48, z + 0.92, 0.36, 0.14, 0.09, 's'), ...C(x + 0.74, y + 0.36, z + 0.72, 0.1, 0.16, 'p-top', 'p-l', 'p-r'), E(x + 0.74, y + 0.36, z + 1.08, 3.6, 2.2, 'scr-hi', 0.65, opt?.anim, true)]),
  serverRack: (x, y, z, opt) => prop(x, y, z, 0.84, 0.72, 1.98, [...B(x, y, z, 0.84, 0.72, 1.98, 'i'), LS([0.4, 0.8, 1.2, 1.6].map((h) => [[x + 0.14, y + 0.72, z + h], [x + 0.7, y + 0.72, z + h]]), 's-top', 1.4, 0.45), E(x + 0.64, y + 0.73, z + 1.78, 2.5, 2.5, 'ok-top', undefined, opt?.anim ?? 'rm-anim-blink', true), E(x + 0.48, y + 0.73, z + 1.78, 2.1, 2.1, 'a-l', undefined, undefined, true)]),
  cameraTripod: (x, y, z, opt) => prop(x, y, z, 0.68, 0.66, 1.55, [LS([[[x + 0.33, y + 0.33, z + 1.1], [x + 0.06, y + 0.56, z]], [[x + 0.33, y + 0.33, z + 1.1], [x + 0.6, y + 0.56, z]], [[x + 0.33, y + 0.33, z + 1.1], [x + 0.33, y + 0.08, z]]], 'i-r', 1.8), ...B(x + 0.14, y + 0.16, z + 1.1, 0.42, 0.32, 0.3, 'i'), R(x + 0.58, y + 0.32, z + 1.25, 0.1, 'a-l', 'y'), E(x + 0.24, y + 0.49, z + 1.32, 2.4, 2.4, 'crit', undefined, opt?.anim, true)]),
  ringLight: (x, y, z, opt) => prop(x, y, z, 0.56, 0.56, 1.9, [E(x + 0.28, y + 0.28, z + 0.01, 26, 13, 'lamp', undefined, 'rm-lamp-pool', true), LS([[[x + 0.28, y + 0.28, z + 1.05], [x + 0.06, y + 0.46, z]], [[x + 0.28, y + 0.28, z + 1.05], [x + 0.5, y + 0.46, z]], [[x + 0.28, y + 0.28, z + 0.05], [x + 0.28, y + 0.28, z + 1.32]]], 'i-r', 1.8), R(x + 0.28, y + 0.28, z + 1.62, 0.29, 'g-top', 'x', { fill: false, w: 3.0, c: opt?.anim })], true),
  studioBackdrop: (x, y, z) => wall(x, y, z, 2.5, 0.65, 2.05, [LS([[[x + 0.08, y + 0.12, z], [x + 0.08, y + 0.12, z + 2.0]], [[x + 2.42, y + 0.12, z], [x + 2.42, y + 0.12, z + 2.0]]], 'i-r', 2), FY(x + 0.1, y + 0.14, z + 0.02, 2.3, 1.96, 'a-soft'), F(x + 0.1, y + 0.14, z + 0.02, 2.3, 0.58, 'a-top', 0.55, undefined, true)]),
  microphone: (x, y, z) => prop(x, y, z, 0.44, 0.44, 1.48, [...C(x + 0.22, y + 0.22, z, 0.14, 0.06, 'i-top', 'i-l', 'i-r'), L([[x + 0.22, y + 0.22, z + 0.06], [x + 0.22, y + 0.22, z + 1.18]], 'i-r', 1.8), ...C(x + 0.22, y + 0.22, z + 1.14, 0.08, 0.28, 'i-top', 'i-l', 'i-r'), R(x + 0.34, y + 0.28, z + 1.28, 0.11, 'a-l', 'x')]),
  headsetStand: (x, y, z) => prop(x, y, z, 0.46, 0.46, 0.94, [...C(x + 0.23, y + 0.23, z, 0.14, 0.05, 'p-top', 'p-l', 'p-r'), LS([[[x + 0.23, y + 0.23, z + 0.05], [x + 0.23, y + 0.23, z + 0.8]], [[x + 0.11, y + 0.23, z + 0.62], [x + 0.14, y + 0.23, z + 0.8], [x + 0.32, y + 0.23, z + 0.8], [x + 0.35, y + 0.23, z + 0.62]]], 'i-r', 2.2), ...B(x + 0.07, y + 0.17, z + 0.54, 0.09, 0.12, 0.16, 'a'), ...B(x + 0.3, y + 0.17, z + 0.54, 0.09, 0.12, 0.16, 'a')]),
  phoneBooth: (x, y, z, opt) => prop(x, y, z, 1.15, 1.05, 2.05, [...B(x, y, z, 1.15, 1.05, 2.05, 'a'), FY(x + 0.16, y + 1.05, z + 0.18, 0.83, 1.67, 'glass'), L([[x + 0.86, y + 1.05, z + 0.9], [x + 0.86, y + 1.05, z + 1.12]], 'g-top', 2), E(x + 0.56, y + 0.52, z + 2.08, 3.8, 2.2, 'g-top', undefined, opt?.anim, true)]),
  whiteboard: (x, y, z) => wall(x, y, z + 0.75, 1.85, 0.12, 1.2, [...B(x, y, z + 0.75, 1.85, 0.08, 1.2, 'p'), FY(x + 0.2, y + 0.09, z + 1.38, 0.34, 0.34, 'g-top', undefined, undefined, true), FY(x + 0.68, y + 0.09, z + 1.38, 0.34, 0.34, 'a-top', undefined, undefined, true), FY(x + 1.18, y + 0.09, z + 1.18, 0.38, 0.36, 'ok-top', undefined, undefined, true), LS([[[x + 0.22, y + 0.09, z + 1.06], [x + 0.96, y + 0.09, z + 1.06]], [[x + 0.24, y + 0.11, z + 0.78], [x + 1.62, y + 0.11, z + 0.78]]], 'i-top', 1.5, 0.48)]),
  wallScreen: (x, y, z, opt) => wall(x, y, z + 0.85, 2.0, 0.12, 1.18, [...B(x, y, z + 0.85, 2.0, 0.1, 1.18, 'i'), FY(x + 0.08, y + 0.11, z + 0.93, 1.84, 1.02, 'scr', undefined, opt?.anim, true), LS([[[x + 0.28, y + 0.12, z + 1.16], [x + 0.28, y + 0.12, z + 1.46]], [[x + 0.66, y + 0.12, z + 1.16], [x + 0.66, y + 0.12, z + 1.66]], [[x + 1.04, y + 0.12, z + 1.16], [x + 1.04, y + 0.12, z + 1.54]]], 'scr-hi', 3, 0.85), L([[x + 1.42, y + 0.12, z + 1.16], [x + 1.42, y + 0.12, z + 1.82]], 'g-top', 3)]),
  printer: (x, y, z, opt) => prop(x, y, z, 0.96, 0.82, 1.04, [...B(x, y, z, 0.96, 0.82, 0.56, 'p'), ...B(x + 0.06, y + 0.06, z + 0.56, 0.84, 0.68, 0.36, 's'), P([[x + 0.26, y + 0.72, z + 0.52], [x + 0.68, y + 0.72, z + 0.52], [x + 0.68, y + 0.98, z + 0.44], [x + 0.26, y + 0.98, z + 0.44]], 'p-top', undefined, opt?.anim), E(x + 0.74, y + 0.74, z + 0.82, 2.2, 2.2, 'ok-top', undefined, undefined, true)]),
  dressingTable: (x, y, z) => prop(x, y, z, 1.45, 0.68, 1.62, [...tbl(x, y, z, 1.45, 0.68, 0.72, 'p'), ...B(x + 0.24, y + 0.06, z + 0.72, 0.96, 0.1, 0.86, 'g'), FY(x + 0.34, y + 0.16, z + 0.82, 0.76, 0.66, 'glass'), ...C(x + 0.22, y + 0.4, z + 0.72, 0.08, 0.2, 'a-top', 'a-l', 'a-r')]),
  kitchen: (x, y, z) => prop(x, y, z, 2.4, 0.82, 1.38, [...B(x, y, z, 2.4, 0.82, 0.86, 'p'), ...B(x - 0.02, y - 0.02, z + 0.86, 2.44, 0.86, 0.08, 's'), F(x + 0.24, y + 0.18, z + 0.95, 0.62, 0.44, 'i-l'), L([[x + 0.55, y + 0.14, z + 0.94], [x + 0.55, y + 0.14, z + 1.24], [x + 0.55, y + 0.34, z + 1.24]], 'i-r', 2), E(x + 1.56, y + 0.32, z + 0.95, 4.5, 2.4, 'i-r'), E(x + 1.98, y + 0.32, z + 0.95, 4.5, 2.4, 'i-r')]),
  bicycle: (x, y, z) => prop(x, y, z, 1.38, 0.44, 0.98, [R(x + 0.26, y + 0.22, z + 0.28, 0.24, 'i-r', 'x', { fill: false, w: 1.7 }), R(x + 1.08, y + 0.22, z + 0.28, 0.24, 'i-r', 'x', { fill: false, w: 1.7 }), L([[x + 0.26, y + 0.22, z + 0.28], [x + 0.64, y + 0.22, z + 0.32], [x + 0.92, y + 0.22, z + 0.68], [x + 0.48, y + 0.22, z + 0.68], [x + 0.26, y + 0.22, z + 0.28]], 'a-l', 1.9), LS([[[x + 1.08, y + 0.22, z + 0.28], [x + 0.88, y + 0.22, z + 0.88], [x + 0.78, y + 0.14, z + 0.9]], [[x + 0.44, y + 0.22, z + 0.72], [x + 0.56, y + 0.22, z + 0.72]]], 'i-r', 1.8)]),
  calendarBoard: (x, y, z) => wall(x, y, z + 0.82, 1.4, 0.12, 1.12, [...B(x, y, z + 0.82, 1.4, 0.08, 1.12, 'p'), FY(x + 0.08, y + 0.09, z + 1.62, 1.24, 0.26, 'a-l', undefined, undefined, true), FY(x + 0.56, y + 0.09, z + 1.16, 0.28, 0.26, 'g-top', undefined, undefined, true), L([[x + 0.22, y + 0.09, z + 1.0], [x + 1.18, y + 0.09, z + 1.0]], 'i-top', 1.2, 0.4)]),

  // Props & details (4)
  bin: (x, y, z) => prop(x, y, z, 0.4, 0.4, 0.54, C(x + 0.2, y + 0.2, z, 0.16, 0.5, 'i-top', 's-l', 's-r')),
  displayTable: (x, y, z) => prop(x, y, z, 1.35, 0.92, 1.02, [...B(x, y, z, 1.35, 0.92, 0.62, 'p'), ...B(x + 0.2, y + 0.18, z + 0.62, 0.94, 0.54, 0.22, 'g'), ...C(x + 0.42, y + 0.44, z + 0.84, 0.1, 0.2, 'a-top', 'a-l', 'a-r'), ...B(x + 0.72, y + 0.34, z + 0.84, 0.26, 0.22, 0.18, 'g')]),
  boxOpen: (x, y, z) => prop(x, y, z, 0.62, 0.56, 0.52, [...B(x, y, z, 0.62, 0.56, 0.42, 'g'), F(x + 0.06, y + 0.06, z + 0.42, 0.5, 0.44, 'g-deep', undefined, undefined, true), P([[x, y, z + 0.42], [x + 0.62, y, z + 0.42], [x + 0.62, y - 0.18, z + 0.54], [x, y - 0.18, z + 0.54]], 'g-top'), P([[x, y + 0.56, z + 0.42], [x + 0.62, y + 0.56, z + 0.42], [x + 0.62, y + 0.72, z + 0.34], [x, y + 0.72, z + 0.34]], 'g-l')]),
  stoolLow: (x, y, z) => prop(x, y, z, 0.56, 0.56, 0.42, C(x + 0.28, y + 0.28, z, 0.24, 0.38, 'a-top', 'a-l', 'a-r')),

  // Simple sleek figures without faces (4)
  personStand: (x, y, z, opt) => prop(x, y, z, 0.46, 0.46, 1.54, an([L([[x + 0.23, y + 0.23, z], [x + 0.23, y + 0.23, z + 0.6]], 'i-r', 5.2), ...B(x + 0.08, y + 0.11, z + 0.56, 0.3, 0.24, 0.62, opt?.tone === 'g' ? 'g' : opt?.tone === 'p' ? 'p' : 'a'), E(x + 0.23, y + 0.23, z + 1.38, 5.8, 6.0, 'g-soft')], opt?.anim)),
  personSit: (x, y, z, opt) => prop(x, y, z, 0.46, 0.46, 1.24, an([L([[x + 0.23, y + 0.26, z + 0.34], [x + 0.23, y + 0.26, z + 0.52]], 'i-r', 5.4), ...B(x + 0.08, y + 0.09, z + 0.48, 0.3, 0.22, 0.48, opt?.tone === 'g' ? 'g' : opt?.tone === 'p' ? 'p' : 'a'), E(x + 0.23, y + 0.2, z + 1.15, 5.5, 5.7, 'g-soft')], opt?.anim)),
  personCarry: (x, y, z, opt) => prop(x, y, z, 0.56, 0.56, 1.54, [L([[x + 0.23, y + 0.23, z], [x + 0.23, y + 0.23, z + 0.6]], 'i-r', 5.2), ...B(x + 0.08, y + 0.11, z + 0.56, 0.3, 0.24, 0.62, opt?.tone === 'g' ? 'g' : 'a'), ...B(x + 0.28, y + 0.22, z + 0.68, 0.3, 0.26, 0.26, 'g'), E(x + 0.23, y + 0.23, z + 1.38, 5.8, 6.0, 'g-soft')]),
  personPoint: (x, y, z, opt) => prop(x, y, z, 0.54, 0.46, 1.54, [L([[x + 0.23, y + 0.23, z], [x + 0.23, y + 0.23, z + 0.6]], 'i-r', 5.2), ...B(x + 0.08, y + 0.11, z + 0.56, 0.3, 0.24, 0.62, opt?.tone === 'g' ? 'g' : 'a'), L([[x + 0.36, y + 0.2, z + 1.0], [x + 0.6, y + 0.08, z + 1.24]], 'a-l', 2.8), E(x + 0.23, y + 0.23, z + 1.38, 5.8, 6.0, 'g-soft')]),
} satisfies Record<string, PieceFn>

export type PieceName = keyof typeof raw
export const PIECE_NAMES = Object.keys(raw) as PieceName[]

export function buildPiece(name: PieceName, x: number, y: number, z = 0, opt?: PieceOpt): PieceOut {
  const out = raw[name](x, y, z, opt)
  if (!opt?.flip) return out
  const cx = ((out.bounds[0] + out.bounds[3]) * 0.5 - (out.bounds[1] + out.bounds[4]) * 0.5) * 20
  return { ...out, shadow: out.shadow ? mirrorShapes(out.shadow, cx) : undefined, shapes: mirrorShapes(out.shapes, cx) }
}
