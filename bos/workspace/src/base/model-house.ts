// origin: siso build. House settings, talk, agents/approvals, marketing sub-kinds, letters, snags, and departments.
import type { Corners, Faces, Frame, Glow, Icons, Letters, Logo, SheetOf, Side, Spacing } from '@siso-blocks/bos'
import type { AiBook } from '../agents/worth.ts'
import type { MoneyAsk, Pass } from '../agents/purse.ts'
import type { Proof } from '../agents/proof.ts'
import type { AppRules, OwnAiRules } from '../apps/names.ts'
import type { ChatRules } from '../chat/names.ts'
import type { Sheet } from '../print/sheet.ts'
import type { Alarm } from '../watch/level.ts'
import type { HouseDoor } from './door-style.ts'
import type { HouseFields, Lang, Reach } from './kind.ts'
import type { BuyerIs, Otherwise, Rate } from './model-aliases.ts'
import type { Leash, StayStep, Team, Tone } from './model-people.ts'
import type { Change } from './model-source.ts'
import type { Store, Test, Took } from './model-tables.ts'

export interface Room { id: string; name: string; kind: 'room' | 'direct'; about?: string; people: string[]; order: number; quiet?: boolean; /** Who turned it quiet, or not, for themselves. */ hush?: Record<string, boolean>; /** Only for the people in it. */ closed?: boolean; read: Record<string, number> }
export type Carries = 'doc' | 'row' | 'file' | 'day' | 'bill' | 'round' | 'job' | 'card' | 'screen' | 'deed' | 'thanks' | 'claim' | 'errand'
export interface Message {
  /** Staff-only project summary. Readers must still have access to every row. */
  projectWeek?: string[]
  projectSpend?: string[]
  /** Written by an app of theirs (`apps/`): its name. */ app?: string; took?: Took; id: string; room: string; by: string; at: number; words: string; under?: string; replyTo?: string; edited?: number; pinned?: boolean; marks: Record<string, string[]>; files?: string[]
  /** What it carries, live: a page, a row, an event, a bill, a job. `as` is how it stood when it was said. */
  carries?: { of: Carries; id: string }; as?: string
  /** A question to everybody. Who took which stands in `marks`, under `vote.0`, `vote.1`. */
  vote?: { options: string[]; /** More than one may be taken. */ many?: boolean; /** Closed, and when. */ shut?: number }; /** The rule that said it. */ via?: string; /** Its links stay links: somebody put their cards away. */ plain?: boolean
  /** In place of words: a call in this room that is over, and who was in it. The server says it (server/air.ts). */
  talked?: { from: number; to: number; who: string[] } }
/** Words that wait for their moment, or, with `of`, a message somebody wants to see again then. Only whoever made it sees it (`talk/later.ts`). */
export interface Later { id: string; by: string; at: number; due: number; /** Not before this person works again: it moves when their days off do. */ back?: string; room: string; under?: string; replyTo?: string; words: string; files?: string[]; of?: string }

/** Work given to an agent. It runs wherever your agents run: the server behind the workspace sees a `waiting` job, does it, and
 *  writes the steps, the lines and the cost back the same way anyone writes anything. */
export interface Decision {
  value: boolean | number
  evidence: { of: 'row' | 'doc' | 'file' | 'deed'; id: string }[]
}
export interface Job { took?: Took; /** What somebody outside wrote that stands in its words (a rule put it there). */ outside?: string[]; id: string; agent: string; title: string; by: string; at: number; state: 'waiting' | 'running' | 'asks' | 'done' | 'stopped'
  steps: { id: string; words: string; state: 'todo' | 'now' | 'done' }[]
  lines: JobLine[]
  workflow?: { run: string; step: string }
  decision?: Decision
  /** What it may not do without a yes. */
  ask?: { words: string; detail?: string; /** Optional in-app address where an owner resolves what is missing. */ to?: string; toLabel?: string; /** Nobody finished it, however often it was begun: a no ends it. */ lost?: true; /** It would go over what may be spent. */ money?: MoneyAsk }
  /** The most it may cost, and what is put aside for it while it goes. `months`: what it took in which month. `pass`: somebody let it go over (`agents/purse.ts`). */
  most?: number; kept?: number; months?: Record<string, number>; pass?: Pass
  /** What has to be there before it is done, who looked at it, and what it opened for it, as `kind/id` (`agents/proof.ts`). */
  needs?: Proof; looked?: { by: string; at: number }; read?: string[]
  /** Whoever took it has it until then, and says a word before that to keep it (`agents/hold.ts`). `turn` tells one taker from another. `lost`: how often one went quiet. */
  held?: { until: number; turn?: string; /** Public ID of this lease, independent of its turn. */ id?: string }; lost?: number
  /** Cents of the house's money. `costUnknown`: ran with a model whose price is not listed yet and no spending limit applied. */
  cost: number; costUnknown?: true; on?: { of: 'doc' | 'row' | 'room' | 'thread'; id: string; /** In a room: the message whose answers it settles (`talk/settle.ts`). */ at?: string }; made?: { of: 'doc' | 'row' | 'file'; id: string }[] }
