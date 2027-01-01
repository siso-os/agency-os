// origin: the ask box of a shop we built, set on the store. Every word of an answer stands in the shop's settings, on the thing itself or on a page of words: nothing is
// put together that nobody wrote. What is not there is said to be not there. Asked inside the shop (`inShop`), with the prices of whoever asks.
import { minorDigits } from '@siso-blocks/bos'
import { saidIn, leafPath } from '../../found/leaf.ts'
import { textOf } from '../../docs/door.ts'
import type { Lang } from '../../base/model.ts'
import { search } from '../list.ts'
import type { Product, Variant } from '../goods.ts'
import { arrival, costWords, waysHere } from '../lib/delivery.ts'
import { money, stateText, t } from '../lib/i18n.ts'
import { href, own, shop } from '../lib/now.ts'
import { dayOpen, openSaid, weekSaid } from '../lib/visit.ts'
import { needsIn, priceIn } from '../meant.ts'
import { roomWith, stepsOf } from '../room.ts'
import { areasHere, productHref, searchHref } from '../lib/shell.ts'
import { paragraphs } from '../lib/text.ts'
import type { Mark } from '../settings.ts'
import { cuesOf, daysIn, plain, read, stem, wanted, type Named, type Topic } from './read.ts'
import { ASK, say } from './words.ts'

export interface Line { text: string; note?: string; href?: string; /** The shop it is said of, by its id. */ at?: string }
export interface Told { topic?: Topic; /** What stands over it when it is no topic of ours. */ head?: string; lines: Line[]; /** What it is about, to be shown with its picture. */ things?: Product[]; /** The way to all of it. */ more?: { text: string; href: string }; /** The shops themselves say it better than a line. */ places?: true }
export interface Reply { q: string; /** They only said hello. */ hello?: true; of?: Product; /** More than one is meant: which? */ which?: Product[]; told: Told[]; /** Asked, and written nowhere. */ missing: Topic[]; /** Something was found, all of what was asked. */ knows: boolean }

