// origin: siso build. Codes a scanner reads: Code 128 for anything short, EAN-13 for what is sold in shops. A code is a row of bars and gaps,
// each one step wide (`true` is black). The square ones come from outside/qr.ts. Pure.
import { code as qr, codePath } from '../doors/qr.ts'
export { qr as qrGrid, codePath }

/** Every sign of Code 128 as the widths of its bars and gaps, in turn; 103 to 105 begin one, 106 ends it. */
const SIGNS = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ')
const TO_C = 99, TO_B = 100, BEGIN_B = 104, BEGIN_C = 105, END = 106
/** Letters, figures and signs of a plain keyboard. Four figures or more in a row stand two to a sign. Undefined for what it cannot say. */
export function code128(text: string): boolean[] | undefined {
  if (!/^[ -~]{1,80}$/.test(text)) return undefined
  const out: number[] = [], parts = text.length === 2 && /^\d\d$/.test(text) ? ['', text, ''] : text.split(/(\d{4,})/); let pairs = false
  const say = (to: boolean, signs: number[]) => { if (!signs.length) return; if (!out.length) out.push(to ? BEGIN_C : BEGIN_B); else if (to !== pairs) out.push(to ? TO_C : TO_B); pairs = to; out.push(...signs) }
  const letters = (part: string) => say(false, [...part].map((one) => one.charCodeAt(0) - 32))
  parts.forEach((part, n) => {
    // Between letters it takes six of them before going over and back is the shorter way.
    if (!(n % 2) || (part.length < 6 && parts[n - 1] && parts[n + 1])) return letters(part)
    letters(part.slice(0, part.length % 2)); say(true, part.slice(part.length % 2).match(/../g)!.map(Number))
  })
  return [...out, out.reduce((sum, one, n) => sum + one * Math.max(1, n), 0) % 103, END].flatMap((one) => [...SIGNS[one]!].flatMap((wide, n) => Array.from({ length: Number(wide) }, () => n % 2 === 0)))
}

/** The last figure of an article number, worked out of the twelve before it. */
export const checkOf = (twelve: string): number => (10 - ([...twelve.padStart(12, '0')].reduce((sum, one, n) => sum + Number(one) * (n % 2 ? 3 : 1), 0) % 10)) % 10
/** Thirteen figures, right to the last. Twelve get the one that is missing; an American twelve that is right already gets a 0 in front. */
export function articleOf(text: string): string | undefined {
  const plain = text.replace(/[\s-]/g, '')
  if (/^\d{13}$/.test(plain)) return checkOf(plain.slice(0, 12)) === Number(plain[12]) ? plain : undefined
  if (!/^\d{12}$/.test(plain)) return undefined
  return checkOf(`0${plain.slice(0, 11)}`) === Number(plain[11]) ? `0${plain}` : `${plain}${checkOf(plain)}`
}
const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], SIDES = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
const other = (bits: string) => bits.replace(/./g, (one) => (one === '0' ? '1' : '0')), back = (bits: string) => [...bits].reverse().join('')
export function ean13(thirteen: string): boolean[] {
  const [first = 0, ...rest] = [...thirteen].map(Number), side = SIDES[first]!
  return [...`101${rest.slice(0, 6).map((one, n) => (side[n] === 'L' ? LEFT[one]! : back(other(LEFT[one]!)))).join('')}01010${rest.slice(6).map((one) => other(LEFT[one]!)).join('')}101`].map((one) => one === '1')
}

/** Its dark parts as one shape, drawn along the edge: no seams between the squares, and a small file. */
export function shapeOf(grid: boolean[][]): string {
  const next = new Map<string, string[]>(), dark = (x: number, y: number) => !!grid[y]?.[x], edge = (x: number, y: number, a: number, b: number) => { const from = `${x} ${y}`; next.set(from, [...(next.get(from) ?? []), `${a} ${b}`]) }
  grid.forEach((line, y) => line.forEach((one, x) => { if (!one) return; if (!dark(x, y - 1)) edge(x, y, x + 1, y); if (!dark(x + 1, y)) edge(x + 1, y, x + 1, y + 1); if (!dark(x, y + 1)) edge(x + 1, y + 1, x, y + 1); if (!dark(x - 1, y)) edge(x, y + 1, x, y) }))
  let out = ''
  for (const start of next.keys()) while (next.get(start)?.length) { const round = [start]; for (let at = next.get(start)!.pop()!; at !== start; at = next.get(at)!.pop()!) round.push(at); out += `M${round.filter((one, n) => { const [ax, ay] = round.at(n - 1)!.split(' '), [x, y] = one.split(' '), [bx, by] = round[(n + 1) % round.length]!.split(' '); return !((ax === x && x === bx) || (ay === y && y === by)) }).join('L')}Z` }
  return out
}
/** Bars as one shape, one step wide each and this many tall. */
export const barsShape = (bars: boolean[], tall: number): string => { let out = ''; for (let x = 0; x < bars.length; x += 1) if (bars[x] && !bars[x - 1]) { let to = x; while (bars[to]) to += 1; out += `M${x} 0L${to} 0L${to} ${tall}L${x} ${tall}Z` } return out }

/** `auto`: bars for an article number and for a short code, a square for the rest. */
export type Look = 'auto' | 'qr' | 'bars'
export interface Bars { bars: boolean[]; /** Written under them. */ under: string; /** So many steps stay white on each side. */ quiet: number }
export function barsFor(text: string): Bars | undefined {
  const article = articleOf(text), bars = article ? ean13(article) : code128(text)
  return bars && { bars, under: article ?? text, quiet: article ? 11 : 10 }
}
const sides = new Map<number, number>()
/** How many squares a side has. What stands in it does not matter, only how long it is. */
export function sideFor(text: string): number { const long = new TextEncoder().encode(text).length; let side = sides.get(long); if (side === undefined) sides.set(long, side = squareFor('x'.repeat(long))?.length ?? 0); return side }
export const squareFor = (text: string): boolean[][] | undefined => { try { return qr(text) } catch { return undefined } }