export interface JobLine { id: string; by: string; at: number; words: string; did?: { words: string; ok?: boolean }[] }

/** What an agent did, or will do once somebody says yes. Its edits are kept whole, so before and after can be shown, and one press takes all of it back. */
export interface Deed { id: string; by: string; at: number; tool: string; state: 'asks' | 'done' | 'no' | 'back'; changes: Change[]
  /** Only owners receive the original file, preview and merge diagnostics. */
  settingsRequest?: { file: import('../hands/settings.ts').BusinessSettings; report?: string }
  /** What the agent was told, and why it wanted this. */
  told: string; why?: string; job?: string; run?: string; step?: string; lease?: string; /** What was set up, when it is a part of the business: Hire desk. */ called?: string; /** The agent's own name for this one act: said twice, it is done once. */ once?: string; /** What it asked under that name, as a mark: other words under the same name are refused. */ asked?: string
  /** Who answered it or took it back, and when. */
  said?: { by: string; at: number; words?: string; /** An app of theirs took it back, by itself. */ app?: string }
  /** Only an owner says yes to it. */ to?: 'owner'
  /** Optional role ids whose active human holders may also answer this proposal (e.g. exact supplier matches). */ approveBy?: string[]
  /** Carried-over brand/country label proposal (`de_xuat` `cat.nhan`) reviewed in Approvals without mutating rows. */
  labelProposal?: { kind: 'brand' | 'country'; code: string; label: string; note?: string }
  /** Server-managed background progress when approving a card with many lines (survives reload). */ progress?: { done: number; total: number; failed?: number; state: 'running' | 'done' | 'failed'; at: number }
  /** Whom an erasing was asked about, with the talks and pages that were theirs then (`fingerprint` in `server/forget.ts`). */ whom?: string
  /** It asks to take these back: they were a person's to say, or had money or stock in them. */ undoes?: string[]
  /** Taken back, but for these: somebody had changed them since. `kind/id`, and of a row the column. */ left?: string[]
  /** Asked for by an app or a key of the person it is by (`apps/`): it works as them, and says so. */ app?: { id: string; name: string }
  gates?: string[]; needs?: number; /** Who has said yes so far, while it takes more than one. */ yes?: { by: string; at: number }[] }
/** What needs a yes before it happens (`yes/gate.ts`). */
export interface Gate { /** A different human holding one of these roles must agree. */ approveBy?: string[]; /** Nobody says yes to their own, an owner neither: doing it is not saying yes to it. */ noSelf?: boolean; id: string
  /** Something in a table; an invoice that goes out, or is cancelled after it did; money that goes back to a customer; an order that is
   *  cancelled after it was confirmed; what somebody may do here. */
  on: 'row' | 'send' | 'cancel' | 'refund' | 'off' | 'rights'
  table?: string; /** In a table: a row is changed, added or taken away. */ does?: 'change' | 'new' | 'gone'; /** Only these fields of it. */ fields?: string[]; /** Only rows like this. */ tests?: Test[]
  /** An invoice, or money back, of more than this, in cents of the house's money. */
  over?: number
  /** Whose yes: these people, or whoever is in a team (`@` and its id). An owner's always counts. */
  who: 'owner' | 'above' | string[]; /** Two people have to agree, whoever wants it among them when they are one of those. */ two?: boolean
  by: string; at: number; off?: boolean }

