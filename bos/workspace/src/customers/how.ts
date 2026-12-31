// origin: a partner's rules, taken over as code and set on the box. How it was: one question after an order came or a case closed,
// by the way they like, once per order/case, only to whoever may be asked, and with a rest between invitations. An unhappy answer becomes
// something to do today until somebody followed up and wrote down what came of it.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { rowName } from '../base/links.ts'
import type { Call, HowWas, Order, Person, Row, Table, Thread, Turn } from '../base/model.ts'
import { digits } from '../base/phones.ts'
import { answer, calledBy, isFree } from '../inbox/threads.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { KEY, newKey } from '../doors/keys.ts'

const DAY = 86_400_000
// A missing setting keeps invitations and reports from older workspaces on their original schedule.
const previous = { responseDays: 14, gapDays: 30, minimum: 5 }
export const { responseDays: OPEN, gapDays: REST, minimum: ENOUGH } = previous
declare module '../base/kind.ts' { interface HouseFields { survey?: Partial<typeof previous> } }
export function surveyOf(box: Pick<Box, 'one'>) {
  const result = { ...previous }, override = box.one('house', 'house')?.survey
  for (const key of Object.keys(previous) as (keyof typeof previous)[]) {
    const n = override?.[key]
    if (n && n > 0 && Number.isSafeInteger(n)) result[key] = n
  }
  return result
}
export const HAPPY = 4, UNHAPPY = 2
type Here = Pick<Box, 'one' | 'all'>

const MAY = /\b(may be asked|may ask|hoi tham|khao sat)\b/
export const askField = (table: Table | undefined) => table?.fields.find((one) => one.type === 'check' && MAY.test(fold(one.name)))
/** They said yes to it. Nothing written is no. */
export function mayAsk(box: Here, row: Row | undefined): boolean { const field = row && askField(box.one('table', row.table)); return !!field && row.values[field.id] === true }
export const overAt = (one: Order) => (one.state === 'over' ? one.steps.findLast((step) => step.to === 'over')?.at ?? one.at : 0)
/** What it was about: the largest thing on it. */
export const mainOf = (one: Order) => [...one.lines].sort((x, y) => y.price * y.count - x.price * x.count)[0]?.words ?? one.number
const rowField = (box: Here, row: Row | undefined, type: 'phone' | 'email'): string | undefined => {
  const field = row && box.one('table', row.table)?.fields.find((one) => one.type === type), value = field && row.values[field.id]
  return value ? String(value) : undefined
}
/** Keys that identify the same customer across orders and cases, for the 30-day cooldown. */
function whoKeys(rowId?: string, phone?: string, email?: string): string[] {
  const out: string[] = []
  if (rowId) out.push(`row:${rowId}`)
  const d = phone ? digits(phone) : ''
  if (d.length >= 7) out.push(`tel:${d.slice(-9)}`)
  const m = email?.trim().toLowerCase()
  if (m && m.includes('@')) out.push(`mail:${m}`)
  return out
}
/** Latest time each customer was asked — across BOTH orders and closed cases. */
function restedMap(box: Here): Map<string, number> {
  const rested = new Map<string, number>()
  const mark = (keys: string[], at: number) => { for (const k of keys) rested.set(k, Math.max(rested.get(k) ?? 0, at)) }
  for (const order of box.all('order')) if (order.asked) {
    const row = order.row ? box.one('row', order.row) : undefined
    mark(whoKeys(order.row, rowField(box, row, 'phone') ?? order.placed?.phone, rowField(box, row, 'email') ?? order.placed?.email), order.asked.at)
  }
  for (const thread of box.all('thread')) if (thread.asked) {
    const row = thread.row ? box.one('row', thread.row) : undefined
    const mail = thread.who.handle?.includes('@') ? thread.who.handle : rowField(box, row, 'email')
    mark([...whoKeys(thread.row, thread.who.phone ?? rowField(box, row, 'phone'), mail), `thread:${thread.id}`], thread.asked.at)
  }
  return rested
}
const lastRested = (rested: Map<string, number>, keys: string[]) => Math.max(0, ...keys.map((k) => rested.get(k) ?? 0))

