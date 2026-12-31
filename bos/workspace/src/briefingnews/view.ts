// origin: own build. The stories one looks at: only of what is picked and on, each once, the newest first. The page, the first page and the morning paper all ask here.
import type { Box } from '../base/box.ts'
import { pageOn } from '../roles/pages.ts'
import type { NewsPick, NewsStory } from './kinds.ts'
import { isPicked, sourcesOn } from './list.ts'

type Here = Pick<Box, 'one' | 'all' | 'me'>
const DAY = 86_400_000
export const pickOf = (box: Pick<Box, 'one'>): NewsPick | undefined => box.one('newspick', 'house') ?? undefined
export const timed = (one: NewsStory) => one.at ?? one.got
/** Made-up ones belong to a subject, not to a source, and only stand while no server fetches. */
export function storiesOf(all: readonly NewsStory[], pick: NewsPick | undefined): NewsStory[] {
  if (!isPicked(pick)) return []
  const on = new Set(sourcesOn(pick).map((one) => one.id)), seen = new Set<string>()
  return all.filter((one) => (one.sample ? pick.picks.includes(one.subject) : on.has(one.source))).sort((a, z) => timed(z) - timed(a) || (a.id < z.id ? -1 : 1)).filter((one) => { const key = one.href ?? one.id; return !seen.has(key) && !!seen.add(key) })
}
/** The day's newest, for whoever has the page. At most one of a source before the others had their turn. */
export function outsideOf(box: Here, now: number, most = 3): NewsStory[] {
  if (!pageOn(box, 'briefingnews')) return []
  const all = storiesOf(box.all('newsstory'), pickOf(box)).filter((one) => timed(one) <= now && timed(one) > now - DAY), from = new Set<string>(), first = all.filter((one) => !from.has(one.from) && !!from.add(one.from))
  return [...first, ...all.filter((one) => !first.includes(one))].slice(0, most).sort((a, z) => timed(z) - timed(a))
}
