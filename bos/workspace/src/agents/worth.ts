// origin: siso build. What AI cost in a month and what it brought: the money it took, what it did, the hours that would have been at the
// owner's own rate, and the money it found. Each figure is counted from things that can be opened. Whatever is not known is named, not guessed.
import type { BillingBook } from '../ai-billing/api.ts'
import type { Box } from '../base/box.ts'
import type { Bill, Deed, Job, Kind, Person } from '../base/model.ts'
import { dayIn } from '../calendar/clock.ts'
import { zoneOf } from '../calendar/times.ts'
import { billSum } from '../money/sums.ts'
import { costIn } from './purse.ts'

export type DoneKind = 'jobs' | 'lines' | 'pages' | 'words' | 'days' | 'papers' | 'other'
export const DONE_KINDS: DoneKind[] = ['jobs', 'lines', 'pages', 'words', 'days', 'papers', 'other']
export type FoundKind = 'twice' | 'setoff' | 'bill'
/** Money it found, once somebody said that it is. `no`: they looked, and it is none. */
export interface Found { id: string; what: FoundKind; on: { of: 'bill' | 'offset'; id: string }; cents: number; of: string; at: number; said: { by: string; at: number }; no?: true }
/** Monthly spending outside jobs: Home helper, direct chat with an agent, and customer replies. Exact USD micros carry over so many small answers add up instead of rounding to zero. */
export interface AiUse { id: string; month: string; kind: 'helper' | 'chat' | 'customers'; agent?: string; cents: number; micros: number; /** Exact USD micro-dollars spent directly without needing an FX rate. */ usdTotalMicros?: number; many: number; /** True when any call lacked provider usage or a model price, so its cost is unknown rather than zero. */ costUnknown?: true }
/** What an owner says for it. `plans`: what one of them costs a month, from that month on, whatever it did. `prices`: owner overrides per million tokens in USD (`input`, `output`). `uses`: monthly non-job usage counted in purses and worth. `reply`: inbox and web customer drafting, auto-answer topics, and daily cap. */
export interface AiBook { rate?: number; minutes?: Partial<Record<DoneKind, number>>; plans?: { of: string; cents: number; from: string }[]; found?: Found[]; /** The most all jobs together may cost in a month, and at which part of it somebody hears of it, in hundredths (`agents/purse.ts`). */ most?: number; /** Monthly whole-house AI cap in USD cents (e.g. `100` = $1.00/month), needing no FX rate. */ mostUsd?: number; /** Daily assistant questions allowed per person (default unset = unlimited). */ dailyQuestions?: number; /** Secondary model tried once when the primary model hits a minute limit or is busy. */ fallbackModel?: string; warn?: number; /** The month's limit of each agent holds its jobs back as well. Off, it is only shown. */ holds?: true; prices?: Record<string, { input: number; output: number; cacheRead?: number; cacheWrite?: number }>; uses?: AiUse[]; /** Who pays for the AI: the house's own provider, credit paid beforehand, or a plan with a cap (`ai-billing/book.ts`). */ billing?: BillingBook; reply?: { on?: boolean; topics?: string[]; daily?: number } }

const KIND: Partial<Record<Kind, DoneKind>> = { row: 'lines', doc: 'pages', board: 'pages', turn: 'words', message: 'words', remark: 'words', copy: 'words', pitch: 'words', saying: 'words', day: 'days', post: 'days', visit: 'days', shift: 'days', bill: 'papers', payment: 'papers', entry: 'papers', order: 'papers', offset: 'papers', invoice: 'papers' }
export interface Source { id: string; name: string; agent?: Person; /** Non-job AI use (helper, chat, customers) shown by name. */ use?: AiUse['kind']; answers?: number; /** What its jobs or answers took. */ spent: number; plan?: number; /** Neither a price nor anything it took is known where this is left out. */ cost?: number; /** At least one job or call in this month had unknown cost (missing provider usage or unlisted model price). */ costUnknown?: true; deeds: Deed[]; jobs: Job[]; many: number }