export interface ToAsk { order: Order; row: Row; name: string; phone?: string; email?: string; thread?: Thread; /** When it was handed over. */ at: number; /** It can go by itself: they are writing with us now. Else somebody sends it from their own phone. */ way: 'talk' | 'hand' }
/** Whom to ask now, the newest order of each and no other. */
export function toAsk(box: Box, now = Date.now()): ToAsk[] {
  const { gapDays, responseDays } = surveyOf(box)
  const days = box.one('house', 'house')?.asks?.days; if (days === undefined) return []
  const orders = box.all('order').filter((one) => one.row && !one.market), threads = box.all('thread'), rested = restedMap(box), out = new Map<string, ToAsk>()
  for (const order of orders) {
    const at = overAt(order), row = box.one('row', order.row!)
    if (!at || order.asked || now - at < days * DAY || now - at > (days + responseDays) * DAY || !row || row.bin || !mayAsk(box, row)) continue
    const talks = threads.filter((one) => one.row === row.id).sort((a, z) => z.at - a.at)
    const phone = rowField(box, row, 'phone') ?? talks.find((one) => one.who.phone)?.who.phone, email = rowField(box, row, 'email')
    const keys = whoKeys(row.id, phone, email)
    if (now - lastRested(rested, keys) < gapDays * DAY || (out.get(row.id)?.at ?? 0) > at || returned(order).all >= sumOf(order).all) continue
    if (talks.some((one) => one.stop)) continue
    const free = talks.find((one) => one.wire === 'whatsapp' && isFree(one, now))
    if (free || phone || email) out.set(row.id, { order, row, name: rowName(box, row.id), at, way: free ? 'talk' : 'hand', ...(phone ? { phone } : {}), ...(email ? { email } : {}), ...(free ? { thread: free } : {}) })
  }
  return [...out.values()].sort((a, z) => a.at - z.at)
}
export interface ToAskCase {
  thread: Thread; row?: Row; name: string; phone?: string; email?: string; at: number
  /** Preferred channel: in-thread reply ('talk'), email, sms, or manual hand-send. */
  way: 'talk' | 'email' | 'sms' | 'hand'
}
/** Closed cases eligible for one "How was it?" question, respecting the shared 30-day cooldown and stop list. */
export function toAskCases(box: Box, now = Date.now()): ToAskCase[] {
  const { gapDays, responseDays } = surveyOf(box)
  const days = box.one('house', 'house')?.asks?.days; if (days === undefined) return []
  const threads = box.all('thread'), rested = restedMap(box), orderRows = new Set(toAsk(box, now).map((one) => one.row.id)), out = new Map<string, ToAskCase>()
  for (const thread of threads) {
    if (thread.state !== 'done' || thread.asked || thread.stop || thread.at > now || now - thread.at > responseDays * DAY) continue
    const row = thread.row ? box.one('row', thread.row) : undefined
    if (thread.row && (!row || row.bin)) continue
    if (row && orderRows.has(row.id)) continue
    if (row && askField(box.one('table', row.table)) && !mayAsk(box, row)) continue
    if (row && threads.some((one) => one.row === row.id && one.stop)) continue
    const phone = thread.who.phone ?? rowField(box, row, 'phone')
    const email = (thread.who.handle?.includes('@') ? thread.who.handle : undefined) ?? rowField(box, row, 'email')
    const keys = [...whoKeys(row?.id, phone, email), `thread:${thread.id}`]
    if (now - lastRested(rested, keys) < gapDays * DAY) continue
    const groupKey = keys[0]!
    if ((out.get(groupKey)?.at ?? 0) > thread.at) continue
    const canTalk = (thread.wire === 'whatsapp' && isFree(thread, now)) || thread.wire === 'web' || thread.wire === 'pretend'
    const way: ToAskCase['way'] = canTalk ? 'talk'
      : email ? 'email'
      : phone ? 'sms'
      : 'hand'
    if (way === 'hand' && !phone && !email) continue
    const name = row ? rowName(box, row.id) : thread.who.name
    out.set(groupKey, { thread, ...(row ? { row } : {}), name, ...(phone ? { phone } : {}), ...(email ? { email } : {}), at: thread.at, way })
  }
  return [...out.values()].sort((a, z) => a.at - z.at)
}
export function askWords(box: Here, one: Pick<ToAsk, 'order' | 'name'>, link: string): string {
  const house = box.one('house', 'house')!, who = calledBy(one.name), what = mainOf(one.order)
  return house.lang === 'vi' ? `Chào ${who}, ${house.name} đây. Bạn thấy ${what} thế nào? Chỉ một câu hỏi thôi: ${link}` : `Hello ${who}, this is ${house.name}. How is it with the ${what}? It is one question: ${link}`
}
export function askCaseWords(box: Here, one: Pick<ToAskCase, 'name'>, link: string): string {
  const house = box.one('house', 'house')!, who = calledBy(one.name)
  return house.lang === 'vi' ? `Chào ${who}, ${house.name} đây. Bạn thấy hỗ trợ vừa rồi thế nào? Chỉ một chạm để trả lời: ${link}` : `Hello ${who}, this is ${house.name}. How was our help just now? One tap to answer: ${link}`
}
/** They were asked: by a press, or from somebody's own phone. Once, whoever is quicker. */
export function wasAsked(box: Box, order: Order, key: string, by = box.me, now = Date.now()): boolean {
  const here = box.one('order', order.id); if (!here || here.asked) return false
  box.patch('order', here.id, { asked: { key, by, at: now } }); return true
}
/** They were asked after a closed case, once. */
export function wasAskedCase(box: Box, thread: Thread, key: string, by = box.me, now = Date.now()): boolean {
  const here = box.one('thread', thread.id); if (!here || here.asked) return false
  box.patch('thread', here.id, { asked: { key, by, at: now } }); return true
}
/** What may go by itself, goes. Without an address of ours there is nothing they could open. `only`: this order or thread and no other, because somebody pressed for it; then it is
 *  asked in that person's name, whoever sold it. */
