// origin: siso build. Changes, live presence/calls, storage Source contract, errors, and ID generation.
import type { SourceFields } from './kind.ts'
import type { AppsSource } from '../apps/names.ts'
import type { FeedSource } from '../bank/feed.ts'
import type { UploadAs } from './upload.ts'
import type { ChatSource } from '../chat/names.ts'
import type { Joined } from '../keys/services.ts'
import type { MasksSource } from '../masks/names.ts'
import type { HandWork } from '../rules/hand.ts'
import type { Line, Run } from '../runs/names.ts'
import type { Sending, SendRules } from '../send/names.ts'
import type { WatchSource } from '../watch/names.ts'
import type { AutoJobsStatus } from '../watch/auto-jobs.ts'
import type { MovingSource } from '../moving/index.ts'
import type { BinCommand, BinView } from '../then/bin.ts'
import type { Kind, Kinds } from './model.ts'
import type { Texts } from './far.ts'
import type { Past } from './model-aliases.ts'
import type { Job, Wire } from './model-house.ts'

export type Held = { [K in Kind]?: Kinds[K][] }
/** A whole workspace to begin with, and what is said to have happened in it. */
export type Start = Held & { steps?: Change[] }

/** One edit. Undo writes it back the other way, history is the list of them, and a server needs to understand nothing else. */
export interface Change { id: string; of: Kind; item: string; now: Kinds[Kind] | null; was: Kinds[Kind] | null; by: string; at: number }
/** Thrown by a source that could not be reached. The edit was not refused: it stays on the page and is sent again. */
export class Away extends Error { /** When it is back, if it says so. */ until?: number; /** Milliseconds the server asked us to wait before trying again. */ retryAfter?: number }
/** Thrown by a source that keeps an edit until somebody says yes: it comes back out of the page, and `deed` says where it waits. */
export class Asked extends Error { readonly deed: string; constructor(words: string, deed: string) { super(words); this.deed = deed } }
/** Thrown by a source when the same money was written down a moment ago: nothing was written, and `first` is that one. */
export class Twice extends Error { readonly first: Alike; constructor(words: string, first: Alike) { super(words); this.first = first } }
/** Thrown by a source when something new has a number that is taken: nothing was written, and `free` says which one each of them can have. */
export class Taken extends Error { readonly free: TakenNumber[]; constructor(words: string, free: TakenNumber[]) { super(words); this.free = free } }
export interface TakenNumber { of: 'order' | 'bill' | 'make'; item: string; number: string }
/** Numbers of sales that are not in the book yet, each kept for one of them: a customer has a code to pay with that says it. */
export interface Reserved { saleOf(number: string): string | undefined; numberOf(sale: string): string | undefined; numbers(): Iterable<string> }
export interface Alike { of: 'payment' | 'bill' | 'transfer' | 'buy' | 'drawer'; id: string }

/** Where somebody is at this moment. Nothing of it is kept: whoever goes is gone from it. */
export interface TeaView {
  id: number; host: string; until: number; drink: 'coffee' | 'tea'; joined: boolean; ready: boolean
  /** Only the maker receives orders. */ cups?: { who: string; how: string }[]
}
export type TeaAction = 'coffee' | 'tea' | 'join' | 'ready' | 'cancel'
export interface Spot { tea?: TeaView; five?: { from: string; at: number; hit?: number }; who: string; /** One window of theirs. */ tab: string; /** The address behind "#/". Empty: they are in, and where is not for you to know. */ path: string
  /** What is open there, and what of it they are on: "row/field" of a table, "block/letters" of a page. */ of?: Kind; item?: string; on?: string; does?: 'writes'; /** The call they are in. */ call?: InCall; at: number }
