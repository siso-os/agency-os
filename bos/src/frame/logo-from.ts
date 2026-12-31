// A logo as somebody without a canvas hands it in, an agent or a command: a drawing's own text (SVG), or a picture written out. A drawing is
// read from its words; a picture says only how wide it is.
import { contrast, hexOf, lchOf } from './own-look.ts'
import type { Logo } from './logo.ts'
import { coloursIn, nightOf } from './read-logo.ts'

const MOST = 60_000, written = (svg: string) => { let bytes = ''; for (const one of new TextEncoder().encode(svg)) bytes += String.fromCharCode(one); return `data:image/svg+xml;base64,${btoa(bytes)}` }
const PAGE = { l: 1, c: 0, h: 0 }, NIGHT = { l: .2, c: .01, h: 0 }
const ANY = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi

export function logoFrom(said: string): { logo: Logo; colours: string[] } {
  const text = said.trim()
  if (text.length > MOST * 4) throw new Error('That logo is too large. An SVG is best, or a PNG no wider than 720.')
  const at = text.indexOf('<svg')
  if (at >= 0 && text.trimEnd().endsWith('</svg>')) {
    if (text.length > MOST) throw new Error('That drawing is too long: 60,000 letters at most.')
    const svg = text.slice(at), head = svg.slice(0, svg.indexOf('>')), box = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(head), size = (name: string) => Number(new RegExp(`\\s${name}\\s*=\\s*["']([\\d.]+)`).exec(head)?.[1]), across = Number(box?.[1]) || size('width'), tall = Number(box?.[2]) || size('height')
    if (!across || !tall) throw new Error('The drawing does not say how large it is. Give its <svg> a viewBox.')
    const own = /xmlns\s*=/.test(head) ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'), colours = coloursIn(own)
    // A shape that names no colour is black.
    const inks = colours.length ? colours : ['#000000'], white = [...own.matchAll(ANY)].some(([hex]) => lchOf(hexOf(hex)!).l > .88) || /(?:fill|stroke)\s*[:=]\s*["']?\s*white\b/i.test(own), reads = (page: typeof PAGE, least: number) => inks.every((hex) => contrast(lchOf(hex), page) >= least)
    const one = inks.length === 1 && !white, dark = reads(NIGHT, 3), light = inks.some((hex) => contrast(lchOf(hex), PAGE) >= 2.1), wide = Math.round((across / tall) * 100) / 100
    return { colours, logo: { url: written(own), rough: true, ...(colours.length ? { colours } : {}), wide, reads: light ? (dark ? 'any' : 'light') : dark ? 'dark' : 'none', ...(one ? { one: inks[0]! } : {}), ...(white ? {} : { plain: true as const }), ...(!dark && !one && !white && colours.length ? { night: written(own.replace(ANY, (hex) => nightOf(hexOf(hex)!))) } : {}) } }
  }
  const [, type = '', body = ''] = /^data:image\/(png|jpeg|webp);base64,([\w+/=\s]+)$/.exec(text) ?? [], size = type && sizeOf(type, Uint8Array.from(atob(body.replace(/\s/g, '').slice(0, 60_000).replace(/=+$/, '').replace(/^((?:.{4})*).*$/, '$1')), (one) => one.charCodeAt(0)))
  if (!size) throw new Error('A logo is the text of an SVG, or a PNG, JPG or WebP written as data:image/png;base64,…')
  return { colours: [], logo: { url: text.replace(/\s/g, ''), rough: 'colour', wide: Math.round((size[0] / size[1]) * 100) / 100, reads: 'light' } }
}
/** How large a picture is, from its first bytes. */
function sizeOf(type: string, bytes: Uint8Array): [number, number] | null {
  const view = new DataView(bytes.buffer), at = (n: number) => view.getUint16(n)
  try {
    if (type === 'png') return view.getUint32(0) === 0x89504e47 ? [view.getUint32(16), view.getUint32(20)] : null
    if (type === 'webp') { const kind = String.fromCharCode(...bytes.slice(12, 16)); return kind === 'VP8X' ? [1 + (view.getUint32(24, true) & 0xffffff), 1 + (view.getUint32(26, true) >>> 8)] : kind === 'VP8L' ? [1 + (view.getUint16(21, true) & 0x3fff), 1 + ((view.getUint32(21, true) >>> 14) & 0x3fff)] : kind === 'VP8 ' ? [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff] : null }
    if (at(0) !== 0xffd8) return null
    // A JPG is a row of pieces, each with its length; the one that starts the picture says how large it is.
    for (let n = 2; n < bytes.length - 9;) { const mark = bytes[n + 1]!; if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return [at(n + 7), at(n + 5)]; n += 2 + at(n + 2) }
    return null
  } catch { return null }
}
