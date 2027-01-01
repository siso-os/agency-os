// origin: siso build. What an agent may do. An edit is about rows, pages, talk, customers, days, money, how things are set up, people, or taking
// something away; for each of those an agent goes ahead, asks first, or may not. An agent's limits are never its own to change.
import { GATHERED_ABOUT, gatheredOpensUp } from '../base/gather-said.ts'
import type { Buy, Account, Bill, Change, Duty, Entry, House, Kind, Leash, Letter, Order, Payment, Person, Rule, Reach, Site, StoreSlip, Thread, Trip, Turn } from '../base/model.ts'

export const REACHES: Reach[] = ['rows', 'pages', 'talk', 'customers', 'days', 'money', 'setup', 'people', 'delete']
export const LEASHES: Leash[] = ['alone', 'asks', 'owner', 'never']
/** Until somebody says otherwise. What can be taken back is done; what costs, what others lean on and what goes away is asked. */
export const USUAL: Record<Reach, Leash> = { rows: 'alone', pages: 'alone', talk: 'alone', customers: 'asks', days: 'alone', money: 'asks', setup: 'asks', people: 'never', delete: 'asks' }
/** More things than this in one go is asked first, whatever they are. */
export const MANY = 25
const ABOUT: Record<Kind, Reach> = { login: 'people', hatch: 'customers', row: 'rows', remark: 'pages', room: 'talk', message: 'talk', later: 'talk', notice: 'talk', job: 'talk', table: 'setup', person: 'people', house: 'setup', deed: 'people', snag: 'talk', stay: 'people', gate: 'setup', role: 'people', outlet: 'setup', pitch: 'pages', advert: 'rows', copy: 'pages', letter: 'customers', route: 'pages', department: 'setup', ...GATHERED_ABOUT }
const WEIGHT: Record<Leash, number> = { alone: 0, asks: 1, owner: 2, never: 3 }

export const leashOf = (agent: Person | undefined, reach: Reach, defaults?: Partial<Record<Reach, Leash>>): Leash => agent?.may?.[reach] ?? defaults?.[reach] ?? USUAL[reach]
// What it has not said yet is its own to take back: only its writer can see it at all.
const gone = ({ of, now, was }: Change) => (now ? !!(now as { bin?: number }).bin && !(was as { bin?: number } | null)?.bin : of !== 'later')
/** A draft is only written down. From the moment a customer is told that they get it, an order is about money. */
const promised = ({ of, now, was }: Change) => of === 'order' && [now, was].some((one) => !!one && (one as Order).state !== 'draft')
/** Bringing a statement in only writes down what the bank said, and how its files are written. Saying what a line was, or how an account is kept, is about money. */
const books = ({ of, now, was }: Change) => (of === 'entry' && !!((now as Entry | null)?.did ?? (was as Entry | null)?.did)) || (of === 'account' && !!was && !!now && (['name', 'number', 'opens', 'alone'] as const).some((key) => JSON.stringify((was as Account)[key]) !== JSON.stringify((now as Account)[key])))
/** The split of a talent, what a booking pays, that it is sure, and a statement once it goes out: money. A hold only keeps the days. */
const pays = ({ of, was, now }: Change) => { const a = (was ?? {}) as Record<string, unknown>, z = (now ?? {}) as Record<string, unknown>; return of === 'talent' ? JSON.stringify(a.splits ?? []) !== JSON.stringify(z.splits ?? []) || (z.state === 'left' && a.state !== 'left') : of === 'booking' && ((z.state === 'sure' && a.state !== 'sure') || ['fee', 'extra', 'costs', 'bps', 'pays', 'toClient', 'toTalent'].some((key) => JSON.stringify(a[key] || undefined) !== JSON.stringify(z[key] || undefined))) }
export const reachOf = (change: Change): Reach => (pays(change) ? 'money' : gone(change) ? 'delete' : change.of === 'turn' && (change.now as Turn).way === 'note' ? 'talk' : promised(change) || (change.of === 'trip' && (change.now as Trip).do === 'cost') || books(change) ? 'money' : drafted(change) ? 'pages' : ABOUT[change.of])
/** An automation that writes to customers does it in the agent's place: whoever may not write to them may not set one going. */
const writesOut = ({ of, now }: Change) => of === 'rule' && !!(now as Rule | null)?.on && (now as Rule).then.some((act) => act.do === 'write')
/** Its own work: how a job it was given is going. */
const own = (change: Change, agent: Person) => change.of === 'job' && !!change.was && (change.now as { agent?: string } | null)?.agent === agent.id && (change.was as { agent?: string }).agent === agent.id
/** Rights, who answers to whom, limits and the stop switch: no agent sets those, whatever it may do with people. */
const rights = ({ of, now, was }: Change) => of === 'gate' || of === 'role' || (of === 'bill' ? !!(now as Bill | null)?.yes && !(was as Bill | null)?.yes : of === 'house' ? (now as House | null)?.still !== (was as House | null)?.still || (now as House | null)?.upTo !== (was as House | null)?.upTo || JSON.stringify((now as House | null)?.sellingPolicy?.alone) !== JSON.stringify((was as House | null)?.sellingPolicy?.alone) || (['apps', 'chats', 'ai', 'agentMay'] as const).some((key) => JSON.stringify((now as House | null)?.[key]) !== JSON.stringify((was as House | null)?.[key])) : of === 'person' && (!was || ['access', 'roles', 'may', 'off', 'hourly', 'fuse', 'lit', 'budget', 'agent', 'boss', 'left', 'away', 'talent', 'trust', 'mind'].some((key) => JSON.stringify((now as Record<string, unknown> | null)?.[key]) !== JSON.stringify((was as unknown as Record<string, unknown>)[key]))))

