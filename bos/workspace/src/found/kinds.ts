// origin: siso build. The kinds of data Found keeps (`phrase`, `moved`, `leaf`, `heading`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, type Lang } from '../base/kind.ts'

/** Words we want to be found for (`found/phrase.ts`), the page they belong to (`p:<product>`, `c:<shelf>`, `r:<page of words>`, `home`), and where we stood: once a
 *  day at most, and a day that is over is never changed. */
export interface Phrase { id: string; words: string; page?: string; stands: PhraseStand[]; by: string; at: number }
/** `at`: the place, 1 is on top; nothing: not among the first hundred. `shown`, `taps`: how often it was seen and pressed there, as the search console counts. */
export interface PhraseStand { day: string; at: number | null; from: 'typed' | 'file'; shown?: number; taps?: number; by: string }
/** An old address that goes on working (`found/moved.ts`): where it leads now, and how often it was still used, by day. Only the server counts. */
export interface Moved { id: string; from: string; to: string; uses?: Record<string, number>; by: string; at: number }
/** A page of words in the shop (`found/leaf.ts`): written in Docs, one page for each language. `sign`: whose name stands under it; `day`: the day that is written there. */
export interface Leaf { id: string; kind: LeafKind; slug: string; docs: Partial<Record<Lang, string>>; sign?: string; day: string; on: boolean; /** It stands at the foot of every page of the shop. */ foot?: boolean; by: string; at: number }
export type LeafKind = 'about' | 'care' | 'guide' | 'story'
/** What search engines read of a page of the shop where that is not what the page says itself. Its `id` is the page's (`found/pages.ts`). */
export interface Heading { id: string; title?: Partial<Record<Lang, string>>; about?: Partial<Record<Lang, string>>; by: string; at: number }

export const found = defineModuleKinds({
  id: 'found',
  page: { part: 'marketing', group: 'push', after: 'adverts' },
  kinds: {
    phrase: kind<Phrase>('marketing'),
    moved: kind<Moved>('marketing'),
    leaf: kind<Leaf>('marketing'),
    heading: kind<Heading>('marketing'),
  },
})
