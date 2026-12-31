// origin: siso build. What a wire is: it reads what came to its door, sends one turn, and says how it stands. It keeps nothing and
// changes nothing: `inbox/mail.ts` puts what it read into the workspace. A new one (Zalo, Messenger) is these four, written again.
import type { Thread, Touch, Turn } from '../base/model.ts'

export interface Sender { phone?: string; user?: string; handle?: string; name?: string }
/** A file still at the wire: `bring` fetches it by this name, or `inlineBytes` already holds it. */
export interface Attached { at: string; type: string; name?: string; /** The number of ours it came to, when it is not the first one. */ line?: string; inlineBytes?: Uint8Array<ArrayBuffer>; size?: number }
export interface Came { /** The wire's own name for it: the same one twice is one message. */ id: string; at: number; who: Sender; words: string; files?: Attached[]; to?: string; /** The name of the button of ours they pressed. */ press?: string; place?: Turn['place']; card?: Turn['card']; /** What brought them, when the wire says so: the advert they pressed. */ touch?: Touch; /** The number of ours they wrote to, and its name at the wire when it is not the first one. */ number?: string; line?: string; /** What stood behind `to=` where they pressed. */ link?: string; /** Email threading & safe display fields. */ subject?: string; refs?: string[]; quoted?: string; html?: string; remoteImages?: number; auto?: true; /** DMARC failed: this mail may not really be from who it says. */ unsure?: true }
/** What became of one we sent. `key` is our own name for it, given along when it went out. */
export interface Became { id: string; key?: string; state: Exclude<Turn['state'], 'sending' | undefined>; error?: string }
export interface Mail {
  /** What the wire hears back. */
  answer: Response
  came?: Came[]; became?: Became[]
  marks?: { on: string; who: Sender; /** Empty: taken off again. */ mark: string }[]
  /** Somebody has another number now, or another name at the wire. */
  moved?: { was: Sender; now: Sender }[]
}
export interface Out { turn: Turn; thread: Thread; /** The wire's name for the turn it answers. */ to?: string; ready?: { name: string; lang: string; words: string }; file?: { bytes: Uint8Array<ArrayBuffer>; type: string; name: string } }
/** `sure` is false when nobody can say whether it went: then it is not sent again by itself. */
export type Sent = { id: string } | { error: string; sure: boolean }
export interface WireOut {
  read(request: Request, raw: Uint8Array<ArrayBuffer>): Promise<Mail>
  send(out: Out): Promise<Sent>
  bring?(file: Attached): Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string } | null>
  /** Asked when it is connected: the number or address it answers on, or why not. */
  state(): Promise<{ line?: string; why?: string }>
}
export const plainly = (words: string, status = 200) => new Response(words, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })
