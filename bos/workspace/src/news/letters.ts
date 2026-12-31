// origin: siso build. What a letter is made of: who gets it, whether it can go, and how it stands. Pure.
import type { World } from '../base/line.ts'
import type { Doc, House, Lang, Person } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { buyersOf } from '../customers/who.ts'
import { knownOf, NOBODY } from '../customers/book.ts'
import { stageOf } from '../customers/stage.ts'
import { gapsIn, textOf, type Block } from '../docs/door.ts'
import { slugOf } from '../shop/goods.ts'
import type { Newsletter, Reader, Whom } from './kinds.ts'

export const LANGS: readonly Lang[] = ['en', 'vi']
/** Where somebody signs up, reads an old one and leaves. */
export const NEWS = '/n'
const DAY = 86_400_000
const OURS = new Set<string>([...LANGS, 'yes', 'out', 'go', 'f'])
export const isSlug = (slug: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 80 && !OURS.has(slug)
export function freeSlug(title: string, all: readonly Pick<Newsletter, 'id' | 'slug'>[]): string {
  const first = slugOf(title), slug = OURS.has(first) ? `${first}-1` : first
  let out = slug; for (let n = 2; all.some((one) => one.slug === out); n += 1) out = `${slug.slice(0, 76)}-${n}`
  return out
}
export const hrefOf = (house: House, lang: Lang, slug = '') => `${NEWS}/${lang === house.lang ? '' : `${lang}/`}${slug}`

export const reads = (one: Reader) => !!one.yes && !one.left
export const readerOf = (here: World, email: string) => { const mail = email.trim().toLowerCase(); return here.all('reader').find((one) => one.email === mail) }
/** The page it is written on, in this language or the other one. */
export function docFor(here: World, one: Pick<Newsletter, 'docs'>, lang: Lang): { doc: Doc; lang: Lang } | undefined {
  for (const each of [lang, ...LANGS.filter((other) => other !== lang)]) { const doc = here.one('doc', one.docs[each]); if (doc && !doc.bin) return { doc, lang: each } }
}

/** What somebody bought says which letter is for them. Who is no customer yet has never bought. */
export function readersFor(here: World, whom: Whom, now: number): Reader[] {
  const all = here.all('reader').filter(reads)
  if (whom === 'all') return all
  const known = knownOf(here as never), rows = new Map(buyersOf(here as never).filter((one) => one.email).map((one) => [one.email.trim().toLowerCase(), one.id]))
  return all.filter((one) => { const row = rows.get(one.email), stage = stageOf((row && known.get(row)) || NOBODY, { told: undefined }, now); return whom === 'never' ? !['bought', 'again', 'quiet'].includes(stage) : stage === whom })
}

export type NotReady = 'none' | 'empty' | 'gap' | 'only' | 'nobody'
/** Why it cannot go out, or nothing. */
export function wrongLetter(here: World, one: Pick<Newsletter, 'docs'>): Exclude<NotReady, 'nobody'> | undefined {
  const docs = LANGS.flatMap((lang) => here.one('doc', one.docs[lang]) ?? []).filter((doc) => !doc.bin)
  if (!docs.length) return 'none'
  if (docs.some((doc) => doc.only)) return 'only'
  if (docs.some((doc) => !doc.title.trim() || !textOf(doc.body).trim())) return 'empty'
  if (docs.some((doc) => gapsIn(doc).length)) return 'gap'
}
export type Stands = 'draft' | 'planned' | 'going' | 'out'
export const standOf = (one: Newsletter): Stands => (one.out?.done ? 'out' : one.out ? 'going' : one.go ? 'planned' : 'draft')

/** How the letters do: of those that are out, how many of the people who got one pressed something in it. */
export const pressedBy = (one: Newsletter) => (one.came?.people[0] ?? 0) + (one.came?.people[1] ?? 0)
export const shareOf = (one: Newsletter): number | undefined => (one.out?.sent ? pressedBy(one) / one.out.sent : undefined)
export function standing(here: World, now: number) {
  const all = here.all('reader'), on = all.filter(reads), month = now - 30 * DAY
  return { on: on.length, fresh: on.filter((one) => (one.yes ?? 0) > month).length, left: all.filter((one) => (one.left ?? 0) > month && one.yes).length, waits: all.filter((one) => !one.yes && !one.left).length }
}
/** Which of the two lines of the envelope was pressed more, once both had their fair try: fewer than thirty presses say nothing. */
export function betterLine(one: Newsletter): 0 | 1 | undefined {
  if (!one.other || !one.came || !one.out) return
  const [a, z] = one.came.people
  return a + z < 30 || Math.abs(a - z) < 2 * Math.sqrt(a + z) ? undefined : a > z ? 0 : 1
}
/** Which half somebody is in: the same for one letter however often it is asked. */
export const halfOf = (letter: string, reader: string): 0 | 1 => { let n = 0; for (const sign of `${letter}.${reader}`) n = (n * 31 + sign.codePointAt(0)!) >>> 0; return ((n >>> 7) & 1) as 0 | 1 }

/** What the letter calls each place it leads to: the words of its link or button. */
export function linksIn(here: World, one: Newsletter): Map<string, string> {
  const all = new Map<string, string>(), look = (blocks: readonly Block[]) => { for (const block of blocks) { for (const bit of Array.isArray(block.content) ? block.content : []) if (bit.type === 'link' && !all.has(bit.href)) all.set(bit.href, bit.content.map((part) => part.text).join('')); if (block.children) look(block.children) } }
  for (const id of Object.values(one.docs)) look((here.one('doc', id)?.body ?? []) as Block[])
  return all
}

/** Whoever may say that a letter goes out: a person who works here. An agent may write one. */
export const maySend = (me: Person | undefined) => !!me && !me.agent && me.access !== 'guest'
/** The addresses in what somebody pasted, each once, with the name in front of it where there is one. */
export function peopleIn(text: string): { email: string; name?: string }[] {
  const out = new Map<string, { email: string; name?: string }>()
  for (const line of text.split(/[\n;]+/)) for (const part of (line.match(/@/g)?.length ?? 0) > 1 ? line.split(',') : [line]) {
    const email = /[^\s@<>"',]+@[^\s@<>"',]+\.[^\s@<>"',.]{2,}/.exec(part)?.[0]?.toLowerCase(); if (!email || out.has(email)) continue
    const name = part.replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').replace(/[<>"',\t]+/g, ' ').trim().slice(0, 80)
    out.set(email, { email, ...(name && fold(name) !== fold(email) ? { name } : {}) })
  }
  return [...out.values()]
}
