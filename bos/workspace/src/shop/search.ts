// Only suggest words present on this shelf. A literal hit always wins, even over a more popular spelling.
import { far } from '../base/alike.ts'
import { fold } from '../base/fold.ts'
import { vietnameseKeys } from '../../packages/vn-keys.ts'
import type { Goods, Group, Product } from './goods.ts'
import type { Lang } from './lib/now.ts'
import { has, held, isA, needsIn, priceIn, within, type Need, type Price } from './meant.ts'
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

type Found = { items: Product[]; searchedAs: string | null }

/** The option that was asked for stands in front: the red one of a mixer, the one of a sofa within the price. */
function leading(one: Product, said: string[], needs: Need[] | null, price: Price | null): Product {
  if (one.variants.length < 2) return one
  const score = one.variants.map((each) => {
    if (price && !within(price, each.price)) return -1
    const label = words(each.label), text = held(each.label)
    return said.filter((word) => label.includes(word)).length + (needs?.filter((need) => need.is === 'shade' && has(text, need)).length ?? 0) + (each.code && fold(each.code) === said.join('-') ? 9 : 0)
  })
  const best = score.indexOf(Math.max(...score))
  return best > 0 && score[best]! > score[0]! ? { ...one, lead: one.variants[best]!.id } : one
}

/** `digits`: how many the money of the house has behind the point, for a price said in words. */
export function search(goods: Goods, q: string, lang: Lang = 'en', settings?: Shopfront['searchWords'], digits = 2): Found {
  const { rest, price } = priceIn(q.slice(0, 120), digits), needs = needsIn(rest), said = words(rest)
  if (price && !said.length) return { items: goods.products.filter((one) => one.variants.some((each) => within(price, each.price))).map((one) => leading(one, [], null, price)), searchedAs: null }
  const got = plain(goods, rest, lang, settings, needs), inPrice = price ? got.items.filter((one) => one.variants.some((each) => within(price, each.price))) : got.items
  // Nothing at that price: the things themselves, and that they are shown without it.
  const none = !!price && !inPrice.length && got.items.length > 0
  return { items: (none ? got.items : inPrice).map((one) => leading(one, said, needs, none ? null : price)), searchedAs: got.searchedAs ?? (none ? rest : null) }
}

function plain(goods: Goods, q: string, lang: Lang, settings: Shopfront['searchWords'], needs: Need[] | null): Found {
  const tokens = words(q), rules = settings?.[lang]
  if (!tokens.length) return { items: [], searchedAs: null }
  const shelves = (one: Product) => [one.group, one.kind ?? ''].flatMap((id) => goods.groupBy.get(id)?.name ?? []).join(' ')
  const rows = goods.products.map(one => ({
    one, name: words(one.name), about: words(one.words),
    more: words([one.brand, shelves(one), ...one.variants.flatMap(v => [v.label, v.code])].join(' ')),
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
    }).sort((a, b) => b.score - a.score)
  }
  /** By every name a part of it goes by, and by the shades of a colour. A shelf names more than one thing: it counts where no thing has the name. */
  function meant(all: Need[]) {
    const hits = rows.flatMap(({ one }) => {
      const name = held(one.name), kind = held(shelves(one)), labels = held(one.variants.map((each) => each.label).join(' ')), brand = held(one.brand ?? '')
      let score = 0, named = true
      for (const need of all) {
        const weight = has(name, need) ? (need.is === 'thing' && isA(one.name, need) ? 11 : 8) : need.is !== 'thing' && has(labels, need) ? 6 : need.is !== 'shade' && has(kind, need) ? 3 : !need.is && has(brand, need) ? 3 : 0
        if (!weight) return []
        if (need.is === 'thing' && weight < 8) named = false
        score += weight
      }
      return [{ one, score, named }]
    }).sort((a, b) => b.score - a.score), sure = hits.filter((hit) => hit.named)
    return (sure.length ? sure : hits).map((hit) => hit.one)
  }
  // What was typed comes first, where the thing itself has that name. A colour goes on to its shades, and a name no thing has to its other names;
  // what only stands on that shelf, or has the word in its description, comes last.
  const things = needs?.filter((one) => one.is === 'thing') ?? []
  const typed = [...equivalent(tokens, rules?.synonyms)].flatMap((way) => { const terms = words(way); return match(terms).map(({ one, score }) => ({ one, sure: score >= terms.length * 3 && things.every((need) => has(held(one.name), need)) })) })
  const sure = typed.filter((hit) => hit.sure).map((hit) => hit.one), more = needs && (!sure.length || needs.some((one) => one.is === 'shade')) ? meant(needs) : []
  const direct = [...new Set([...sure, ...more, ...typed.map((hit) => hit.one)])]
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
    const terms = words(way), items = match(terms).map((hit) => hit.one)
    if (!items.length) continue
    const spelling = items[0]!.name.match(/[\p{L}\p{N}\p{M}]+/gu) ?? []
    return { items, searchedAs: terms.map(word => spelling.find(s => fold(s) === word) ?? word).join(' ') }
  }
  // Less of what was asked, and that is said: first without the words nobody here knows, then in any colour. The number of a model is never left out.
  if (needs && !needs.some((one) => !one.is && one.said.length > 2 && /\p{N}/u.test(one.said))) for (const some of [needs.filter((one) => one.is), things]) {
    const items = some.length && some.length < needs.length ? meant(some) : []
    if (items.length) return { items, searchedAs: some.map((one) => one.said).join(' ') }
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
