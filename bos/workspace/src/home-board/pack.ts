// origin: siso build. Where each card of the board will lie, worked out before anything on the page moves: so the hand always has the place
// nearest to it, and two cards never change places for ever because the page moved away under the hand.
export interface Lies { id: string; /** Columns. */ wide: number; high: number }
export interface Board { columns: number; /** Of one column. */ column: number; gap: { x: number; y: number }; /** Where the first card lies. */ from: { x: number; y: number } }
export interface Spot { id: string; x: number; y: number; w: number; h: number }

/** The cards in this order, laid as the grid of the page lays them: side by side while they fit, and a row is as high as its highest. */
export function pack(cards: readonly Lies[], { columns, column, gap, from }: Board): Spot[] {
  const out: Spot[] = []; let at = 0, y = from.y, high = 0
  for (const { id, wide, high: h } of cards) {
    const span = Math.min(wide, columns)
    if (at + span > columns) { y += high + gap.y; at = 0; high = 0 }
    out.push({ id, x: from.x + at * (column + gap.x), y, w: span * column + (span - 1) * gap.x, h }); at += span; high = Math.max(high, h)
  }
  return out
}
export interface Edges { top: number; bottom: number }
/** The height of the band above the tray of a phone where the page rolls: a thumb fits in it. */
export const BAND = 72
/** What the place of a hand says, whichever way it came there and however long it took. `tray`: where the tray lies when it stands under the page, as on a phone. Inside it the page stands still and what is let go of is put away; in the band above it, and at the top, the page rolls (-1 up to 1 down, the faster the nearer to the edge) and what is let go of stays on the page. */
export function reach(y: number, page: Edges, tray?: Edges): { away: boolean; roll: number } {
  if (tray && y >= tray.top) return { away: true, roll: 0 }
  const near = 90, low = tray ? BAND : near, bottom = Math.min(page.bottom, tray?.top ?? Infinity)
  const by = y < page.top + near ? (y - page.top - near) / near : y > bottom - low ? (y - bottom + low) / low : 0
  return { away: false, roll: Math.max(-1, Math.min(1, by)) }
}
/** Among all the places this card could take, the one whose middle is nearest to where it is held. The one it has now counts as nearer by `stay`: a hand is never quite still. */
export function nearest(cards: readonly Lies[], id: string, held: { x: number; y: number }, board: Board, stay = 28): number {
  const mine = cards.find((one) => one.id === id), rest = cards.filter((one) => one.id !== id), now = cards.findIndex((one) => one.id === id)
  if (!mine) return -1
  let best = now, least = Infinity
  for (let at = 0; at <= rest.length; at++) {
    const spot = pack([...rest.slice(0, at), mine, ...rest.slice(at)], board).find((one) => one.id === id)!
    const far = Math.hypot(spot.x + spot.w / 2 - held.x, spot.y + spot.h / 2 - held.y) - (at === now ? stay : 0)
    if (far < least) { least = far; best = at }
  }
  return best
}
