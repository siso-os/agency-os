// A look made from one colour: a business says its own (`#e4572e`), and this works out the few values looks.css needs, so
// words read on it, a chart's colours part, and light and dark both hold. The colour itself is kept wherever it can be: a
// bright yellow stays yellow with dark words on it, and only thin things (a line, a word) are drawn deeper.
// Pure sums, no page: a server can draw with it too.
import { LOOKS, isCorners, isGlow, isLetters, isLook, isSheet, isSpacing, type Cut, type Look } from './looks.ts'

type Three = [number, number, number]
export interface Lch { l: number; c: number; h: number }
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
/** The colour as everybody writes it (`#E57` and `e4572e` too), or nothing. */
export const hexOf = (said: unknown): string | null => {
  const text = `#${String(said ?? '').trim().replace(/^#/, '')}`.toLowerCase()
  return HEX.test(text) ? (text.length === 4 ? `#${[...text.slice(1)].map((one) => one + one).join('')}` : text) : null
}
/** A look somebody may ask for: one of the kit's, or a colour of their own. */
export const lookFor = (said: unknown): string | null => { const name = String(said ?? '').trim().toLowerCase(); return isLook(name) ? name : hexOf(name) }

const bend = (n: number) => (n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4), unbend = (n: number) => (n <= .0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - .055)
const held = (n: number) => Math.min(1, Math.max(0, n))
export const labOf = ([r, g, b]: Three): Three => {
  const [l, m, s] = [.4122214708 * r + .5363325363 * g + .0514459929 * b, .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b].map(Math.cbrt) as Three
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]
}
/** A colour in light itself (linear), as far out of a screen's reach as it may be. */
export const rgbOf = ({ l, c, h }: Lch): Three => {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180)
  const [L, M, S] = [l + .3963377774 * a + .2158037573 * b, l - .1055613458 * a - .0638541728 * b, l - .0894841775 * a - 1.291485548 * b].map((n) => n ** 3) as Three
  return [4.0767416621 * L - 3.3077115913 * M + .2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - .3413193965 * S, -.0041960863 * L - .7034186147 * M + 1.707614701 * S]
}
const linear = (hex: string): Three => [1, 3, 5].map((at) => bend(parseInt(hex.slice(at, at + 2), 16) / 255)) as Three
export const lchOf = (hex: string): Lch => { const [l, a, b] = labOf(linear(hex)); return { l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 } }
export const hexFrom = (one: Lch): string => `#${rgbOf(one).map((n) => Math.round(unbend(held(n)) * 255).toString(16).padStart(2, '0')).join('')}`
/** As much of a hue as a screen can show at this lightness. */
export const most = (l: number, h: number) => { let low = 0, high = .4; for (let n = 0; n < 14; n++) { const c = (low + high) / 2; if (rgbOf({ l, c, h }).every((one) => one > -.0005 && one < 1.0005)) low = c; else high = c } return low }
const shine = (one: Lch) => { const [r, g, b] = rgbOf(one).map(held) as Three; return .2126 * r + .7152 * g + .0722 * b }
export const contrast = (a: Lch, b: Lch) => { const [hi, lo] = [shine(a), shine(b)].sort((x, y) => y - x) as [number, number]; return (hi + .05) / (lo + .05) }

/** How far two colours stand apart, for most eyes and for eyes that miss green (Machado, 2009): one man in twenty. */
const apart = (a: Lch, b: Lch) => {
  const missing = ([r, g, b]: Three) => [.367322 * r + .860646 * g - .227968 * b, .280085 * r + .672501 * g + .047413 * b, -.01182 * r + .04294 * g + .968881 * b].map(held) as Three
  const one = rgbOf(a).map(held) as Three, other = rgbOf(b).map(held) as Three, far = (x: Three, y: Three) => Math.hypot(...labOf(x).map((n, at) => n - labOf(y)[at]!))
  return Math.min(far(one, other) / .12, far(missing(one), missing(other)) / .07)
}
const turned = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)
/** The hues the kit's own looks add to theirs, picked by eye: the first to try are those of the nearest look. */
const TRIOS: [number, Three][] = [[262, [70, 185, 305]], [240, [38, 178, 300]], [215, [40, 330, 285]], [183, [35, 265, 85]], [156, [75, 245, 330]], [122, [45, 215, 330]], [70, [250, 150, 350]], [40, [250, 165, 320]], [14, [190, 75, 275]], [4, [265, 75, 185]], [298, [80, 185, 10]]]
/** As looks.css draws the second, third and fourth colour of a chart, light and dark. */
const SERIES: [Lch, Lch][] = [[{ l: .64, c: .14, h: 0 }, { l: .855, c: .105, h: 0 }], [{ l: .6, c: .1, h: 0 }, { l: .63, c: .1, h: 0 }], [{ l: .43, c: .13, h: 0 }, { l: .54, c: .15, h: 0 }]]
const trio = (hue: number, marks: [Lch, Lch]): Three => {
  const near = TRIOS.toSorted((a, b) => turned(a[0], hue) - turned(b[0], hue)).map((one) => one[1])
  const round = [180, 150, 210, 120, 240, 90, 270, 60, 300, 30, 330], more = round.flatMap((a) => round.flatMap((b) => round.map((c): Three => [(hue + a) % 360, (hue + b) % 360, (hue + c) % 360])))
  let best = near[0]!, far = -1
  for (const hues of [...near, ...more]) {
    const least = Math.min(...([0, 1] as const).flatMap((side) => { const all = [marks[side], ...SERIES.map((one, at) => ({ ...one[side], h: hues[at]! }))]; return all.flatMap((one, at) => all.slice(at + 1).map((other) => apart(one, other))) }))
    if (least >= 1.05) return hues
    if (least > far) { best = hues; far = least }
  }
  return best
}

