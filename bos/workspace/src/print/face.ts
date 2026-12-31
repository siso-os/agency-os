// origin: siso build. How wide a letter is, read out of the font file itself. The file on paper and the picture of it on the page are laid
// out with these same widths, so a line breaks in one place in both. Bytes in, sums out: no page and no library.

export type Weight = 'plain' | 'bold' | 'slant'
export interface Face {
  /** In the size's own measure. A letter it does not have is as wide as a space. */
  width(text: string, size: number): number
  has(point: number): boolean }
export type Faces = Record<Weight, Face>
/** The font files, one for each weight. */
export type Letters = Record<Weight, Uint8Array>

export function openFace(bytes: Uint8Array): Face {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tables = new Map<string, number>()
  for (let n = 0; n < view.getUint16(4); n += 1) { const at = 12 + n * 16; tables.set(String.fromCharCode(...bytes.subarray(at, at + 4)), view.getUint32(at + 8)) }
  const at = (name: string) => { const found = tables.get(name); if (found === undefined) throw new Error(`The font has no ${name}`); return found }
  const em = view.getUint16(at('head') + 18), many = view.getUint16(at('hhea') + 34), hmtx = at('hmtx'), cmap = at('cmap'), glyphs = new Map<number, number>()
  for (let n = 0; n < view.getUint16(cmap + 2); n += 1) {
    const from = cmap + view.getUint32(cmap + 4 + n * 8 + 4), form = view.getUint16(from)
    if (form === 4) {
      const segs = view.getUint16(from + 6) / 2, ends = from + 14, starts = ends + segs * 2 + 2, deltas = starts + segs * 2, ranges = deltas + segs * 2
      for (let s = 0; s < segs; s += 1) {
        const end = view.getUint16(ends + s * 2), start = view.getUint16(starts + s * 2), delta = view.getUint16(deltas + s * 2), range = view.getUint16(ranges + s * 2)
        for (let point = start; point <= end && point !== 0xffff; point += 1) {
          const own = range ? view.getUint16(ranges + s * 2 + range + (point - start) * 2) : point, glyph = own || !range ? (own + delta) & 0xffff : 0
          if (glyph) glyphs.set(point, glyph)
        }
      }
    } else if (form === 12) for (let g = 0; g < view.getUint32(from + 12); g += 1) { const one = from + 16 + g * 12, start = view.getUint32(one), end = view.getUint32(one + 4), glyph = view.getUint32(one + 8); for (let point = start; point <= end; point += 1) glyphs.set(point, glyph + point - start) }
  }
  const wide = new Map<number, number>(), widthOf = (point: number) => {
    let one = wide.get(point)
    if (one === undefined) { const glyph = glyphs.get(point) ?? glyphs.get(32) ?? 0; one = view.getUint16(hmtx + Math.min(glyph, many - 1) * 4) / em; wide.set(point, one) }
    return one
  }
  return { width: (text, size) => { let sum = 0; for (const letter of text) sum += widthOf(letter.codePointAt(0)!); return sum * size }, has: (point) => glyphs.has(point) }
}

/** Marks a font may lack, and what says the same. */
const SAME: Record<string, string> = { '\u202f': '\u00a0', '\u2009': '\u00a0', '\u2007': '\u00a0', '\u2011': '-', '\u2010': '-', '\u2212': '-', '\u200b': '', '\u200c': '', '\u200d': '', '\ufe0f': '', '\ufeff': '', '\u00ad': '', '\t': ' ', '\u2192': '>', '\u2713': '×' }
/** One letter for one sign, as the font has them: accents put together, and what it lacks written another way. `lost` hears what cannot be drawn. */
export function spelled(text: string, face: Pick<Face, 'has'>, lost?: (letter: string) => void): string {
  let out = ''
  for (const letter of text.normalize('NFC')) {
    if (face.has(letter.codePointAt(0)!)) { out += letter; continue }
    const other = SAME[letter] ?? (/\p{Cc}|\p{Cf}/u.test(letter) ? '' : undefined)
    if (other !== undefined) { out += other; continue }
    lost?.(letter); out += '?'
  }
  return out
}
