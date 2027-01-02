// origin: siso build. Whether a figure may be told to whoever asks. What somebody sees in part is as false as a nought when it is told as the whole, and in words
// nobody sees the rest is missing. So every answer says what it adds up, and here it is held against what is open to them, before a word is said:
// all of it, and they get the answer everybody gets; their own part, and it says whose it is; anything less, and it says that this is not open to them.
import type { Box } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import type { House, Kind, Person } from '../base/model.ts'
import { limitsOf, noSupplierDebt, noSupplierPrices, raises, tableLot } from '../roles/api.ts'
import { closedTo, seesOf } from '../roles/sees.ts'
import type { Answer } from './answer.ts'

/** What an answer adds up. */
export interface Whole {
  /** Rows it takes every one of. */
  kinds: readonly Kind[]
  /** It says what orders are worth together, and not only how many. */
  takings?: true
  /** It says what we pay for things. */
  costs?: true
  /** It says what we still owe suppliers. */
  debts?: true
  /** It is the cash book, which is for whoever keeps it. */
  book?: true
  /** The tables it takes every row of. */
  tables?: (box: Box) => readonly string[]
  /** What their own part is called, where that is worth telling. Without it a part is closed. */
  own?: readonly [en: string, vi: string]
}
/** Orders are the one thing most people are given their own of. */
export const OWN_ORDERS = ['Your own orders', 'Đơn của riêng bạn'] as const
/** What stands between them and the whole: only their own part is told, or nothing. `with`: who sees all of it. */
export type Part = { is: 'own'; called: readonly [en: string, vi: string]; with?: string } | { is: 'closed' }

/** Nothing where all of it is open to them. `of`: the one of us it is asked about; what they did themselves is theirs in full. */
export function partOf(box: Box, me: Person, whole: Whole, of?: string): Part | undefined {
  if (isOwner(me)) return undefined
  const limits = limitsOf(box, me), sum = whole.takings ? 'money' : true
  if ((whole.costs && noSupplierPrices(box, limits)) || (whole.debts && noSupplierDebt(box, limits))) return { is: 'closed' }
  if (whole.book && !raises(limits, me, 'entry')) return { is: 'closed' }
  const tables = whole.tables?.(box); if (limits.length && tables && (!tables.length || tables.some((id) => !limits.every(({ roles }) => roles.some((role) => tableLot(role, id).sees === 'all'))))) return { is: 'closed' }
  if (!whole.kinds.length) return undefined
  const shut = closedTo(box, me.id, whole.kinds, sum); if (!shut) return undefined
  // They see some of it, and not all: closed for the sum, open for a look.
  const some = !closedTo(box, me.id, whole.kinds) && !!closedTo(box, me.id, whole.kinds, true)
  if (!some) return { is: 'closed' }
  if (of) return of === me.id ? undefined : { is: 'closed' }
  return whole.own ? { is: 'own', called: whole.own, ...(shut.with ? { with: shut.with } : {}) } : { is: 'closed' }
}

/** Words a sentence begins with here, which are small after a colon. A name keeps its capital. */
const FIRST = /^(Nothing|Nobody|No|Every|Everybody|There|Last|The|All|Hôm|Không|Chưa|Bảy|Tháng|Tuần|Năm|Mọi|Đơn|Khách|Từ|Hiện)(?![\p{L}])/u
const small = (say: string) => (FIRST.test(say) ? say.replace(/^./u, (one) => one.toLowerCase()) : say)
/** Their own part, said as that: in front of the words, on every figure under them, and who sees all of it at the end. */
export function asOwn(answer: Answer, part: Extract<Part, { is: 'own' }>, lang: House['lang']): Answer {
  if (answer.itself) return answer
  const vi = lang === 'vi', called = part.called[vi ? 1 : 0], under = (label: string) => `${label} · ${called.replace(/^./u, (one) => one.toLowerCase())}`
  return {
    ...answer, say: `${called}: ${small(answer.say)}\n${othersWith(part.with, vi)}`,
    ...(answer.parts ? { parts: answer.parts.map((one) => (one.is !== 'act' && one.label ? { ...one, label: under(one.label) } : one)) } : {}),
  }
}
export const othersWith = (name: string | undefined, vi: boolean) => (name ? (vi ? `${name} xem được tất cả.` : `${name} sees all of them.`) : vi ? 'Phần còn lại chưa mở cho bạn.' : 'The rest is not open to you.')

const SPOKEN: readonly (readonly [Kind, string])[] = [['order', 'orders'], ['bill', 'bills'], ['payment', 'payments'], ['thread', 'customer messages'], ['call', 'calls'], ['duty', 'shifts']]
/** The same, for a model that reads the rows of whoever asks: it sees no more than they do, and cannot know that there is more. Nothing for who sees it all. */
export function partsFor(here: World, me: Person): string {
  if (isOwner(me)) return ''
  const limits = limitsOf(here, me), all = SPOKEN.map(([of, words]) => ({ words, sees: seesOf(here, me, [of]) })), said = (sees: 'own' | 'none') => all.filter((one) => one.sees === sees).map((one) => one.words).join(', ')
  const cut = here.all('table').filter((one) => limits.length && !limits.every(({ roles }) => roles.some((role) => tableLot(role, one.id).sees === 'all'))).map((one) => one.name).join(', ')
  const parts = [said('own') && `only their own ${said('own')}`, said('none') && `no ${said('none')}`, cut && `not every row of ${cut}`, noSupplierPrices(here, limits) && 'not what things cost', !raises(limits, me, 'entry') && 'not the cash book', !!closedTo(here, me.id, ['order'], 'money') && 'not what the orders come to together'].filter(Boolean)
  return `Whoever asks does not see the whole business, and your tools show you no more than they see. What they see of it: ${parts.join('; ')}. A sum, a count, a best or a "none" over these is about that part alone. Say whose it is in the same sentence ("your own orders: ..."), or say that the whole is not open to them. Never give it as a figure of the business.`
}
