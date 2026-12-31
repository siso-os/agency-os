// origin: siso build. The addresses of what is open to the world: 24 letters nobody can guess, and what stands behind one.
import type { Box } from '../base/box.ts'
import { dayIn } from '../base/clock.ts'
import type { Claim, Commission, Errand, Made, Feed, Hatch, Letter, Order, Shortlist, Site, Thread, Visit } from '../base/model.ts'
import type { Monthly } from '../retainer/kinds.ts'

export const KEY = /^[\w-]{22,64}$/
export const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, '-').replace(/\//g, '_')
/** Can whoever has the address of a paper still read it? What they signed stays theirs to read. */
export const isOpen = (letter: Partial<Pick<Letter, 'off' | 'signed'>>) => !letter.off || !!letter.signed
/** Its last day is over, and nobody signed it. */
export const isOver = (letter: Pick<Letter, 'until' | 'signed'>, today: string) => !letter.signed && !!letter.until && letter.until < today
/** Can somebody still hand something in by it? One that ran out and one taken back are the same to whoever stands outside. */
export const takesNow = (one: Pick<Hatch, 'off' | 'until'>, today: string) => !one.off && one.until >= today
const mail = (words?: string) => words?.trim().toLowerCase()
/** Did it go to whoever is in this talk? By the talk itself, by their row, or by the address they write from. */
export const isTheirs = (letter: Letter, thread: Pick<Thread, 'id' | 'row' | 'who'>) => letter.thread === thread.id || (!!letter.row && letter.row === thread.row) || (!!letter.email && mail(letter.email) === mail(thread.who.handle))
/** What they can read, those that wait for their name first. */
export const papersOf = (box: Pick<Box, 'all'>, thread: Thread) => { const waits = (one: Letter) => Number(!!one.sign && !one.signed); return box.all('letter').filter((one) => isOpen(one) && isTheirs(one, thread)).sort((a, z) => waits(z) - waits(a) || z.at - a.at) }
export type Behind = { site: Site } | { visit: Visit } | { thread: Thread } | { feed: Feed } | { letter: Letter } | { asked: Order } | { askedCase: Thread } | { hatch: Hatch } | { claim: Claim } | { errand: Errand } | { bought: Order } | { made: Made } | { commission: Commission } | { deal: Monthly } | { shortlist: Shortlist }
type Here = Pick<Box, 'one' | 'all'>
/** A page that is shut is the same as one that never was. */
export function behind(box: Here, key: string): Behind | undefined {
  if (!KEY.test(key)) return
  const site = box.all('site').find((one) => one.key === key)
  if (site) return site.on && site.kind !== 'mine' && site.kind !== 'shop' ? { site } : undefined
  const visit = box.all('visit').find((one) => one.key === key)
  if (visit) return { visit }
  const feed = box.all('feed').find((one) => one.key === key)
  if (feed) { const person = box.one('person', feed.id); return person && !person.left ? { feed } : undefined }
  const letter = box.all('letter').find((one) => one.key === key)
  // The address of a paper that was written anew leads to the one that stands instead of it.
  if (letter) { const now = isOpen(letter) ? letter : box.all('letter').find((one) => one.instead === letter.id && isOpen(one)); return now ? { letter: now } : undefined }
  const hatch = box.all('hatch').find((one) => one.key === key)
  if (hatch) return takesNow(hatch, dayIn(Date.now(), box.one('house', 'house')?.zone ?? 'UTC')) ? { hatch } : undefined
  const shortlist = box.all('shortlist').find((one) => one.key === key)
  if (shortlist) return takesNow(shortlist, dayIn(Date.now(), box.one('house', 'house')?.zone ?? 'UTC')) ? { shortlist } : undefined
  const asked = box.all('order').find((one) => one.asked?.key === key)
  if (asked) return { asked }
  const askedCase = box.all('thread').find((one) => one.asked?.key === key)
  if (askedCase) return { askedCase }
  const claim = box.all('claim').find((one) => one.key === key)
  if (claim) return { claim }
  const errand = box.all('errand').find((one) => one.key === key)
  if (errand) return { errand }
  const commission = box.all('commission').find((one) => one.key === key)
  if (commission) return { commission }
  const deal = box.all('deal').find((one) => one.key === key)
  if (deal) return deal.open ? { deal } : undefined
  const made = box.one('house', 'house')?.made
  if (made?.key === key) return made.open ? { made } : undefined
  // An order from the shop: only what is behind it about something that is wrong (`outside/after.ts`).
  const bought = box.all('order').find((one) => one.web?.key === key)
  if (bought) return { bought }
  const thread = box.all('thread').find((one) => one.page?.key === key)
  return thread?.page?.on && siteOf(box, 'mine')?.on !== false ? { thread } : undefined
}
/** The page of this kind. Of several shops it is the main one (`shop/shops.ts`). */
export const siteOf = (box: Here, kind: Site['kind']) => box.all('site').find((one) => one.kind === kind && !one.shop?.slug)
/** Where somebody outside finds it: on your server, or in this window when there is none. */
export const outHref = (key: string, served: boolean) => (served ? `/o/${key}` : `#/outside/see/${key}`)
