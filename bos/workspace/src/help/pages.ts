// origin: siso build. What the help centre is made of: which answers are open, in which language, which of them a question means, and how well they help. Pure.
import type { Doc, House, Lang, Turn } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { fold } from '../base/fold.ts'
import { slugOf } from '../shop/goods.ts'
import { gapsIn, linesOf, opening, textOf } from '../docs/door.ts'
import { rankOf } from '../ways/answer.ts'
import type { HelpMiss, HelpPage, HelpShelf } from './kinds.ts'

export const LANGS: readonly Lang[] = ['en', 'vi']
/** Where it stands on the web. */
export const HELP = '/h'
const DAY = 86_400_000
/** What a page of the help centre may never be called: the languages and our own doors lie at the same place. */
const OURS = new Set<string>([...LANGS, 'write', 'map', 'f'])
export const isSlug = (slug: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 80 && !OURS.has(slug)
export function freeSlug(title: string, all: readonly Pick<HelpPage, 'id' | 'slug'>[], id = ''): string {
  const first = slugOf(title), slug = OURS.has(first) ? `${first}-1` : first, taken = (one: string) => all.some((each) => each.id !== id && each.slug === one)
  let out = slug; for (let n = 2; taken(out); n += 1) out = `${slug.slice(0, 76)}-${n}`
  return out
}

/** The page it is written on, in this language or the other one. One that is in the bin, or that only some of us may see, is none. */
export function docFor(here: World, page: Pick<HelpPage, 'docs'>, lang: Lang): { doc: Doc; lang: Lang } | undefined {
  for (const one of [lang, ...LANGS.filter((each) => each !== lang)]) { const doc = here.one('doc', page.docs[one]); if (doc && !doc.bin) return { doc, lang: one } }
}
export type NotReady = 'slug' | 'taken' | 'none' | 'only' | 'empty' | 'gap'
/** Why it cannot be open, or nothing. */
export function wrongPage(here: World, one: HelpPage): NotReady | undefined {
  if (!isSlug(one.slug)) return 'slug'
  if (here.all('helppage').some((each) => each.id !== one.id && each.slug === one.slug)) return 'taken'
  if (!one.on) return
  const docs = Object.values(one.docs).flatMap((id) => here.one('doc', id) ?? []).filter((doc) => !doc.bin)
  if (!docs.length) return 'none'
  if (docs.some((doc) => doc.only)) return 'only'
  if (docs.some((doc) => !doc.title.trim() || !textOf(doc.body).trim())) return 'empty'
  if (docs.some((doc) => gapsIn(doc).length)) return 'gap'
}
/** What anybody may read now: open, and still in order. What became private or empty since is not shown, whoever forgot to shut it. */
export const openPages = (here: World): HelpPage[] => here.all('helppage').filter((one) => one.on && !wrongPage(here, one)).sort((a, z) => a.order - z.order || a.at - z.at)
export const shelvesOf = (here: World): HelpShelf[] => [...here.all('helpshelf')].sort((a, z) => a.order - z.order || a.at - z.at)
export const shelfName = (one: Pick<HelpShelf, 'name' | 'said'>, lang: Lang) => one.said?.[lang] || one.name
/** The languages it speaks: the house's own, and each one that something is written in. */
export const langsOf = (here: World, house: Pick<House, 'lang'>): Lang[] => { const pages = openPages(here); return LANGS.filter((lang) => lang === house.lang || pages.some((one) => { const doc = here.one('doc', one.docs[lang]); return !!doc && !doc.bin })).sort((a, z) => Number(z === house.lang) - Number(a === house.lang)) }
/** Is there anything for anybody to read? */
export const isOpen = (here: World) => openPages(here).length > 0
/** Where a page of it stands on the web: the house's own language has no name in the address. */
export const hrefOf = (house: Pick<House, 'lang'>, lang: Lang, slug = '') => [HELP, lang === house.lang ? '' : lang, slug].filter(Boolean).join('/') + (slug ? '' : '/')

export interface Hit { page: HelpPage; doc: Doc; sure: number }
/** Of a word that somebody only began to write, three letters are enough. */
const BEGUN = 3
/** The answers a question means, the likeliest first. Words that stand in the text count less than those in the name. */
export function lookUp(here: World, asked: string, lang: Lang, pages = openPages(here)): Hit[] {
  const all = pages.flatMap((page) => { const found = docFor(here, page, lang); return found ? [{ page, doc: found.doc }] : [] }), ranked = rankOf(all.map((one) => one.doc), asked)
  const hits = ranked.flatMap(({ doc, sure }): Hit[] => { const one = all.find((each) => each.doc.id === doc.id); return one && sure >= .16 ? [{ ...one, sure }] : [] })
  if (hits.length) return hits
  const parts = fold(asked).split(/[^\p{L}\p{N}]+/u).filter((one) => one.length >= BEGUN)
  return parts.length ? all.filter(({ doc }) => { const text = fold(`${doc.title} ${textOf(doc.body)}`); return parts.every((part) => text.includes(part)) }).map((one) => ({ ...one, sure: .2 })) : []
}
/** The one or two answers that fit what somebody wrote to us, only when it is likely. */
export const fits = (here: World, words: string, lang: Lang): Hit[] => (words.trim().length < 4 ? [] : lookUp(here, words.slice(0, 600), lang).filter((one) => one.sure >= .42).slice(0, 2))
/** The same for words in whichever language they came: the one that fits best. */
export const fitsThem = (here: World, words: string): { lang: Lang; hits: Hit[] } => LANGS.map((lang) => ({ lang, hits: fits(here, words, lang) })).reduce((best, one) => ((one.hits[0]?.sure ?? 0) > (best.hits[0]?.sure ?? 0) ? one : best))
/** What to send of it: all of it where it is short, else how it begins and where the rest is. */
export function asAnswer({ doc }: Pick<Hit, 'doc'>, at: string | undefined, most = 420): string {
  const lines = linesOf(doc.body).filter((line) => line.text), whole = lines.map((line) => (line.type.endsWith('ListItem') ? `• ${line.text}` : line.text)).join('\n')
  return whole.length <= most || !at ? whole : `${opening(doc.body, most - 80)}\n${at}`
}

/** What somebody looked for, fit to be kept: without a mail address, a phone or an order number, and never a whole letter. Nothing: it says nothing. */
export function kept(asked: string): string | undefined {
  const words = asked.normalize('NFC').replace(/\S+@\S+/g, ' ').replace(/[+#]?[\d][\d\s.\-()]{4,}/g, ' ').replace(/[^\p{L}\p{M}\p{N}\s'’?-]/gu, ' ').replace(/\s+/g, ' ').trim()
  return words.length >= 3 && words.length <= 90 && /\p{L}{2}/u.test(words) ? words : undefined
}
/** The same thing in other letters is the same thing. */
export const sameAsk = (a: string, z: string) => fold(a).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === fold(z).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** What was looked for in vain and still has no answer, the most often first. */
export const asked = (here: World): HelpMiss[] => here.all('helpmiss').filter((one) => !one.off && !lookUp(here, one.words, one.lang).some((hit) => hit.sure >= .5)).sort((a, z) => z.n - a.n || z.at - a.at)

const sum = (reads: Record<string, number> | undefined, from: string) => Object.entries(reads ?? {}).reduce((n, [day, many]) => (day >= from ? n + many : n), 0)
/** Reads of the last thirty days. */
export const readsOf = (one: Pick<HelpPage, 'reads'>, now: number) => sum(one.reads, new Date(now - 30 * DAY).toISOString().slice(0, 10))
export interface How { reads: number; yes: number; no: number; /** Of those who said, how many it helped: 0 to 1. Too few said: nothing. */ helped?: number }
const FEW = 5
export function howOf(pages: readonly HelpPage[], now: number): How {
  const yes = pages.reduce((n, one) => n + (one.yes ?? 0), 0), no = pages.reduce((n, one) => n + (one.no ?? 0), 0)
  return { reads: pages.reduce((n, one) => n + readsOf(one, now), 0), yes, no, ...(yes + no >= FEW ? { helped: yes / (yes + no) } : {}) }
}
/** What they wrote since one of us last answered. */
export const lastAsked = (turns: readonly Turn[]): string => { const from = turns.findLastIndex((one) => one.way === 'out'); return turns.slice(from + 1).filter((one) => one.way === 'in').map((one) => one.words).join('\n').trim() }