/** Why something was turned back, in a word of the house (`proof/reasons.ts`). */
export interface Reason { id: string; label: string }
/** Less than the price says: so many percent ("10"), or so many cents. */
export type Off = { percent: string } | { cents: number }
/** Points for what customers paid (`customers/points.ts`): one for so many cents, how many months they last, and what they buy. `since`: only orders created at or after this ms earn dynamically (pre-switch history lives in `buyer.pointsHistory`). */
export interface PointPlan { per: number; /** Left out: they never end. */ months?: number; since?: number; gifts: PointGift[] }
/** `most`: a percentage takes off no more than this. `least`: only from a sale of so much. `days`: coupon validity days when minted. All sums in cents. */
export interface PointGift { id: string; name: string; points: number; off: Off; most?: number; least?: number; days?: number; offNow?: boolean }
/** A way to pay in parts that the house offers. `first`: so many percent at once; `fee`: so many percent on the rest, said on a line of its own; `least`: only from a sale of so much, in cents. */
export interface PartPlan { id: string; months: number; first: string; fee: string; least?: number; off?: true }
/** A price group (`trade/price.ts`): so many percent less than the list, a few things at a price of their own (by row, in cents), and days to pay. */
export interface PriceGroup { id: string; name: string; less: string; prices?: Record<string, number>; days?: number; /** What somebody in it is, until somebody says (`trade/kind.ts`). */ is?: BuyerIs; /** Only the owners and these roles know of its customers (`trade/hush.ts`). */ hush?: string[] }
/** At least so much is paid before it is packed (`trade/ahead.ts`): of this kind of customer, from this region, or of everybody. */
export interface Ahead { id: string; is?: BuyerIs; region?: string; percent: string }
/** A partner level set by the house (`partners/`): reached by any 2 of 4 counted metrics. */
export interface PartnerLevel { id: string; name: string; bps: number; /** Fixed sum per order in whole cents (optional). */ fixed?: number; opens?: string[]; need?: { customers?: number; sold?: number; months?: number; course?: true } }
/** The house's dated partner terms (`trade/sent.ts`, `partners/`). Absent fields keep legacy meaning: every order counts, nothing waits. */
export interface PartnerTerms { bps: number; from?: string; fixed?: number; goods?: string[]; groups?: string[]; scope?: 'all' | 'first' | 'months'; months?: number; holdDays?: number; payDay?: number; minPay?: number; holdLeadDays?: number; codeOffBps?: number; needTax?: true; levelNoticeDays?: number; levels?: PartnerLevel[]; course?: string; board?: true; apply?: { open?: true; avgOrder?: number; note?: string }; before?: (Omit<PartnerTerms, 'before'> & { until: number })[] }
/** How a partner is paid, with a pending change waiting for a person's yes and told to the old address. */
export interface PartnerPayout { how: string; holder?: string; bank?: string; account?: string; at: number; pending?: { how: string; holder?: string; bank?: string; account?: string; at: number; oldNotice?: string } }
/** Who sends us customers, for this share of what those buy. `before`: what it was, each until when, so another share changes nothing that was sold already. `until`: from then on nothing new counts. */
export interface Partner { bps: number; route?: string; before?: { bps: number; until: number }[]; until?: number
  state?: 'asked' | 'active' | 'paused' | 'ended'; stateBefore?: { state: NonNullable<Partner['state']>; until: number }[]
  level?: string; levelBefore?: { level: string; until: number }[]; levelDrop?: { to: string; at: number; after: number }
  code?: string; payout?: PartnerPayout; tax?: { id?: string; file?: string; at: number; verified?: { by: string; at: number } }
  own?: { bps?: number; fixed?: number; scope?: 'all' | 'first' | 'months'; months?: number; holdDays?: number; goods?: string[]; groups?: string[]; until?: number }
  board?: { on: boolean; alias?: string }; asked?: { at: number; why?: string; note?: string; email?: string; phone?: string; from?: string }
  refused?: { by: string; at: number; reason: string }; course?: { read: Record<string, number>; picks: Record<string, number>; done?: number }
  notices?: { id: string; kind: 'joined' | 'level' | 'paid'; at: number; text: string }[]; firstAt?: number; person?: string }
/** One time somebody came from outside: over a short link of ours (`route`), or with what the address of an advert says. `ad` and `title`: what its network
 *  calls that advert. Who it was stands nowhere in it. */
export interface Touch { at: number; route?: string; net?: Net; source?: string; medium?: string; campaign?: string; content?: string; ad?: string; title?: string }
/** The first time they came, and the last when that was another. */
export interface Came { first: Touch; last?: Touch }
/** A short link of ours, `/r/<code>`, made for one advert, post, leaflet or window. `to` is a page of ours, or `chat`. Only the server counts its taps, by day. */
export interface Route { /** Whose link it is, when somebody sends us customers over it: the id of their row. */ partner?: string; id: string; code: string; name: string; to: string; for: RouteFor; advert?: string; pitch?: string; net?: Net; taps?: Record<string, number>; off?: boolean; by: string; at: number }
export type RouteFor = 'advert' | 'post' | 'paper' | 'window' | 'person' | 'other'
/** Who brings things. `days`: after so many days without the money we have to complain. `track`: the page that follows one, {code} for its number. */
export interface Carrier { id: string; name: string; by: 'own' | 'hand' | 'ghn' | 'easypost' | 'ghtk' | 'vtp'; days: number; price?: number; track?: string; off?: boolean }
/** A paper that went out to somebody, at an address of its own. `sheet` is what they read, and never changes: another one takes its place
 *  (`instead`). That it was opened and signed, only the server writes. */
