// origin: kit build; the scoring idea of cmdk's command-score (MIT, github.com/pacocoursey/cmdk), written again for Vietnamese
// The best answer first. Every search here only kept the rows that hold the words and left them in the list's own order,
// so Enter could take the wrong pot. Now: an exact code or name, then a name that starts with the words, then a word that
// starts with them, then the rest; between equals the one this person took last, then the list's own order.
import { fold } from './kit.ts'

export interface Scored { label: string; codes?: readonly (string | null | undefined)[]; more?: readonly (string | null | undefined)[] }

const PART = /[\s(/\-.,"“]/

/** How well a query fits; 0 when a word of it is nowhere. `codes` are codes, barcodes, phones; `more` is any other text. */
export function score(query: string, { label, codes = [], more = [] }: Scored): number {
  const q = fold(query).trim()
  if (!q) return 1
  const name = fold(label)
  const digits = q.replace(/[\s.\-]/g, '')
  const keys = codes.filter((c): c is string => !!c).map((c) => fold(c))
  let sum = 0
  for (const w of q.split(/\s+/)) {
    const at = name.indexOf(w)
    const s = keys.includes(w) ? 100
      : at === 0 ? 12
        : at > 0 && PART.test(name.charAt(at - 1)) ? 8
          : keys.some((c) => c.startsWith(w)) ? 6
            : at > 0 ? (PART.test(name[name.lastIndexOf(w) - 1] ?? '') ? 8 : 3)
              : keys.some((c) => c.includes(w)) ? 2
                : more.some((m) => m && fold(m).includes(w)) ? 1 : 0
    if (!s) return 0
    sum += s
  }
  // The whole of it is a code, a phone (however it is spaced) or the name.
  if (name === q || keys.some((c) => c === q || (digits.length > 5 && c.replace(/[\s.\-]/g, '') === digits))) sum += 1000
  else if (name.startsWith(q)) sum += 20
  return sum
}

export function best<T>(query: string, list: readonly T[], read: (item: T) => Scored, recent: readonly string[] = [], id: (item: T) => string = () => ''): T[] {
  if (!fold(query).trim()) return [...list]
  const late = (item: T) => { const i = recent.indexOf(id(item)); return i < 0 ? recent.length : i }
  return list.map((item, at) => ({ item, at, s: score(query, read(item)) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || late(a.item) - late(b.item) || a.at - b.at).map((x) => x.item)
}

/** The same with groups: the group of the best answer first, each group kept together. */
export function bestGroups<T extends { group?: string }>(query: string, list: readonly T[], read: (item: T) => Scored): T[] {
  const sorted = best(query, list, read)
  const groups = new Map<string | undefined, T[]>()
  for (const item of sorted) groups.set(item.group, [...(groups.get(item.group) ?? []), item])
  return [...groups.values()].flat()
}

// What this person took last, by the name of the field. Kept for this visit only and dropped when somebody else signs in
// (forgetPicks, called by the shell when another person signs in): a customer's name must not stay on a shared computer.
const taken = new Map<string, { value: string }[]>()
export const lastTaken = <T extends { value: string }>(name: string): T[] => (taken.get(name) ?? []) as T[]
export function rememberTaken(name: string, item: { value: string }, most = 6): void {
  taken.set(name, [item, ...(taken.get(name) ?? []).filter((x) => x.value !== item.value)].slice(0, most))
}
export const forgetPicks = () => taken.clear()