/** Only the draft of the shop's front: nobody outside sees it, and one press throws it away. */
const bare = ({ next: _next, by: _by, at: _at, ...rest }: Site) => JSON.stringify(rest)
const drafted = ({ of, was, now }: Pick<Change, 'of' | 'was' | 'now'>) => of === 'site' && !!was && !!now && bare(was as Site) === bare(now as Site)

/** Does it open something to the world, or change the address or the words of what is open? A person says yes to that, whatever the agent may do. */
export function opensUp({ of, was, now }: Pick<Change, 'of' | 'was' | 'now'>): boolean {
  if (gatheredOpensUp(of, was, now)) return true
  if (!now) return false
  if (of === 'house') return JSON.stringify((now as House).made) !== JSON.stringify((was as House | null)?.made)
  // A paper as a link is as good as sent; shutting one is not.
  return of === 'letter' && !(now as Letter).off
}

export interface Weighed { leash: Leash; /** What stands in the way, the heaviest first. */ reaches: Reach[]; many: boolean }
export function weigh(agent: Person, changes: Change[], defaults?: Partial<Record<Reach, Leash>>): Weighed {
  const theirs = changes.filter((one) => !own(one, agent)), reaches = [...new Set(theirs.flatMap((one) => { const base = reachOf(one); return [...(gone(one) && base !== 'delete' ? ['delete' as const] : []), base, ...(writesOut(one) ? ['customers' as const] : [])] }))], many = theirs.filter((one) => one.of !== 'entry' || !!one.was).length > MANY
  if (theirs.some((one) => one.of === 'deed' || rights(one))) return { leash: 'never', reaches: ['people'], many }
  const leash = reaches.map((one) => leashOf(agent, one, defaults)).sort((a, z) => WEIGHT[z] - WEIGHT[a])[0] ?? 'alone'
  return { leash: leash === 'alone' && (many || theirs.some(opensUp)) ? 'asks' : leash, reaches: reaches.filter((one) => leashOf(agent, one, defaults) === leash), many }
}