export function askDue(box: Box, now = Date.now(), link?: (key: string) => string, only?: string): number {
  if (!link) return 0
  let sent = 0
  for (const one of toAsk(box, now).filter((each) => each.way === 'talk' && (!only || each.order.id === only))) {
    const key = newKey(), by = only ? box.me : one.order.whose ?? one.order.by
    box.together(() => { if (wasAsked(box, one.order, key, by, now)) { answer(box, one.thread!, { id: `how.${one.order.id}`, words: askWords(box, one, link(key)) }, by); sent += 1 } })
  }
  for (const one of toAskCases(box, now).filter((each) => each.way === 'talk' && (!only || each.thread.id === only))) {
    const key = newKey(), by = only ? box.me : one.thread.whose ?? box.me
    box.together(() => { if (wasAskedCase(box, one.thread, key, by, now)) { answer(box, box.one('thread', one.thread.id)!, { id: `how.case.${one.thread.id}`, words: askCaseWords(box, one, link(key)), ...(only ? {} : { via: 'how' as const }) }, by); if (only) box.patch('thread', one.thread.id, { state: 'done' }); sent += 1 } })
  }
  return sent
}

export type AskState = 'open' | 'said' | 'shut'
export const askState = ({ at, got }: HowWas, now = Date.now(), responseDays = OPEN): AskState => (got ? 'said' : now - at > responseDays * DAY ? 'shut' : 'open')
const isScore = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5
/** Whoever sold it does not say how it was. */
export const isOwn = (one: Pick<Order, 'by' | 'whose'>, who: string) => one.by === who || one.whose === who
export type NotSaid = 'gone' | 'said' | 'shut' | 'score' | 'own'
/** Their answer, once. `wrote`: who wrote it down for them; without it they did it themselves. */
export function answered(box: Box, id: string, { score, words, photos, may }: { score: number; words?: string; photos?: string[]; may?: boolean }, wrote?: string, now = Date.now()): NotSaid | undefined {
  const order = box.one('order', id), asked = order?.asked; if (!order || !asked) return 'gone'
  const state = askState(asked, now, surveyOf(box).responseDays); if (state !== 'open') return state
  if (!isScore(score)) return 'score'
  if (wrote && isOwn(order, wrote)) return 'own'
  box.patch('order', id, { asked: { ...asked, score, got: now, ...(words?.trim() ? { words: words.trim().slice(0, 1000) } : {}), ...(photos?.length ? { photos: photos.slice(0, 3) } : {}), ...(may ? { may: true as const } : {}), ...(wrote ? { wrote } : {}) } })
  return undefined
}
/** Their answer after a closed case, once. */
export function answeredCase(box: Box, id: string, { score, words, photos, may }: { score: number; words?: string; photos?: string[]; may?: boolean }, wrote?: string, now = Date.now()): NotSaid | undefined {
  const thread = box.one('thread', id), asked = thread?.asked; if (!thread || !asked) return 'gone'
  const state = askState(asked, now, surveyOf(box).responseDays); if (state !== 'open') return state
  if (!isScore(score)) return 'score'
  if (wrote && thread.whose === wrote) return 'own'
  box.patch('thread', id, { asked: { ...asked, score, got: now, ...(words?.trim() ? { words: words.trim().slice(0, 1000) } : {}), ...(photos?.length ? { photos: photos.slice(0, 3) } : {}), ...(may ? { may: true as const } : {}), ...(wrote ? { wrote } : {}) } })
  return undefined
}
/** What came of an unhappy answer: the first talk about it that somebody wrote down. */
export const cameOf = (one: Order, calls: Call[]): Call | undefined => (one.asked?.got ? calls.filter((call) => call.to === one.row && call.why === 'unhappy' && call.how === 'spoke' && !!call.words?.trim() && call.at >= one.asked!.got!).sort((a, z) => a.at - z.at)[0] : undefined)
/** Follow-up for an unhappy closed case: either an unhappy call logged on the customer or a human outgoing message after the bad rating. */
export const cameOfCase = (one: Thread, calls: Call[], turns: Turn[]): Call | Turn | undefined => {
  if (!one.asked?.got) return undefined
  const got = one.asked.got
  const call = calls.filter((c) => (c.to === one.row || c.to === one.id) && c.why === 'unhappy' && c.how === 'spoke' && !!c.words?.trim() && c.at >= got).sort((a, z) => a.at - z.at)[0]
  if (call) return call
  return turns.filter((turn) => turn.thread === one.id && turn.way === 'out' && !turn.via && !!turn.words.trim() && turn.at >= got).sort((a, z) => a.at - z.at)[0]
}
export const isUnhappyAsked = (asked?: HowWas) => !!asked?.got && (asked.score ?? 5) <= UNHAPPY
export const isUnhappy = (one: Pick<Order, 'asked'>) => isUnhappyAsked(one.asked)
/** Those nobody has dealt with (orders), the oldest first. */
export const unheard = (box: Here): Order[] => { const calls = box.all('call'); return box.all('order').filter((one) => one.row && isUnhappy(one) && !cameOf(one, calls)).sort((a, z) => a.asked!.got! - z.asked!.got!) }