export type Place = Pick<Spot, 'path' | 'of' | 'item' | 'on' | 'does' | 'call'>
/** Somebody in a call: which room's, since when, and how they are in it. What is not said is off. */
export interface InCall { room: string; at: number; /** Their microphone is open. */ mic?: boolean; face?: boolean; screen?: boolean; hand?: boolean }
/** As many as talk at once: everybody's voice goes straight to everybody. */
export const MOST_IN_CALL = 8
/** Who is here with you, as it changes. */
export interface Air { brew?(action: TeaAction, id?: number): Promise<boolean>; five?(to: string, reply?: number): void; say(place: Place): void; hear(run: (all: Spot[]) => void): () => void; /** To talk to each other. Not there without a server. */ between?: Between; /** A made-up company in a call: how loud each is, and where they point. */ plays?: { level(who: string, now: number): number; points(run: (tab: string, at: Point) => void): () => void } }
/** Where somebody points on a shared screen, 0 to 1 across and down. */
export interface Point { /** Whose screen, by window. */ on: string; x: number; y: number; tap?: boolean; off?: boolean }
/** What two windows of one call have to tell each other before they hear each other. Voices do not go this way. */
export interface Word { tab: string; who: string; room: string; data: unknown }
export interface Between {
  /** This window. */ tab: string; /** The line to the server is there. */ on(): boolean; send(to: string, room: string, data: unknown): Promise<void>; hear(run: (word: Word) => void): () => void; /** Who helps two browsers find each other. */ ice(): Promise<Ice[]>
  /** The same list with the rules beside it, from one answer of the server. Left out: only the list is known here. */
  iceConfig?(): Promise<IceConfig>
}
export interface Ice { urls: string | string[]; username?: string; credential?: string }
/** What an install keeps for a line between two browsers, as its server says it beside the ICE list (shaped like `voice/peer.ts` `PeerPolicy`). */
export interface PeerRules { zeroEgress?: boolean; localOnly?: boolean; disablePeer?: boolean }
/** The ICE list, and the rules where the server says any: an older server says none. */
export interface IceConfig { ice: Ice[]; policy?: PeerRules }
/** A stretch of the past: everything as it stood at `from`, and each edit from there to `until`, as far as whoever asks may know of it. */
export type DayKind = (typeof import('./model.ts').PAGED)[number]
export interface Stretch { /** Only records changed during this day, plus the rules needed to read them. */ window?: 'day'; kind?: DayKind; from: number; until: number; /** Nothing is known from before this. */ since: number; held: Held; steps: Change[] }
/** A link as a card. Its pictures are addresses an `<img>` can show. */
export interface Linked { url: string; site: string; title: string; line?: string; picture?: string; /** The picture is broad enough to stand on top. */ wide?: boolean; icon?: string; /** A film: this plays it in place. */ plays?: string }
/** What came back from a website, what it says it is, and where it was in the end. */
export interface Reached { blob: Blob; type: string; at: string }