const mix94 = (fg: Lch, bg: Lch): Lch => {
  const a1 = fg.c * Math.cos((fg.h * Math.PI) / 180), b1 = fg.c * Math.sin((fg.h * Math.PI) / 180)
  const a2 = bg.c * Math.cos((bg.h * Math.PI) / 180), b2 = bg.c * Math.sin((bg.h * Math.PI) / 180)
  const a = a1 * .94 + a2 * .06, b = b1 * .94 + b2 * .06
  return { l: fg.l * .94 + bg.l * .06, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 }
}
const WHITE: Lch = { l: .99, c: .003, h: 0 }, NIGHT: Lch = { l: .18, c: .03, h: 0 }, PAGE: Lch = { l: .947, c: .01, h: 0 }, PANEL: Lch = { l: 1, c: 0, h: 0 }, READS = 4.6
const made = new Map<string, Record<string, string>>()
/** What looks.css needs for a colour of one's own, as custom properties. */
export function ownLook(hex: string): Record<string, string> {
  const known = made.get(hex); if (known) return known
  const own = lchOf(hex), h = Math.round(own.h * 10) / 10, grey = own.c < .025, at = (l: number, c = own.c): Lch => ({ l, c: Math.min(c, most(l, h)), h })
  // On it stand white words when the colour needs only a touch of deepening for them, else dark ones (holding muted frame chrome to 4.5:1 too).
  const from = Math.min(.9, Math.max(.2, own.l))
  const white = (l: number) => { const f = at(l), on = { ...WHITE, h }; return contrast(f, on) >= READS && contrast(f, mix94(on, f)) >= 4.55 }
  const dark = (l: number) => { const f = at(l), on = { ...NIGHT, h }; return contrast(f, on) >= READS && contrast(f, mix94(on, f)) >= 4.55 }
  let deeper = from; while (!white(deeper)) deeper -= .005
  let paler = from; while (!dark(paler)) paler += .005
  const bright = from - deeper > .055 && paler - from < .06, fill = at(bright ? paler : deeper)
  // Thin things on the page and pale frame want 3:1, words 4.5:1 on every light ground including the pale frame.
  const thin = (l: number): Lch => ({ l, c: Math.min(fill.c, most(l, h)), h }), paleBg: Lch = { l: .905, c: fill.c * .3, h }
  // One with hardly a colour in it parts from a chart's others only by being dark.
  let mark = own.c < .08 ? Math.min(fill.l, .44) : fill.l; while (contrast(thin(mark), PANEL) < 3.05 || contrast(thin(mark), paleBg) < 3.05) mark -= .005
  let words = Math.min(fill.l - .04, .5); while (contrast(thin(words), { ...PAGE, c: fill.c * .2, h }) < READS || contrast(thin(words), { ...PAGE, l: .957, h }) < READS || contrast(thin(words), paleBg) < READS) words -= .005
  const night = grey ? at(.93, own.c * .3) : at(Math.min(.88, Math.max(.7, own.l)), own.l > .62 ? own.c : own.c * .8), hues = trio(h, [thin(mark), night])
  const n = (value: number) => String(Math.round(value * 1000) / 1000)
  const look = {
    '--look-h': n(h), '--look-c': grey ? '.003' : '.005', '--look-ah': n(h), '--look-ac': n(fill.c), '--look-al': n(fill.l), '--look-am': n(mark), '--look-amc': n(thin(mark).c), '--look-at': n(words), '--look-atc': n(thin(words).c), '--look-on': bright ? '.18' : '.99', '--look-onc': bright ? n(Math.min(.04, own.c * .3)) : '.003', '--look-scheme': bright ? 'light' : 'dark',
    '--look-ald': n(night.l), '--look-acd': n(night.c), '--look-s2': n(hues[0]), '--look-s3': n(hues[1]), '--look-s4': n(hues[2]),
  }
  if (made.size > 200) made.clear()
  made.set(hex, look)
  return look
}
type Worn = { 'data-look': string; 'data-letters'?: string; 'data-corners'?: string; 'data-spacing'?: string; 'data-sheet'?: string; 'data-glow'?: string; style?: Record<string, string> }
/** The rest of a look beside its colour and letters: its shape, finish, and the second colour of a business that has two. */
export interface Rest extends Pick<Cut, 'corners' | 'spacing' | 'sheet' | 'glow'> { second?: string }
const shape = (rest: Rest = {}) => ({ ...(isCorners(rest.corners) ? { 'data-corners': rest.corners } : {}), ...(isSpacing(rest.spacing) ? { 'data-spacing': rest.spacing } : {}), ...(isSheet(rest.sheet) ? { 'data-sheet': rest.sheet } : {}), ...(isGlow(rest.glow) ? { 'data-glow': rest.glow } : {}) })
/** The second colour, beside the first: the second line of a chart and the second tone of an icon. A grey has no hue to give a chart. */
const seconds = (second: string | undefined): Record<string, string> => { const hex = hexOf(second); if (!hex) return {}; const { l, c, h } = lchOf(hex), own = { l, c, h }; return { '--look-second': hex, '--look-second-on': contrast(own, { ...WHITE, h }) >= 4.5 ? '#fff' : '#16181d', ...(c > .03 ? { '--look-s2': String(Math.round(h)) } : {}) } }
/** What a part of the page needs to wear a look, whichever kind it is, and its letters: spread it on the element. */
export const worn = (look: string | undefined, letters?: string, rest?: Rest): Worn => {
  const hex = isLook(look) ? null : hexOf(look), style = { ...(hex ? ownLook(hex) : {}), ...seconds(rest?.second) }
  return { 'data-look': hex ? 'own' : isLook(look) ? look : LOOKS[0], ...(isLetters(letters) ? { 'data-letters': letters } : {}), ...shape(rest), ...(Object.keys(style).length ? { style } : {}) }
}
/** The same, written into a tag by a server. Nothing said gets in as it was said: a colour that is none falls back. */
export const wornTag = (look: string | undefined, letters?: string, rest?: Rest): string => { const { style, ...said } = worn(look, letters, rest); return [...Object.entries(said).map(([name, value]) => `${name}="${value}"`), ...(style ? [`style="${Object.entries(style).map(([name, value]) => `${name}:${value}`).join(';')}"`] : [])].join(' ') }
/** Puts a look on the page. One it does not know leaves the kit's own palette. */
export function wearLook(look: string | undefined, letters?: string, rest?: Rest): void {
  const root = document.documentElement, on = isLook(look) || hexOf(look) ? worn(look, letters, rest) : null
  for (const name of [...root.style].filter((one) => one.startsWith('--look-'))) if (!on?.style?.[name]) root.style.removeProperty(name)
  if (on) { root.dataset.look = on['data-look']; for (const [name, value] of Object.entries(on.style ?? {})) root.style.setProperty(name, value) } else delete root.dataset.look
  if (isLetters(letters)) root.dataset.letters = letters; else delete root.dataset.letters
  const cut = shape(rest); for (const name of ['corners', 'spacing', 'sheet', 'glow'] as const) { const said = cut[`data-${name}`]; if (said) root.dataset[name] = said; else delete root.dataset[name] }
}