export function useLabel(world: Pick<Box, 'one'>, use: Pick<AiUse, 'kind' | 'agent'>, lang: 'en' | 'vi' = 'en'): string {
  if (use.kind === 'helper') return lang === 'vi' ? 'Trợ lý hỏi đáp' : 'The helper'
  if (use.kind === 'customers') return lang === 'vi' ? 'Trả lời khách hàng' : 'Customers'
  const name = use.agent ? world.one('person', use.agent)?.name ?? use.agent : ''
  return lang === 'vi' ? (name ? `Trò chuyện với ${name}` : 'Trò chuyện với trợ lý') : (name ? `Chat with ${name}` : 'Agent chat')
}
export interface Did { kind: DoneKind; many: number; deeds: Deed[]; /** Jobs that ended with an answer, and changed nothing by themselves. */ jobs?: Job[]; minutes?: number; hours?: number }
export interface FoundLine extends Omit<Found, 'said'> { said?: Found['said']; state: 'counts' | 'open' | 'waits' }
export type Missing = { what: 'cost'; of: string; name: string } | { what: 'rate' } | { what: 'minutes'; kind: DoneKind }
export interface Month { month: string; sources: Source[]; did: Did[]; found: FoundLine[]; missing: Missing[]; /** Of those it is known of. */ cost: number; hours?: number; worth?: number; money: number; /** Only where nothing is missing: how often it brought what it cost. */ times?: number }