/** Where a workspace is kept. `browser.ts` keeps it in this browser; write these three for your own server and nothing else changes. */
export interface TillId { id: string; installationId: string; house: string; principal: string }
export interface TillReceipt { id: string; at: number; fingerprint: string; asked?: { deed: string; words: string } }
export interface Mention { kind: Kind; id: string; field: string; text: string; version: string }
/** `say`: the whole of what is written so far. `before`: what was asked and said just now, so the next question may lean on it. */
export interface AskLive { before: { asked: string; said: string }[]; signal: AbortSignal; say(text: string): void; step(one: { id: string; what: string; state: 'running' | 'done' | 'failed' }): void }
export interface Source {
  readonly installationId?: string
  writeTill?(till: TillId, changes: Change[]): Promise<TillReceipt>
  accounts?: import('../accounts/contract.ts').AccountSource
  /** Only a server-side agent seat receives this capability. */
  accountReport?: (job: string, account: string) => string
  read(): Promise<Held>
  /** Browser only. Reads the remaining kinds at the opening revision, before replaying live edits. */
  deferred?: { counts: Partial<Record<Kind, number>>; load(kind: Kind): Promise<Held>; refresh(): void }
  /** The long texts that were left out of these products (`base/far.ts`). */
  texts?(ids: readonly string[]): Promise<Texts>
  /** An edit is what lies between `was` and `now`: lay it over the item as you have it (`onto`, merge.ts), so two people on one
   *  thing both keep their work. `refused` (people/line.ts) says what may not be: ask it first. Throws a plain sentence when it is refused, and the edit comes back out of the page; throws
   *  `Away` when nobody answered, and it is sent again. */
  write(changes: Change[]): Promise<void>
  /** A job as it is kept, for a box whose own copy may be behind: what it may cost is only judged there. */
  kept?(job: string): Job | undefined
  /** The first contents of one that is empty, with the history they came with. Done as soon as whatever comes next stands behind it, not once it is all kept: the page is drawn meanwhile. */
  begin?(changes: Change[], steps: Change[]): Promise<void>
  /** Whether anything is still heard from it: since when not, or null. `again` tries at once. Left out: it is on this device. */
  line?: { since(): number | null; hear(run: () => void): () => void; again(): void }
  follow?(hear: (changes: Change[]) => void, /** All of it anew: too much was missed, or this person may see more or less than before. */ again?: (held: Held, posted?: string) => void): () => void
  keepFile?(id: string, file: Blob, /** What it is for: `wayUp` in `upload.ts` says when that is needed. */ as?: UploadAs, progress?: (fraction: number) => void): Promise<void>
  openFile?(id: string): Promise<Blob | null>
  /** Where a page can draw it from, when it has an address of its own. */ fileAt?(id: string, /** A smaller one will do, so many px wide. */ wide?: 320): string
  live?: Air
  /** The versions of a page, for a source that does not send them with the rest. */
  past?(doc: string): Promise<Past[]>
  /** Empties it, for one that lives in the browser. */
  clear?(): Promise<void>
  /** What people did by hand these seven days, counted by presses, for an owner (`rules/hand.ts`). */
  byHand?(): Promise<HandWork>
  /** Every edit of one row, oldest first, with only what this person may see. */
  steps?(row: string): Promise<Change[]>
  /** The whole of it as it was (`then/`). */
  bin?(command?: BinCommand): Promise<BinView>
  stretch?(from: number, until: number, kind?: DayKind): Promise<Stretch>
  /** A history that came with a workspace that is new here. */
  keepSteps?(changes: Change[]): Promise<void>
  /** The server runs the rules itself (`rules/run.ts`), so no page does. */
  rules?: boolean
  /** Who talks in which room at this moment, for an agent: it has no window that hears it. */
  talking?(): { room: string; who: string[] }[]
  /** A model behind the server: answers from what was found, a few words at a time. The key stays there, never in the page. */
  ask?(question: string, found: { title: string; words: string; href: string }[]): AsyncIterable<string>
  /** Grounded customer-inbox draft reply (`inbox/draft-reply.ts`); outside AI only runs when the owner enables it. */
  draftReply?(threadId: string): Promise<import('../inbox/draft-reply.ts').DraftReply>
  /** Same question answered through the read-only tool loop with clickable record links it read from. */
  askRecords?(question: string, found: { title: string; words: string; href: string }[], /** Told while it is being answered. */ live?: AskLive): Promise<{ answer: string; sources: { of: string; id: string; title: string; href: string }[] }>
  /** From here on only a server has them (`base/server.ts`). The keys agents come in with: `make` gives the key itself, once. */
  keys?: { list(): Promise<AgentKey[]>; make(agent: string, name?: string): Promise<AgentKey & { key: string }>; end(id: string): Promise<void> }
  /** A page or a picture of somebody's website. A browser may not read another site by itself, so the server does, for an owner. */
  reach?(address: string): Promise<Reached>
  /** What a link says about itself, for the card it stands as. Anybody's: it hands on a title and a picture, never the page. */
  look?(url: string): Promise<Linked>
  /** A link that lets this person in, once. */
  invite?(person: string): Promise<{ link: string; until: number }>
  /** Calls it back: from now on it opens nothing. */
  uninvite?(person: string): Promise<void>
  /** Ways to other shops that blocks of this business brought (`goods/stalls.ts`). */ outways?: () => Promise<{ id: string; name: [en: string, vi: string] }[]>
  runs?: { list(): Promise<Run[]>; lines(id: string): Promise<Line[]>; now(id: string): Promise<Run> }
  /** What the server says of itself (`watch/`). */ watch?: WatchSource
  /** Owner-only status and direct recovery actions for automatic shop jobs (`watch/auto-jobs.ts`). */
  autoJobs?: { status(): Promise<AutoJobsStatus>; act(action: { kind: 'enable' | 'run'; target: string }): Promise<AutoJobsStatus> }
  /** Where an owner moves a whole business in (`moving/`). */ moving?: MovingSource
  /** What no model reads as it is, for an owner (`masks/`). */ masks?: MasksSource
  /** People's own AI apps and keys (`apps/`). */ apps?: AppsSource
  /** The chats of whoever is here (`chat/`). */ chats?: ChatSource
  /** The doors a bank knocks at by itself, for an owner (`bank/feed.ts`). */ feeds?: FeedSource
  bankRegion?: import('../bank/region.ts').BankRegion
  /** Optional regional pack supplying transfer QR, addresses, carriers, tax/FX lookups, e-invoice and payroll hooks. */
  countryPack?: import('./country-pack.ts').CountryPack
  /** Server-backed country pack actions exposed only when the server mounts a country pack. */
  pack?: import('./country-pack.ts').PackClient
  /** What goes outside (`send/`), for an owner. */
  sending?: { list(): Promise<Sending>; rules(next: SendRules): Promise<Sending>; does(id: string, does: 'again' | 'drop' | 'try' | 'resume'): Promise<Sending> }
  services?: { list(): Promise<{ ready: boolean; all: Joined[] }>; put(id: string, fields: Record<string, string>): Promise<Joined>; end(id: string): Promise<void>; openRouterModels?(): Promise<{ id: string; name: string; input: number; output: number; cacheRead?: number; cacheWrite?: number; free?: boolean }[]> }
  /** An owner looks as somebody else or as a role: the server checks it and writes it down before it begins (`roles/as.ts`). `end` has to work while the page goes away. */
  looks?: { begin(whose: string | { person: string } | { role: string }): Promise<Look & { held?: Held }>; end(): Promise<void>; list(): Promise<Look[]> }
  /** Permission-checked live record search on the server (`GET /api/find?q=...`). */
  find?(query: string, signal?: AbortSignal): Promise<SearchHit[]>
  /** When each person last came in, for an owner (`roles/really.ts`). */ lately?(): Promise<Record<string, number>>
  sessions?: { list(): Promise<Session[]>; end(id: string): Promise<void> }
  /** Phones that are told what waits. `line` is what the browser gives for this one (`PushSubscription`). */
  phones?: { key(): Promise<string>; list(line?: string): Promise<Phone[]>; join(line: PushSubscriptionJSON): Promise<Phone>; want(id: string, wants: Partial<PhoneWants>): Promise<Phone>; leave(id: string): Promise<void>; try(): Promise<number> }
  /** The icon for the home screen, drawn on an owner's page, one picture for every size. */
  icon?(stamp: string, drawn: { size: string; picture: Blob }[]): Promise<void>
  /** What a link is for, and coming in with it or by name and password: gives who you are then, or null when a code from the app is wanted too. */
  door?: { look(link: string): Promise<Welcome | null>; /** Asks to come in, by the address of the house: gives their own link, which opens once an owner said yes. */ ask?(key: string, name: string, email: string): Promise<string>; open(link: string, name?: string, code?: string): Promise<string | null>; enter(name: string, word: string, code?: string): Promise<string | null>; /** Somebody here has a password. */ words?: boolean }
  /** The passwords the team shares, one at a time and each time asked for (`logins/`). `look` throws `Unsure` when they have to show again that it is them. */
  logins?: { put(id: string, word: string): Promise<void>; look(id: string, how: 'saw' | 'copied'): Promise<string> }
  /** Before a secret, pay or a bank account is shown, whoever sits here shows once more that it is them. `asks`: pay is held back until then. `until`: how long it still counts. */
  sure?: { now(): Promise<Sure>; prove(given: { word: string } | { code: string }): Promise<Sure>; /** A made-up business: anything will do. */ plays?: boolean }
  /** Your own password and second step. What is shown once is given once. */
  way?: { mine(): Promise<Way>; choose(given: { name: string; word: string; was?: string }): Promise<Way>; begin(was: string): Promise<{ key: string; address: string }>; on(code: string): Promise<string[]>; off(code: string): Promise<Way>; codes(code: string): Promise<string[]>; /** Lost phone: an owner turns off somebody's second step, writes it down, and makes a link to sign in again. */ letIn?(person: string): Promise<{ link: string; until: number; back: StepBack }> }
  /** They are in, but this house asks for a second step first: only `way` answers until it is on. */
  stepFirst?: boolean
  /** Signed webhook secret rotation for an automation rule, for an owner (`server/hooks.ts`). */
  hooks?: { secret(rule: string): Promise<{ secret: string; url: string }> }
  /** Stop a waiting automation run or retry a failed one from the failed step, for an owner (`rules/run.ts`). */
  ruleRun?(id: string, does: 'stop' | 'retry'): Promise<void>
  /** Mails a report to whoever asks, now, as it would go by itself (`numbers/send.ts`). Gives the address it went to. */
  reportNow?(id: string): Promise<string>
  /** The wires customers write by, and connecting one. What is typed in goes to the server and never comes back. */
  wires?: { list(): Promise<Wired[]>; join(wire: Wire, given: Record<string, string>): Promise<Wired>; end(wire: Wire): Promise<void>; /** Fetches the ready messages WhatsApp has. */ fetch(): Promise<number> }
  /** Personal two-way Google Calendar connection for the signed-in person. */
  gcal?: { status(): Promise<GCalInfo>; begin(): Promise<{ url: string }>; sync(): Promise<GCalInfo>; end(): Promise<void> }
  /** Erases a customer for good, by their row or their talk: no undo brings it back. Throws `Asked` when it waits for a yes. */
  forget?(of: 'row' | 'thread', id: string, /** So many signed papers whoever asks was told of. */ papers: number, /** Whom it was about, as `foresee` said it. */ is: string, field?: Mention): Promise<Forgot>
  /** What they signed, and an erasing takes along: `letter/<id>`, or `thread/<id>/<paper>`. `more`: those that stand on pages whoever asks may not see. */
  foresee?(of: 'row' | 'thread', id: string): Promise<{ papers: string[]; more: number; is: string; mentions?: Mention[]; maybe?: number; hiddenMentions?: number; retention?: string; list?: string[]; hidden?: number; historyOnly?: number }>
  /** Is what is kept still whole: the log as it was written, and the last time a copy was opened. For an owner. */
  ground?(): Promise<Ground>
  /** Signed out while this page is open: it stays as it is, and what it asks for waits until the same person is back in. */
  out?: { now(): boolean; hear(run: () => void): () => void; /** Somebody is in again: the one whose page this is, or anybody else, who gets a page of their own. */ back(who: string, mine: boolean): void; /** Is somebody in, by another tab? */ look(): Promise<string | null> }
  /** Signs this browser out. */
  leave?(): Promise<void>
  /** A demo on one machine: this browser takes the seat of somebody else. */
  sit?(person: string): void
  /** Stand-in answers for a business's own blocks when there is no server (`own/ask.ts`). */
  own?(id: string, path: string, body?: unknown): Promise<unknown>
}

