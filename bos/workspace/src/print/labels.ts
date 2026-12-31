// origin: siso build. Labels: which sheet or roll, where each stands on it, and what is on one. The letters are as large as the label lets
// them be, and a code is only drawn when a scanner can read it at that size. Millimetres in, strokes out (`flow.ts`). Pure.
import { barsFor, barsShape, shapeOf, sideFor, squareFor, type Look } from './codes.ts'
import { spelled, type Faces, type Weight } from './face.ts'
import type { Laid, Op, Page } from './flow.ts'

/** A sheet or a roll, in millimetres. */
export interface Stuff { id: string; name: string; /** The paper it is on. A roll has one label to a page. */ on: 'A4' | 'Letter' | 'roll'; wide: number; tall: number; across: number; down: number; left: number; top: number; /** From one label to the next, side by side and one under the other. */ gapX: number; gapY: number }
const PAPER = { A4: [210, 297], Letter: [215.9, 279.4] } as const, INCH = 25.4
const sheet = (id: string, on: 'A4' | 'Letter', wide: number, tall: number, across: number, down: number, gapX = 0, gapY = 0): Stuff => { const [w, h] = PAPER[on]; return { id, name: `Avery ${id}`, on, wide, tall, across, down, gapX, gapY, left: (w - across * wide - (across - 1) * gapX) / 2, top: (h - down * tall - (down - 1) * gapY) / 2 } }
export const roll = (wide: number, tall: number): Stuff => ({ id: `${wide}x${tall}`, name: `${wide} × ${tall} mm`, on: 'roll', wide, tall, across: 1, down: 1, left: 0, top: 0, gapX: 0, gapY: 0 })
/** The sheets sold most. A maker's number stands for one layout, and most other makers name it on the pack. */
export const STUFF: Stuff[] = [
  sheet('L7160', 'A4', 63.5, 38.1, 3, 7, 2.5), sheet('L7159', 'A4', 63.5, 33.9, 3, 8, 2.5), sheet('L7163', 'A4', 99.1, 38.1, 2, 7, 2.5), sheet('L7162', 'A4', 99.1, 33.9, 2, 8, 2.5), sheet('L7173', 'A4', 99.1, 57, 2, 5, 2.5), sheet('L7165', 'A4', 99.1, 67.7, 2, 4, 2.5), sheet('L7651', 'A4', 38.1, 21.2, 5, 13, 2.5),
  sheet('5160', 'Letter', 2.625 * INCH, INCH, 3, 10, INCH / 8), sheet('5163', 'Letter', 4 * INCH, 2 * INCH, 2, 5, INCH * 3 / 16), sheet('5164', 'Letter', 4 * INCH, INCH * 10 / 3, 2, 3, INCH * 3 / 16), sheet('5167', 'Letter', 1.75 * INCH, INCH / 2, 4, 20, INCH * 0.3),
  roll(40, 30), roll(50, 30), roll(58, 40), roll(100, 50), roll(100, 150),
]
export interface Own { on: Stuff['on']; wide: number; tall: number; left: number; top: number; gapX: number; gapY: number }
/** A size of one's own: as many as go on the sheet from its first one on. Undefined when not even one does. */
export function ownStuff({ on, wide, tall, left, top, gapX, gapY }: Own): Stuff | undefined {
  if (![wide, tall].every((one) => one >= 8 && one <= 400) || ![left, top, gapX, gapY].every((one) => one >= 0 && one <= 200)) return undefined
  if (on === 'roll') return { ...roll(wide, tall), id: 'own' }
  const [w, h] = PAPER[on], fit = (room: number, one: number, gap: number) => Math.floor((room + gap + 0.05) / (one + gap)), across = fit(w - left, wide, gapX), down = fit(h - top, tall, gapY)
  return across > 0 && down > 0 ? { id: 'own', name: `${wide} × ${tall} mm`, on, wide, tall, across, down, left, top, gapX, gapY } : undefined
}

export interface Label { name: string; /** Small, one under the other. */ lines: string[]; price?: string; code?: string }
export interface How { look: Look; /** The first free label on a sheet that is begun, from 0. */ from?: number; /** The edges are printed too, to hold a trial on plain paper against the sheet. */ edges?: boolean; /** Draws the first so many pages. The rest is only measured. */ shown?: number }
export interface Labels extends Laid { /** All the pages there are, drawn or not. */ many: number; /** The labels, by their place in the list, on which the code does not fit or is nothing a code can say. */ bare: number[]; /** The name is cut short on these. */ cut: number[] }