/** The colour a kit look acts with, for a swatch or a drawing outside the page. */
const ACTS: Record<Look, Lch> = { harbour: { l: .51, c: .18, h: 262 }, sky: { l: .52, c: .13, h: 240 }, tide: { l: .47, c: .09, h: 215 }, lagoon: { l: .49, c: .09, h: 183 }, moss: { l: .47, c: .11, h: 156 }, olive: { l: .46, c: .1, h: 122 }, brass: { l: .49, c: .1, h: 70 }, clay: { l: .53, c: .16, h: 40 }, claret: { l: .42, c: .14, h: 14 }, rose: { l: .54, c: .2, h: 4 }, plum: { l: .49, c: .19, h: 298 }, ink: { l: .27, c: .012, h: 270 }, iris: { l: .57, c: .254, h: 296 } }
/** The colour of the frame round the page (loved.css, --bos-frame), for what has no style sheet: a phone's own top edge, the first moment of an app. */
export const frameOf = (look: string | undefined, frame?: string, night?: boolean): string => { const { l, c, h } = lchOf(colourOf(look)); return frame === 'side' ? (night ? '#151220' : '#ffffff') : frame === 'colour' ? hexFrom({ l, c, h }) : frame === 'pale' ? hexFrom(night ? { l: .27, c: c * .34, h } : { l: .905, c: c * .3, h }) : hexFrom(night ? { l: .3, c: c * .24, h } : { l: .19, c: c * .22, h }) }
export const colourOf = (look: string | undefined): string => (isLook(look) ? hexFrom(ACTS[look]) : hexOf(look) ?? hexFrom(ACTS.harbour))
/** What a button wears in it, and the words on that: for a page that has none of our styles. */
export const actOf = (look: string | undefined): { fill: Lch; on: Lch } => {
  const hex = isLook(look) ? null : hexOf(look); if (!hex) { const fill = ACTS[isLook(look) ? look : 'harbour']; return { fill, on: { ...WHITE, h: fill.h } } }
  const own = ownLook(hex), h = Number(own['--look-ah']); return { fill: { l: Number(own['--look-al']), c: Number(own['--look-ac']), h }, on: { l: Number(own['--look-on']), c: Number(own['--look-onc']), h } }
}
export const inOklch = ({ l, c, h }: Lch): string => `oklch(${l} ${c} ${h})`
