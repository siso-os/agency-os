// origin: siso build. A website's look tried on: the whole business as it would be, laid into a copy of it. Nothing of it is here until
// somebody keeps it, and then it is one step, so one press takes it back.
import { isOwnDrawing } from '../base/cover.ts'
import type { Box } from '../base/box.ts'
import type { Change, House, Site } from '../base/model.ts'
import { trial } from '../hands/trial.ts'
import { draftOf } from '../outside/sites.ts'
import { hasNoPrices } from './said.ts'
import { openKept, wouldLay } from '../ready/open.ts'

/** What was chosen of all that was found: what the business wears, and where customers reach it. */
export type Worn = Partial<Pick<House, 'name' | 'line' | 'look' | 'logo' | 'letters' | 'ground' | 'currency' | 'corners' | 'spacing' | 'sheet' | 'second'>>
export type Ways = Partial<Pick<Site, 'phone' | 'email' | 'place'>>
export interface Trying { /** The business as it would be. */ on: Box; /** What was found goes on, piece by piece as it comes. What was not found leaves what is there. */ wear(worn: Worn, ways?: Ways): void; /** What makes it so. */ step(): Change[] }

const said = <T extends object>(part: T) => Object.fromEntries(Object.entries(part).filter(([, one]) => one)) as Partial<T>
const frontOf = (box: Box) => box.all('site').find((one) => one.kind === 'front')
/** A copy with a ready-made business laid in it, with its examples or without, or as it stands. */
export async function tryOn(box: Box, trade?: string, rows = true, currency?: string): Promise<Trying> {
  const kept = trade ? await openKept(trade) : null, { on, step } = trial(box, box.me), open = !!frontOf(box)
  // The money first: the amounts that come are in it.
  if (currency && hasNoPrices(box)) on.patch('house', 'house', { currency })
  if (kept) on.take(wouldLay(on, kept, { first: true, rows }))
  return { on, step, wear: ({ currency: _, ...worn }, ways = {}) => {
    on.patch('house', 'house', said(worn))
    // A front page that customers see already is left as it is.
    if (open) return
    const front = frontOf(on) ?? draftOf(on, 'front')
    on.put('site', { ...front, ...said({ ...ways, line: worn.line, cover: isOwnDrawing(worn.ground) ? undefined : worn.ground }) })
  } }
}
