// origin: siso build. What stands first when somebody searches. The best match is lit at once and Enter opens it, so the order is a promise:
// what is called exactly that, then a place or a start whose name begins with it, then records, then tools, then help pages. No group fills the list. Pure.
import { fold } from './base/fold.ts'

/** `answer`: the one page that says how something is done. `help`: any other page of the handbook. */
export type HitKind = 'answer' | 'place' | 'start' | 'record' | 'tool' | 'help'
export interface Hit { id: string; kind: HitKind; title: string; /** The heading it stands under. */ group: string; /** Higher stands first among its own. */ worth?: number; /** The words stand only in its text and not in what it is called. */ inText?: boolean }
export interface HitGroup<T extends Hit> { name: string; hits: T[] }

/** So many of a group, and so many in all. */
export const MOST_IN_GROUP = 5, MOST_IN_ALL = 24

/** `SAYS`: the page that answers what was asked. `LOOSE`: a place meant by words that are not quite its name. `TEXT`: a record that only speaks of it. */
const SAYS = -1, EXACT = 0, NAMED = 1, ANSWER = 2, RECORD = 3, LOOSE = 4, TOOL = 5, TEXT = 6, HELP = 7
const said = (text: string) => fold(text).replace(/\s+/g, ' ').trim()
/** Asked as one asks a person: a question mark, or a whole sentence that opens like one. */
const OPENS = /^(how|what|who|when|where|why|which|can|do|does|is|are|should|may|lam sao|lam the nao|cach|ai|khi nao|o dau|tai sao|vi sao|co the|bao gio)\b/
export const isQuestion = (asked: string): boolean => { const words = said(asked); return /\?\s*$/.test(asked) || (words.split(' ').length >= 3 && OPENS.test(words)) || (words.split(' ').length >= 3 && /\b(the nao|o dau|khi nao|bao gio|khong)$/.test(words)) }
/** The words that only make it a question. */
const ASKING = /\b(lam sao|lam the nao|nhu the nao|the nao|khi nao|bao gio|o dau|tai sao|vi sao|co the|duoc khong|chung toi|chung ta|la gi|how|do|does|did|can|could|should|would|may|i|we|you|they|my|our|your|the|a|an|to|of|for|in|on|is|are|was|be|what|who|when|where|why|which|please|show|tell|me|us|take|get|make|have|has|need|want|find|see|cach|de|toi|minh|cua|la|gi|ai|khong|muon)\b/g
/** What a question is about: "how do we take time off" looks for "time off". */
export function meant(asked: string): string { return (isQuestion(asked) && said(asked).replace(/[?.,!]/g, ' ').replace(ASKING, ' ').replace(/\s+/g, ' ').trim()) || asked.trim() }
/** "Lena Hoff · 1033" is called Lena Hoff, and 1033. */
const namesOf = (title: string) => { const whole = said(title); return [whole, ...whole.split(/\s*[·|]\s*/)].flatMap((one) => [one, one.replace(/^#/, '')]) }

/** How near a name is to what was asked: the whole of it, its first letters, or the first letters of one of its words. */
export function nearness(title: string, asked: string): 'exact' | 'begins' | 'word' | null {
  const want = said(asked).replace(/^#/, '')
  if (!want) return null
  if (namesOf(title).includes(want)) return 'exact'
  const name = said(title)
  return name.startsWith(want) ? 'begins' : name.split(/[^\p{L}\p{N}]+/u).some((_, n, all) => n > 0 && all.slice(n).join(' ').startsWith(want)) ? 'word' : null
}

function levelOf(hit: Hit, about: string, question: boolean): number {
  if (hit.kind === 'answer' && question) return SAYS
  const near = nearness(hit.title, about)
  if (near === 'exact' && hit.kind !== 'tool') return EXACT
  if (hit.kind === 'answer') return HELP
  if (hit.kind === 'place' || hit.kind === 'start') return near ? NAMED : LOOSE
  return hit.kind === 'record' ? (hit.inText ? TEXT : RECORD) : hit.kind === 'tool' ? TOOL : question ? ANSWER : HELP
}

/** The groups as they are shown: each stands where its best hit does. */
export function inOrder<T extends Hit>(asked: string, hits: readonly T[], most = MOST_IN_GROUP, whole = MOST_IN_ALL): HitGroup<T>[] {
  const question = isQuestion(asked), about = meant(asked), seen = new Set<string>()
  const near = { exact: 0, begins: 1, word: 2 } as const, step = (one: T) => { const how = nearness(one.title, about); return how ? near[how] : 3 }
  const ranked = hits.filter((one) => !seen.has(one.id) && !!seen.add(one.id)).map((one, n) => ({ one, n, level: levelOf(one, about, question), near: step(one), long: said(one.title).length, first: one.kind === 'place' ? 0 : 1 }))
    // Among places and starts the name decides: how near it is, then how much of it was asked for. Among records what the module says of its own (how good a match, how new, how often opened).
    .sort((a, z) => a.level - z.level || (a.level === NAMED ? a.near - z.near || a.long - z.long || a.first - z.first : 0) || (z.one.worth ?? 0) - (a.one.worth ?? 0) || a.near - z.near || a.n - z.n)
  // Where a place or a start is called just that, one that only holds the letters of several words here and there is not meant: "hoa don" is an invoice, and
  // neither "Tự động hoá" nor "Bật hoặc dừng đồng hồ". They would come up with their heading, before the records.
  const called = about.trim().includes(' ') && ranked.some((each) => each.level <= NAMED && (each.one.kind === 'place' || each.one.kind === 'start'))
  const groups = new Map<string, T[]>()
  let shown = 0
  for (const { one, level } of ranked) {
    if (called && level === LOOSE) continue
    const had = groups.get(one.group) ?? []
    if (had.length >= most || shown >= whole) continue
    had.push(one); shown++
    groups.set(one.group, had)
  }
  return [...groups].map(([name, hits]) => ({ name, hits }))
}