const MM = 72 / INCH, BLACK = '#000000', /** One dot of a label printer (203 to the inch). A bar is a whole number of them, so none comes out thicker than its neighbour. */ DOT = 72 / 203
export function layLabels(all: Label[], stuff: Stuff, faces: Faces, { look, from = 0, edges, shown = Infinity }: How): Labels {
  const on = stuff.across * stuff.down, first = stuff.on === 'roll' ? 0 : Math.min(Math.max(0, Math.floor(from)), on - 1), [wide, tall] = stuff.on === 'roll' ? [stuff.wide, stuff.tall] : PAPER[stuff.on], lost = new Set<string>(), bare: number[] = [], cut: number[] = [], pages: Page[] = []
  // One run has one size of letters. Only a name that is longer than most is written smaller.
  const one = (label: Label, draw: boolean, most?: number) => layOne(label, stuff.wide * MM, stuff.tall * MM, faces, look, draw, (letter) => lost.add(letter), most), sizes = all.map((label, n) => { const { size, bare: no, cut: short } = one(label, false); if (no) bare.push(n); if (short) cut.push(n); return size }).sort((a, z) => a - z), most = sizes[Math.floor(sizes.length * 0.2)]
  all.slice(0, shown * on - first).forEach((label, n) => {
    const place = (n + first) % on, page = place === 0 || !pages.length ? { wide: wide * MM, tall: tall * MM, ops: [] as Op[] } : pages.at(-1)!; if (page !== pages.at(-1)) pages.push(page)
    const x = (stuff.left + (place % stuff.across) * (stuff.wide + stuff.gapX)) * MM, y = (stuff.top + Math.floor(place / stuff.across) * (stuff.tall + stuff.gapY)) * MM
    if (edges) page.ops.push({ t: 'box', x, y, wide: stuff.wide * MM, tall: stuff.tall * MM, edge: '#9aa0aa', w: 0.4 })
    for (const op of one(label, true, most).ops) page.ops.push('to' in op ? { ...op, x: op.x + x, y: op.y + y, to: op.to + x } : { ...op, x: op.x + x, y: op.y + y })
  })
  return { pages, lost: [...lost], bare, cut, many: Math.ceil((all.length + first) / on) }
}

