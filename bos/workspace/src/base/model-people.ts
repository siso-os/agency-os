// origin: siso build. People, teams, onboarding stays, roles, and shared logins/hatches.
import type { Trust } from '../agents/trust.ts'
import type { Reach, RolePart } from './kind.ts'
import type { Answer, Step } from './model-aliases.ts'

export type Tone = 'neutral' | 'info' | 'ok' | 'warn' | 'crit' | 'action'
/** A choice in a field, a tag, a state: a word and its colour. */
export interface Choice { id: string; label: string; tone: Tone }

/** `owner`: it asks, and only an owner says yes. */
export type Leash = 'alone' | 'asks' | 'owner' | 'never'

export interface PersonalAccess {
  /** Field ids as table.field. A named read never adds rows or write access. */
  read?: string[]
  deny?: string[]
  /** Role switches, `suppliers` (who they are), part.action or tables.table.action to withhold. `tables.table.sees`: not one row of it. */
  rights?: string[]
  screens?: string[]
  /** Explicit positive grant to read supplier price lists even when our own cost is hidden. Never overrides hidden suppliers. */
  supplierPrices?: boolean
}

export interface Person { personal?: import('../yours/choices.ts').Choices; id: string; name: string; role: string; team: string; email: string; photo?: string; about?: string; zone?: string; phone?: string; since?: string
  /** Visible to staff. Only positions of the owner's desk objects, never deliveries or private preferences. */
  desk?: import('../desk/layout.ts').Layout
  /** What they asked to be called. Left out: taken from their name (`base/called.ts`). */ called?: string
  /** When the morning paper comes to them, "07:30". Left out: they fetch it themselves. */
  paper?: string
  /** An agent: it reads and writes like anyone, and its name says so. */
  agent?: boolean
  /** What they may do. */
  access: 'owner' | 'member' | 'guest'
  /** The roles they have (`roles/`). None: as everybody who works here. An owner is above them. */
  roles?: string[]
  exception?: PersonalAccess
  /** Whose own space this login opens, and nothing else (`talent/who.ts`). */
  talent?: string
  presence?: 'here' | 'busy' | 'away' | 'off'; cover?: string
  /** Their own days and hours for customers. Left out: as the house. */ work?: { days: number[]; from: string; until: string }
  /** Who they answer to. Whoever has people under them is their manager: nothing else makes one (`people/line.ts`). An agent answers to the person it works for. */
  boss?: string
  /** Not here up to and with this day, "2026-12-23". `cover` says yes and no for them until then. */
  away?: { until: string; cover?: string }
  /** When they left. What they finished keeps their name; nobody picks them any more. */
  left?: number
  /** Hours in a week and paid days off in a year, as agreed with them. Left out: 40, and what the house gives (`House.off`). */
  hours?: number; daysOff?: number
  /** An agent: its drawing and colour ("Compass:info"), and the most it may spend in a month, in cents of the house's money. */
  icon?: string; /** So many acts an hour at most; so many wishes refused one after the other, and it stops; when somebody last let it go on (`hands/fuse.ts`). */ hourly?: number; fuse?: number; lit?: number; budget?: number
  /** The order they put their own work in, by hand (`mine/work.ts`). */
  sort?: Record<string, number>
  /** Self only. Named entries merge independently, including two devices making their first pick. */
  dayPlan?: { id: string; of: 'row' | 'doc' | 'round' | 'make'; item: string; token: string }[]
  /** What they reached and were told of: a step on the road or a badge, and the day it was theirs. A badge that stands here stays. */
  wins?: Record<string, string>
  /** What the business gives for a step on the road has been arranged, and when (`wins/road.ts`). */
  gifts?: Record<string, number>
  /** The days between leaving and coming back, both counted: nothing is paid for them (`people/leaving.ts`). */
  gaps?: { id: string; from: string; until: string }[]
  /** They count nothing for themselves: no points, no badges, no place on a board. */
  plain?: boolean
  /** When they were shown round, on their first day (`tour/tour.ts`). */
  toured?: number
  /** Self-only timestamps of real first-week visits and owner lesson actions (`learn/`). */
  learn?: Record<string, number>
  /** The department they belong to (`departments/`). A lens, never a wall. */
  dept?: string
  /** An agent: what it may do on its own, only after a yes, or not at all. Left out: as usual (`hands/may.ts`). `off`: it does nothing for now. */
  may?: Partial<Record<Reach, Leash>>; off?: boolean
  /** An agent: what its own record brings it, and up to what sum somebody else than an owner may say yes (`agents/trust.ts`). */ trust?: Trust
  /** An agent that works here by itself: which connected model service and model name it thinks with (`server/at-work.ts`). Off when omitted. */
  mind?: { service: string; model: string; fallbackModel?: string; on?: boolean } }

