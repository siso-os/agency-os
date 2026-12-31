// What a logo says about itself, from its pixels: the colours in it, the ground it can stand on, and where it really begins.
// Sums over plain numbers (four a pixel, as a canvas and a PNG hold them), so a page and a server read a logo the same way.
import { contrast, hexFrom, labOf, lchOf, most, rgbOf, type Lch } from './own-look.ts'
import type { Logo } from './logo.ts'

export interface Pixels { data: Uint8ClampedArray | Uint8Array; width: number; height: number }
export interface LogoSeen { pixels: Pixels; night?: Pixels; day?: Pixels; flat?: Pixels; about: Omit<Logo, 'url' | 'night' | 'day' | 'flat' | 'symbol' | 'colours' | 'rough'>; /** The drawing before the name. */ symbol?: Omit<LogoSeen, 'symbol'>; /** The strongest first. */ colours: string[] }

type Lab = [number, number, number]
const bend = Float64Array.from({ length: 256 }, (_, at) => { const n = at / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4 })
const lab = (data: Pixels['data'], at: number): Lab => labOf([bend[data[at]!]!, bend[data[at + 1]!]!, bend[data[at + 2]!]!])
const far = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const lch = ([l, a, b]: Lab): Lch => ({ l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 })

/** The one colour all round the edge, when there is one. */
function backOf({ data, width, height }: Pixels): Lab | null {
  const edge: number[] = []
  for (let x = 0; x < width; x++) edge.push(x, (height - 1) * width + x)
  for (let y = 1; y < height - 1; y++) edge.push(y * width, y * width + width - 1)
  const solid = edge.filter((at) => data[at * 4 + 3]! > 250)
  if (solid.length < edge.length * .97) return null
  const all = solid.map((at) => lab(data, at * 4)), middle = [0, 1, 2].map((part) => all.map((one) => one[part]!).sort((a, b) => a - b)[all.length >> 1]!) as Lab
  return all.filter((one) => far(one, middle) < .04).length > all.length * .94 ? middle : null
}
/** Takes white (or black) paper away from behind a logo, as far as it runs in from the edge; the soft rim keeps its softness. */
function cut(pixels: Pixels, back: Lab): Pixels {
  const { width, height } = pixels, data = Uint8ClampedArray.from(pixels.data), gone = new Uint8Array(width * height), next: number[] = []
  const paper = back[0] > .5 ? 255 : 0
  const visit = (at: number) => {
    if (gone[at]) return
    gone[at] = 1
    const off = far(lab(data, at * 4), back)
    if (off < .035) { data[at * 4 + 3] = 0; next.push(at); return }
    if (off > .3) return
    // On the rim paper and ink are mixed: the paper comes out of the mix, and what is left is that much ink.
    const parts = [0, 1, 2].map((n) => data[at * 4 + n]!), ink = Math.max(...parts.map((one) => Math.abs(one - paper))) / 255
    if (ink <= 0) return
    for (const n of [0, 1, 2]) data[at * 4 + n] = paper + (parts[n]! - paper) / ink
    data[at * 4 + 3] = Math.round(ink * 255)
  }
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x) }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1) }
  const run = () => { while (next.length) { const at = next.pop()!, x = at % width; if (x) visit(at - 1); if (x < width - 1) visit(at + 1); if (at >= width) visit(at - width); if (at < width * (height - 1)) visit(at + width) } }
  run()
  // The hole in a black O is paper too, and so is a word left open in a dark shape. White written in a bright one is meant to be white.
  const seen = Uint8Array.from(gone), isPaper = (at: number) => far(lab(data, at * 4), back) < .035
  for (let from = 0; from < seen.length; from++) {
    if (seen[from] || !isPaper(from)) continue
    const hole = [from], round: number[] = []; seen[from] = 1
    for (let n = 0; n < hole.length; n++) {
      const at = hole[n]!, x = at % width, y = (at - x) / width
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const to = at + dx + dy * width; if (x + dx < 0 || x + dx >= width || to < 0 || to >= seen.length || seen[to]) continue
        if (isPaper(to)) { seen[to] = 1; hole.push(to) } else if (x + dx * 3 >= 0 && x + dx * 3 < width && y + dy * 3 >= 0 && y + dy * 3 < height) round.push(lab(data, (at + dx * 3 + dy * 3 * width) * 4)[0])
      }
    }
    const ink = round.sort((a, z) => a - z)[round.length >> 1]
    if (ink !== undefined && (paper ? ink < .55 : ink > .72)) { for (const at of hole) visit(at); run() }
  }
  return { data, width, height }
}
/** Without the empty rows and columns round it. */
function trimmed(pixels: Pixels): Pixels | null {
  const { data, width, height } = pixels
  let left = width, right = -1, top = height, foot = -1
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3]! > 24) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; foot = y }
  if (right < left) return null
  const w = right - left + 1, h = foot - top + 1; if (w === width && h === height) return pixels
  const kept = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) { const from = ((top + y) * width + left) * 4; kept.set(data.subarray(from, from + w * 4), y * w * 4) }
  return { data: kept, width: w, height: h }
}
const bunch = (pixels: Pixels) => {
  const { data } = pixels, step = Math.max(1, Math.floor(data.length / 4 / 60_000)), bins = new Map<number, [number, Lab]>()
  let all = 0
  for (let at = 0; at < data.length; at += 4 * step) {
    if (data[at + 3]! < 200) continue
    const one = lab(data, at), key = Math.round(one[0] * 16) * 10_000 + Math.round((one[1] + .5) * 25) * 100 + Math.round((one[2] + .5) * 25), bin = bins.get(key)
    all++
    if (bin) { bin[0]++; for (const n of [0, 1, 2] as const) bin[1][n] += one[n] } else bins.set(key, [1, [...one]])
  }
  const groups: { many: number; at: Lab }[] = []
  for (const [many, sum] of [...bins.values()].sort((a, z) => z[0] - a[0])) {
    const mean = sum.map((one) => one / many) as Lab, near = groups.find((one) => far(one.at, mean) < .1)
    if (near) { near.at = near.at.map((one, n) => (one * near.many + mean[n]! * many) / (near.many + many)) as Lab; near.many += many } else groups.push({ many, at: mean })
  }
  return groups.map((one) => ({ share: one.many / Math.max(1, all), at: lch(one.at) })).filter((one) => one.share > .015)
}
const PAGE: Lch = { l: 1, c: 0, h: 0 }, NIGHT: Lch = { l: .2, c: .01, h: 0 }
const unbend = (n: number) => Math.round(255 * (n <= .0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - .055))
/** The same picture with every colour put through `turn`: each of its colours once, however many pixels wear it. */
function turned({ data, width, height }: Pixels, turn: (one: Lch) => Lch): Pixels {
  const out = Uint8ClampedArray.from(data), known = new Map<number, [number, number, number]>()
  for (let at = 0; at < out.length; at += 4) {
    if (!out[at + 3]) continue
    const key = (out[at]! << 16) | (out[at + 1]! << 8) | out[at + 2]!
    let next = known.get(key)
    if (!next) { const { l, c, h } = turn(lch(lab(out, at))); known.set(key, next = rgbOf({ l, c: Math.min(c, most(l, h)), h }).map((n) => unbend(Math.min(1, Math.max(0, n)))) as [number, number, number]) }
    out[at] = next[0]; out[at + 1] = next[1]; out[at + 2] = next[2]
  }
  return { data: out, width, height }
}
/** For a dark page the dark parts turn light, the darkest the lightest; what is bright already stays itself. And the other way round. */
const byNight = ({ l, c, h }: Lch): Lch => (l < .55 ? { l: .97 - (l / .55) * .25, c: c * (.35 + l * .8), h } : { l: Math.max(l, .72), c, h })
const byDay = ({ l, c, h }: Lch): Lch => (l > .72 ? { l: c < .05 ? .2 + (1 - l) : .5, c, h } : { l, c, h })