export interface Sure { asks: boolean; /** They have a second step too. */ code: boolean; until: number }
/** Thrown where somebody has to show again that it is them (`Source.sure`). `none`: they have no password yet to do that with. */
export class Unsure extends Error { readonly none: boolean; constructor(words: string, none = false) { super(words); this.none = none } }
/** What came of erasing somebody: so many things went, so many stay without them (`books` of those are invoices, orders and payments), and in
 *  `maybe` places stands a word that is their name, or somebody else's. */
export interface Forgot { gone: number; stays: number; books: number; lines: number; files: number; maybe: number; /** The file on the disk is written anew by itself, soon. */ later?: true }
export interface Ground { /** What runs here, said by the running server itself. Null: it was not built, or cannot say. */ build?: { commit: string | null; /** Null with `partial`: an update stopped halfway. */ kit: string | null; /** Files had changed since that commit. */ changed: boolean; partial: boolean } | null
  foundation?: { rows: import('../server/foundation.ts').RecordOfWork[]; passed: string[]; at: number }; log: { ok: boolean; many: number; head: string; wrong?: { n: number; at: number; by: string; of: string; item: string; why: 'changed' | 'missing' | 'cut' } }
  tried: { at: number; ok: boolean; things: number; files: number; changes: number; why?: string } | null; /** This server tries it by itself. */ tries: boolean
  /** How much there is, and how much this place carries with ease. */ room?: { many: number; bytes: number; most: number } }
