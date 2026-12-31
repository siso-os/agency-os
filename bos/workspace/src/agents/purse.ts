// origin: siso build. What a job may cost is put aside before it starts, so that several at once never spend one budget twice. What it did not
// need is free again at its end; one that would go over does not start, and asks. Pure: the server writes it (`sight.ts`, `signed`) in the turn in
// which it judges the edit, over things as they stand then.
import { meterBook, readBook, roomOf, type BillingBook, type ReadBook } from '../ai-billing/api.ts'
import type { Box } from '../base/box.ts'
import type { Job, Kind, Kinds } from '../base/model.ts'
import { dayIn, zoneOf } from '../calendar/clock.ts'
import { minor } from '../money/sums.ts'
import { dollarCents } from '../pay/index.ts'
import type { AiUse } from './worth.ts'

type World = { one<K extends Kind>(of: K, id: string | null | undefined): Kinds[K] | undefined; all<K extends Kind>(of: K): Kinds[K][] }
/** Whose limit it is: the job's own, the agent's for the month, or the one of the whole house. */
export type Whose = 'job' | 'agent' | 'house'
export interface MoneyAsk { of: Whose; needs: number; left: number }
/** Somebody let it go over, up to `cents` more than it had cost by then. */
export interface Pass { by: string; at: number; cents: number; from: number }
export interface Purse { of: 'agent' | 'house'; most: number; /** By jobs of this month. */ spent: number; /** Put aside for those that go now. */ kept: number; left: number; /** Of a hundred, both together. */ share: number; near: boolean; /** At least one job or model call in this month had unknown cost. */ costUnknown?: true }
/** From here on somebody hears of it, in hundredths, until an owner says otherwise. */
export const WARN = 80
/** What a job is taken to need while nobody has said it and none like it was done: a tenth of the month. */
const FIRST = 10

export const monthAt = (world: World, at: number) => dayIn(at, zoneOf(world as Box)).slice(0, 7)
/** What of its cost fell into this month. */
export const costIn = (world: World, job: Pick<Job, 'cost' | 'months' | 'at'>, month: string): number => (job.months ? job.months[month] ?? 0 : job.cost && monthAt(world, job.at) === month ? job.cost : 0)
const keeps = (job: Job) => (job.state === 'running' ? job.kept ?? 0 : 0)

/** Non-job AI uses (helper, direct chat, customers) that fall into `month` for the whole house (`agent === null`) or one agent. */
export function usesIn(world: World, agent: string | null, month: string): AiUse[] {
  const uses = world.one('house', 'house')?.ai?.uses ?? []
  return uses.filter((one) => one.month === month && (agent === null || one.agent === agent) && (one.cents > 0 || one.many > 0 || !!one.costUnknown))
}

/** True when any job or non-job model call in `month` for `agent` (or the whole house) had unknown cost. */
export function hasUnknownCost(world: World, agent: string | null, month: string): boolean {
  for (const job of world.all('job')) {
    if ((agent === null || job.agent === agent) && job.costUnknown && (monthAt(world, job.at) === month || costIn(world, job, month) > 0)) return true
  }
  return usesIn(world, agent, month).some((one) => !!one.costUnknown)
}

/** What the house's AI cost in a month, jobs and answers together. */
export const spentIn = (world: World, month: string): number => world.all('job').reduce((sum, job) => sum + costIn(world, job, month), 0) + usesIn(world, null, month).reduce((sum, one) => sum + one.cents, 0)
/** Turns the house's own money into microUsd, the money AI is billed in. Null where nobody wrote down what a dollar is worth. */
export function microsAt(world: World, at: number): ((minor: number) => bigint) | null {
  const cents = dollarCents(world as Box, at)
  return cents && ((minor) => BigInt(cents(minor * 10_000)))
}
/** How the AI is paid for, with everything counted up to now. `null` in place of the money: no dollar rate, so nothing new could be counted. */
export function bookAt(world: World, at: number, whole = false): ReadBook & { day: string; micros: ((minor: number) => bigint) | null } {
  const read = readBook(world.one('house', 'house')?.ai?.billing), day = dayIn(at, zoneOf(world as Box)), micros = microsAt(world, at), month = day.slice(0, 7)
  if (!read.ok || !micros || !world.one('house', 'house')?.ai?.billing) return { ...read, day, micros }
  const before = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 2, 1)).toISOString().slice(0, 7)
  return { ok: true, book: meterBook(read.book, day, [before, month].map((one) => ({ month: one, minor: spentIn(world, one) })), micros, whole), day, micros }
}
/** The most this month may come to by the credit or the plan it is paid from, in the house's own money. Nothing where it pays its own provider. Closed
 *  (what is spent, and no more) where the book cannot be read or nobody said what a dollar is worth. */
