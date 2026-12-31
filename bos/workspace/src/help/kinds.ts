// origin: siso build. The help centre: answers customers find by themselves at "/h". An answer is a page written in Docs; what stands here is where it hangs, whether it
// is open, and how often it helped. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to, type Lang } from '../base/kind.ts'

/** A shelf of answers: "Delivery", "Paying". */
export interface HelpShelf { id: string; name: string; /** What it is called in the other languages. */ said?: Partial<Record<Lang, string>>; /** One of our drawn marks. */ mark?: string; order: number; by: string; at: number }
/** One answer. It is written in Docs, a page for each language, and open to everybody while `on`. */
export interface HelpPage {
  id: string; slug: string; docs: Partial<Record<Lang, string>>; shelf?: string; order: number; on: boolean
  /** Who read it, by day; how many said it helped, and how many that it did not. Only the server counts. */
  reads?: Record<string, number>; yes?: number; no?: number
  by: string; at: number
}
/** What customers looked for and did not find, in their words, without names or numbers. Only the server writes it. `off`: it needs no answer of ours. */
export interface HelpMiss { id: string; words: string; lang: Lang; n: number; day: string; off?: boolean; at: number }

export const help = defineModuleKinds({
  id: 'help',
  page: { few: true, part: 'outside', group: 'sell', sideGroup: 'sell', after: 'outside' },
  asks: true,
  finds: true,
  kinds: {
    helpshelf: kind<HelpShelf>('outside'),
    helppage: kind<HelpPage>('outside', { href: (id) => to('help', id), name: (one) => one.slug }),
    helpmiss: kind<HelpMiss>('outside'),
  },
})