export interface Letter { id: string; key: string; on: { of: 'bill' | 'order' | 'doc' | 'buy'; id: string }; sheet: Sheet; /** SHA-256 of the sheet (`print/letters.ts`). */ hash: string; who: string; email?: string; /** The row they are. */ row?: string; /** The talk with them it belongs to. */ thread?: string; by: string; at: number
  /** Drawn at this moment, when it waited for a yes before it went out. */ made?: number
  /** They are asked to sign it. */ sign?: boolean; /** Open up to and with this day. */ until?: string; instead?: string; /** Taken back, and when. */ off?: number
  opened?: { first: number; last: number; many: number }; signed?: Signed }
/** `drawn` is the line of their finger, as an SVG path 300 wide and 100 high. `from` is the address of their machine, `on` its browser. */
export interface Signed { name: string; at: number; drawn?: string; from: string; on?: string }
/** What a customer writes by. `pretend` is a phone drawn on the page: it needs no account and goes nowhere. */
export type Wire = 'whatsapp' | 'web' | 'email' | 'messenger' | 'instagram' | 'pretend'
/** A page a customer said yes to on their own page, from before papers were letters. No new ones are made; one that still waits becomes a letter when they open it (`print/older.ts`). */
export interface Paper { title: string; body: unknown[]; by: string; at: number; yes?: { name: string; at: number } }
export type ShiftKey = 'early' | 'day' | 'late' | 'night'
/** One part of the day as this house names it. One that begins before the first belongs to the night before. */
export interface CoverShift { id: ShiftKey; name?: string; from: string; until: string }
/** When customers are answered: 1 is Monday. `soon` is how many minutes somebody should wait at most. */
export interface Hours { days: number[]; from: string; until: string; soon: number; other?: Otherwise }

/** Something is not right: said by somebody (`words`), or noticed when a page broke (`error`). `page` is where, `title` what it is called there. */
/** Owner triage decision on a staff report (`snags/snags.ts`): recorded once, decline requires a reason. */
export interface SnagDecision { choice: 'approve' | 'decline'; reason?: string; by: string; at: number }
export interface Snag { id: string; how: 'said' | 'broke' | 'outside'; /** Empty for somebody outside. */ by: string; at: number; words: string; page: string; title?: string; error?: string
  /** The same again: how often, and when it last was. */ many?: number; last?: number; /** Outside: how many it met, as far as they can be told apart. */ people?: number; /** They had sent something. */ sent?: true; /** Which build of the pages it was. */ version?: string; /** A picture of it, small, for as long as it is open. */ shot?: string
  state: 'new' | 'on' | 'done' | 'no'; /** Whoever is on it. */ job?: string; answer?: string; settled?: number; decision?: SnagDecision }
/** Something everybody gets who has been here so long. */
export interface Rung { id: string; days?: number; months?: number; /** What they get, in the owner's words. Left out: nothing is promised. */ gives?: string }
/** Care that comes back: every so many months from the day it was handed over. `good`: what they buy for it. */
export interface Again { id: string; words: string; months: number; good?: string; /** Somebody comes for it. */ visit?: true; /** Optional visit fee in whole minor units (used when `visit` is true). */ visitFee?: number; /** Optional manual / maintenance source note. */ source?: string }
/** Category-wide recurring care rule (`after/care.ts`), off by default until an owner switches it on. */
export interface CareGroupRule extends Again { /** Folded product group/category name, or '*' for all products. */ group: string; /** Optional product row IDs within the group (empty = whole group). */ goods?: string[]; /** Default off until an owner enables it. */ on?: boolean }
/** Standard repair quote item (`after/claim.ts`), in whole minor currency units. */
export interface RepairRate { id: string; name: string; price: number; kind?: 'labour' | 'part'; off?: true }

/** A network a post or an advert stands on. */
export type Net = 'facebook' | 'instagram' | 'tiktok' | 'google' | 'youtube' | 'x' | 'other'
/** A page of ours on a network. It is only named until a wire sends to it; then `wire` says which. `off`: nothing new is written for it. */
export interface Outlet { id: string; net: Net; name: string; wire?: string; off?: boolean; by: string; at: number }
/** A post, for one page of ours or several. A price in it is never typed: "{price}" stands for what the product costs the day somebody says yes. */
export interface Pitch { id: string; words: string; /** What it is called in here. */ title?: string; /** The product it is about: its row. */ good?: string; /** A piece from Studio that goes with this post. */ clip?: string; form?: PitchForm; /** What it talks about. */ theme?: PitchTheme; link?: string
  /** Sent so that only we see it, to look at it first. */ hidden?: boolean; /** By the clock on the wall: "2026-12-24T19:30". Left out: as soon as there is a yes. */ when?: string
  state: 'draft' | 'asks' | 'yes'; to: PitchTo[]; /** The price that was agreed to, in whole cents. */ price?: { cents: number; currency: string }
  /** Who answered it. A no comes with why, and it is a draft again. */ said?: { by: string; at: number; no?: string }; by: string; at: number }
