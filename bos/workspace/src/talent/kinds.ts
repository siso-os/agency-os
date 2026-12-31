// origin: siso build. The kinds of data Talent keeps (`talent`, `booking`, `shortlist`, `tstatement`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** Somebody an agency works for, under the name they work by. Their own name (`real`), the split and the notes are for a few (`talent/who.ts`).
 *  Whoever has a login of their own is the person with `Person.talent`. */
export interface Talent { id: string; stage: string; real?: string; /** `kept:…`, an address or a name of the kit. */ photo?: string; photos?: string[]; craft: string[]; languages: string[]; skills: string[]; /** What this house writes down of everybody: a measure, a size, a licence. */ fields?: { name: string; value: string }[]
  home?: string; zone: string; /** Who looks after them. */ keeper?: string; /** What they will not do. */ wont?: string[]; papers: TalentPaper[]; /** Every split there was, each from its day on. Only added to. */ splits: TalentSplit[]; works?: TalentWork[]; links?: { label: string; url: string }[]; state: TalentState; notes?: TalentNote[]
  /** Days they are not free, "2026-02-14". */ off?: string[]; by: string; at: number }
export type TalentState = 'asked' | 'starting' | 'working' | 'resting' | 'left'
/** `signs`: it waits for their name. What was signed stays word for word. */
export interface TalentPaper { id: string; title: string; words?: string; file?: string; until?: string; signs?: true; signed?: { name: string; by: string; at: number }; at: number }
/** `bps`: what is theirs of what is left after the costs, in hundredths of a percent. */
export interface TalentSplit { id: string; from: string; bps: number; by: string; at: number }
/** Something made with them, who may use it and until when. */
export interface TalentWork { id: string; title: string; file?: string; booking?: string; rights?: string; until?: string; at: number }
export interface TalentNote { id: string; words: string; by: string; at: number }
/** Days of a talent for a client. A hold runs out by itself (`lapses`); which hold is first is by when it was made (`talent/dates.ts`). Money in whole cents.
 *  `extra`: what the client pays on top, for the house alone. `bps`: the split of that day, written down when both sides are, or by hand. `pays`: the client
 *  pays the talent, who owes the house its part. `toClient` and `toTalent` are the bills of the two sides. */
export interface Booking { id: string; talent: string; client: string; row?: string; title: string; place?: string; from: string; until: string; state: 'hold' | 'sure' | 'off'; lapses?: number; why?: 'freed' | 'off'; fee: number; extra?: number; costs: number; currency: string; bps?: number; pays?: 'talent'; toClient?: string; toTalent?: string; note?: string; by: string; at: number }
/** Some of the roster for a client to look at, by an address, until a day. What they tick and say only the server writes. */
export interface Shortlist { id: string; title: string; client: string; row?: string; talents: string[]; days?: { from: string; until: string }; words?: string; until: string; key: string; liked?: string[]; said?: string; answered?: number; off?: number; by: string; at: number }
/** One month of a talent in one currency, `${talent}.${month}.${currency}`. The lines stay as they were sent; what changed since is a line of the next one. */
export interface TStatement { id: string; talent: string; month: string; currency: string; lines: TStatementLine[]; steps: TStatementStep[]; by: string; at: number }
/** `owed`: to the talent, below nought when they had the money and owe the house. `paid`: already, before it was written. */
export interface TStatementLine { id: string; booking: string; day: string; words: string; fee: number; costs: number; bps: number; owed: number; paid: number; /** It puts right what an earlier one said. */ mends?: true }
export interface TStatementStep { to: 'sent' | 'seen' | 'asked' | 'answered' | 'claimed' | 'settled'; by: string; at: number; words?: string; /** The net sum seen on screen when settling, checked on the server before marking paid. */ seen?: number }

export const talent = defineModuleKinds({
  id: 'talent',
  page: { few: true, group: 'team', after: 'people' },
  asks: true,
  finds: true,
  kinds: {
    talent: kind<Talent>('customers', { href: (id) => to('talent', id) }),
    booking: kind<Booking>('customers', { href: (id) => to('talent', 'dates', id) }),
    shortlist: kind<Shortlist>('customers', { href: (id) => to('talent', 'lists', id) }),
    tstatement: kind<TStatement>('bills', { href: (id) => to('talent', 'statements', id) }),
  },
})
