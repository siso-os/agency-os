// origin: siso build. Cards of many sizes laid out without a hole, whatever the width. They keep their order and are broken into bands
// the way a good typesetter breaks a paragraph: all breaks are weighed at once, and what is over or short in a band is shared out,
// taken first from the card with the most room to spare.
export interface Piece { id: string; /** Of twelve. */ wide: number; tall?: boolean }
export interface Place { id: string; x: number; y: number; w: number; h: number }
export interface Packed { places: Map<string, Place>; rows: number; cols: number; bands: string[][] }

interface Column { ids: string[]; want: number; least: number; w: number }
export const colsFor = (width: number) => (width >= 1000 ? 12 : width >= 620 ? 6 : 1)
const least = (wide: number, cols: number) => Math.min(cols, cols === 12 ? (wide <= 4 ? 3 : 4) : wide <= 4 ? 2 : 3)
const inCols = (wide: number, cols: number) => (cols === 12 ? Math.min(12, Math.max(3, Math.round(wide))) : Math.min(cols, Math.max(2, Math.round((wide * cols) / 12))))

/** Beside a tall card two low ones stand on each other; one that is left over stands tall itself. */
function columnsOf(band: Piece[], cols: number): Column[] {
  const tall = band.some((one) => one.tall), out: (Column & { open?: boolean })[] = []
  for (const one of band) {
    const want = inCols(one.wide, cols), min = least(one.wide, cols), last = out.at(-1)
    if (tall && !one.tall && last?.open) { last.ids.push(one.id); last.want = Math.max(last.want, want); last.least = Math.max(last.least, min); last.open = false }
    else out.push({ ids: [one.id], want, least: min, w: want, open: tall && !one.tall })
  }
  for (const one of out) one.w = one.want
  return out
}
/** `held` is under somebody's hand: it is as wide as they make it and the others give way. */
function fill(columns: Column[], cols: number, held?: { id: string; w: number }): Column[] | null {
  const mine = held && columns.find((one) => one.ids.includes(held.id)), others = columns.filter((one) => one !== mine)
  if (mine && held) mine.w = Math.min(Math.max(held.w, 1), cols - others.reduce((n, one) => n + one.least, 0))
  if (columns.reduce((n, one) => n + (one === mine ? one.w : one.least), 0) > cols) return null
  const free = others.length ? others : columns; let over = columns.reduce((n, one) => n + one.w, 0) - cols
  for (; over > 0; over -= 1) free.reduce((a, z) => (z.w - z.least > a.w - a.least ? z : a)).w -= 1
  for (; over < 0; over += 1) free.reduce((a, z) => ((z.w + 1) / z.want < (a.w + 1) / a.want ? z : a)).w += 1
  return columns
}
const costs = (band: Piece[], cols: number) => {
  const columns = columnsOf(band, cols); if (columns.reduce((n, one) => n + one.least, 0) > cols) return null
  const total = columns.reduce((n, one) => n + one.want, 0), tall = band.some((one) => one.tall), odd = tall ? columns.filter((one) => one.ids.length === 1 && !band.find((each) => each.id === one.ids[0])!.tall).length : 0
  return ((total - cols) / cols) ** 2 + odd * .05 + .004
}
export function pack(cards: Piece[], cols: number, held?: { id: string; w: number }): Packed {
  const places = new Map<string, Place>(), bands: string[][] = []; let y = 0
  if (cols === 1) { for (const one of cards) { const h = one.tall ? 2 : 1; places.set(one.id, { id: one.id, x: 0, y, w: 1, h }); bands.push([one.id]); y += h } return { places, rows: y, cols, bands } }
  // The best way to break the first n cards into bands, for every n.
  const best: { cost: number; from: number }[] = [{ cost: 0, from: 0 }]
  for (let n = 1; n <= cards.length; n += 1) { let found = { cost: Infinity, from: n - 1 }; for (let from = n - 1; from >= 0 && n - from <= cols; from -= 1) { const cost = costs(cards.slice(from, n), cols); if (cost === null) continue; const all = best[from]!.cost + cost; if (all < found.cost - 1e-9) found = { cost: all, from } } best.push(found) }
  const cuts: [number, number][] = []; for (let n = cards.length; n > 0; n = best[n]!.from) cuts.unshift([best[n]!.from, n])
  for (const [from, until] of cuts) {
    const band = cards.slice(from, until), h = band.some((one) => one.tall) ? 2 : 1, own = held && band.some((one) => one.id === held.id) ? held : undefined, columns = fill(columnsOf(band, cols), cols, own) ?? fill(columnsOf(band, cols), cols)!
    let x = 0
    for (const one of columns) { one.ids.forEach((id, at) => places.set(id, { id, x, y: y + at, w: one.w, h: one.ids.length > 1 ? 1 : h })); x += one.w }
    bands.push(band.map((one) => one.id)); y += h
  }
  return { places, rows: y, cols, bands }
}
/** Where a card lifted out comes down: of all the places it could stand in, the one whose middle is nearest. It changes its mind only
 *  for a place that is clearly nearer, so nothing trembles under the hand. */
export function nearest(cards: Piece[], id: string, cols: number, at: { x: number; y: number }, now: number, size: { x: number; y: number }): number {
  const one = cards.find((each) => each.id === id)!, rest = cards.filter((each) => each.id !== id), away = (n: number) => { const spot = pack([...rest.slice(0, n), one, ...rest.slice(n)], cols).places.get(id)!; return Math.hypot((spot.x + spot.w / 2 - at.x) * size.x, (spot.y + spot.h / 2 - at.y) * size.y) }
  let best = now, far = away(now) - 28
  for (let n = 0; n <= rest.length; n += 1) { if (n === now) continue; const d = away(n); if (d < far) { far = d; best = n } }
  return best
}
/** An order between two others, so that moving one card writes one card. */
export const between = (cards: { order: number }[], n: number) => { const before = cards[n - 1]?.order, after = cards[n]?.order; return before === undefined ? (after ?? 1) - 1 : after === undefined ? before + 1 : (before + after) / 2 }