/** A team of the house. Whoever carries its name in `Person.team` is in it. `roles`: what somebody new in it starts with (`people/teams.ts`). */
export interface Team { id: string; name: string; tone: Tone; lead?: string; roles?: string[] }

/** How somebody comes to work here and how they go, one for each person and under their id (`people/stay.ts`). Where it stands follows from `trail`, which is
 *  only added to. While somebody only asks to come in (`asks`) there is no person of that id yet. */
export interface Stay { id: string; /** Their first day, "2026-12-28". */ first?: string; steps: StayStep[]; trail: StayDeed[]; /** What was filled in, by the id of what was asked. */ answers?: Record<string, Answer>
  /** The link that lets them in. Only the server writes it. */ link?: StayLink; asks?: { name: string; email: string; at: number }
  /** The last day, and who gets each heap of what lies on them (`people/leaving.ts`); one that is not named goes to whoever is above them. */ leaves?: { on: string; to: Record<string, string | null>; by: string; at: number }
  /** How far they got in a course, by its page (`ways/course.ts`). Only they write it. */ went?: Record<string, Learned>
  /** Outside-service accounts owed closure when this person left (`people/outside.ts`). Closed only by confirmation. */ outside?: OutsideClose[]
  by: string; at: number }
/** One owed outside-account closeout created in the same step as leaving. */
export interface OutsideClose { id: string; service: string; state: 'pending' | 'closed' | 'cancelled'; outcome?: 'closed' | 'already' | 'not-found' | 'cancelled'; attempts: number; createdAt: number; lastAt?: number; closedAt?: number; lastError?: string; /** Explicit person approval required before any outside account is ended. */ approved?: { by: string; at: number }; /** When and to whom the third failed attempt was escalated. */ escalatedAt?: number; escalateTo?: string }
/** `picks`: what they answered as they finished it. */
export interface Learned { read: Record<string, number>; picks?: Record<string, number>; done?: number }
/** `opened`: somebody looked at it. `used`: they came in by it. `off`: called back. */
export interface StayLink { by: string; at: number; until: number; opened?: number; used?: number; off?: number }
/** What the system can see by itself (`people/seen.ts`). */
export type StaySees = 'link' | 'in' | 'form' | 'signed' | 'paid' | 'shift' | 'course'
/** `whose`: their own move, or of whoever is above them, or an owner's. `after`: steps that have to be done before it. */
export interface StayStep { id: string; words: string; help?: string; whose: 'them' | 'above' | 'owner'; sees?: StaySees; after?: string[]; /** The course it is about. */ course?: string
  /** What they fill in. `hush`: only they read it, and whoever pays. */ fill?: (Step & { hush?: true })[]
  /** The paper they are to sign, once it was sent. */ paper?: { letter: string; key: string; title: string; at: number } }
/** `saw`: the system saw it, and nobody else writes that. `done`: somebody says so. `again`: it was opened again, and why. */
export interface StayDeed { id: string; step: string; did: 'saw' | 'done' | 'again'; by: string; at: number; why?: string }