export type PitchForm = 'post' | 'photos' | 'short' | 'video' | 'story'
export type PitchTheme = 'product' | 'offer' | 'howto' | 'story' | 'season'
/** How it went on one page. `seen` and `pressed` are what the network said of it. `idem` prevents double-posting on retry; `extId` is the remote post id. */
export interface PitchTo { outlet: string; state: 'waits' | 'out' | 'failed'; url?: string; why?: string; at?: number; /** Who put it there, when no wire did. */ by?: string; tries?: number; seen?: number; pressed?: number; idem?: string; extId?: string; metricsAt?: number; withdrawnAt?: number; withdrawnBy?: string }
/** An advert that runs somewhere else, and what each day of it came to: from a file, by hand, or over a wire. Money is whole cents. */
export interface Advert {
  report?: { platform?: string; account?: string; campaign?: string; title?: string; group?: string; item?: string; ad?: string }
  id: string; net: Net; /** As it is called there. */ name: string; good?: string; currency: string; /** So much a day at most. */ budget?: number; days: AdvertDay[]; off?: boolean; /** The numbers its adverts have on their network, for whoever presses one and writes to us. */ ads?: string[]; by: string; at: number }
/** `got`: what it was run for came of it so many times: an order, a message. `earned`: what those bought. */
export interface AdvertDay { day: string; spent: number; shown: number; pressed: number; got: number; earned?: number }
/** What is written about one product, before it stands in the product itself. `facts`: by the column each belongs in. Several asked for at once share a `batch`. */
export type ChannelKind = 'web_article' | 'short_desc' | 'marketplace' | 'social'
export interface FactSource { kind: 'doc' | 'maker_page' | 'field_ref'; url: string; label: string; fact?: string }
export interface Copy { id: string; good: string; state: 'todo' | 'asks' | 'yes' | 'no'; words: string; facts?: Record<string, string>; /** Optional search basics checked alongside the body (`marketing/copy/check.ts`). */ seo?: { title?: string; desc?: string; slug?: string }; /** When set, this is a zero-AI cited channel draft (`marketing/copy/channels.ts`): approving never auto-writes to the product. */ channel?: ChannelKind; sources?: FactSource[]; fingerprint?: string; proposer?: string; /** Live published article URL reported by staff or staff AI (`marketing/copy/article-links.ts`). */ publishedUrl?: string; publishedAt?: number; publishedBy?: string; batch?: string; /** What the batch is called. */ called?: string; job?: string; said?: { by: string; at: number; no?: string }; by: string; at: number }

/** A department: a lens over the same company of people, money, talk and files. Roles decide access on the server; this never hides data. */
export interface Department { id: string; name: string; line?: string; mark: string; tone: Tone; head?: string; teams: string[]; people: string[]; menu: { id: string; label?: string }[]; home: DeptCard[]; figure?: string; room: string; order: number; by: string; at: number }
export type DeptCard = 'figure' | 'on' | 'asks' | 'late' | 'goals' | 'wins'
/** What is made to order here and what it costs, in whole cents: `fast` is so many percent more in half the days, `makers` how many each finishes in a day. `key`: the page to ask on, while it is `open`. */
export interface Made { key: string; open?: true; first: number; fast: number; makers: Record<string, number>; sorts: MadeSort[] }
export interface MadeSort { id: string; name: string; cents: number; days: number; sizes?: { id: string; name: string; cents: number }[] }
export type DayPart = 'morning' | 'evening' | 'night'
export interface ShelfTreat { id: string; name: string; about?: string; icon: string; points: number; /** So many are left to give in all. */ left?: number; /** Not on offer any more; what was given keeps it. */ off?: number }
/** How this house plays. Left out: points, names shown, no money, no shelf, and everybody's own rhythm. */
export interface GameRules { by?: 'points' | 'quests' | 'tasks' | 'answers'; blur?: boolean; /** Teams whose sales stand on their own table, by name. An owner said so. */ sales?: string[]; shop?: boolean; shelf?: ShelfTreat[]; /** Days a week that keep the rhythm, for everybody. */ days?: number }

/** Automatic payment reminder step (`debts/chase.ts`). `days`: negative = before due, 0 = on due day, positive = after due. */
export interface BillChaseStep { id: string; days: number; words: string }
/** Automatic payment reminders (`debts/chase.ts`). Off until `on` is true; nothing leaves before `yes` (first round shown and confirmed). */
export interface ChaseRules { on: boolean; yes?: { by: string; at: number }; every: number; repeat?: boolean; steps: BillChaseStep[]; ways?: ('email' | 'sms')[] }

