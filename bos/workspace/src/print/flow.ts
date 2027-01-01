// origin: siso build. Lays a paper out: which line stands where, and what begins a new page. A head of a table comes again on each page, a
// heading never stands last, sums never stand without rows above them, and a name that is too long goes on in the next line. The outcome is
// a list of plain strokes (`Op`), which pdf.ts writes into a file and sheet.tsx shows on the page. Pure.
import { toTheEnd, type Bites } from '../base/bites.ts'
import { qrGrid, codePath } from './codes.ts'
import { SIZES, type Bit, type Block, type Cell, type Col, type Head, type Line, type Sheet } from './sheet.ts'
import { spelled, type Faces, type Weight } from './face.ts'

export type Op =
  /** `y` is where the letters stand on. */
  | { t: 'text'; x: number; y: number; size: number; as: Weight; ink: string; text: string }
  | { t: 'line'; x: number; y: number; to: number; w: number; ink: string }
  | { t: 'box'; x: number; y: number; wide: number; tall: number; ink?: string; edge?: string; w?: number }
  /** An SVG path in a measure of its own, `by` times as large on the paper. `w`: drawn as a stroke this thick. */
  | { t: 'path'; x: number; y: number; by: number; d: string; ink: string; w?: number }
  | { t: 'picture'; x: number; y: number; wide: number; tall: number; url: string }
  | { t: 'link'; x: number; y: number; wide: number; tall: number; href: string }
export interface Page { wide: number; tall: number; ops: Op[] }
export interface Laid { pages: Page[]; /** Letters no font here can draw. */ lost: string[] }

export const INK = '#15171c', SOFT = '#5c626f', HAIR = '#d5d8df'
const WORDS = { en: { page: 'Page', of: 'of', date: 'Date', name: 'Name' }, vi: { page: 'Trang', of: '/', date: 'Ngày', name: 'Họ tên' } }

/** Something that stands on one page, whole. */
interface Unit { tall: number; /** Room above it, left out at the top of a page. */ gap?: number; /** It never stands last on a page: what follows comes with it. */ keep?: boolean; /** Drawn again when it begins a page. */ over?: Unit; draw: (pen: Op[], y: number) => void }
interface Piece { text: string; as: Weight; href?: string; strike?: boolean }
type Row = Piece[]

const asOf = (bit: Bit): Weight => (bit.bold ? 'bold' : bit.slant ? 'slant' : 'plain')
/** Where the letters stand in a line of this height. */
const standing = (tall: number, size: number) => tall / 2 + size * 0.365