/** What a role says of one kind of thing: which of it is seen, and what may be done with that. What is not said is not allowed. */
export interface Lot { sees: 'all' | 'own' | 'none'; add?: boolean; change?: boolean; drop?: boolean }
/** `money`: every column with an amount in it, those made later too. `columns` says it of one, and goes before that. */
export interface TableLot extends Lot { money?: Column; columns?: Record<string, Column> }
export type Column = 'hidden' | 'read' | 'free'
/** What somebody with this role sees and does here (`roles/rights.ts`). Of several, the most generous wins. */
export interface Role { hideSuppliers?: boolean; /** What it does with the prices of other shops once the house has closed them (`house.rivalsClosed`): `see` them, `edit` (say a match is right or wrong, keep a shop's link), or `keep` (take a shop away, change how they are read). A deputy's role has all of it; without this, nothing. */ rivals?: 'see' | 'edit' | 'keep'; /** Authorized deputy approver (never grants payroll, commission close, or below-cost sales, and never self-approves). */ deputy?: boolean; /** Explicitly read supplier price lists even when our own cost is hidden. Never overrides hideSuppliers. */ supplierPrices?: boolean; personal?: import('../yours/choices.ts').Choices; id: string; name: string; icon: string; order: number; /** The pages it opens, by their module. */ opens: string[]; /** Which pages stand first in the menu for this job (5–7 daily pages); every other open page sits under More. Omitted or empty: default menu. */ daily?: string[]; parts: Partial<Record<RolePart, Lot>>; tables: Record<string, TableLot>
  /** Every table that is not named, those made later too. */ rest?: TableLot
  /** May make tables and change their columns; may give people roles that hold no more than their own. */ builds?: boolean; gives?: boolean; /** May change a price and take something off at the counter. */ cuts?: boolean; /** What of its right to change orders it has. `hands`: make one ready and hand it over, nothing else. `keeps`: everything but call one off. Left out: all of it. */ onOrders?: 'hands' | 'keeps'; /** The number and the opening sum of a bank account stay as they were put in once, whatever it may do with bills. */ keepsAccounts?: boolean; /** A purchase written for an order is somebody else's to confirm, take in or change. Ordinary goods stay as they are. */ noSaleBuys?: boolean; /** May sign in here from an AI app of their own, or make a key for one (`apps/`). */ apps?: boolean; /** May let an order through without the part that is paid ahead (`trade/ahead.ts`). */ passes?: boolean; /** The course to finish before a first shift. */ course?: string; /** It sees more than a new role of its kind would, and an owner said that is right (`roles/ready.ts`). */ kept?: true
  by: string; at: number }

/** A login the team shares: a supplier's site, a social account, the bank to look at. The password itself is in none of these: only the server has it, sealed (`server/vault-logins.ts`).
 *  `who` may use it: a person, `@role` or `#team`. Whoever keeps it (`by`) and the owners change it. */
export interface Login { /** Only an owner may opt a particular login back into revealing to named users. */ allowReveal?: boolean; id: string; name: string; kind: LoginKind; url?: string; /** The name to sign in with. */ user?: string; note?: string; who: string[]; by: string; at: number
  /** Since when the password that is there now is there, and who put it in. Only the server writes it. */ set?: { by: string; at: number }
  /** Who looked at it, copied it or changed it, newest last. Only the server writes it; everybody finds their own lines in it, and whoever keeps it all of them. */ trail?: LoginDeed[] }
export type LoginKind = 'supplier' | 'social' | 'bank' | 'other'
export interface LoginDeed { id: string; did: 'saw' | 'copied' | 'set'; by: string; at: number }

/** An address where somebody outside hands files in, until a day. What came waits until one of us has looked at it (`hatch/`); before that nobody opens it. */
export interface Hatch { id: string; key: string; /** Whom it is for. */ who: string; /** Where the files belong. */ on: HatchOn; words?: string; /** Up to and with this day, "2026-12-31". */ until: string; by: string; at: number; /** Taken back, and when. */ off?: number
  /** Only the server adds to it. */ came?: HatchFile[] }
export type HatchOn = { of: 'row' | 'order' | 'case'; id: string }
/** `type` is what the first bytes say it is; `odd`: its name says something else. `said`: let in, or thrown away unopened. */
export interface HatchFile { id: string; name: string; size: number; type: string; odd?: true; at: number; said?: { yes: boolean; by: string; at: number } }
