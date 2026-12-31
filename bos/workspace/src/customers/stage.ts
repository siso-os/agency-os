// origin: a partner's screen, taken over as code and set on the box. How far somebody is with us, read from what happened: nobody moves it by hand. Only two
// things cannot be read, that somebody is thinking about it and that they will not buy, and those are said with the call they came out of.
import type { Box } from '../base/box.ts'
import type { Call, Lang } from '../base/model.ts'
import { isAsked, stepOf } from '../order-rules/quotes.ts'
import type { Known } from './book.ts'

const DAY = 86_400_000
// Only observations made during contact are selectable. Historical keys remain readable even when
// the current house has removed a choice from its menu.
export const STAGES = ['new', 'talking', 'bought', 'again', 'quiet', 'no'] as const
export type Stage = typeof STAGES[number]
export type Told = NonNullable<Call['stage']>
declare module '../base/kind.ts' { interface HouseFields { contactReasons?: Told[] } }
const labels: Record<Stage, [string, string]> = {
  new: ['New', 'Mới'], talking: ['In talks', 'Đang tư vấn'], bought: ['Bought once', 'Đã mua'],
  again: ['Buys again', 'Khách quen'], quiet: ['Gone quiet', 'Lâu không mua'], no: ['Will not buy', 'Không tiềm năng'],
}
export const stageName = (stage: Stage, lang: Lang) => labels[stage][lang === 'vi' ? 1 : 0]
const reasons: Record<Told, [string, string]> = {
  'talking/back': ['Thinking: ring them again', 'Đang tư vấn: hẹn gọi lại'],
  'talking/see': ['Thinking: wants to see it first', 'Đang tư vấn: muốn xem hàng'],
  'talking/price': ['Thinking: unsure about the price', 'Đang tư vấn: băn khoăn giá'],
  'no/wrong': ['Will not buy: wrong number', 'Không tiềm năng: sai số'],
  'no/refused': ['Will not buy: said no', 'Không tiềm năng: từ chối'],
  'no/mistake': ['Will not buy: it was a mistake', 'Không tiềm năng: đăng ký nhầm'],
  'no/asked': ['Will not buy: only asked the price', 'Không tiềm năng: chỉ hỏi giá'],
}
export const isTold = (value: string): value is Told => Object.hasOwn(reasons, value)
const keys = Object.keys(reasons).filter(isTold)
// Keep the public tuple types for consumers that derive their reason keys from TOLD.
export const TOLD = {
  talking: ['back', 'see', 'price'],
  no: ['wrong', 'refused', 'mistake', 'asked'],
} as const
export const toldWords = (lang: Lang, choices: readonly Told[] = keys) =>
  choices.filter(isTold).map(value => ({ value, label: reasons[value][lang === 'vi' ? 1 : 0] }))

/** From when on somebody who bought has gone quiet: nearly twice as long as they usually wait, or half a year where they have no habit yet. */
export function quietAfter(days: number[]): number {
  const order = [...new Set(days.map((at) => Math.floor(at / DAY)))].sort((a, z) => a - z), gaps = order.slice(1).map((at, n) => at - order[n]!).sort((a, z) => a - z)
  return gaps.length < 2 ? 180 : Math.max(30, Math.round(1.8 * gaps[Math.floor(gaps.length / 2)]!))
}
/** What they bought comes first, and nothing that is said outranks it: a sale is a sale, paid or not. Then what somebody said last, then an open
 *  question about a price or a talk we answered. */
export function stageOf(known: Known, { told, talks }: { told?: Told | undefined; talks?: boolean | undefined }, now: number): Stage {
  if (known.times) return known.last !== undefined && now - known.last > quietAfter(known.deals.map((one) => one.at)) * DAY ? 'quiet' : known.times > 1 ? 'again' : 'bought'
  return told ? (told.split('/')[0] as 'talking' | 'no') : talks ? 'talking' : 'new'
}
/** What was said of each last. A call is never changed: the newest one counts. */
export function toldOf(box: Pick<Box, 'all'>): Map<string, Told> {
  const out = new Map<string, Told>(), home = new Map(box.all('row').flatMap((one) => (one.bin && one.joined ? [[one.id, one.joined.to] as const] : [])))
  for (const one of [...box.all('call')].sort((a, z) => a.at - z.at)) if (one.stage) out.set(home.get(one.to) ?? one.to, one.stage)
  return out
}
/** Who has an open question about a price, or a talk in which we answered within a month. */
export function talkingTo(box: Pick<Box, 'all'>, now: number): Set<string> {
  const out = new Set<string>()
  for (const one of box.all('order')) if (one.row && isAsked(one) && stepOf(one) !== 'no') out.add(one.row)
  const ours = new Set(box.all('turn').filter((one) => one.way === 'out' && now - one.at < 30 * DAY).map((one) => one.thread))
  for (const one of box.all('thread')) if (one.row && ours.has(one.id)) out.add(one.row)
  return out
}