const piece = ({ data, width, height }: Pixels, from: number, until: number): Pixels => {
  const out = new Uint8ClampedArray((until - from) * height * 4)
  for (let y = 0; y < height; y++) out.set(data.subarray((y * width + from) * 4, (y * width + until) * 4), y * (until - from) * 4)
  return { data: out, width: until - from, height }
}
/** Where a drawing stands before the name: about as wide as it is high, as high as the whole, and parted from what follows by more than
 *  letters are from each other, or by its colour. */
function symbolIn(pixels: Pixels): Pixels | null {
  const { data, width, height } = pixels, gaps: [number, number][] = []
  let empty = 0
  for (let x = 0; x < width; x++) {
    let ink = false
    for (let y = 0; y < height && !ink; y++) ink = data[(y * width + x) * 4 + 3]! > 40
    if (ink) { if (empty >= Math.max(1, height * .012)) gaps.push([x - empty, x]); empty = 0 } else empty++
  }
  const usual = gaps.map(([from, until]) => until - from).sort((a, z) => a - z)[gaps.length >> 1] ?? 0
  for (const [from, until] of gaps) {
    if (from > height * 1.7) return null
    const one = trimmed(piece(pixels, 0, from)); if (!one || from < height * .5 || one.height < height * .72) continue
    if (until - from > usual * 1.9 || (gaps.length === 1 && until - from > height * .08)) return one
    const mine = bunch(one)[0], rest = trimmed(piece(pixels, until, width)), theirs = rest && bunch(rest)[0]
    if (mine && theirs && Math.hypot(mine.at.l - theirs.at.l, mine.at.c - theirs.at.c) + (mine.at.c > .04 && theirs.at.c > .04 ? Math.abs(((mine.at.h - theirs.at.h + 540) % 360) - 180) / 360 : 0) > .16) return one
  }
  return null
}