export interface AskedItem {
  kind: 'order' | 'case'
  id: string
  who: string
  what: string
  by: string
  whose?: string
  row?: string
  asked: HowWas
}
/** Every asked order and closed case combined, newest first. */
export function askedItems(box: Box): AskedItem[] {
  const out: AskedItem[] = []
  for (const one of box.all('order')) if (one.asked) out.push({ kind: 'order', id: one.id, who: one.who, what: mainOf(one), by: one.by, ...(one.whose ? { whose: one.whose } : {}), ...(one.row ? { row: one.row } : {}), asked: one.asked })
  for (const one of box.all('thread')) if (one.asked) {
    const who = one.row ? rowName(box, one.row) : one.who.name
    out.push({ kind: 'case', id: one.id, who, what: one.wire, by: one.asked.by, ...(one.whose ? { whose: one.whose } : {}), ...(one.row ? { row: one.row } : {}), asked: one.asked })
  }
  return out.sort((a, z) => (z.asked.got ?? z.asked.at) - (a.asked.got ?? a.asked.at))
}
/** Every unhandled bad answer across BOTH orders and closed cases, oldest first. */
export function unheardAll(box: Box): AskedItem[] {
  const calls = box.all('call'), turns = box.all('turn'), out: AskedItem[] = []
  for (const one of box.all('order')) if (isUnhappy(one) && !cameOf(one, calls)) out.push({ kind: 'order', id: one.id, who: one.who, what: mainOf(one), by: one.by, ...(one.whose ? { whose: one.whose } : {}), ...(one.row ? { row: one.row } : {}), asked: one.asked! })
  for (const one of box.all('thread')) if (isUnhappyAsked(one.asked) && !cameOfCase(one, calls, turns)) {
    const who = one.row ? rowName(box, one.row) : one.who.name
    out.push({ kind: 'case', id: one.id, who, what: one.wire, by: one.asked!.by, ...(one.whose ? { whose: one.whose } : {}), ...(one.row ? { row: one.row } : {}), asked: one.asked! })
  }
  return out.sort((a, z) => a.asked.got! - z.asked.got!)
}

