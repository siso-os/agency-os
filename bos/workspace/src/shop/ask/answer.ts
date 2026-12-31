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
import { areasHere, productHref, searchHref } from '../lib/shell.ts'
import { paragraphs } from '../lib/text.ts'
import type { Mark } from '../settings.ts'
import { cuesOf, plain, read, stem, type Named, type Topic } from './read.ts'
import { ASK, say } from './words.ts'

export interface Line { text: string; note?: string; href?: string }
export interface Told { topic?: Topic; /** What stands over it when it is no topic of ours. */ head?: string; lines: Line[] }
export interface Reply { q: string; of?: Product; /** More than one is meant: which? */ which?: Product[]; told: Told[]; /** Asked, and written nowhere. */ missing: Topic[]; /** Something was found, all of what was asked. */ knows: boolean }

/** So many of one kind in an answer: whoever wants all of them goes to the shelf. */
const FEW = 4, WHICH = 6
const namesOf = (all: Product[]): Named[] => all.map((one) => ({ id: one.id, name: one.name, codes: one.variants.map((each) => each.code).filter(Boolean) }))
const promised = (lang: Lang, mark: Mark): Line[] => (shop().set.promises ?? []).filter((one) => one.mark === mark).map((one) => ({ text: own(one.title, lang), ...(own(one.note, lang) || own(one.text, lang) ? { note: [own(one.note, lang), own(one.text, lang)].filter(Boolean).join(' ') } : {}) }))
const stockOf = (lang: Lang, one: Variant): string => [stateText(lang, one.state), one.state === 'in' && shop().set.counts && one.free !== undefined && one.free < 5 ? say(ASK[lang].left, { n: one.free }) : ''].filter(Boolean).join(', ')
/** The sentences that hold a word somebody asked for, as they are written. */
function sentences(of: Product, words: readonly string[]): string[] {
  const all = paragraphs(of.words).flatMap((one) => (one.kind === 'ul' ? one.items : one.kind === 'p' ? one.text.split(/(?<=[.!?])\s+/) : [])), wants = words.map(stem)
  return all.map((text) => ({ text, n: new Set(plain(text).split(' ').map(stem).filter((one) => wants.includes(one))).size })).filter((one) => one.n).sort((a, z) => z.n - a.n).slice(0, 2).map((one) => one.text)
}
function linesFor(topic: Topic, lang: Lang, of: Product | undefined): Line[] {
  const w = ASK[lang], { set, now, zone, goods } = shop(), pick = of?.variants ?? []
  switch (topic) {
    case 'bring': return waysHere().slice(0, FEW).map((way) => { const days = way.days && !way.pickup ? arrival(lang, now, way.days, set.closes ?? 18, zone).days : '', free = way.free !== undefined && !way.pickup && (of?.price ?? 0) < way.free ? t(lang, 'freeFrom', { v: money(lang, way.free) }) : '', cost = costWords(lang, way, of?.price ?? 0), name = own(way.name, lang); return way.pickup ? { text: say(w.fetch, { name }), note: cost } : { text: say(w.costs, { name, cost }), ...(free || days ? { note: [free, days && say(w.arrives, { days })].filter(Boolean).join(', ') } : {}) } })
    case 'back': return promised(lang, 'back')
    case 'promise': return promised(lang, 'shield')
    case 'open': return set.hours ? [{ text: set.hours }] : []
    case 'where': return (set.places ?? []).filter((one) => !one.store).slice(0, FEW).map((one) => ({ text: one.address, note: own(one.name, lang), href: one.map ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(one.address)}` }))
    case 'pay': return (set.pays ?? []).map((one) => ({ text: t(lang, one === 'delivery' ? 'payHome' : one === 'transfer' ? 'payTransfer' : 'payCard') }))
    case 'person': return areasHere(lang).filter((one) => one.phone).map((one) => ({ text: one.phone, note: one.name, href: `tel:${one.phone.replace(/[^\d+]/g, '')}` }))
    case 'stock': return pick.slice(0, 12).map((one) => ({ text: pick.length > 1 ? `${one.label}: ${stockOf(lang, one)}` : stockOf(lang, one) }))
    case 'price': { const all = pick.filter((one) => one.price !== null), same = new Set(all.map((one) => `${one.price} ${one.was}`)).size < 2; return (same ? all.slice(0, 1) : all.slice(0, 12)).map((one) => ({ text: same || !one.label ? money(lang, one.price!) : `${one.label}: ${money(lang, one.price!)}`, ...(one.was !== null ? { note: say(w.was, { cost: money(lang, one.was) }) } : {}) })) }
    case 'goes': return (of ? shop().goes?.(of.id) ?? [] : []).flatMap((id) => goods.of.get(id) ?? []).filter((one, n, all) => one.id !== of!.id && one.state !== 'out' && all.indexOf(one) === n).slice(0, FEW).map((one) => ({ text: one.name, ...(one.price !== null ? { note: money(lang, one.price) } : {}), href: productHref(lang, one) }))
    // One of its columns is called so, or its text says something of it.
    default: { const cues = (['en', 'vi'] as const).flatMap((each) => cuesOf(topic, each)), facts = (of?.facts ?? []).filter((one) => cues.some((cue) => plain(one.label).includes(cue) || cue.includes(plain(one.label)))); return facts.length ? facts.map((one) => ({ text: `${one.label}: ${one.value}` })) : of ? sentences(of, cues.flatMap((cue) => cue.trim().split(' ')).filter((one) => one.length > 3)).map((text) => ({ text: `“${text}”` })) : [] }
  }
}
/** These ask for one thing, and mean nothing without it. */
const OF_ONE = new Set<Topic>(['stock', 'price', 'goes', 'size', 'made', 'care', 'weight'])
export function answer(lang: Lang, question: string, of?: Product): Reply {
  const q = question.replace(/\s+/g, ' ').trim().slice(0, 400), { goods, found: written } = shop(), w = ASK[lang], got = read(q, namesOf(goods.products), lang), named = got.things.flatMap((id) => goods.byId.get(id) ?? []), one = named.length === 1 ? named[0] : of && (!named.length || named.includes(of)) ? of : undefined
  const reply = (part: Partial<Reply>): Reply => ({ q, told: [], missing: [], knows: false, ...(one ? { of: one } : {}), ...part }); if (!q) return reply({})
  if (!one && named.length > 1 && (!got.topics.length || got.topics.some((topic) => OF_ONE.has(topic)))) return reply({ which: named.slice(0, WHICH), knows: true })
  const told: Told[] = [], missing: Topic[] = []
  for (const topic of got.topics) { const lines = linesFor(topic, lang, one); if (lines.length) told.push({ topic, lines }); else if (topic !== 'person') missing.push(topic) }
  // No cue of ours: is it written somewhere, word for word?
  if (one && got.rest.length && (!got.topics.length || missing.length)) {
    const facts = one.facts.filter((fact) => got.rest.some((word) => plain(fact.label).split(' ').map(stem).includes(word))), says = sentences(one, got.rest)
    if (facts.length) told.push({ head: w.says, lines: facts.map((fact) => ({ text: `${fact.label}: ${fact.value}` })) }); else if (says.length) told.push({ head: w.says, lines: says.map((text) => ({ text: `“${text}”` })) })
  }
  if (!one && got.rest.length && !told.length) { const rest = got.rest.join(' '); if (search(goods, rest, lang, shop().set.searchWords, minorDigits(shop().house.currency)).items.length) told.push({ lines: [{ text: say(w.look, { q: rest }), href: searchHref(lang, rest) }] }) }
  const wants = got.topics.flatMap((topic) => cuesOf(topic, lang)), pages = (written?.leaves ?? []).filter((leaf) => { const is = saidIn(leaf, lang), title = plain(is.title); return wants.some((cue) => title.includes(cue)) || (got.rest.length > 0 && got.rest.every((word) => plain(`${is.title} ${is.about} ${missing.length || !told.length ? textOf(is.body) : ''}`).split(' ').map(stem).includes(word))) }).slice(0, 2), helps = written?.help?.fits(q, lang) ?? []
  if (pages.length || helps.length) told.push({ head: w.reads, lines: [...helps.map(({ title, href: at }) => ({ text: title, href: at })), ...pages.map((leaf) => ({ text: saidIn(leaf, lang).title, href: href(lang, leafPath(leaf.slug)) }))] })
  if (one && !got.topics.length && !told.length && got.rest.length === 0) return reply({ told: (['price', 'stock'] as const).flatMap((topic): Told[] => { const lines = linesFor(topic, lang, one); return lines.length ? [{ topic, lines }] : [] }), knows: true })
  return reply({ told, missing, knows: told.length > 0 && !missing.length && !got.topics.includes('person') })
}
/** Questions the shop has an answer to, offered before anybody types. */
export function tries(lang: Lang, of?: Product): { topic: Topic; say: string }[] {
  return (Object.entries(ASK[lang].tries) as [Topic, string][]).filter(([topic]) => (of || !OF_ONE.has(topic)) && linesFor(topic, lang, of).length).map(([topic, text]) => ({ topic, say: text })).slice(0, 5)
}
