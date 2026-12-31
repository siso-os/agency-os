// origin: siso build. Kinds and menu metadata for Inbox. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Came, HowWas, Paper, Took, Wire } from '../base/model.ts'

/** Somebody from outside, and all that was written with them on one wire. */
export interface Thread { id: string; wire: Wire
  /** `phone` is digits only. `user` is the wire's own name for them: WhatsApp gives no number any more for somebody with a username. */
  who: { name: string; phone?: string; user?: string; handle?: string; photo?: string; /** The clock they live by, once they said so: only where their number leaves it open (`inbox/there.ts`). */ zone?: string }
  /** The row they are, in whichever table. */
  row?: string
  /** A private company gift inquiry. Its files stay with this conversation. */
  giftQuote?: { site: string; source: string; company: string; quantity: number; model?: string; card: string; version: string; acceptedAt: number; marketing: boolean }
  /** Which shift desk account this talk belongs to. */
  desk?: string
  /** The number of ours they wrote to, by its name at the wire, when it is not the first one. Only the server hears that. */
  line?: string
  /** `open`: they wait for us. `waiting`: we wait for them. */
  state: 'open' | 'waiting' | 'later' | 'done'; until?: number
  /** Team Later only. Private reminders live in their recipient's bell. */
  putAsideBy?: string; returnedByReply?: number
  /** Not for us: put away for everybody, by whom and when (`inbox/unwanted.ts`). What they write is kept and wakes nobody. */
  unwanted?: { by: string; at: number }
  /** Who answers them. */
  whose?: string
  /** Since when they wait; when they last wrote, which is what WhatsApp counts its 24 hours from. */
  since?: number; heard?: number
  /** They asked not to be written to. An answer is still an answer; a ready message is not. */
  stop?: number
  read: Record<string, number>; /** Who is writing to them this moment. */ typing?: Record<string, number>
  at: number; made: number
  /** Their own page (`outside/`): its address, who opened it, and what is there to agree to, each as it stood when it was put there. */
  page?: { key: string; on: boolean; by: string; at: number }; papers?: Record<string, Paper>
  /** When they last did something on a page of ours. WhatsApp's 24 hours do not count from it. */
  knock?: number; /** What brought them (`came/`). */ came?: Came
  /** Subject line for an email talk, and recent RFC 5322 Message-IDs so replies stay in one thread. */
  subject?: string; refs?: string[]
  /** They were asked how the case went, and what they said (`customers/how.ts`). */ asked?: HowWas }
/** What somebody has to know who takes over a customer (`inbox/brief.ts`). Left out is what nobody knew. */
export interface Brief { to: string; said?: string; wants?: string; promised?: string }
/** One thing said. `note` is between ourselves and never leaves. */
export interface Turn { took?: Took; id: string; thread: string; way: 'in' | 'out' | 'note'; /** One of us or an agent; nobody when they wrote it. */ by: string; at: number; words: string; files?: string[]
  /** The turn it answers. */
  to?: string; /** What the other side put on it: a heart, a thumb. */ mark?: string
  place?: { lat: number; lng: number; name?: string; address?: string }; card?: { name: string; phone?: string }[]
  /** The ready message it was made from, and what stands in its blanks. */
  ready?: { id: string; blanks: string[] }
  /** Only of what we send. `error` is the wire's own code (`inbox/wires/errors.ts` says it in words); `tries` counts sending it again. */
  state?: 'sending' | 'sent' | 'delivered' | 'read' | 'failed'; error?: string; tries?: number
  /** A person chose to leave this failed attempt in history. Never a delivery receipt. */
  leftBy?: string
  /** The wire's own name for it. */
  from?: string; /** The agent whose draft it was, sent by somebody in other words. */ draft?: string; /** The rule that wrote it. */ via?: string
  /** Of a note: they were handed to somebody, with this. */ brief?: Brief; /** Which kept line was picked to write this. */ saying?: string
  /** Email details: folded quoted text, safe HTML (remote images blocked until pressed), count of blocked remote images, auto-reply/bounce marker, and DMARC unsure flag. */
  quoted?: string; html?: string; remoteImages?: number; auto?: true; unsure?: true }
/** Words kept to be said again: typed after a "/". With `ready` it is a message WhatsApp has to approve, and may go out at any time. */
export type LineSituation = 'greeting' | 'delay' | 'price' | 'booking' | 'follow' | 'closing' | 'other'
export interface Saying { id: string; name: string; words: string; by: string; at: number
  ready?: { lang: string; state: 'asked' | 'yes' | 'no'; why?: string }
  /** Only for this account; left out, for every one. */ desk?: string; /** When it is said. */ situation?: LineSituation; /** `mine`: nobody else sees it. */ scope?: 'team' | 'mine'; /** The other version of the same line: each is offered in turn until one is better (`cover/lines.ts`). */ pair?: string }

export const inbox = defineModuleKinds({
  id: 'inbox',
  page: { part: 'customers', group: 'sell', sideGroup: null },
  asks: true,
  finds: true,
  kinds: {
    thread: kind<Thread>('customers', { href: (id) => to('inbox', id), name: (one) => one.who.name }),
    turn: kind<Turn>('customers'),
    saying: kind<Saying>('customers'),
  },
})