/** Whose work it is: an agent, or an app somebody works from, under the name of the app. */
export const sourceOf = (box: Pick<Box, 'one'>, one: Pick<Deed, 'by' | 'app'>): string | undefined => (one.app ? `app:${one.app.name}` : box.one('person', one.by)?.agent ? one.by : undefined)
export const monthIn = (box: Pick<Box, 'one'>, at: number) => dayIn(at, zoneOf(box as Box)).slice(0, 7)
export const step = (month: string, by: number) => { const [year, one] = month.split('-').map(Number) as [number, number], at = year * 12 + one - 1 + by; return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, '0')}` }
/** Money is added up as whole minor units, and refused rather than rounded where a number can no longer hold it. */
const whole = (sum: bigint) => { const n = Number(sum); if (!Number.isSafeInteger(n)) throw new RangeError(`${sum} is more than a number can hold exactly`); return n }
const total = (all: readonly number[]) => whole(all.reduce((sum, one) => sum + BigInt(Math.round(one)), 0n))
/** Minutes and the rate may be typed with a fraction. In millionths they are whole, so an exact half is still a half when it is rounded. */
const MILLION = 1_000_000n, millionths = (n: number) => BigInt(Math.round(n * 1e6))
const worthOf = (minutes: bigint, rate: number) => { const n = minutes * millionths(rate), by = 60n * MILLION * MILLION; return whole((2n * n + by) / (2n * by)) }
const same = (number: string) => number.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** What may be money it found. A set-off somebody else said yes to is one; of a bill an owner says it. Nobody's own yes makes it money: not an
 *  agent's, and not that of whoever proposed it. Those writes are refused where they are made; a book that came in from elsewhere is read the same way. */
function candidates(box: Box, month: string, book: AiBook): FoundLine[] {
  const { currency } = box.one('house', 'house')!, agent = (id: string) => !!box.one('person', id)?.agent, said = new Map((book.found ?? []).filter((one) => !agent(one.said.by)).sort((a, z) => a.said.at - z.said.at).map((one) => [one.id, one])), out = new Map<string, FoundLine>(), deeds = box.all('deed').filter((one) => one.state === 'done' && sourceOf(box, one))
  const put = (one: Omit<FoundLine, 'state' | 'said'>, state: FoundLine['state']) => { const had = said.get(one.id); if (had ? !had.no && monthIn(box, had.at) === month : monthIn(box, one.at) === month) out.set(one.id, had ? { ...had, state: 'counts' } : { ...one, state }) }
  for (const one of box.all('offset')) {
    const deed = deeds.find((each) => each.changes.some((change) => change.of === 'offset' && change.item === one.id && !change.was)), of = box.one('person', one.by)?.agent ? one.by : deed && sourceOf(box, deed)
    const yes = one.steps.filter((each) => each.to === 'done'), agreed = !yes.length || yes.some((each) => each.by !== one.by && !agent(each.by))
    if (of && one.currency === currency && (one.state === 'done' || one.state === 'asks')) put({ id: `setoff.${one.id}`, what: 'setoff', on: { of: 'offset', id: one.id }, cents: one.cents, of, at: one.at }, one.state !== 'done' ? 'waits' : agreed ? 'counts' : 'open')
  }
  const bills = box.all('bill').filter((one) => one.way === 'out' && one.currency === currency && one.state !== 'draft'), numbers = new Map<string, Bill[]>()
  for (const one of bills) if (same(one.number)) { const key = `${one.who} ${same(one.number)}`; numbers.set(key, [...(numbers.get(key) ?? []), one]) }
  for (const deed of deeds) for (const { of, was, now, item } of deed.changes) {
    if (of !== 'bill' || !now) continue
    const next = now as Bill, had = was as Bill | null, by = sourceOf(box, deed)!
    if (next.way !== 'out' || next.currency !== currency) continue
    const less = had && had.state !== 'draft' ? billSum(had).all - (next.state === 'void' || (next.no && !had.no) ? 0 : billSum(next).all) : 0
    if (less > 0) put({ id: `bill.${item}`, what: 'bill', on: { of: 'bill', id: item }, cents: less, of: by, at: deed.at }, 'open')
    // The same number from the same supplier, and both were paid or were about to be.
    const twin = (numbers.get(`${next.who} ${same(next.number)}`) ?? []).filter((one) => one.id !== item)[0]
    if (twin) { const [first, second] = [twin.id, item].sort() as [string, string]; put({ id: `twice.${first}.${second}`, what: 'twice', on: { of: 'bill', id: item }, cents: Math.min(billSum(twin).all, billSum(next).all), of: by, at: deed.at }, 'open') }
  }
  for (const one of said.values()) if (!one.no && !out.has(one.id) && monthIn(box, one.at) === month && box.one(one.on.of, one.on.id)) out.set(one.id, { ...one, state: 'counts' })
  return [...out.values()].sort((a, z) => z.at - a.at)
}
export function monthOf(box: Box, month: string): Month {
  const book = box.one('house', 'house')?.ai ?? {}, sources = new Map<string, Source>(), kinds = new Map<DoneKind, Did>()
  const from = (id: string, agent?: Person): Source => { const had = sources.get(id); if (had) return had; const plan = (book.plans ?? []).filter((one) => one.of === id && one.from <= month).sort((a, z) => (a.from < z.from ? 1 : -1))[0]?.cents, made: Source = { id, name: agent?.name ?? id.replace(/^app:/, ''), ...(agent ? { agent } : {}), spent: 0, ...(plan === undefined ? {} : { plan }), deeds: [], jobs: [], many: 0 }; sources.set(id, made); return made }
  for (const one of box.all('person')) if (one.agent) from(one.id, one)
  for (const { of, from: since } of book.plans ?? []) if (since <= month) from(of, box.one('person', of))
  for (const job of box.all('job')) { const cost = costIn(box, job, month), here = monthIn(box, job.at) === month; if (!here && !cost) continue; const one = from(job.agent, box.one('person', job.agent)); if (here) one.jobs.push(job); one.spent += cost; if (job.costUnknown) one.costUnknown = true }
  for (const deed of box.all('deed')) {
    const id = deed.state === 'done' && monthIn(box, deed.at) === month ? sourceOf(box, deed) : undefined
    if (!id) continue
    const one = from(id, box.one('person', id)), there = new Map<string, DoneKind>(); one.deeds.push(deed)
    for (const change of deed.changes) there.set(`${change.of}/${change.item}`, KIND[change.of] ?? 'other')
    one.many += there.size
    for (const kind of there.values()) { const did = kinds.get(kind) ?? { kind, many: 0, deeds: [] }; did.many += 1; if (did.deeds.at(-1) !== deed) did.deeds.push(deed); kinds.set(kind, did) }
  }
  const lang = box.one('house', 'house')?.lang ?? 'en'
  const counted = new Set<string>()
  for (const use of book.uses ?? []) {
    // A line that came twice is one line, the newest first; two lines of one kind are both spending.
    if (counted.has(use.id)) continue
    counted.add(use.id)
    if (use.month !== month || (!use.cents && !use.many && !use.costUnknown)) continue
    const id = `use:${use.kind}${use.agent ? `:${use.agent}` : ''}`
    const agent = use.agent ? box.one('person', use.agent) : undefined
    const had = sources.get(id), spent = total([had?.spent ?? 0, use.cents]), unknown = had?.costUnknown || use.costUnknown
    sources.set(id, { id, name: useLabel(box, use, lang), ...(agent ? { agent } : {}), use: use.kind, answers: (had?.answers ?? 0) + use.many, spent, ...(unknown && !spent ? {} : { cost: spent }), ...(unknown ? { costUnknown: true as const } : {}), deeds: [], jobs: [], many: 0 })
  }
  const worked = new Set([...sources.values()].flatMap((one) => one.deeds.flatMap((deed) => (deed.job ? [deed.job] : [])))), told = [...sources.values()].flatMap((one) => one.jobs.filter((job) => job.state === 'done' && !worked.has(job.id)))
  if (told.length) kinds.set('jobs', { kind: 'jobs', many: told.length, deeds: [], jobs: told })
  const all = [...sources.values()].map((one) => ({ ...one, ...(one.use ? (one.costUnknown && !one.spent ? {} : { cost: one.spent }) : one.plan === undefined && !one.spent ? {} : { cost: total([one.spent, one.plan ?? 0]) }) })).filter((one) => one.many || one.jobs.length || one.answers || one.cost !== undefined || one.costUnknown).sort((a, z) => (z.cost ?? -1) - (a.cost ?? -1) || z.many - a.many)
  const did = DONE_KINDS.flatMap((kind): Did[] => { const one = kinds.get(kind), minutes = book.minutes?.[kind]; return one ? [{ ...one, ...(minutes === undefined ? {} : { minutes, hours: (one.many * minutes) / 60 }) }] : [] })
  const missing: Missing[] = [...all.flatMap((one): Missing[] => (one.cost === undefined || one.costUnknown ? [{ what: 'cost', of: one.id, name: one.name }] : [])), ...(did.length && book.rate === undefined ? [{ what: 'rate' as const }] : []), ...did.flatMap((one): Missing[] => (one.minutes === undefined ? [{ what: 'minutes', kind: one.kind }] : []))]
  const cost = total(all.map((one) => one.cost ?? 0)), minutes = did.every((one) => one.minutes !== undefined) ? did.reduce((sum, one) => sum + BigInt(one.many) * millionths(one.minutes!), 0n) : undefined, hours = minutes === undefined ? undefined : Number(minutes) / 60e6, worth = minutes !== undefined && (book.rate !== undefined || !did.length) ? worthOf(minutes, book.rate ?? 0) : undefined
  const found = candidates(box, month, book), money = total(found.map((one) => (one.state === 'counts' ? one.cents : 0)))
  return { month, sources: all, did, found, missing, cost, ...(hours === undefined ? {} : { hours }), ...(worth === undefined ? {} : { worth }), money, ...(!missing.length && cost > 0 && worth !== undefined ? { times: (worth + money) / cost } : {}) }
}
const MOST = 500
/** An owner says what of it is money. */
export function sayFound(box: Box, one: FoundLine | Omit<Found, 'said'>, yes: boolean) {
  const book = box.one('house', 'house')?.ai ?? {}, { id, what, on, cents, of, at } = one
  box.patch('house', 'house', { ai: { ...book, found: [{ id, what, on, cents, of, at, said: { by: box.me, at: Date.now() }, ...(yes ? {} : { no: true as const }) }, ...(book.found ?? []).filter((each) => each.id !== id)].slice(0, MOST) } })
}
/** What one of them costs a month from this month on; the months before keep what they were counted with. */
export function setPlan(box: Box, of: string, month: string, cents: number | undefined) {
  const book = box.one('house', 'house')?.ai ?? {}, rest = (book.plans ?? []).filter((one) => !(one.of === of && one.from === month))
  box.patch('house', 'house', { ai: { ...book, plans: cents === undefined ? rest : [...rest, { of, cents, from: month }] } })
}
