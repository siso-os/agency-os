// origin: siso build. What an answer is made of: words, and parts drawn from the business's own rows. Plain data, so a conversation can be kept and read
// again tomorrow. Nothing in here is ever written by a model: a figure comes from a row or it does not come.
import { formatNumber } from '@siso-blocks/ui'
import type { Box } from '../base/box.ts'
import type { Kind, House, Person } from '../base/model.ts'
import type { Module } from '../modules.tsx'
import type { About } from './about.ts'
import type { Named } from './named.ts'
import type { Whole } from './sight.ts'

export type Tone = 'late' | 'soon' | 'calm' | 'good'
/** One sum, and what it is made of: drawn as one bar whose lengths are the amounts. */
export interface FigurePart { is: 'figure'; label: string; value: string; note?: string; split?: { label: string; value: string; size: number; tone: Tone }[]; href?: string }
export interface RowsPart { is: 'rows'; label?: string; rows: { id: string; title: string; line?: string; value?: string; tone?: Tone; /** A customer or a supplier, as their own page shows them, or somebody who works here. */ face?: { name: string; photo?: string; is: 'contact' | 'person' }; href: string; /** What waits for their yes, by its id in the list of needs: it is looked up again when they press, and never carried along. */ need?: string }[]; /** All of it, on its own page. */ more?: { label: string; href: string }; /** What a cut list leaves out, as its last row. */ rest?: { label: string; value?: string; href: string } }
/** A few days beside as many before them. The bars stand on nought. */
export interface BarsPart { is: 'bars'; label: string; names: { now: string; was: string }; bars: { id: string; label: string; name: string; now: number; was: number; nowSays: string; wasSays: string }[] }
/** Something that waits for their yes, with what it would change and the way back. */
export interface ActPart { is: 'act'; need: string }
export type Part = FigurePart | RowsPart | BarsPart | ActPart
export interface Answer {
  say: string
  parts?: Part[]
  /** What was read for it, and how much of it. Said as it was, never rounded up. */
  read?: { what: string; n: number }[]
  /** The pages it stands on. */
  from?: { id: string; title: string; href: string }[]
  next?: string[]
  /** It is about one thing they have open, or says by itself whose it is: nothing is put before it (`sight.ts`). */
  itself?: true
}
export interface Asked { /** The one it is asked about; left out, the whole business. */ about?: About; /** Somebody of ours, or a supplier, whom the words name. */ named?: Named; box: Box; words: string; /** Only their own part is open to them: who has all of it (`sight.ts` says so round the answer). */ part?: { with?: string }; /** The words without marks or capitals, as they are compared. */ plain: string; lang: House['lang']; me: Person; modules: readonly Module[]; today: string; now: number; /** What a row is called. */ nameOf: (row: string) => string }
export interface Answers {
  id: string
  /** The place whose rows it reads: who may not open that place is told so, and nothing of what stands in it. */
  place: string
  /** The kinds of row it reads, fetched first where a server holds them. */
  kinds: readonly Kind[]
  /** What it adds up, so that nobody is told their part of it as the whole. `null`: it is about themselves, or about one thing at a time. */
  whole: Whole | null | ((plain: string) => Whole)
  /** Is this the question? `vi`: the words may be Vietnamese. */
  is: (plain: string, vi: boolean) => boolean
  answer: (asked: Asked) => Answer
  /** Whom it can be narrowed to. A question that names anybody else is not this one's to answer. */
  who?: readonly Named['is'][]
  /** It finds its way among several of them by itself. */
  many?: true
  /** It reads how things stand now, and nothing about another time. */
  only?: 'now'
  /** What has to come before it can be answered, besides its rows. */
  ready?: () => Promise<void>
  /** The places it is worth asking on first. */
  at?: readonly string[]
  /** The question as somebody would ask it now, with the fact behind it. Nothing where there is nothing to say. */
  offer?: (asked: Asked) => { words: string; line?: string } | undefined
}
/** The page is Vietnamese, or the words are. */
export const maybeVi = (words: string, lang: House['lang']) => lang === 'vi' || /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(words)
/** Words of the answer in the language of the house. */
export const pick = <T,>(lang: House['lang'], en: T, vi: T): T => (lang === 'vi' ? vi : en)
/** The way to all of it, on its own page and by that page's own name. Without a number: the page is live and these words are kept, so a number here would be wrong after the
 *  next yes, and tomorrow. */
export const allOn = ({ modules, lang }: Pick<Asked, 'modules' | 'lang'>, id: string): { label: string; href: string } => {
  const name = modules.find((one) => one.id === id)?.label
  return { label: name ? pick(lang, `See all ${id === 'home' ? 'on' : 'in'} ${name}`, `Xem tất cả ở ${name}`) : pick(lang, 'See all', 'Xem tất cả'), href: `#/${id}` }
}
/** The first of a longer list and, as its last row, what is left out: how many and, where the rows are sums, what they come to, so the rows add up to the figure above
 *  them. "1 more" would take the same room as the row itself, so that one is shown. */
export function firstOf<T>(lang: House['lang'], all: readonly T[], n: number, row: (one: T) => RowsPart['rows'], rest: { href: string; /** What they are called in Vietnamese, which counts nothing without a noun. */ vi: string; sum?: (left: readonly T[]) => string }): Pick<RowsPart, 'rows' | 'rest'> {
  const shown = all.length > n + 1 ? all.slice(0, n) : all, left = all.slice(shown.length)
  return { rows: shown.flatMap(row), ...(left.length ? { rest: { label: pick(lang, `${formatNumber(left.length)} more`, `${formatNumber(left.length)} ${rest.vi} khác`), ...(rest.sum ? { value: rest.sum(left) } : {}), href: rest.href } } : {}) }
}
