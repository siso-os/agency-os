// origin: siso build. What the server lets stand when people take in comments side by side: what was given has to be there, on the order it names, and no more
// than there is. Whoever came second is told, and takes in the page again: what is there by then is not counted twice.
import type { Evening } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { standOf, stockOf } from '../stock/stock.ts'
import { isByHand } from './take.ts'

export type Over = 'goods' | 'recount'
export function wrongSaid(here: World, was: Evening | null, now: Evening): Over | undefined {
  const had = new Set(was?.said.map((one) => one.id)), fresh = now.said.filter((one) => !had.has(one.id)), given = fresh.flatMap((one) => (one.got ?? []).filter((got) => got.order && got.n > 0).map((got) => ({ ...got, hand: isByHand(one) })))
  for (const { show, order } of given) { const one = here.one('order', order), shown = now.shows.find((each) => each.id === show); if (!shown || one?.evening?.id !== now.id) return 'recount' }
  for (const id of new Set(given.map((one) => one.show))) {
    const shown = now.shows.find((one) => one.id === id)!; if (tooMany(here, shown.good)) return 'goods'
    // A person may give more than the most for the night; comments may not.
    if (shown.most !== undefined && given.some((one) => one.show === id && !one.hand) && now.said.reduce((n, one) => n + (isByHand(one) ? 0 : (one.got ?? []).reduce((all, got) => all + (got.show === id && got.order ? got.n : 0), 0)), 0) > shown.most + backAgain(here, now, id)) return 'goods'
  }
  // One open order for each buyer: the same name twice was taken in at the same moment.
  const open = here.all('order').filter((one) => one.evening?.id === now.id && one.state === 'confirmed' && given.some((got) => got.order === one.id))
  for (const one of open) if (here.all('order').some((each) => each.id !== one.id && each.evening?.id === now.id && each.state === 'confirmed' && each.who.trim().toLowerCase() === one.who.trim().toLowerCase() && !here.all('payment').some((paid) => paid.order === each.id))) return 'recount'
}
/** More is kept for orders than lies there. What is kept by batch has a wall of its own (`holds`). */
function tooMany(here: World, good: string): boolean { const row = here.one('row', good), table = row && here.one('table', row.table); if (!row || !table || !stockOf(table)) return false; const { level, held } = standOf(here, table, row); return level !== undefined && level - held < 0 }
/** What orders gave back since without anybody writing so: they ran out of time, or were let go. */
const backAgain = (here: World, now: Evening, show: string) => { const off = new Set(here.all('order').filter((one) => one.evening?.id === now.id && one.state === 'cancelled').map((one) => one.id)); return now.said.reduce((n, one) => n + (one.got ?? []).reduce((all, got) => all + (got.show === show && got.order && off.has(got.order) ? got.n : 0), 0), 0) }