/** So many of one kind in an answer: whoever wants all of them goes to the shelf. */
const FEW = 4, WHICH = 6
const namesOf = (all: Product[]): Named[] => all.map((one) => ({ id: one.id, name: one.name, codes: one.variants.map((each) => each.code).filter(Boolean) }))
/** Two things the owner wrote, one after the other: the first needs its full stop then. */
const ended = (text: string, n: number, all: string[]): string => (n < all.length - 1 && !/[.!?…:]$/.test(text) ? `${text}.` : text)
const promised = (lang: Lang, mark: Mark): Line[] => (shop().set.promises ?? []).filter((one) => one.mark === mark).map((one) => ({ text: own(one.title, lang), ...(own(one.note, lang) || own(one.text, lang) ? { note: [own(one.note, lang), own(one.text, lang)].filter(Boolean).map(ended).join(' ') } : {}) }))
const stockOf = (lang: Lang, one: Variant): string => [stateText(lang, one.state), one.state === 'in' && shop().set.counts && one.free !== undefined && one.free < 5 ? say(ASK[lang].left, { n: one.free }) : ''].filter(Boolean).join(', ')
/** The sentences that hold a word somebody asked for, as they are written. */
function sentences(of: Product, words: readonly string[]): string[] {
  const all = paragraphs(of.words).flatMap((one) => (one.kind === 'ul' ? one.items : one.kind === 'p' ? one.text.split(/(?<=[.!?])\s+/) : [])), wants = words.map(stem)
  return all.map((text) => ({ text, n: new Set(plain(text).split(' ').map(stem).filter((one) => wants.includes(one))).size })).filter((one) => one.n).sort((a, z) => z.n - a.n).slice(0, 2).map((one) => one.text)
}
/** What they look for, by the search of the shop: it knows a colour, a price and every name a thing goes by. Only what fits all of it, what can be bought now first. */
function looked(q: string, lang: Lang): { items: Product[]; words: string; shades: boolean } {
  const { goods, set, house } = shop(), digits = minorDigits(house.currency), coin = 10 ** digits, { rest, price } = priceIn(q, digits), said = wanted(rest, lang)
  const words = [said, price?.to !== undefined ? `under ${price.to / coin}` : '', price?.from !== undefined ? `over ${price.from / coin}` : ''].filter(Boolean).join(' '); if (!words) return { items: [], words, shades: false }
  const found = search(goods, words, lang, set.searchWords, digits), needs = said ? needsIn(said) : null, have = found.searchedAs === null ? [...found.items.filter((one) => one.state !== 'out'), ...found.items.filter((one) => one.state === 'out')] : []
  return { items: said ? have : mixed(have), words, shades: !!needs?.length && needs.every((one) => one.is === 'shade') }
}
/** Only a price was said: the dearest of each shelf that fits it, one shelf after the other. */
function mixed(all: Product[]): Product[] {
  const shelves = new Map<string, Product[]>(); for (const one of all.toSorted((a, z) => (z.price ?? 0) - (a.price ?? 0))) shelves.set(one.group, [...(shelves.get(one.group) ?? []), one])
  const rows = [...shelves.values()]; return Array.from({ length: Math.max(0, ...rows.map((one) => one.length)) }, (_, i) => rows.flatMap((one) => one[i] ?? [])).flat()
}
/** What the house says goes with it, and else what stands around it in the room it belongs in. */
function goesWith(of: Product | undefined): { things: Product[]; room?: true } {
  if (!of) return { things: [] }
  const { goods, set, goes } = shop(), fits = (one: Product, n: number, all: Product[]) => one.id !== of.id && one.state !== 'out' && all.findIndex((each) => each.id === one.id) === n
  const said = (goes?.(of.id) ?? []).flatMap((id) => goods.of.get(id) ?? []).filter(fits).slice(0, FEW); if (said.length) return { things: said }
  const stood = roomWith(goods, (set.scenes ?? []).filter((one) => !one.off), of), round = stood ? stepsOf(stood.room, stood.spot).at(-1)!.slice(1).map((one): Product => ({ ...one.product, lead: one.variant.id })).filter(fits).slice(0, FEW) : []
  return round.length ? { things: round, room: true } : { things: [] }
}
/** When the doors of each shop are open: on the day they ask about, or in a usual week. */
function openLines(lang: Lang, q: string): Line[] {
  const w = ASK[lang], { set } = shop(), all = (set.places ?? []).filter((one) => !one.store && one.hours?.days.length).slice(0, FEW), days = daysIn(q); if (!all.length) return set.hours ? [{ text: set.hours }] : []
  if (!days.length) return all.map((one) => ({ text: weekSaid(lang, one.hours, w.everyDay), note: own(one.name, lang), at: one.id }))
  return days.slice(0, 2).flatMap((day) => all.map((one) => { const on = dayOpen(lang, one.hours, day); return { text: say(on.hours ? w.open : w.closed, on), note: own(one.name, lang), at: one.id } }))
}
function linesFor(topic: Topic, lang: Lang, of: Product | undefined, q = '', dated?: string): Line[] {
  const w = ASK[lang], { set, now, zone, goods } = shop(), pick = of?.variants ?? []
  switch (topic) {
    case 'bring': return waysHere().slice(0, FEW).map((way) => { const days = way.days && !way.pickup && way.id !== dated ? arrival(lang, now, way.days, set.closes ?? 18, zone).days : '', free = way.free !== undefined && !way.pickup && (of?.price ?? 0) < way.free ? t(lang, 'freeFrom', { v: money(lang, way.free) }) : '', cost = costWords(lang, way, of?.price ?? 0), name = own(way.name, lang); return { text: say(w.costs, { name, cost }), ...(free || days ? { note: [free, days && say(w.arrives, { days })].filter(Boolean).join(', ') } : {}) } })
    case 'back': return promised(lang, 'back')
    case 'promise': return promised(lang, 'shield')
    case 'open': return openLines(lang, q)
    case 'where': return (set.places ?? []).filter((one) => !one.store).slice(0, FEW).map((one) => ({ text: one.address, note: own(one.name, lang), at: one.id, href: one.map ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(one.address)}` }))
    case 'pay': return (set.pays ?? []).map((one) => ({ text: t(lang, one === 'delivery' ? 'payHome' : one === 'transfer' ? 'payTransfer' : 'payCard'), note: t(lang, one === 'delivery' ? 'payHomeHint' : one === 'transfer' ? 'payTransferHint' : 'payCardHint') }))
    case 'person': return areasHere(lang).filter((one) => one.phone).map((one) => ({ text: one.phone, note: one.name, href: `tel:${one.phone.replace(/[^\d+]/g, '')}` }))
    case 'stock': return pick.slice(0, 12).map((one) => ({ text: pick.length > 1 ? `${one.label}: ${stockOf(lang, one)}` : stockOf(lang, one) }))
    case 'price': { const all = pick.filter((one) => one.price !== null), same = new Set(all.map((one) => `${one.price} ${one.was}`)).size < 2; return (same ? all.slice(0, 1) : all.slice(0, 12)).map((one) => ({ text: same || !one.label ? money(lang, one.price!) : `${one.label}: ${money(lang, one.price!)}`, ...(one.was !== null ? { note: say(w.was, { cost: money(lang, one.was) }) } : {}) })) }
    case 'goes': return goesWith(of).things.map((one) => ({ text: one.name, ...(one.price !== null ? { note: money(lang, one.price) } : {}), href: productHref(lang, one) }))
    // One of its columns is called so, or its text says something of it.
    default: { const cues = (['en', 'vi'] as const).flatMap((each) => cuesOf(topic, each)), facts = (of?.facts ?? []).filter((one) => cues.some((cue) => plain(one.label).includes(cue) || cue.includes(plain(one.label)))); return facts.length ? facts.map((one) => ({ text: `${one.label}: ${one.value}` })) : of ? sentences(of, cues.flatMap((cue) => cue.trim().split(' ')).filter((one) => one.length > 3)).map((text) => ({ text: `“${text}”` })) : [] }
  }
}
/** What the shop says of itself on one of these, without being asked. `dated`: the way whose days stand right beside it already. */
export const aboutShop = (topic: 'bring' | 'back' | 'promise' | 'pay', lang: Lang, dated?: string): Line[] => linesFor(topic, lang, undefined, '', dated)
/** These ask for one thing, and mean nothing without it. */
const OF_ONE = new Set<Topic>(['stock', 'price', 'goes', 'size', 'made', 'care', 'weight'])
/** The cards say what it costs and whether it is there: no lines for that below them. */
const ON_CARD = new Set<Topic>(['stock', 'price'])
function toldOf(topic: Topic, lang: Lang, one: Product | undefined, q: string): Told | null {
  if (topic === 'goes' && one) { const { things, room } = goesWith(one); return things.length ? { topic, lines: [], things, ...(room ? { more: { text: ASK[lang].roomed, href: `${productHref(lang, one)}#h-in-room` } } : {}) } : null }
  const lines = linesFor(topic, lang, one, q), places = (topic === 'open' || topic === 'where') && (shop().set.places ?? []).some((each) => !each.store && (each.picture || each.pictureEvening)); return lines.length ? { topic, lines, ...(places ? { places: true as const } : {}) } : null
}
export function answer(lang: Lang, question: string, of?: Product): Reply {
  const q = question.replace(/\s+/g, ' ').trim().slice(0, 400), { goods, found: written } = shop(), w = ASK[lang], got = read(q, namesOf(goods.products), lang), named = got.things.flatMap((id) => goods.byId.get(id) ?? [])
  const look = got.topics.every((topic) => OF_ONE.has(topic)) ? looked(q, lang) : { items: [], words: '', shades: false }, same = (all: Product[], one?: Product) => one && all.find((each) => each.id === one.id)
  // One thing is meant: the only one of that name, the one whose page they come from, or the only one that fits all they say.
  const one = named.length === 1 ? same(look.items, named[0]) ?? named[0] : same(look.items, of) ?? (of && (look.shades || (!look.items.length && (!named.length || named.includes(of)))) ? of : look.items.length === 1 ? look.items[0] : undefined)
  const reply = (part: Partial<Reply>): Reply => ({ q, told: [], missing: [], knows: false, ...(one ? { of: one } : {}), ...part }); if (!q) return reply({})
  if (got.hello && !look.items.length) return reply({ hello: true, knows: true })
  const plainly = got.topics.every((topic) => ON_CARD.has(topic))
  if (!one && look.items.length > 1) return plainly ? reply({ told: [{ head: w.found, lines: [], things: look.items.slice(0, WHICH), ...(look.items.length > WHICH ? { more: { text: say(w.all, { n: look.items.length }), href: searchHref(lang, look.words) } } : {}) }], knows: true }) : reply({ which: look.items.slice(0, WHICH), knows: true })
  if (!one && named.length > 1 && (!got.topics.length || got.topics.some((topic) => OF_ONE.has(topic)))) return reply({ which: named.slice(0, WHICH), knows: true })
  if (one && plainly && one.id !== of?.id && (named.length === 1 ? !got.rest.length || !!same(look.items, one) : true)) return reply({ told: [{ head: w.foundOne, lines: one.lead || one.variants.length < 2 ? [] : linesFor('stock', lang, one), things: [one] }], knows: true })
  const told: Told[] = [], missing: Topic[] = []
  for (const topic of got.topics) { const said = toldOf(topic, lang, one, q); if (said) told.push(said); else if (topic !== 'person') missing.push(topic) }
  // No cue of ours: is it written somewhere, word for word?
  if (one && got.rest.length && (!got.topics.length || missing.length)) {
    const facts = one.facts.filter((fact) => got.rest.some((word) => plain(fact.label).split(' ').map(stem).includes(word))), says = sentences(one, got.rest)
    if (facts.length) told.push({ head: w.says, lines: facts.map((fact) => ({ text: `${fact.label}: ${fact.value}` })) }); else if (says.length) told.push({ head: w.says, lines: says.map((text) => ({ text: `“${text}”` })) })
  }
  const wants = got.topics.flatMap((topic) => cuesOf(topic, lang)), pages = (written?.leaves ?? []).filter((leaf) => { const is = saidIn(leaf, lang), title = plain(is.title); return wants.some((cue) => title.includes(cue)) || (got.rest.length > 0 && got.rest.every((word) => plain(`${is.title} ${is.about} ${missing.length || !told.length ? textOf(is.body) : ''}`).split(' ').map(stem).includes(word))) }).slice(0, 2), helps = written?.help?.fits(q, lang) ?? []
  if (pages.length || helps.length) told.push({ head: w.reads, lines: [...helps.map(({ title, href: at }) => ({ text: title, href: at })), ...pages.map((leaf) => ({ text: saidIn(leaf, lang).title, href: href(lang, leafPath(leaf.slug)) }))] })
  if (one && !got.topics.length && !told.length && got.rest.length === 0) return reply({ told: (['price', 'stock'] as const).flatMap((topic): Told[] => { const lines = linesFor(topic, lang, one); return lines.length ? [{ topic, lines }] : [] }), knows: true })
  return reply({ told, missing, knows: told.length > 0 && !missing.length && !got.topics.includes('person') })
}
/** Questions the shop has an answer to, offered before anybody types, each with the beginning of its answer. */
export function tries(lang: Lang, of?: Product): { topic: Topic; say: string; peek: string }[] {
  return (Object.entries(ASK[lang].tries) as [Topic, string][]).flatMap(([topic, text]) => {
    const lines = of || !OF_ONE.has(topic) ? linesFor(topic, lang, of) : [], now = topic === 'open' ? (shop().set.places ?? []).filter((one) => !one.store).flatMap((one) => openSaid(lang, one.hours)?.said ?? [])[0] : undefined; if (!lines.length) return []
    const peek = now ?? (topic === 'where' ? lines.slice(0, 3).map((one) => one.note ?? one.text) : topic === 'pay' || topic === 'goes' || (topic === 'stock' && lines.length > 1) ? lines.slice(0, 3).map((one) => one.text) : [lines[0]!.text, ...(topic === 'bring' && lines[0]!.note ? [lines[0]!.note] : [])]).join(', ')
    return [{ topic, say: text, peek }]
  }).sort((a, z) => Number(OF_ONE.has(z.topic)) - Number(OF_ONE.has(a.topic))).slice(0, 5)
}