function paidUpTo(world: World, month: string, spent: number): number | undefined {
  if (!world.one('house', 'house')?.ai?.billing) return undefined
  const at = Date.now(), stand = bookAt(world, at); if (!stand.day.startsWith(month)) return undefined
  if (!stand.ok) return spent
  if (stand.book.mode === 'byok') return undefined
  const one = 1_000_000, worth = stand.micros?.(one), room = roomOf(stand.book, stand.day) ?? 0n
  return worth ? spent + Number((room * BigInt(one)) / worth) : spent
}

/** One limit as it stands. Nothing where nobody set one (0 is a real limit meaning no spend). `but`: this job is left out of what is put aside. */
export function purseOf(world: World, agent: string | null, month: string, but?: string): Purse | undefined {
  const { ai } = world.one('house', 'house') ?? {}, said = agent === null ? ai?.most : world.one('person', agent)?.budget, paid = agent === null ? paidUpTo(world, month, ai?.billing ? spentIn(world, month) : 0) : undefined
  if (said === undefined && paid === undefined) return undefined
  const most = Math.min(said ?? Infinity, paid ?? Infinity)
  let spent = 0, kept = 0, costUnknown = false
  for (const job of world.all('job')) if (agent === null || job.agent === agent) { spent += costIn(world, job, month); if (job.id !== but) kept += keeps(job); if (job.costUnknown && (monthAt(world, job.at) === month || costIn(world, job, month) > 0)) costUnknown = true }
  for (const use of usesIn(world, agent, month)) { spent += use.cents; if (use.costUnknown) costUnknown = true }
  const share = most === 0 ? 100 : Math.round(((spent + kept) / most) * 100)
  const near = most === 0 ? spent + kept > 0 : share >= (ai?.warn ?? WARN)
  return { of: agent === null ? 'house' : 'agent', most, spent, kept, left: Math.max(0, most - spent - kept), share, near, ...(costUnknown ? { costUnknown: true as const } : {}) }
}
/** What to put aside: what is left of its own limit; without one, what the dearest of its last ten took; the first time, a tenth of the month. */
export function toKeep(world: World, job: Job, purses: Purse[]): number {
  if (job.most !== undefined) return Math.max(0, job.most - job.cost)
  const had = world.all('job').filter((one) => one.agent === job.agent && one.id !== job.id && one.state === 'done' && one.cost > 0).sort((a, z) => z.at - a.at).slice(0, 10)
  return had.length ? Math.max(...had.map((one) => one.cost)) : purses.length ? Math.max(1, Math.ceil(Math.min(...purses.map((one) => one.most)) / FIRST)) : 0
}
/** Puts aside what it needs, or says whose limit is in the way. */
function hold(world: World, job: Job, at: number): { kept?: number; short?: MoneyAsk } {
  const { pass } = job, month = monthAt(world, at), holds = world.one('house', 'house')?.ai?.holds, purses = [holds && purseOf(world, job.agent, month, job.id), purseOf(world, null, month, job.id)].filter((one) => !!one)
  if (!purses.length && job.most === undefined) return {}
  const passed = pass ? pass.from + pass.cents - job.cost : 0
  if (passed > 0) return { kept: passed }
  const needs = toKeep(world, job, purses)
  // It has used up what it was given: more of it is somebody's to say.
  if (job.most !== undefined && !needs) return { short: { of: 'job', needs: Math.max(1, job.most), left: 0 } }
  const short = purses.filter((one) => needs > one.left).sort((a, z) => a.left - z.left)[0]
  return short ? { short: { of: short.of, needs, left: short.left } } : { kept: needs }
}
const SAYS = {
  en: { job: '“{title}” has used up the {most} it was given. May it cost {needs} more?', agent: '“{title}” may cost up to {needs}, and {name} has {left} left this month. Shall it go on all the same?', house: '“{title}” may cost up to {needs}, and all agents together have {left} left this month. Shall it go on all the same?' },
  vi: { job: '“{title}” đã dùng hết {most} được giao. Cho chi thêm {needs} không?', agent: '“{title}” có thể tốn đến {needs}, mà tháng này {name} chỉ còn {left}. Vẫn cho làm chứ?', house: '“{title}” có thể tốn đến {needs}, mà tháng này cả đội trợ lý chỉ còn {left}. Vẫn cho làm chứ?' },
}
export function shortSays(world: World, job: Job, { of, needs, left }: MoneyAsk): string {
  const { currency = 'USD', lang = 'en' } = world.one('house', 'house') ?? {}, sum = (cents: number) => minor(cents, currency, true)
  return SAYS[lang][of].replace('{title}', job.title).replace('{needs}', sum(needs)).replace('{left}', sum(left)).replace('{most}', sum(job.most ?? 0)).replace('{name}', world.one('person', job.agent)?.name ?? '')
}
/** A job as it may be written down. What it cost counts in the month it was said in, whole, also over any limit: that money is gone. A start puts
 *  aside what it may need, and where there is no room for that it does not start: it asks. */