function layOne(label: Label, wide: number, tall: number, faces: Faces, look: Look, draw: boolean, lost: (letter: string) => void, largest = 24): { ops: Op[]; size: number; bare?: boolean; cut?: boolean } {
  const pad = Math.min(8.5, Math.max(3.4, Math.min(wide, tall) * 0.075)), ops: Op[] = [], clean = (text: string, as: Weight) => spelled(text.trim(), faces[as], lost), said = label.code?.trim() ?? ''
  let { x, y, w, h } = { x: pad, y: pad, w: wide - 2 * pad, h: tall - 2 * pad }, drawn = false
  const bars = look !== 'qr' && said && (look === 'bars' || said.length <= 20) ? barsFor(said) : undefined
  if (bars) {
    // The white beside the bars belongs to the code. The edge of the label may be a part of it.
    let step = Math.floor(1.5 / DOT); while (step >= 2 && bars.bars.length * step * DOT + 2 * Math.max(pad, bars.quiet * step * DOT) > wide) step -= 1
    const under = Math.min(8, Math.max(5, tall * 0.075)), high = Math.min(60, h * (h < 50 ? 0.4 : 0.34))
    if (step >= 2 && high >= 11) {
      const by = step * DOT, at = Math.max(pad, bars.quiet * by), low = tall - pad
      ops.push({ t: 'path', x: at, y: low - under * 1.05 - high, by, d: barsShape(bars.bars, high / by), ink: BLACK })
      const text = clean(bars.under, 'plain'), size = Math.min(under, under * (wide - 2 * pad) / faces.plain.width(text, under)); ops.push({ t: 'text', x: at, y: low - under * 0.12, size, as: 'plain', ink: BLACK, text })
      // The words begin where the bars do.
      w -= at - x; x = at; h -= high + under * 1.05 + pad * 0.7; drawn = true
    }
  }
  if (said && !drawn && look !== 'bars') {
    const many = sideFor(said), beside = w >= h * 1.25, most = beside ? Math.min(h, w * 0.46) : Math.min(w, h * 0.56), step = many ? Math.min(Math.floor(most / many / DOT), Math.max(4, Math.floor(85 / many / DOT))) : 0
    if (step >= 2) {
      const by = step * DOT, side = many * by, quiet = Math.max(0, 4 * by - pad)
      if (draw) ops.push({ t: 'path', x: beside ? wide - pad - quiet - side : pad + quiet, y: beside ? pad + quiet + Math.max(0, (h - side - 2 * quiet) / 2) : tall - pad - quiet - side, by, d: shapeOf(squareFor(said)!), ink: BLACK })
      if (beside) w -= side + quiet + 4 * by; else h -= side + quiet + 4 * by
      drawn = true
    }
  }
  const name = clean(label.name, 'bold'), price = label.price ? clean(label.price, 'bold') : '', lines = label.lines.map((one) => clean(one, 'plain')).filter(Boolean)
  // The largest letters that fit win. The name may take three lines, the rest one each.
  const highs = (size: number) => ({ small: Math.max(5, Math.min(size * 0.72, 11)), big: size * (price ? 1.55 : 1) })
  const fits = (size: number) => { const { small, big } = highs(size), rows = wrap(name, faces, size, w); return rows && rows.length <= 3 && rows.length * size * 1.16 + lines.length * small * 1.3 + (price ? big * 1.2 : 0) <= h && lines.every((one) => faces.plain.width(one, small) <= w) && (!price || faces.bold.width(price, big) <= w) ? rows : undefined }
  let size = Math.min(largest, 24, Math.max(9, tall * 0.14)), rows = fits(size); while (!rows && size > 5) { size -= 0.25; rows = fits(size) }
  const { small, big } = highs(size), room = h - lines.length * small * 1.3 - (price ? big * 1.2 : 0), short = !rows
  if (!rows) rows = shorten(name, faces, size, w, Math.max(1, Math.min(3, Math.floor(room / (size * 1.16)))))
  let at = y; const put = (text: string, as: Weight, size: number, high: number) => { if (text) ops.push({ t: 'text', x, y: at + high / 2 + size * 0.365, size: Math.min(size, size * w / Math.max(w, faces[as].width(text, size))), as, ink: BLACK, text }); at += high }
  for (const row of rows) put(row, 'bold', size, size * 1.16)
  for (const line of lines) if (at + small * 1.3 <= y + h + 0.5) put(line, 'plain', small, small * 1.3)
  if (price) { at = Math.max(at, y + h - big * 1.12); if (at + big <= y + h + big * 0.3) put(price, 'bold', big, big * 1.12) }
  return { ops, size, ...(said && !drawn ? { bare: true } : {}), ...(short ? { cut: true } : {}) }
}
/** Words into lines. Undefined when one word alone is wider than the label: smaller letters come first, a broken word last. */
function wrap(text: string, faces: Faces, size: number, most: number): string[] | undefined {
  const rows: string[] = ['']
  for (const word of text.split(/\s+/)) { if (faces.bold.width(word, size) > most) return undefined; const longer = rows.at(-1) ? `${rows.at(-1)} ${word}` : word; if (faces.bold.width(longer, size) <= most) rows[rows.length - 1] = longer; else rows.push(word) }
  return rows
}
function shorten(text: string, faces: Faces, size: number, most: number, many: number): string[] {
  const rows: string[] = []; let left = text
  while (left && rows.length < many) {
    const letters = [...left]; let cut = letters.length; while (cut > 1 && faces.bold.width(letters.slice(0, cut).join('') + (rows.length === many - 1 && cut < letters.length ? '…' : ''), size) > most) cut -= 1
    const space = letters.slice(0, cut + 1).lastIndexOf(' '), at = cut < letters.length && space > cut * 0.5 && rows.length < many - 1 ? space : cut
    rows.push(letters.slice(0, at).join('').trim() + (rows.length === many - 1 && at < letters.length ? '…' : '')); left = letters.slice(at).join('').trim()
  }
  return rows
}
