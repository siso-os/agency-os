// origin: a partner shop's "pick for me" (two taps give three things to start with), taken over with every word of its trade left out. The answers
// say which words they look for, and the goods are weighed by what they say of themselves. Each one says what it fits and what it misses. Rules only: nothing is
// guessed, and nobody is told what was answered.
import { fold } from '../base/fold.ts'
import type { Say } from './front.ts'
import type { Good } from './good.ts'

export interface Answer { id: string; say: Say; /** Words to look for in the name, the kind, the facts and the text. */ wants?: string[]; /** No more than this, in cents. */ under?: number
  /** Only what stands in this group, or says this of itself: its label, and what stands there. */ group?: string; fact?: [label: string, value: string] }
export interface Question { id: string; ask: Say; answers: Answer[] }
export interface Match { good: Good; /** The answers it fits, in the words that were pressed. */ fits: Say[]; /** And those it does not. */ misses: Say[] }
/** Where a word stands decides what it weighs: a name says more than a text. */
const PLACES: [weight: number, of: (good: Good) => string][] = [[4, (one) => one.name], [3, (one) => one.group], [3, (one) => one.facts.flat().join(' ')], [2, (one) => one.line ?? ''], [1, (one) => one.words ?? '']]
/** A thing is read once, however many answers ask about it. */
const read = new WeakMap<Good, string[]>()
const textsOf = (good: Good): string[] => { const had = read.get(good); if (had) return had; const all = PLACES.map(([, of]) => fold(of(good))); read.set(good, all); return all }
/** From the start of a word: "tea" is in "teas" and not in "steak". */
const says = (all: string, at: string) => { if (!at) return false; for (let n = all.indexOf(at); n >= 0; n = all.indexOf(at, n + 1)) if (!n || !/[\p{L}\p{N}]/u.test(all[n - 1]!)) return true; return false }

/** Whatever: it asks for nothing, so nothing can miss it. */
export const isOpen = (one: Answer) => !one.wants?.some((each) => fold(each).trim()) && one.under === undefined && !one.group && !one.fact
/** How well a thing fits an answer. Nothing: it does not. Whoever sets the price at which it ends means it. */
export function weigh(good: Good, one: Answer): number {
  const texts = textsOf(good), word = (one.wants ?? []).reduce((best, each) => { const at = fold(each).trim(); return Math.max(best, ...PLACES.map(([weight], n) => (says(texts[n]!, at) ? weight : 0))) }, 0)
  if (one.under !== undefined && !(good.price !== undefined && good.price <= one.under)) return 0
  if (one.group && good.group !== one.group) return 0
  if (one.fact && !good.facts.some(([label, value]) => label === one.fact![0] && value === one.fact![1])) return 0
  if (one.wants?.length && !word) return 0
  return word + (one.under !== undefined ? 2 : 0) + (one.group ? 4 : 0) + (one.fact ? 3 : 0)
}
const isHere = (one: Good) => !one.gone && !one.soon
/** What can be asked today: an answer that nothing here fits is not offered, and a question with one answer left is none. */
export function offered(goods: readonly Good[], questions: readonly Question[]): Question[] {
  const here = goods.filter(isHere)
  return questions.map((one) => ({ ...one, answers: one.answers.filter((each) => isOpen(each) || here.some((good) => weigh(good, each) > 0)) })).filter((one) => one.answers.length > 1)
}
/** The best first; what is gone or not there yet is never offered. When nothing fits, the first of the shop: an answer never ends in an empty page, and it says that it misses. */
export function find(goods: readonly Good[], questions: readonly Question[], said: Record<string, string>, most = 3): Match[] {
  const picked = questions.flatMap((one) => one.answers.filter((each) => each.id === said[one.id] && !isOpen(each)))
  const all = goods.filter(isHere).map((good, n) => {
    let score = 0; const fits: Say[] = [], misses: Say[] = []
    for (const one of picked) { const much = weigh(good, one); if (much) { score += much; fits.push(one.say) } else { if (one.under !== undefined) score -= 5; misses.push(one.say) } }
    return { good, fits, misses, score, n }
  }).sort((a, z) => z.score - a.score || a.misses.length - z.misses.length || a.n - z.n)
  return all.slice(0, most).map(({ good, fits, misses }) => ({ good, fits, misses }))
}
export const isDone = (questions: readonly Question[], said: Record<string, string>) => questions.every((one) => one.answers.some((each) => each.id === said[one.id]))

/** So many answers fit on a phone without a second look. */
const FEW = 5
/** Up to a round sum near it: 1, 2 or 5 and noughts, so nobody reads a price with odd ends. */
export const roundUp = (sum: number): number => { const step = 10 ** Math.floor(Math.log10(Math.max(1, sum))); return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((one) => one * step).find((one) => one >= sum)! }
const ANY: Say = { en: 'I do not mind', vi: 'Sao cũng được' }
/** What a shop can ask from the first day, out of its own goods: what kind, up to how much, and one thing they say of themselves. `cost` writes a price. */
export function firstAsk(goods: readonly Good[], cost: (cents: number) => string): Question[] {
  const here = goods.filter(isHere), many = (all: string[]) => { const n = new Map<string, number>(); for (const one of all) if (one) n.set(one, (n.get(one) ?? 0) + 1); return [...n].sort((a, z) => z[1] - a[1]) }, any: Answer = { id: 'any', say: ANY }, out: Question[] = []
  const groups = many(here.map((one) => one.group)).slice(0, FEW)
  if (groups.length > 1) out.push({ id: 'kind', ask: { en: 'What are you looking for?', vi: 'Bạn đang tìm gì?' }, answers: [...groups.map(([group], n): Answer => ({ id: `k${n}`, say: group, group })), any] })
  const prices = here.flatMap((one) => one.price ?? []).sort((a, z) => a - z), steps = [...new Set([1 / 3, 2 / 3].map((part) => roundUp(prices[Math.floor((prices.length - 1) * part)] ?? 0)))].filter((one) => prices.length > 2 && one < prices.at(-1)!)
  if (steps.length) out.push({ id: 'sum', ask: { en: 'How much may it cost?', vi: 'Bạn muốn chi bao nhiêu?' }, answers: [...steps.map((under, n): Answer => ({ id: `s${n}`, say: { en: `Up to ${cost(under)}`, vi: `Tới ${cost(under)}` }, under })), any] })
  // The column that parts them best: a few short values, each on more than one thing.
  const columns = [...new Set(here.flatMap((one) => one.facts.map(([label]) => label)))].map((label) => ({ label, values: many(here.flatMap((one) => one.facts.filter((each) => each[0] === label && each[1].length <= 24).map((each) => each[1]))).filter(([, n]) => n > 1) })).filter((one) => one.values.length > 1 && one.values.length <= 12)
  const best = columns.sort((a, z) => z.values.reduce((sum, [, n]) => sum + n, 0) - a.values.reduce((sum, [, n]) => sum + n, 0))[0]
  if (best) out.push({ id: 'fact', ask: { en: `${best.label}: which one?`, vi: `${best.label}: loại nào?` }, answers: [...best.values.slice(0, FEW).map(([value], n): Answer => ({ id: `f${n}`, say: value, fact: [best.label, value] })), any] })
  return out
}