export function paced(world: World, was: Job | null, now: Job, at = Date.now()): Job {
  const more = now.cost - (was?.cost ?? 0), before = was?.months ?? (was?.cost ? { [monthAt(world, was.at)]: was.cost } : undefined), month = monthAt(world, at)
  const { kept: _kept, months: _months, ...plain } = now, months = more ? { ...before, [month]: (before?.[month] ?? 0) + more } : before, next: Job = { ...plain, ...(months ? { months } : {}) }
  if (now.state !== 'done') delete next.looked
  if (now.state !== 'running') return next
  const goes = was?.state === 'running' && was.agent === now.agent, over = goes && was.kept !== undefined ? was.kept - more : undefined
  if (goes && was.kept === undefined && !more) return next
  if (over !== undefined && over > 0) return { ...next, kept: over }
  // At its start, or what was put aside is used up and it goes on: it needs room for more.
  const { kept, short } = hold({ one: (of, id) => world.one(of, id), all: ((of: Kind) => (of === 'job' ? [...world.all('job').filter((one) => one.id !== next.id), next] : world.all(of))) as World['all'] }, next, at)
  if (!short) return kept === undefined ? next : { ...next, kept }
  const { held: _held, ...rest } = next
  return { ...rest, state: 'asks', steps: next.steps.map((one) => (one.state === 'now' ? { ...one, state: 'todo' as const } : one)), ask: { words: shortSays(world, next, short), money: short } }
}
/** It took more than was put aside for it by whoever gave it. */
export const overran = (job: Pick<Job, 'cost' | 'most' | 'pass'>): number => (job.most === undefined ? 0 : Math.max(0, job.cost - Math.max(job.most, job.pass ? job.pass.from + job.pass.cents : 0)))

/** Every so often, where the clock already looks: whoever set a limit hears once that most of it is gone, and once that all of it is. */
export function tellSpent(box: Box, now = Date.now()): number {
  const house = box.one('house', 'house'), month = monthAt(box, now), vi = house?.lang === 'vi'; let n = 0
  if (!house) return 0
  // What was used since the last look goes into the billing book, at today's rate, so a later rate never moves it.
  const kept = house.ai?.billing, counted = kept && bookAt(box, now, true)
  if (kept && counted?.ok && counted.book !== kept) box.patch('house', 'house', { ai: { ...house.ai, billing: counted.book } })
  for (const agent of [null, ...box.all('person').filter((one) => house.ai?.holds && one.agent && one.budget !== undefined && !one.left).map((one) => one.id)]) {
    const purse = purseOf(box, agent, month); if (!purse?.near) continue
    const full = purse.spent + purse.kept >= purse.most, sum = (cents: number) => minor(cents, house.currency, true)
    for (const to of box.all('person')) {
      if (to.access !== 'owner' || to.agent || to.left) continue
      const id = `spent.${month}.${agent ?? 'house'}.${full ? 'full' : 'near'}.${to.id}`; if (box.one('notice', id)) continue
      const spent = sum(purse.spent), kept = purse.kept ? sum(purse.kept) : '', most = sum(purse.most), team = agent === null
      const words = vi ? `${team ? 'Cả đội trợ lý ' : ''}đã chi ${spent}${kept && ` và đang giữ ${kept}`} trên ${most} của tháng này` : `${team ? 'All agents together have' : 'has'} spent ${spent}${kept && ` and put ${kept} aside`}, of ${most} for this month`
      box.put('notice', { id, to: to.id, by: agent ?? to.id, at: now, words }); n += 1
    }
  }
  return n
}