export interface Score { asked: number; said: number; happy: number; unhappy: number; /** Of a hundred who answered, so many were happy. Nothing while there are too few. */ share?: number }
export function scoreOf(items: { asked?: HowWas }[], minimum = ENOUGH): Score {
  const asked = items.filter((one) => one.asked), said = asked.filter((one) => one.asked!.got), happy = said.filter((one) => one.asked!.score! >= HAPPY).length
  return { asked: asked.length, said: said.length, happy, unhappy: said.filter(isUnhappy).length, ...(said.length >= minimum ? { share: Math.round((happy * 100) / said.length) } : {}) }
}
const weekStart = (at: number): string => {
  const d = new Date(at), diff = (d.getUTCDay() + 6) % 7
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff)).toISOString().slice(0, 10)
}
export interface WeekScore { week: string; score: Score; /** Happy % whenever at least 1 answer exists. */ rate?: number }
/** Weekly satisfaction breakdown (Monday-start YYYY-MM-DD), newest week first. */
export function scoreByWeek(items: { asked?: HowWas }[], limit = 8, minimum = ENOUGH): WeekScore[] {
  const buckets = new Map<string, { asked?: HowWas }[]>()
  for (const one of items) {
    if (!one.asked) continue
    const w = weekStart(one.asked.got ?? one.asked.at)
    buckets.set(w, [...(buckets.get(w) ?? []), one])
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => (b > a ? 1 : b < a ? -1 : 0))
    .slice(0, limit)
    .map(([week, list]) => {
      const score = scoreOf(list, minimum)
      return { week, score, ...(score.said ? { rate: Math.round((score.happy * 100) / score.said) } : {}) }
    })
}
export interface PersonScore { person: string; score: Score; /** Happy % whenever at least 1 answer exists. */ rate?: number }
/** Per-person satisfaction breakdown, grouped by who handled the order or case (`whose ?? by`). */
export function scoreByPerson(items: { by?: string; whose?: string; asked?: HowWas }[], minimum = ENOUGH): PersonScore[] {
  const buckets = new Map<string, { asked?: HowWas }[]>()
  for (const one of items) {
    if (!one.asked) continue
    const person = one.whose || one.by || one.asked.by
    if (!person) continue
    buckets.set(person, [...(buckets.get(person) ?? []), one])
  }
  return [...buckets.entries()]
    .map(([person, list]) => {
      const score = scoreOf(list, minimum)
      return { person, score, ...(score.said ? { rate: Math.round((score.happy * 100) / score.said) } : {}) }
    })
    .sort((a, b) => b.score.said - a.score.said || (b.rate ?? -1) - (a.rate ?? -1) || a.person.localeCompare(b.person))
}

/** What the server refuses of an order's question: another's name on it, a second answer, one about a sale of their own, one to somebody who never said yes. */
export function askStop(box: Here, me: Pick<Person, 'id' | 'agent'>, was: Order | null, now: Order): 'open' | 'fixed' | 'name' | undefined {
  const had = was?.asked, next = now.asked
  if (JSON.stringify(had) === JSON.stringify(next)) return
  if (me.agent) return 'open'
  if (!next) return 'fixed'
  // Whether it stands in the shop, and what we answer there, is said after it: found/heard.ts judges that.
  const theirs = ({ show: _, reply: __, ...rest }: HowWas) => JSON.stringify(rest)
  if (had?.got && theirs(had) === theirs(next)) return
  if (!had) return next.by !== me.id ? 'name' : KEY.test(next.key) && next.got === undefined && next.score === undefined && !next.words && !next.wrote && mayAsk(box, now.row ? box.one('row', now.row) : undefined) ? undefined : 'fixed'
  if (next.wrote !== me.id) return 'name'
  return had.got || had.key !== next.key || had.at !== next.at || had.by !== next.by || !next.got || !isScore(next.score) || isOwn(now, me.id) ? 'fixed' : undefined
}