/** Whether two colours of it meet edge to edge, for a good part of its height: then its outline alone is not the whole of it. */
function touches({ data, width, height }: Pixels): boolean {
  const step = Math.max(2, Math.round(height / 40)); let many = 0
  for (let y = 0; y < height; y++) for (let x = step; x < width; x++) {
    const at = (y * width + x) * 4, back = at - step * 4
    if (data[at + 3]! > 250 && data[back + 3]! > 250 && Math.abs(data[at]! - data[back]!) + Math.abs(data[at + 1]! - data[back + 1]!) + Math.abs(data[at + 2]! - data[back + 2]!) > 110 && ++many > height * step * .3) return true
  }
  return false
}
/** Tones for its colours: the darkest is whole, the lightest half as strong. */
function toned({ data, width, height }: Pixels, from: number, until: number): Pixels {
  const out = Uint8ClampedArray.from(data)
  for (let at = 0; at < out.length; at += 4) if (out[at + 3]) { out[at + 3] = Math.round(out[at + 3]! * (1 - Math.min(1, Math.max(0, (lab(data, at)[0] - from) / (until - from || 1))) * .52)); out[at] = out[at + 1] = out[at + 2] = 0 }
  return { data: out, width, height }
}

/** Reads a logo: paper behind it goes, the empty edge goes, and what stays is judged. Nothing when there is nothing in it. */
export function readLogo(given: Pixels): LogoSeen | null {
  const back = backOf(given), paper = back && Math.hypot(back[1], back[2]) < .03 && (back[0] > .9 || back[0] < .2), pixels = trimmed(paper ? cut(given, back) : given)
  if (!pixels) return null
  const drawn = pixels.width > pixels.height * 1.75 ? symbolIn(pixels) : null, symbol = drawn && readLogo(drawn)
  const groups = bunch(pixels); if (!groups.length) return null
  const all = groups.reduce((sum, one) => sum + one.share, 0), part = (is: (one: Lch) => boolean) => groups.reduce((sum, one) => sum + (is(one.at) ? one.share : 0), 0) / all
  // Most logos are drawn for white paper, a pale part and all; on a dark page nearly all of it has to be seen.
  const first = groups[0]!, full = !!back && !paper, light = full || part((one) => contrast(one, PAGE) >= 2.1) > .5, dark = full || part((one) => contrast(one, NIGHT) >= 3) > .84
  const one = first.share > .93 && !full, white = part((at) => at.l > .88), plain = one || (!full && white < .05), hues: Lch[] = []
  for (const { at } of groups.toSorted((a, z) => weight(z) - weight(a))) if (!hues.some((had) => (had.c < .03 && at.c < .03 ? Math.abs(had.l - at.l) < .4 : Math.hypot(had.l - at.l, had.c - at.c) < .16 && (had.c < .03 || at.c < .03 || Math.abs(((had.h - at.h + 540) % 360) - 180) < 24)))) hues.push(at)
  return {
    pixels, ...(symbol ? { symbol } : {}), ...(plain && !one && touches(pixels) ? { flat: toned(pixels, Math.min(...groups.map(({ at }) => at.l)), Math.max(...groups.map(({ at }) => at.l))) } : {}), colours: hues.filter((at) => at.l < .96 || at.c > .03).slice(0, 5).map(hexFrom),
    // White written inside a dark shape would be lost if the shape turned light: such a logo keeps its colours, on a plate.
    ...(!dark && !one && plain ? { night: turned(pixels, byNight) } : {}), ...(!light && !one && !part((at) => at.l < .4) ? { day: turned(pixels, byDay) } : {}),
    about: { wide: Math.round((pixels.width / pixels.height) * 100) / 100, reads: light ? (dark ? 'any' : 'light') : dark ? 'dark' : 'none', ...(one ? { one: hexFrom(first.at) } : {}), ...(full ? { full: true as const } : {}), ...(plain ? { plain: true as const } : {}) },
  }
}
/** A colour counts for how much of the logo it fills and how much of a colour it is: a big black word loses to a small red dot. */
const weight = ({ share, at }: { share: number; at: Lch }) => share ** .4 * (.04 + at.c) * (at.l > .97 ? .1 : 1)

/** The colours written in a drawing (SVG), by how often: a server has no canvas to draw it on. */
export const coloursIn = (svg: string): string[] => {
  const said = new Map<string, number>()
  for (const [, hex = ''] of svg.matchAll(/(?:fill|stroke|stop-color|color)\s*[:=]\s*["']?\s*(#[0-9a-f]{6}|#[0-9a-f]{3})\b/gi)) { const full = hex.length === 4 ? `#${[...hex.slice(1)].map((one) => one + one).join('')}` : hex; said.set(full.toLowerCase(), (said.get(full.toLowerCase()) ?? 0) + 1) }
  return [...said].map(([hex, many]) => ({ hex, share: many, at: lchOf(hex) })).filter((one) => one.at.l < .96 || one.at.c > .03).sort((a, z) => weight(z) - weight(a)).slice(0, 5).map((one) => one.hex)
}
/** One colour of a drawing, as it stands on a dark page. */
export const nightOf = (hex: string): string => { const { l, c, h } = byNight(lchOf(hex)); return hexFrom({ l, c: Math.min(c, most(l, h)), h }) }
