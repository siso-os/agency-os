// origin: siso build. The kinds of data Wins keeps (`thanks`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** One person thanks others, for everybody to see. `mark` says what for (`wins/marks.ts`), `ink` is the colour of the card. */
export interface Thanks { id: string; by: string; to: string[]; at: number; words: string; mark: string; ink?: string; /** Who is glad with them. */ glad?: Record<string, boolean>
  /** What it was about. */
  on?: { of: 'row' | 'doc' | 'room' | 'day' | 'thread' | 'goal'; id: string; at?: string } }

export const wins = defineModuleKinds({
  id: 'wins',
  page: { group: 'team', after: 'flow' },
  asks: true,
  finds: true,
  kinds: {
    thanks: kind<Thanks>(null, { href: (id) => to('wins', 'at', id) }),
  },
})