export function lay(sheet: Sheet, faces: Faces, pictures: (url: string) => { wide: number; tall: number } | undefined = () => undefined): Laid {
  return toTheEnd(layInBites(sheet, faces, pictures))
}
export function* layInBites(sheet: Sheet, faces: Faces, pictures: (url: string) => { wide: number; tall: number } | undefined = () => undefined): Bites<Laid> {
  const [short, long] = SIZES[sheet.size], isRoll = sheet.size === '80mm', isCompact = sheet.size === 'A5', wide = sheet.wide && !isRoll ? long : short, tall = sheet.wide && !isRoll ? short : long, left = isRoll ? 10 : isCompact ? 34 : 51, right = wide - left, room = right - left, top = isRoll ? 12 : isCompact ? 34 : 48, bottom = isRoll ? 10_000 : tall - (isCompact ? 46 : 58), said = WORDS[sheet.lang], lost = new Set<string>()
  const clean = (text: string, as: Weight) => spelled(text, faces[as], (letter) => lost.add(letter)), measure = (text: string, as: Weight, size: number) => faces[as].width(text, size)

  /** Words into lines no wider than this. One that is wider than a whole line is broken, after a dash or a dot when there is one. */
  function wrap(bits: Bit[], size: number, most: number): Row[] {
    const rows: Row[] = [[]]; let used = 0
    const put = (piece: Piece, w: number) => { const row = rows.at(-1)!, last = row.at(-1); if (last && last.as === piece.as && last.href === piece.href && last.strike === piece.strike) last.text += piece.text; else row.push({ ...piece }); used += w }
    const next = () => { const row = rows.at(-1)!, last = row.at(-1); if (last) last.text = last.text.replace(/ +$/, ''); rows.push([]); used = 0 }
    for (const bit of bits) {
      const as = asOf(bit), more = { as, ...(bit.href ? { href: bit.href } : {}), ...(bit.strike ? { strike: true } : {}) }
      for (const [n, part] of bit.text.split('\n').entries()) {
        if (n) next()
        for (let word of clean(part, as).split(/(?<= )(?! )/)) {
          let w = measure(word.replace(/ +$/, ''), as, size)
          if (used && used + w > most + 0.01) next()
          while (w > most + 0.01) {
            let cut = 0, sum = 0; const letters = [...word]
            while (cut < letters.length) { const one = measure(letters[cut]!, as, size); if (sum + one > most) break; sum += one; cut += 1 }
            const near = Math.max(...['-', '/', '.', '@', '_', ','].map((sign) => letters.slice(0, cut).lastIndexOf(sign))) + 1, at = Math.max(1, near > cut * 0.5 ? near : cut), piece = letters.slice(0, at).join('')
            put({ text: piece, ...more }, measure(piece, as, size)); next(); word = letters.slice(at).join(''); w = measure(word.replace(/ +$/, ''), as, size)
          }
          if (word) put({ text: word, ...more }, measure(word, as, size))
        }
      }
    }
    return rows
  }
  const lines = (text: string, as: Weight, size: number, most: number) => wrap([{ text, bold: as === 'bold', slant: as === 'slant' }], size, most)
  function write(pen: Op[], row: Row, x: number, y: number, size: number, ink: string, end = false) {
    let at = end ? x - row.reduce((sum, one) => sum + measure(one.text, one.as, size), 0) : x
    for (const { text, as, href, strike } of row) {
      const w = measure(text, as, size)
      if (text) pen.push({ t: 'text', x: at, y, size, as, ink: href ? sheet.ink : ink, text })
      if (strike) pen.push({ t: 'line', x: at, y: y - size * 0.27, to: at + w, w: size * 0.06, ink })
      if (href) { pen.push({ t: 'line', x: at, y: y + size * 0.16, to: at + w, w: size * 0.05, ink: sheet.ink }, { t: 'link', x: at, y: y - size, wide: w, tall: size * 1.3, href }) }
      at += w
    }
  }
  /** A few lines of one kind, which stand together. */
  const text = (rows: Row[], size: number, high: number, ink: string, how: { x?: number; gap?: number; keep?: boolean; end?: boolean } = {}): Unit[] => rows.map((row, n) => ({ tall: size * high, ...(n === 0 && how.gap ? { gap: how.gap } : {}), ...(how.keep ? { keep: true } : rows.length > 1 && (n === 0 || n === rows.length - 2) ? { keep: true } : {}), draw: (pen, y) => write(pen, row, how.x ?? left, y + standing(size * high, size), size, ink, how.end) }))

  function headed(head: Head): Unit {
    if (isRoll) {
      const nameRows = lines(head.name, 'bold', 11, room), infoRows = head.lines.flatMap((one) => lines(one, 'plain', 7, room))
      return { tall: nameRows.length * 15 + infoRows.length * 10 + 10, draw: (pen, y) => {
        nameRows.forEach((row, n) => write(pen, row, left + room / 2 - row.reduce((sum, one) => sum + measure(one.text, one.as, 11), 0) / 2, y + n * 15 + standing(15, 11), 11, INK))
        infoRows.forEach((row, n) => write(pen, row, left + room / 2 - row.reduce((sum, one) => sum + measure(one.text, one.as, 7), 0) / 2, y + nameRows.length * 15 + n * 10 + standing(10, 7), 7, SOFT))
        pen.push({ t: 'line', x: left, y: y + nameRows.length * 15 + infoRows.length * 10 + 6, to: right, w: 0.6, ink: HAIR })
      } }
    }
    const size = isCompact ? 7.5 : 8.5, high = isCompact ? 11 : 12.6, side = Math.min(isCompact ? 140 : 190, room * 0.38), rows = head.lines.flatMap((one) => lines(one, 'plain', size, side)), logo = head.logo && pictures(head.logo.url) ? head.logo : undefined
    const picture = logo && { wide: Math.min(isCompact ? 120 : 170, (isCompact ? 30 : 38) * logo.wide), tall: 0 }, name = !picture || logo!.wide <= 1.75 ? lines(head.name, 'bold', picture ? (isCompact ? 11 : 12) : (isCompact ? 14 : 16), room - side - 24 - (picture ? picture.wide + 12 : 0)) : [], named = picture && !name.length ? lines(head.name, 'bold', size, side) : []
    if (picture) picture.tall = picture.wide / logo!.wide
    const step = picture ? 16 : isCompact ? 18 : 20, own = Math.max(picture ? picture.tall : 0, name.length * step), beside = [...named, ...rows], widest = Math.max(0, ...beside.map((row) => row.reduce((sum, one) => sum + measure(one.text, one.as, size), 0)))
    return { tall: Math.max(own, beside.length * high) + (isCompact ? 28 : 46), draw: (pen, y) => {
      if (picture) pen.push({ t: 'picture', x: left, y, wide: picture.wide, tall: picture.tall, url: logo!.url })
      name.forEach((row, n) => write(pen, row, left + (picture ? picture.wide + 12 : 0), y + (own - name.length * step) / 2 + n * step + standing(step, picture ? (isCompact ? 11 : 12) : (isCompact ? 14 : 16)), picture ? (isCompact ? 11 : 12) : (isCompact ? 14 : 16), INK))
      beside.forEach((row, n) => write(pen, row, right - widest, y + n * high + standing(high, size), size, n < named.length ? INK : SOFT))
    } }
  }
  function* rowsOf({ cols, rows, sums }: { cols: Col[]; rows: Cell[][]; sums?: Line[] }): Bites<Unit[]> {
    const many = cols.length > 7, size = isRoll ? 7.5 : isCompact ? 8 : many ? 8 : 9.5, small = isRoll ? 6.5 : Math.max(6.8, size - 1.5), high = size * 1.42, pad = isRoll ? 3.5 : isCompact ? 4.5 : many ? 4.5 : 6.5, between = isRoll ? 8 : isCompact ? 9 : many ? 10 : 16, out: Unit[] = []
    const wordy = (text: string, as: Weight, at: number) => Math.max(0, ...clean(text, as).split(/[ \n]/).map((word) => measure(word, as, at))), one = (text: string, as: Weight, at: number) => Math.max(0, ...clean(text, as).split('\n').map((line) => measure(line, as, at)))
    const full: number[] = [], least: number[] = []
    // Measure in column order so the list of missing letters stays in first-use order.
    for (const [n, col] of cols.entries()) {
      let width = one(col.name, 'plain', small)
      for (const [r, row] of rows.entries()) {
        if (r % 64 === 0) yield
        width = Math.max(width, one(row[n]?.text ?? '', row[n]?.bold ? 'bold' : 'plain', size), one(row[n]?.small ?? '', 'plain', small))
      }
      full.push(width)
    }
    for (const [n, col] of cols.entries()) {
      let width = 0
      if (!col.end) for (const [r, row] of rows.entries()) {
        if (r % 64 === 0) yield
        width = Math.max(width, wordy(row[n]?.text ?? '', 'plain', size))
      }
      least.push(Math.min(full[n]!, col.end ? room * 0.4 : Math.max(wordy(col.name, 'plain', small), isRoll ? 28 : isCompact ? 34 : 44, Math.min(isRoll ? 72 : isCompact ? 80 : 110, width))))
    }
    // More columns than a page has room for: the rest of them comes below, with the first one again.
    const need = (list: number[]) => list.reduce((sum, each) => sum + least[each]!, 0) + (list.length - 1) * between, share = (most: number) => { const bands: number[][] = [[]]; for (const n of cols.keys()) { const band = bands.at(-1)!; if (band.length > 1 && (need([...band, n]) > room || band.length >= most)) bands.push([0, n]); else band.push(n) } return bands }
    let bands = share(cols.length); if (bands.length > 1) { const even = share(Math.ceil((cols.length - 1) / bands.length) + 1); if (even.length === bands.length) bands = even }
    for (const [which, band] of bands.entries()) {
      const free = room - (band.length - 1) * between, all = band.reduce((sum, n) => sum + full[n]!, 0), low = band.reduce((sum, n) => sum + least[n]!, 0), part = all > free ? Math.max(0, (free - low) / Math.max(0.01, all - low)) : 1
      const widths = new Map(band.map((n) => [n, all > free ? least[n]! + (full[n]! - least[n]!) * part : full[n]!])), loose = band.filter((n) => !cols[n]!.end), spare = Math.max(0, free - [...widths.values()].reduce((sum, w) => sum + w, 0))
      // What is over goes to the words: all of it to the one column that asks for it, a share to each of a table.
      if (loose.length) { const asks = loose.filter((n) => cols[n]!.grow), sharing = asks.length ? asks : loose; for (const n of sharing) widths.set(n, widths.get(n)! + spare / sharing.length) } else widths.set(band[0]!, widths.get(band[0]!)! + spare)
      const xs = new Map<number, number>(); let x = left
      for (const n of band) { xs.set(n, cols[n]!.end ? x + widths.get(n)! : x); x += widths.get(n)! + between }
      const names = band.map((n) => ({ n, rows: lines(cols[n]!.name, 'plain', small, widths.get(n)!) })), top_ = Math.max(1, ...names.map((each) => each.rows.length))
      const over: Unit = { tall: top_ * small * 1.35 + 7, draw: (pen, y) => { for (const each of names) each.rows.forEach((row, k) => write(pen, row, xs.get(each.n)!, y + (top_ - each.rows.length + k) * small * 1.35 + standing(small * 1.35, small), small, SOFT, cols[each.n]!.end)); pen.push({ t: 'line', x: left, y: y + top_ * small * 1.35 + 6, to: right, w: 0.9, ink: INK }) } }
      out.push({ ...over, gap: which ? 22 : 24, keep: true })
      const last = rows.length - 1
      for (const [r, cells] of rows.entries()) {
        if (r % 16 === 0) yield
        const parts = band.map((n) => { const cell = cells[n]; return { n, rows: lines(cell?.text ?? '', cell?.bold ? 'bold' : 'plain', size, widths.get(n)!), under: cell?.small ? lines(cell.small, 'plain', small, widths.get(n)!) : [] } })
        const rule = (pen: Op[], y: number) => pen.push({ t: 'line', x: left, y, to: right, w: r === last ? 0.9 : 0.4, ink: r === last ? INK : HAIR }), full_ = Math.max(high, ...parts.map((each) => each.rows.length * high + each.under.length * small * 1.4)), keep = r >= last - 1 && (r < last || !!sums?.length)
        const draw = (each: (typeof parts)[number], from: number, to: number, pen: Op[], y: number) => { each.rows.slice(from, to).forEach((row, k) => write(pen, row, xs.get(each.n)!, y + k * high + standing(high, size), size, INK, cols[each.n]!.end)) }
        if (full_ < (bottom - top) * 0.4) out.push({ tall: full_ + pad * 2, over, keep, draw: (pen, y) => { for (const each of parts) { draw(each, 0, each.rows.length, pen, y + pad); each.under.forEach((row, k) => write(pen, row, xs.get(each.n)!, y + pad + each.rows.length * high + k * small * 1.4 + standing(small * 1.4, small), small, SOFT, cols[each.n]!.end)) } rule(pen, y + full_ + pad * 2) } })
        // One row as long as a page goes on over the page, line by line.
        else { const each_ = parts.map((each) => ({ ...each, rows: [...each.rows, ...each.under] })), many_ = Math.max(...each_.map((each) => each.rows.length)); for (let k = 0; k < many_; k += 1) out.push({ tall: high + (k === 0 ? pad : 0) + (k === many_ - 1 ? pad : 0), over, keep: k === 0 || k === many_ - 2 || (keep && k === many_ - 1), draw: (pen, y) => { for (const each of each_) draw(each, k, k + 1, pen, y + (k === 0 ? pad : 0)); if (k === many_ - 1) rule(pen, y + high + pad) } }) }
      }
    }
    if (!rows.length) out.push({ tall: 8, draw: () => {} })
    const sumBig = isRoll ? 9 : isCompact ? 10.5 : 11.5, sumSmall = isRoll ? 7.5 : isCompact ? 8.5 : 9.5, wideName = Math.max(0, ...(sums ?? []).map((one) => measure(clean(one.name, 'plain'), one.strong ? 'bold' : 'plain', one.strong ? sumBig : sumSmall))), wideSum = Math.max(0, ...(sums ?? []).map((one) => measure(clean(one.value, 'plain'), one.strong ? 'bold' : 'plain', one.strong ? sumBig : sumSmall))), from = Math.max(left, right - Math.max(isRoll ? room : isCompact ? 170 : 210, wideName + wideSum + (isRoll ? 16 : 34)))
    for (const [n, one] of (sums ?? []).entries()) { const at = one.strong ? sumBig : sumSmall, h = one.strong ? (isRoll ? 20 : isCompact ? 23 : 27) : (isRoll ? 14 : isCompact ? 17 : 19), as: Weight = one.strong ? 'bold' : 'plain'; out.push({ tall: h, ...(n ? {} : { gap: isRoll ? 4 : 6 }), keep: n < sums!.length - 1, draw: (pen, y) => { if (one.strong && n) pen.push({ t: 'line', x: from, y: y + 2, to: right, w: 0.4, ink: HAIR }); write(pen, [{ text: clean(one.name, as), as }], from, y + standing(h + 2, at), at, one.strong ? INK : SOFT); write(pen, [{ text: clean(one.value, as), as }], right, y + standing(h + 2, at), at, INK, true) } }) }
    return out
  }
  function* unitsOf(one: Block, at: number): Bites<Unit[]> {
    switch (one.is) {
      case 'big': {
        let size = isRoll ? 22 : isCompact ? 28 : 38; while (size > (isRoll ? 14 : 20) && measure(clean(one.value, 'bold'), 'bold', size) > room) size -= 1
        return [...text(lines(one.value, 'bold', size, room), size, 1.16, sheet.ink, { gap: isRoll ? 6 : 10, keep: true }), ...(one.by ? text(lines(one.by, 'bold', isRoll ? 8.5 : isCompact ? 11 : 13, room), isRoll ? 8.5 : isCompact ? 11 : 13, 1.45, INK, { gap: 2 }) : [])]
      }
      case 'facts': {
        const size = isRoll ? 7.5 : isCompact ? 8.5 : 9.5, high = isRoll ? 11 : isCompact ? 12.5 : 14
        if (isRoll) {
          const rows = one.list.flatMap((fact) => [...lines(fact.name, 'plain', 6.5, room), ...fact.lines.flatMap((line, at) => lines(line, at === 0 ? 'bold' : 'plain', size, room))])
          const parts = one.list.map((fact) => ({ name: lines(fact.name, 'plain', 6.5, room)[0]!, rows: fact.lines.flatMap((line, at) => lines(line, at === 0 ? 'bold' : 'plain', size, room)) }))
          const tallRoll = parts.reduce((sum, part) => sum + 10 + part.rows.length * high + 4, 0) || rows.length * high
          return [{ tall: tallRoll, gap: 10, draw: (pen, y) => { let at = y; for (const part of parts) { write(pen, part.name, left, at + standing(10, 6.5), 6.5, SOFT); at += 10; part.rows.forEach((row) => { write(pen, row, left, at + standing(high, size), size, INK); at += high }); at += 4 } } }]
        }
        const n = Math.max(1, one.list.length), first = n === 1 ? room : room * (n > 2 ? 0.42 : 0.48), each = n === 1 ? 0 : (room - first) / (n - 1)
        const parts = one.list.map((fact, k) => ({ x: left + (k ? first + (k - 1) * each : 0), name: lines(fact.name, 'plain', isCompact ? 7 : 8, (k ? each : first) - 10)[0]!, rows: fact.lines.flatMap((line, at) => lines(line, k === 0 && at === 0 ? 'bold' : 'plain', size, (k ? each : first) - 10)) })), most = Math.max(0, ...parts.map((part) => part.rows.length))
        return [{ tall: 14 + most * high, gap: isCompact ? 16 : 26, draw: (pen, y) => { for (const part of parts) { write(pen, part.name, part.x, y + standing(12, isCompact ? 7 : 8), isCompact ? 7 : 8, SOFT); part.rows.forEach((row, k) => write(pen, row, part.x, y + 14 + k * high + standing(high, size), size, INK)) } } }]
      }
      case 'rows': return yield* rowsOf(one)
      case 'words': {
        const { as } = one, big = typeof as === 'number', size = isRoll ? (as === 'small' || as === 'code' ? 6.8 : big ? 9.5 : 7.5) : as === 1 ? (isCompact ? 15 : 17) : as === 2 ? (isCompact ? 12 : 13.5) : as === 3 ? 11 : as === 'small' ? 8.5 : as === 'code' ? 8.5 : (isCompact ? 9 : 10), high = big ? 1.3 : 1.5, step = isRoll ? 10 : 16, x = left + (one.deep ?? 0) * step + (one.mark ? step : 0) + (as === 'quote' ? 14 : as === 'code' ? 10 : 0), most = right - x - (as === 'code' ? 10 : 0)
        const rows = wrap(big ? one.bits.map((bit) => ({ ...bit, bold: true })) : as === 'quote' ? one.bits.map((bit) => ({ ...bit, slant: true })) : one.bits, size, most), units = text(rows, size, high, as === 'small' || as === 'quote' ? SOFT : INK, { x, gap: big ? (as === 1 ? 20 : 15) : sheet.blocks[at - 1]?.is === 'rows' ? (isRoll ? 10 : 22) : one.mark ? 2.5 : (isRoll ? 4 : 7), keep: big })
        return units.map((unit, n) => ({ ...unit, draw: (pen, y) => { if (one.mark && n === 0) mark(pen, one.mark, x - step, y + standing(size * high, size), size); if (as === 'code') pen.push({ t: 'box', x: left, y, wide: room, tall: size * high + 0.4, ink: '#f3f4f6' }); unit.draw(pen, y) } }))
      }
      case 'picture': {
        const own = pictures(one.url)
        if (!own) return []
        const w = Math.min(room, one.wide ?? own.wide * 0.75, (bottom - top) * 0.62 * (own.wide / own.tall)), h = w * (own.tall / own.wide)
        return [{ tall: h + 6, gap: 10, draw: (pen, y) => { pen.push({ t: 'picture', x: left, y, wide: w, tall: h, url: one.url }) } }]
      }
      case 'rule': return [{ tall: 1, gap: 14, draw: (pen, y) => { pen.push({ t: 'line', x: left, y, to: right, w: 0.4, ink: HAIR }) } }]
      case 'hand': {
        let size = 30; while (size > 12 && measure(clean(one.name, 'slant'), 'slant', size) > 260) size -= 1
        return [{ tall: 92, gap: 18, keep: true, draw: (pen, y) => { if (one.drawn) pen.push({ t: 'path', x: left, y, by: 0.8, d: one.drawn, ink: INK, w: 2.4 }); else write(pen, [{ text: clean(one.name, 'slant'), as: 'slant' }], left, y + 68, size, INK); pen.push({ t: 'line', x: left, y: y + 82, to: left + 260, w: 0.6, ink: INK }) } }]
      }
      case 'sign': { const n = one.who.length, each = (room - (n - 1) * 26) / n; return [{ tall: 78, gap: 20, draw: (pen, y) => { one.who.forEach((who, k) => { const x = left + k * (each + 26); pen.push({ t: 'line', x, y: y + 46, to: x + each, w: 0.6, ink: INK }); write(pen, lines(who, 'bold', 8.5, each)[0]!, x, y + 46 + standing(16, 8.5), 8.5, INK); write(pen, [{ text: clean(`${said.name}, ${said.date.toLowerCase()}`, 'plain'), as: 'plain' }], x, y + 59 + standing(12, 8), 8, SOFT) }) } }] }
      case 'qr': {
        let grid: boolean[][]
        try { grid = qrGrid(one.payload) } catch { return [] }
        const quiet = 4, side = grid.length + quiet * 2, box = isRoll ? Math.min(116, room - 24) : isCompact ? 88 : 98, by = box / side, d = codePath(grid, quiet)
        if (isRoll) {
          const titleRows = one.title ? lines(one.title, 'bold', 8, room) : [], infoRows = (one.lines ?? []).flatMap((line) => lines(line, 'plain', 7.2, room))
          const tallQr = titleRows.length * 11 + box + 8 + infoRows.length * 10 + 12
          return [{ tall: tallQr, gap: 12, keep: true, draw: (pen, y) => {
            let at = y
            pen.push({ t: 'line', x: left, y: at, to: right, w: 0.4, ink: HAIR }); at += 6
            for (const row of titleRows) { const rw = row.reduce((sum, piece) => sum + measure(piece.text, piece.as, 8), 0); write(pen, row, left + (room - rw) / 2, at + standing(11, 8), 8, INK); at += 11 }
            const qx = left + (room - box) / 2
            pen.push({ t: 'box', x: qx, y: at + 2, wide: box, tall: box, ink: '#ffffff', edge: HAIR, w: 0.4 })
            pen.push({ t: 'path', x: qx, y: at + 2, by, d, ink: '#000000' }); at += box + 8
            for (const row of infoRows) { const rw = row.reduce((sum, piece) => sum + measure(piece.text, piece.as, 7.2), 0); write(pen, row, left + (room - rw) / 2, at + standing(10, 7.2), 7.2, SOFT); at += 10 }
          } }]
        }
        const pad = 12, gapText = 16, textW = room - box - gapText, titleSize = isCompact ? 9 : 10, bodySize = isCompact ? 8 : 9, bodyHigh = isCompact ? 12 : 13.5
        const titleRows = one.title ? lines(one.title, 'bold', titleSize, textW) : [], infoRows = (one.lines ?? []).flatMap((line) => lines(line, 'plain', bodySize, textW))
        const textH = titleRows.length * (titleSize + 4) + infoRows.length * bodyHigh, tallQr = Math.max(box, textH) + pad * 2
        return [{ tall: tallQr, gap: isCompact ? 14 : 20, keep: true, draw: (pen, y) => {
          pen.push({ t: 'line', x: left, y, to: right, w: 0.4, ink: HAIR })
          const qy = y + pad + (Math.max(box, textH) - box) / 2
          pen.push({ t: 'box', x: left, y: qy, wide: box, tall: box, ink: '#ffffff', edge: HAIR, w: 0.4 })
          pen.push({ t: 'path', x: left, y: qy, by, d, ink: '#000000' })
          let ty = y + pad + (Math.max(box, textH) - textH) / 2
          const tx = left + box + gapText
          for (const row of titleRows) { write(pen, row, tx, ty + standing(titleSize + 4, titleSize), titleSize, INK); ty += titleSize + 4 }
          for (const row of infoRows) { write(pen, row, tx, ty + standing(bodyHigh, bodySize), bodySize, SOFT); ty += bodyHigh }
        } }]
      }
    }
  }
  /** A box to tick is drawn, for no letter of the font looks like one; the rest is written. */
  function mark(pen: Op[], what: string, x: number, y: number, size: number) {
    if (what === '[ ]' || what === '[x]') { const side = size * 0.82; pen.push({ t: 'box', x, y: y - side + 0.6, wide: side, tall: side, edge: what === '[x]' ? sheet.ink : SOFT, w: 0.8, ...(what === '[x]' ? { ink: sheet.ink } : {}) }); if (what === '[x]') pen.push({ t: 'path', x: x + side * 0.2, y: y - side + 0.6 + side * 0.24, by: side / 10, d: 'M0 2.8L2.3 5.2L6.2 0.4', ink: '#ffffff', w: 1.5 }) } else write(pen, [{ text: clean(what, 'plain'), as: 'plain' }], x + (what === '•' ? 3 : 0), y, size, what === '•' ? sheet.ink : INK)
  }

  const doc = sheet.kind === 'doc' || sheet.kind === 'table', titleSize = isRoll ? 11.5 : isCompact ? (doc ? 19 : 11.5) : doc ? 24 : 13, units: Unit[] = [...(sheet.head ? [headed(sheet.head)] : []), ...text(lines(sheet.title, 'bold', titleSize, room), titleSize, doc ? 1.2 : 1.4, INK, { keep: true, ...(isRoll ? { gap: 4 } : {}) }), ...(doc ? [{ tall: 6, keep: true, draw: () => {} }] : [])]
  for (const [at, block] of sheet.blocks.entries()) {
    yield
    for (const unit of yield* unitsOf(block, at)) units.push(unit)
  }
  const pages: Page[] = [], begin = () => { pages.push({ wide, tall, ops: [] }); return pages.length === 1 ? top : top + 22 }
  let y = begin(), bare = true
  for (const [n, unit] of units.entries()) {
    if (n % 32 === 0) yield
    // As far as each holds on to the one after it, they go together.
    let need = 0
    for (let k = n; k < units.length; k += 1) { need += units[k]!.tall + (k === n && bare ? 0 : units[k]!.gap ?? 0); if (!units[k]!.keep) break }
    const whole = bottom - top - 22 - (unit.over?.tall ?? 0), alone = (unit.gap ?? 0) + unit.tall
    // What is too much for any page is only kept from being cut in the middle of a line.
    if (!bare && y + (need <= whole ? need : alone) > bottom) { y = begin(); bare = true; if (unit.over) { unit.over.draw(pages.at(-1)!.ops, y); y += unit.over.tall } }
    if (!bare) y += unit.gap ?? 0
    unit.draw(pages.at(-1)!.ops, y); y += unit.tall; bare = false
  }
  for (const [n, page] of pages.entries()) {
    const { ops } = page
    if (n % 16 === 0) yield
    if (isRoll) {
      let fy = y + 8
      if (sheet.foot) {
        ops.push({ t: 'line', x: left, y: fy, to: right, w: 0.4, ink: HAIR }); fy += 5
        for (const row of lines(sheet.foot, 'plain', 6.5, room)) { const rw = row.reduce((sum, piece) => sum + measure(piece.text, piece.as, 6.5), 0); write(ops, row, left + (room - rw) / 2, fy + standing(9, 6.5), 6.5, SOFT); fy += 9 }
      }
      page.tall = Math.max(180, Math.ceil(fy + 14))
      continue
    }
    const count = pages.length > 1 ? `${said.page} ${n + 1} ${said.of} ${pages.length}` : '', size = 7.5, at = tall - 30
    if (n) { write(ops, [{ text: clean(sheet.head?.name ?? sheet.title, 'bold'), as: 'bold' }, ...(sheet.head ? [{ text: clean(`  ${sheet.title}`, 'plain'), as: 'plain' as const }] : [])], left, top + 2, 8, SOFT) }
    if (count) write(ops, [{ text: count, as: 'plain' }], right, at, size, SOFT, true)
    if (sheet.foot) lines(sheet.foot, 'plain', size, room - (count ? 62 : 0)).slice(0, 2).forEach((row, k, all) => write(ops, row, left, at - (all.length - 1 - k) * 10.5, size, SOFT))
  }
  return { pages, lost: [...lost] }
}
