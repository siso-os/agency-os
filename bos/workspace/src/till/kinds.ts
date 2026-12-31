// origin: siso build. The kinds of data Till keeps (`drawer`, `tradeIn`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'

/** One till from when it is opened until it is counted. What happened in it is only added to, and once closed it stays as it is. */
export interface Drawer { id: string; till: string; currency: string; by: string; at: number; /** The cash that was in it at the start. */ float: number; moves: DrawerMove[]; closed?: DrawerEnd }
/** Cash that was put in or taken out, and not for a sale. */
export interface DrawerMove { id: string; dir: 'in' | 'out'; amount: number; why: string; /** It is brought to the bank: still ours, and a line of the bank will say so. */ to?: 'bank'; again?: string; by: string; at: number }
/** `expected` is what the book says; who keeps the book fills it in. `notes`: how many of each, by what one is worth. */
export interface DrawerEnd { by: string; at: number; count: number; expected: number; /** Cash already recorded outside the till, fixed at close. */ outside?: string[]; notes?: Record<string, number>; why?: string }

/** One owner-approved category of old unit accepted as a trade-in credit against a sale or quote. */
export interface TradeInKind { id: string; name: string; /** Credit in whole minor units. */ cents: number; active: boolean; by: string; at: number }
/** `undone`: it was a mistake, or it never came. `returned`: the sale was called off and they have it back. */
export type TradeInState = 'waiting' | 'received' | 'returned' | 'undone'
/** A customer's old unit accepted as non-cash payment credit on an order or quote. Keeps full VAT base on the new item. */
export interface TradeIn {
  id: string
  order: string
  row?: string
  who: string
  kindId?: string
  kindName: string
  description: string
  /** Credit in whole minor units (> 0), never exceeding order balance. */
  cents: number
  currency: string
  pickupAddress?: string
  state: TradeInState
  receivedBy?: string
  receivedAt?: number
  returnedBy?: string
  returnedAt?: number
  /** The payment it stands as on the order: that is what takes it off what is left to pay. */
  payment?: string
  undone?: { by: string; at: number; why: string }
  by: string
  at: number
}

declare module '../base/kind.ts' {
  interface HouseFields {
    /** Owner-configured trade-in categories and credit amounts. */
    tradeInCatalog?: TradeInKind[]
  }
}

export const till = defineModuleKinds({
  id: 'till',
  source: ({ raw, send }) => ({ tradeIn: (body) => raw('/modules/till/trade-in', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), screen: (till, said) => send('/display', { till, said }), screenAnew: (till) => send('/display', { till, renew: true }) }),
  page: { part: 'orders', group: 'sell', after: 'bespoke' },
  kinds: {
    drawer: kind<Drawer>('orders'),
    tradeIn: kind<TradeIn>('orders'),
  },
})

declare module '../base/kind.ts' {
  interface SourceFields {
    /** The screen that faces the customer (`till/display-door.ts`): what stands on the counter now, and back comes what they see. */
    screen?(till: string, said: import('./shown.ts').Showing): Promise<{ shown: import('./shown.ts').Shown; path: string; url: string }>
    /** Another address for that screen. The old one stops at once. Only for an owner. */
    screenAnew?(till: string): Promise<{ path: string; url: string }>
    /** An old one taken in, received, given back or undone, and the list of what is taken (`till/requests.ts`). */
    tradeIn?(body: object): Promise<Response>
  }
}