/** One column on the sales board (`order-rules/board.ts`). */
export interface PipeCol { id: string; name: string; /** Probability 0..100 of winning from this column. */ sure: number; /** Days standing still before a card turns amber. */ stale?: number; /** Maps to underlying quote step when set. */ step?: 'new' | 'talk' | 'sent' | 'yes' | 'no' }

/** A promo/discount code (`goods-prices/promos.ts`): fixed cents or share, date window, total & per-customer caps, min sum, goods scope. */
export interface PromoCode { id: string; code: string; off: Off; most?: number; from?: string; until?: string; maxAll?: number; maxEach?: number; minSum?: number; goods?: string[]; offNow?: boolean; by: string; at: number }

export interface House {
  /** Local weekday for project leads. Sunday is zero. No preference means Friday. */
  projectAsk?: { day: number; off: boolean }
  /** Last applied file, visible only to owners. */ settings?: import('../hands/settings.ts').BusinessSettings; /** Per-purpose upload size caps in bytes (`base/upload.ts`). */ uploadCaps?: import('./upload.ts').UploadCaps; personal?: import('../yours/choices.ts').Choices; /** The parts of a day on the shift desk, and how many accounts one person has at once (`cover/`). */ desk?: { shifts: CoverShift[]; most: number }; id: 'house'; name: string; mark?: string; line?: string; /** One of the kit's looks, or a colour of its own (`#e4572e`). */ look: string; mode: 'light' | 'dark' | 'system'; currency: string; zone: string; lang: Lang; ground: string; groundChosen?: boolean; /** What is on (`own/block.ts`). */ places: string[]; /** What stands first along the top and at a phone's thumb, in this order. Without it: what a business like this opens all day. */ front?: string[]; /** The pages it knew when its server last started: what is not among them came with an update (`roles/came.ts`). */ knows?: string[]; me: string; /** Every agent stands still. */ still?: boolean; /** Whether people may work here from an AI app of their own, and from which (`apps/`). */ apps?: AppRules; /** Strict allowlist and deputy rules for staff personal AI at `/mcp`. */ ownAi?: OwnAiRules; /** From which chats people may answer what waits for them, and up to what sum (`chat/`). */ chats?: ChatRules; /** What an owner says of what AI costs and brings (`agents/worth.ts`). Nobody else reads it. */ ai?: AiBook; /** Default rules for what agents may do by kind of action (`hands/may.ts`). Left out: safe defaults (`USUAL`). Only an owner changes this. */ agentMay?: Partial<Record<Reach, Leash>>; /** Who brings what we sell, beside our own driver. */ carriers?: Carrier[]
  /** Everybody who works here sees what things cost, those without a role too. Left out: only owners and whoever has a role that shows it. */ costsSeen?: true
  /** Who is told the phone number and the e-mail of the others who work here. Left out: everybody. */ contactsFor?: 'owner' | 'all'
  /** A role shows what things cost only if it is a deputy's or says so itself, in the column for the cost: a role made later starts closed (`roles/limits.ts`). Only an owner sets it. */ costClosed?: true
  /** The prices of other shops are for the roles that say so (`Role.rivals`), a deputy's and the owners'; a house that has not closed them shows them to everybody who works here (`roles/rival.ts`). */ rivalsClosed?: true
  /** A bookkeeper who can sign off courier statements alongside owners. */ courierChief?: string
  /** What stands under its name on an invoice, line by line: address, phone, tax number. */
  head?: string
  /** Everything else that is the same on each of its papers (`print/`): the size, the tax number, a line at the foot, and a colour other than that of the look. */
  paper?: { size?: 'A4' | 'Letter' | 'A5' | '80mm'; tax?: string; foot?: string; ink?: string }
  /** Its logo, the letters of its headings, the ground of the frame round the page, how its icons are drawn, whether they move, and whether UI sounds play. */
  logo?: Logo; letters?: Letters; frame?: Frame; icons?: Icons; corners?: Corners; spacing?: Spacing; sheet?: SheetOf; glow?: Glow; side?: Side; faces?: Faces; /** A business's other colour (`#f2b705`). */ second?: string; /** The logos of the makers whose goods it sells, by their name in small letters: where the picture lies, and how many times as wide as it is high (`base/make.tsx`). */ makes?: Record<string, { url: string; wide: number }>
  /** Who looks after how this looks, when that is not the business itself: nobody here changes it then (`own/style.json`). */ keeps?: string; /** The style file it has taken in already. */ styled?: string; iconsMove?: boolean; sounds?: boolean
  /** Nobody here speaks to the app: an owner switched that off (`ask/voice.tsx`). */ hears?: false
  /** Opt-in: allow sending recorded personal voice notes to the shop's configured AI key when local speech reading is unavailable. Off by default. */
  knowledgeAiSpeech?: boolean
  /** Owner-switched-off automatic jobs whose quiet Home reminder the owner dismissed (job id → timestamp). */
  dismissedOffJobs?: Record<string, number>
  /** Which icon of it was drawn last, for a phone's home screen (`server/app.ts`). The server writes it. */
  icon?: string
  /** The account our customers pay into, as it stands on an invoice; `cash`: this house is paid by hand only. Without one no invoice goes out. */
  payto?: { holder?: string; number: string; bank?: string } | 'cash'
  /** Why money is turned back, to choose from. Left out: the usual ones (`proof/reasons.ts`). */ reasons?: Reason[]
  /** Customers are asked how it was, so many days after a sale. Without it nobody is. */ asks?: { days: number }
  callPolicy?: Partial<import('../calls/who.ts').CallPolicy>
  /** Customers collect points, by this plan. */ points?: PointPlan
  /** What a manager may agree to, in cents of the house's money. Over it, and when it is left out, an owner says yes. */
  upTo?: number
  /** Whom a question goes to in place of the nearest boss: people, or a team (`@` and its id). `pay`: only what is more than `over`, in cents. An owner may always answer. */
  goes?: { pay?: { over?: number; who: string[] }; off?: string[]; week?: string[] }
  /** What there was at the end of that day, in cents: the cash book counts on from it (`cash/book.ts`). */
  book?: { on: string; cash: number; bank: number }
  /** The last time somebody counted the safe: what was in it, and what the books had there (`cash/boxes.ts`). */
  safe?: { on: string; cents: number; was: number; by: string; at: number }
  /** An owner may name a bookkeeper to approve payments without a document. Review stays with an owner. */
  exceptionKeeper?: string
  /** The books for the accountant (`books/`). `on`: the journal is written each night. `list`: whose accounts. `own`: a number or a name of ours, `costs`: which account a cost
   *  stands in. `noTaxBack`: the tax in what we pay does not come back, so it is a part of what it cost. */
  ledger?: { on?: true; list?: 'vn'; own?: Record<string, { no?: string; name?: string }>; costs?: Record<string, string>; noTaxBack?: true; separateWriteOffApproval?: boolean }
  /** Monthly cash-flow plan settings (`profit/cash-plan.ts`): in-month collection %, supplier-payment %, and minimum cash floor in minor units. */
  cashPlan?: { collectPct?: number; paySupplierPct?: number; floor?: number }
  /** Stepped sale-check settings (`profit/sale-checks.ts`): optional chief accountant person id, owner sample size (default 25), overdue threshold in days (default 7). */
  saleChecks?: { chief?: string; sampleSize?: number; overdueDays?: number }
  /** How the counter works. `names`: its tills. `round`: the smallest coin, in cents. `scale`: what stands in a code that a scale prints. */
  creditLimitMode?: 'block' | 'warn'
  till?: { agreedPrices?: 'downToCost' | 'countTowardCap'; agreedByRole?: Record<string, 'downToCost' | 'countTowardCap'>; selling?: { caps: Record<string, number>; band: number; sellZero: boolean }; names?: string[]; round?: number; /** More cash than this goes back over the counter only when a second person says yes (`order-rules/acts.ts`). */ backOver?: number; tax?: string; taxIn?: boolean; scale?: 'weight' | 'price'; foot?: string; /** What counts as bought together: so many days back, from so many sales on. */ along?: { days?: number; least?: number } }
  /** The road everybody walks here (left out: `wins/road.ts`), and whether each week has a board that shows who did most. */
  road?: Rung[]; board?: boolean; /** How the quests are played (`quests/`). */ game?: GameRules
  /** Whoever sells sees what they sold themselves, and with `place` also where they stand (`profit/sellers.ts`). Left out: only those above them do. */ sellers?: 'own' | 'place'
  /** When people work: hours of the day, and weekdays from 1 = Monday. Left out: 9 to 18, Monday to Friday. */
  work?: { from: number; until: number; days: number[] }
  /** Paid days off in a year: so many for everybody, one more for every `per` years, `part` pro-rates joiners, `country` excludes public holidays, `earn` accrues monthly, `carry` carries unused days over with a cap and optional MM-DD end date. Left out: 25. */
  off?: { days: number; per?: number; part?: true; country?: 'VN' | 'GB' | 'US' | 'AU' | 'SG' | 'DE' | 'FR'; earn?: 'month'; carry?: { most: number; until?: string } }
  /** A report at the end of each day: from which day on, of whom (nobody named: everybody but the owners), and how many minutes after midnight of that day it closes. */
  daily?: { from: string; who: string[]; until: number }
  /** Whether we ask how they found us: at the counter, and in a chat (`came/`). Left out: we do. */ found?: { till?: boolean; chat?: boolean }
  /** Each morning, so many minutes after midnight, the sums of the day before: to a room of ours, a mail address, the owners' Telegram. `last`: the day it went for last. */
  morning?: { on: boolean; at: number; room?: string; email?: string; telegram?: boolean; by: string; last?: string }
  /** Declarative daily shop jobs, owner overrides, silence ledger, and run status (`shop-jobs/`). Owner only. */
  shopJobs?: import('../shop-jobs/spec.ts').ShopJobsConfig
  /** The way of a new product to a finished page (`goods/way.ts`): days at a step before it is red, and how many words make a page. Left out: 3 days, and a sentence. */ way?: { days?: Partial<Record<'price' | 'picture' | 'details' | 'words' | 'shop', number>>; words?: number }
  /** The word on the shelf (`stock/word.ts`): so few are "only n left", and so many days it is new. Left out: 3, and 14 days. */ shelf?: { few?: number; fresh?: number }
  /** Customers who said yes hear by themselves of care that is due, plus optional category care rules, repair quote controls, and authenticity clone threshold (`after/`). */
  care?: { tell?: true; rules?: CareGroupRule[]; visitFee?: number; rates?: RepairRate[]; lockQuote?: true; slaDays?: number; payOnBack?: boolean; cloneAt?: number }
  /** Private things are looked for before anything goes out, warning signs in what comes in, and these people come when somebody calls (`care/`). `leads`: in the order they are called. `keeper`: reads the private lists beside the person each is about. */ guard?: { on: boolean; leads: string[]; keeper?: string }
  /** Where goods lie. Left out: all in one place. */
  stores?: Store[]
  /** Pages that are shown to a few at first, by their module: the people and the roles that see them already. Owners always do; one that is not
   *  named here is there for everybody. */ trial?: Record<string, string[]>
  /** What is asked for before anything is packed, and what somebody gets who sends us customers. Left out: nothing of either. */ ahead?: Ahead[]; partners?: PartnerTerms
  /** What other moneys are worth, for whoever is paid in one of them. */ rates?: Rate[]; /** Reads what other moneys are worth once a day, from outside (`server/rates.ts`). Off until an owner turns it on. */ readsRates?: true
  /** Its teams. Left out: the names people carry, and nothing more is known of them. */ teams?: Team[]
  /** What somebody new starts with. `open`: whoever has this address may ask to come in. An owner says yes first, unless it is `free`. */
  joins?: { roles?: string[]; team?: string; steps?: StayStep[]; open?: { key: string; by: string; at: number; free?: true } }
  /** When customers are answered. Left out: Monday to Friday, nine to six (`inbox/threads.ts`). */ hours?: Hours
  /** What is made to order here (`bespoke/`). */ made?: Made
  /** What may wake an owner and what waits for the morning, by kind. Left out: as `watch/level.ts` has it. */ alarms?: Partial<Record<Alarm, import('../watch/level.ts').Level>>
  /** Who has it when the machine could not mend it, by kind. Left out: the first owner. */ mends?: Partial<Record<Alarm, string>>
  /** The agent that may try before a person is told. Nobody, until an owner names one: it costs. */ mender?: string
  /** Who has to have a second step when signing in: `'all'` for everybody, or `roles` (role ids and access levels). Off when left out. */
  twoStep?: 'all' | { roles: string[] }
  /** Automatic payment reminders for unpaid invoices (`debts/chase.ts`). Off until turned on and the first round is approved. */
  chase?: ChaseRules
  /** Owner's columns for the sales board view of quotes and enquiries (`order-rules/board.ts`). */
  boardCols?: PipeCol[]
  /** Promo/discount codes usable at the till, in the shop, and on orders (`goods-prices/promos.ts`). */
  promos?: PromoCode[]
  /** Making settings (`making/`): `wage` is hourly labour cost in whole cents. */
  making?: { wage?: number }
  /** The help centre on the web (`help/`): the line under its question, by language, and whether somebody can write to us from there. */
  help?: { line?: Partial<Record<Lang, string>>; shut?: true }
  /** What the page of open jobs says of working here, and for how many months the papers of somebody who was told no are kept (`hiring/`). */
  hiring?: { line?: Partial<Record<Lang, string>>; keep?: number }
  /** The page where somebody asks for our letters (`news/`): the line under its name, whether it is shut, and whether the shop asks for them too. */
  news?: { line?: Partial<Record<Lang, string>>; shut?: true; quiet?: true }
  /** Customer-inbox reply helper settings. Outside AI rewriting stays off until an owner switches it on. */
  inboxAi?: { outsideAi?: boolean }
  /** Optional per-shop sign-in door look, crest logo, backdrop glows, and forgotten-password note (`base/door-style.ts`). */
  door?: HouseDoor }

/** Settings owned by the modules in kinds.ts. */
export interface House extends HouseFields {}