/** `end` is how the key ends, to tell one from another. */
export interface AgentKey { id: string; agent: string; name: string; end: string; by: string; at: number; used?: number }
/** `line` is the number or address it answers on; `path` where the wire has to knock, and `check` the word it says there first. */
export interface Wired { wire: Wire; on: boolean; line?: string; path: string; check?: string; why?: string }
export interface GCalInfo { available: boolean; connected: boolean; calendar?: string; paused?: boolean; error?: readonly [en: string, vi: string]; lastSyncAt?: number }
/** Who looked at the app as whom (or which role), and until when. */
export interface Look { id: string; who: string; as: string; at: number; until: number; role?: true }
/** One live record hit returned by the server's permission-checked search (`GET /api/find`). */
export interface SearchHit { id: string; kind: 'order' | 'bill' | 'row' | 'doc' | 'person' | 'file'; title: string; line?: string; href: string; group: string }
export interface Session { id: string; where: string; at: number; seen: number; /** This browser. */ here?: boolean }
/** An owner let somebody back in after a lost phone, and it was written down. `by` is empty when the server's own link did it. */
export interface StepBack { id: string; who: string; by: string; at: number }
/** How you come in: the name you sign in with, and since when; the second step, and how many printed codes are left. `can`: this server is able to
 *  keep one. `fresh`: you came by a link that was made because you had no other way, so a new password needs no old one. `required`: this business
 *  asks you for a second step. `backs`: lost-phone recoveries (all for an owner, yours for you). `who`: who has a second step on (for an owner). */
