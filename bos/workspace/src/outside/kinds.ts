// origin: siso build. Kinds owned by Outside: public pages (site), bookable services (offer), and customer bookings (visit).
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { Dress, Shopfront } from '../shop/settings.ts'

/** A page for people outside, at an address nobody can guess. `front` shows the business, `book` only what can be booked, `mine` says what
 *  customers find on their own page, `form` asks what a table's form asks. */
export interface Site { id: string; kind: 'front' | 'book' | 'mine' | 'form' | 'shop'; key: string; on: boolean; by: string; at: number
  /** Owner settings for order links and verified customer pages. Zero days closes returns. */
  returnDays?: number
  manage?: Partial<Record<'pause' | 'skip' | 'amount' | 'stop', boolean>>
  plan?: Plan; look?: string; mode?: 'light' | 'dark'; /** A picture of the kit, `drawn:<name>`, `kept:<id>` or an address. */ cover?: string; coverAt?: number; photos?: string[]
  title?: string; line?: string; about?: string; place?: string; phone?: string; email?: string
  /** What stands on it, in this order. */
  parts?: { id: Piece; off?: boolean }[]; /** Whose faces it shows. */ faces?: string[]
  /** The rows it offers, the rows customers follow, or the rows a form makes. */
  table?: string; view?: string; /** The choice that says how far a row is. */ steps?: string; /** What of a row they see: these fields and no other. */ fields?: string[]; bills?: boolean
  /** A form: all on one page instead of one at a time, what has to be filled in, and what is asked only after a certain answer. */
  whole?: boolean; needs?: string[]; when?: Record<string, { field: string; value: string }>; thanks?: string
  /** The shop on the web: how it looks, how it delivers and how it is paid (`shop/`). */
  shop?: Shopfront
  /** The front of the shop somebody is still working on: nobody outside sees it. And those that were live before, the newest first. */
  next?: Dress; before?: Dress[]
  /** What came in through it: "visit/…", "row/…", "thread/…", and when. */
  came?: Record<string, number> }
export type Plan = 'poster' | 'split' | 'letter' | 'board' | 'today' | 'mosaic'
export type Piece = 'about' | 'book' | 'goods' | 'photos' | 'faces' | 'when' | 'where' | 'ask'
/** Days that are not as the others, "2026-12-25": other hours, or shut. */
export type Otherwise = Record<string, { from: string; until: string } | null>
export interface Asking { id: string; words: string; kind: 'text' | 'pick' | 'yes'; options?: string[]; need?: boolean }
/** Something a customer can book. */
export interface Offer { id: string; name: string; order: number; on: boolean; by: string; at: number; about?: string; picture?: string; minutes: number
  /** In whole cents. */
  price?: number
  /** One of these does it, one of these rooms or cars is taken for it. */
  who: string[]; books: string[]
  /** How many can come at one time. */
  seats: number; /** Minutes in between; hours before it at the latest; days ahead at the most; a start every so many minutes. */ gap: number; soon: number; ahead: number; step?: number
  /** We say yes to each first. */
  asks?: boolean; /** Until so many hours before they may move it or call it off themselves. */ until: number
  /** Its own hours; left out, those of the house. */
  hours?: { days: number[]; from: string; until: string; other?: Otherwise }; bin?: number
  /** Minutes to get ready before each, on top of the time in between. */ ready?: number
  /** So many bookings a day, a week, and no more. A class is one. */ most?: { day?: number; week?: number }
  /** What can be taken in the same visit, with the same person right after. */ with?: string[]
  /** It may come back every so many weeks. */ again?: number
  /** A full day has a list to wait on. */ waits?: boolean
  /** Asked before it is booked. */ questions?: Asking[]
  /** Part of the price is paid ahead, in whole cents, and how, in our words. No card is taken here. */ deposit?: number; pays?: string
  /** So many hours before, a word to whoever comes. */ remind?: number }
export type ToldOf = 'remind' | 'late' | 'held'
/** One booking. Its time follows the event in the calendar: moved there, it is moved here. */
export interface Visit { id: string; key: string; offer: string; day: string; thread: string; name: string; start: number; end: number; who?: string; book?: string; zone: string; state: 'asked' | 'yes' | 'no' | 'off' | 'waits'; note?: string; at: number; /** Whether the customer called it off, or we did. */ gone?: 'them' | 'us'
  /** The other services in it, after the first. */ more?: string[]; /** Visits booked in one go: every four weeks. */ run?: string; /** On the first of them: the times somebody else had already. */ missed?: number[]
  answers?: { words: string; said: string }[]; /** The order its deposit is paid on (`orders/`). */ order?: string
  /** Somebody is late by so many minutes: they, or we. */ late?: { minutes: number; by: 'us' | 'them'; at: number }
  /** What they were told already: the hour a reminder was for, a delay, a free time. */ told?: Partial<Record<ToldOf, number>>
  /** One that waits (`waits`, on the day from `start` to `end`): a time that came free, held for them until then. */
  held?: { at: number; until: number; who?: string; book?: string } }

export const outside = defineModuleKinds({
  id: 'outside',
  page: { part: 'outside', group: 'sell', sideGroup: 'sell', after: 'calls' },
  asks: true,
  kinds: {
    site: kind<Site>('outside'),
    offer: kind<Offer>('outside'),
    visit: kind<Visit>('customers'),
  },
})
