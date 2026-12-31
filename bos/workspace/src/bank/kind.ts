// origin: siso build. Kinds owned by Bank: accounts, imported statements, entries, and booking habits.
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { References } from './named.ts'
import type { Columns, Format, Gap, Stand } from './read.ts'

/** An account at a bank, as its statements tell it (`bank/`). */
export interface Account { id: string; name: string; number?: string; bankBin?: string; currency: string; by: string; at: number
  /** What was on it at the end of that day, when no statement says. */ opens?: Stand
  /** How its files are written, once somebody has looked at one. */ reads?: Columns[]
  /** What is sure is booked without a yes. Only an owner says that. */ alone?: boolean; autoFeed?: boolean }
/** A file that was brought in: from which day to which, so many lines were new, so many were there already. */
export interface Statement { id: string; account: string; name: string; format: Format; layout?: string; from: string; until: string; opens?: Stand; closes?: Stand; many: number; twice: number; gaps?: Gap[]; by: string; at: number
  /** Selling-platform statement comparison kept beside bank statements (`bank/statement.ts`). */ platform?: PlatformRecord }
export interface PlatformRecord { source: string; dayVerified: boolean; stated: { day: string; action: 'primary' | 'private' | 'refund' | 'fee' | 'other'; units: number; cents: number | null; kinds: Partial<Record<string, number>> }[]; countedByDay: Record<string, number>; unknownLabels: string[]; credit?: { events: number; nullAmount: number }; release?: { by: string; note: string; at: number } }
/** One line of the bank. What the bank said never changes; what we said of it does (`did`), and what was taken back stays readable (`was`). */
export interface Entry extends References { id: string; account: string; statement: string; /** Its place among the others, for a bank writes many on a day. */ n: number; on: string; /** Less than nothing: it went out. */ cents: number; words: string; who?: string; iban?: string; mark?: string; after?: number; gross?: number; /** What the bank calls it when it says it by itself (`bank/feed.ts`): said again, it is this one. */ fed?: string; providerId?: string; by: string; at: number
  did?: Booked; was?: (Booked & { back: { by: string; at: number; why?: string } })[] }
/** What one yes wrote down, and by which rule. `alone`: nobody was asked. */
export interface Booked { by: string; at: number; acts: BookedAs[]; habit?: string; alone?: boolean }
/** `made`: it was not there before. `paid`: it was, and waited for its money. Without: it stood there already, and only the bank's line was missing beside it. `drawer`: cash that was taken out of one, by the id of its move. */
export interface BookedAs { do: 'payment' | 'bill' | 'move' | 'drawer'; id: string; how?: 'made' | 'paid' }
/** "Always book SPOTIFY to Software." Longer words go before shorter ones. */
export interface Habit { id: string; words: string; way: 'in' | 'out'; heap: string; account?: string; off?: boolean; by: string; at: number }

export const bank = defineModuleKinds({
  id: 'bank',
  page: { part: 'bills', group: 'purse', sideGroup: 'purse', after: 'cash' },
  kinds: {
    account: kind<Account>('bills'),
    statement: kind<Statement>('bills'),
    entry: kind<Entry>('bills'),
    habit: kind<Habit>('bills'),
  },
})