export interface Way { name?: string; /** What they could sign in as, while they have no name of their own. */ say?: string; since?: number; step?: { since: number; left: number }; can: boolean; fresh?: boolean; required?: boolean; backs?: StepBack[]; who?: string[] }
/** What a phone is told: what waits for you, what is said to you, and at night without a sound. */
export interface PhoneWants { asks: boolean; words: boolean; night: boolean }
export interface Phone { id: string; where: string; at: number; /** This one. */ here?: boolean; wants: PhoneWants }
/** Without a `by` it is the first link, printed by the server for its owner. */
export interface Welcome { id: string; /** They asked to come in, and nobody has said yes yet. */ waits?: boolean; /** The address of the house for whoever wants to come in. */ asks?: boolean; name: string; role: string; photo?: string; /** Has no name of their own yet, so the door asks. */ nameless?: boolean; by?: { name: string; role: string; photo?: string } }
let lastMade = 0
/** Each one made here takes its own millisecond, so thousands made at once (a first start, a shop that moves in) never clash. */
export const newId = (): string => (lastMade = Math.max(lastMade + 1, Date.now())).toString(36).slice(-6) + Array.from(crypto.getRandomValues(new Uint32Array(6)), (one) => (one % 36).toString(36)).join('')

/** Browser methods owned by the modules in kinds.ts. */
export interface Source extends SourceFields {}
