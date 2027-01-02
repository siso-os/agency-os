// origin: siso build. Public pages that a module brings besides the site itself (its jobs, its newsletter), and what an agent may do there. A module
// declares one in `<module>/page-hand.ts`; the hands find it where it stands and import nothing of the module.
/// <reference types="vite/client" />
import type { Box } from '../base/box.ts'

export interface PageHand {
  /** What an agent may call the page, in small letters without accents. No two modules share a word. */
  pages: readonly string[]
  write(box: Box, given: Readonly<Record<string, unknown>>): string
}
/** All of them by the word that opens them. One that does not fit stops the start: it was built with this core. */
export function handsByPage(found: Readonly<Record<string, { default?: PageHand }>>): ReadonlyMap<string, PageHand> {
  const all = new Map<string, PageHand>()
  for (const file of Object.keys(found).sort()) {
    const one = found[file]!.default
    if (!one || typeof one.write !== 'function' || !Array.isArray(one.pages) || !one.pages.length) throw new Error(`${file} declares no page hand: pages and write`)
    for (const page of one.pages) { if (all.has(page)) throw new Error(`${file}: another module answers to ${page}`); all.set(page, one) }
  }
  return all
}
let found: Record<string, { default: PageHand }> = {}
// Vite writes the files in here. Plain Node (`prove-rules.mjs`) has no glob and goes on without them. Never ask `typeof import.meta.glob`: a build has none
// either, so every page would be gone from it. Only the finding is in the try: a hand that does not fit still stops the start.
try { found = import.meta.glob<{ default: PageHand }>('../*/page-hand.ts', { eager: true }) } catch { /* no glob here */ }
const HERE = handsByPage(found)
export const pageHand = (page: string): PageHand | undefined => HERE.get(page)
