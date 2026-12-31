// Only suggest words present on this shelf. A literal hit always wins, even over a more popular spelling.
import { far } from '../base/alike.ts'
import { fold } from '../base/fold.ts'
import { vietnameseKeys } from '../../packages/vn-keys.ts'
import type { Goods, Group, Product } from './goods.ts'
import type { Lang } from './lib/now.ts'
import type { Shopfront } from './settings.ts'

const words = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const LIMIT = 12
type Vocabulary = Map<string, number>

function split(word: string, known: Vocabulary) {
  const shortest = new Map<number, string[]>([[0, []]])
  for (let end = 1; end <= word.length; end++) {
    for (const [start, parts] of shortest) {
      const next = word.slice(start, end)
      if (parts.length < 4 && parts.length + 1 < (shortest.get(end)?.length ?? Infinity) && known.has(next))
        shortest.set(end, [...parts, next])
    }
  }
  return shortest.get(word.length)
}

function corrected(word: string, known: Vocabulary, lang: Lang) {
  if (known.has(word)) return [word]
  const keyed = lang === 'vi' && vietnameseKeys(word)
  if (keyed && known.has(keyed)) return [keyed]
  if (/\p{N}/u.test(word)) return [word]
  const parts = split(word, known)
  if (parts) return [parts.join(' ')]
  if (word.length < 3) return [word]
  const max = word.length >= 7 ? 2 : 1
  const choices: { text: string; distance: number; count: number }[] = []
  for (const [text, count] of known) {
    if (text[0] !== word[0] || /\p{N}/u.test(text)) continue
    const distance = far(word, text, max)
    if (distance <= max) choices.push({ text, count, distance })
  }
  return choices.length ? choices.sort((a, b) => a.distance - b.distance || b.count - a.count).slice(0, 4).map(one => one.text) : [word]
}

function equivalent(tokens: string[], groups: string | undefined) {
  const phrase = ' ' + tokens.join(' ') + ' ', ways = new Set<string>([phrase])
  for (const line of groups?.slice(0, 8000).split('\n') ?? []) {
    const terms = [...new Set(line.split(',').map(s => words(s).join(' ')).filter(Boolean))]
    for (const term of terms) {
      if (!phrase.includes(' ' + term + ' ')) continue
      for (const other of terms) {
        ways.add(phrase.replace(' ' + term + ' ', ' ' + other + ' '))
        if (ways.size >= LIMIT) return ways
      }
    }
  }
  return ways
}

export function search(goods: Goods, q: string, lang: Lang = 'en', settings?: Shopfront['searchWords']): { items: Product[]; searchedAs: string | null } {
  const tokens = words(q.slice(0, 120)), rules = settings?.[lang]
  if (!tokens.length) return { items: [], searchedAs: null }
  const rows = goods.products.map(one => ({
    one, name: words(one.name), about: words(one.words),
    more: words([one.brand, goods.groupBy.get(one.group)?.name, ...one.variants.flatMap(v => [v.label, v.code])].join(' ')),
    code: one.variants.some(v => v.code && fold(v.code) === fold(q)),
  }))
  function match(terms: string[]) {
    return rows.flatMap(({ one, name, about, more, code }) => {
      if (code) return [{ one, score: Infinity }]
      let score = 0
      for (const word of terms) {
        const weight = name.includes(word) ? 10 : name.some(s => s.startsWith(word)) ? 7 :
          more.includes(word) ? 6 : more.some(s => s.startsWith(word)) ? 4 : word.length > 3 && about.some(s => s.startsWith(word)) ? 1 : 0
        if (!weight) return []
        score += weight
      }
      return [{ one, score }]
    }).sort((a, b) => b.score - a.score).map(hit => hit.one)
  }
  const direct = [...new Set([...equivalent(tokens, rules?.synonyms)].flatMap(s => match(words(s))))]
  if (direct.length) return { items: direct, searchedAs: null }

  const ignored = new Set(words(rules?.ignore ?? (lang === 'en' ? 'buy cheap pcs' : '')))
  const useful = tokens.length === 1 ? tokens : tokens.filter(word => !ignored.has(word))
  if (!useful.length) return { items: [], searchedAs: null }
  const known: Vocabulary = new Map()
  for (const { name, more } of rows)
    for (const word of new Set([...name, ...more])) known.set(word, (known.get(word) ?? 0) + 1)
  // A misplaced space can break a single word too. Only join into a whole catalogue term.
  const joined: string[] = []
  for (let i = 0; i < useful.length; i++) {
    const pair = useful[i]! + (useful[i + 1] ?? '')
    if (i + 1 < useful.length && !/\p{N}/u.test(pair) && known.has(pair)) {
      joined.push(pair)
      i++
    } else joined.push(useful[i]!)
  }
  let ways = ['']
  for (const word of joined) {
    const options = corrected(word, known, lang)
    ways = ways.flatMap(start => options.map(option => start + ' ' + option)).slice(0, LIMIT)
  }
  if (useful.length !== tokens.length) ways.unshift(useful.join(' '))
  for (const way of ways.slice(0, LIMIT)) {
    const terms = words(way), items = match(terms)
    if (!items.length) continue
    const spelling = items[0]!.name.match(/[\p{L}\p{N}\p{M}]+/gu) ?? []
    return { items, searchedAs: terms.map(word => spelling.find(s => fold(s) === word) ?? word).join(' ') }
  }
  return { items: [], searchedAs: null }
}

export const found = (goods: Goods, q: string) => search(goods, q).items

/** Matching shelves (categories) for quick search suggestions, prefix matches first. */
export function matchShelves(goods: Pick<Goods, 'groups'>, q: string, limit = 4): Group[] {
  const tokens = words(q.slice(0, 120))
  if (!tokens.length) return []
  const query = tokens.join(' ')
  return goods.groups
    .flatMap((group) => {
      const name = words(group.name), joined = name.join(' ')
      const ok = tokens.every((tok) => name.some((w) => w.startsWith(tok)) || joined.includes(tok))
      if (!ok) return []
      const rank = joined === query ? 3 : joined.startsWith(query) ? 2 : name.some((w) => w.startsWith(tokens[0]!)) ? 1 : 0
      return [{ group, rank }]
    })
    .sort((a, b) => b.rank - a.rank || b.group.products.length - a.group.products.length || a.group.name.localeCompare(b.group.name))
    .slice(0, limit)
    .map((hit) => hit.group)
}

/** Matching makers (brands) for quick search suggestions, prefix matches first. */
export function matchBrands(goods: Pick<Goods, 'products'>, q: string, limit = 4): { name: string; n: number }[] {
  const tokens = words(q.slice(0, 120))
  if (!tokens.length) return []
  const query = tokens.join(' ')
  const counts = new Map<string, number>()
  for (const one of goods.products) if (one.brand) counts.set(one.brand, (counts.get(one.brand) ?? 0) + 1)
  return [...counts]
    .flatMap(([name, n]) => {
      const parts = words(name), joined = parts.join(' ')
      const ok = tokens.every((tok) => parts.some((w) => w.startsWith(tok)) || joined.includes(tok))
      if (!ok) return []
      const rank = joined === query ? 3 : joined.startsWith(query) ? 2 : parts.some((w) => w.startsWith(tokens[0]!)) ? 1 : 0
      return [{ name, n, rank }]
    })
    .sort((a, b) => b.rank - a.rank || b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(({ name, n }) => ({ name, n }))
}
