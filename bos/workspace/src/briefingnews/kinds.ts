// origin: own build. News from outside: what the owner picked, the stories that came, when each source last answered, and what somebody has read.
import { defineModuleKinds, kind } from '../base/kind.ts'

/** A feed somebody typed in. */
export interface OwnFeed { id: string; url: string; name?: string }
/** What the owner wants to hear of. One for the house. Nothing picked: nothing is fetched. */
export interface NewsPick { id: string; picks: string[]; /** Single sources that are off. */ off: string[]; own: OwnFeed[]; /** Laid down with the made-up business: nothing is fetched for it. */ sample?: true; /** Somebody pressed "Fetch now". */ ask?: number; by: string; at: number }
/** One story as the feed gave it: its headline, its own short text cut to a few lines, and the way to the original. */
export interface NewsStory { id: string; source: string; subject: string; from: string; head: string; text?: string; /** Left out: the feed did not say, or said what cannot be. */ at?: number; href?: string; got: number; /** Made up, to look around. */ sample?: true }
export type NewsWrong = 'address' | 'inside' | 'gone' | 'large' | 'slow' | 'feed'
export interface NewsWent { at: number; /** When it last answered. */ good?: number; wrong?: NewsWrong; /** What the feed calls itself. */ name?: string }
export interface NewsGot { id: string; went: Record<string, NewsWent> }
/** What one person has read, by story. */
export interface NewsRead { id: string; ids: string[] }

export const briefingnews = defineModuleKinds({
  id: 'briefingnews',
  page: { group: 'day', few: true },
  kinds: {
    newspick: kind<NewsPick>(null),
    newsstory: kind<NewsStory>(null),
    newsgot: kind<NewsGot>(null),
    newsread: kind<NewsRead>(null),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** Pages this install may not have (news under ZERO_EGRESS=1): in no menu and no setting. True: it was on, and is again once the install may. */ shut?: Record<string, boolean>
  }
}
