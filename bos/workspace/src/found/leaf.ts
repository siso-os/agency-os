// origin: siso build. A page of words in the shop: about us, how to look after a thing, a guide, a story. It is written in Docs, one page for each language, and
// stands in the shop under one address with a day and somebody's name. Things named in it show what they cost now. Pure.
import type { Doc, Kept, Lang, Leaf, LeafKind, Moved, Row } from '../base/model.ts'
import { nameOf } from '../base/links.ts'
import type { Box } from '../base/box.ts'
import { mentionsOf, opening, type Block } from '../docs/door.ts'
import { slugOf } from '../shop/goods.ts'
import type { World } from '../base/line.ts'

export const LEAVES: readonly LeafKind[] = ['about', 'care', 'guide', 'story']
/** How the address goes on after the shop's own. */
export const READ = 'read'
export const leafPath = (slug: string) => `${READ}/${slug}`
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const isSlug = (slug: string) => SLUG.test(slug) && slug.length <= 80
/** What its address is called, from its title. With a number where another one is called that. */
export function freeSlug(title: string, all: readonly Pick<Leaf, 'id' | 'slug'>[], id = ''): string {
  const slug = slugOf(title), taken = (one: string) => all.some((each) => each.id !== id && each.slug === one)
  let out = slug; for (let n = 2; taken(out); n += 1) out = `${slug.slice(0, 76)}-${n}`
  return out
}
/** What is written for a language: its own page, or the other one's where there is none. A page in the bin is none. */
export function docFor(here: World, leaf: Pick<Leaf, 'docs'>, lang: Lang): { doc: Doc; lang: Lang } | undefined {
  for (const one of [lang, ...(['en', 'vi'] as const).filter((each) => each !== lang)]) { const doc = here.one('doc', leaf.docs[one]); if (doc && !doc.bin) return { doc, lang: one } }
}
export interface Shown { id: string; kind: LeafKind; slug: string; foot: boolean; day: string; /** Whose name stands under it. */ sign?: string; said: Partial<Record<Lang, { title: string; about: string; body: Block[]; at: number }>> }
/** What a page for everybody may call by its name: people, pages, days, and what is for sale. Nothing else of ours. */
export const outName = (here: World) => { const name = nameOf(here as Box); return (of: string, id: string): string => (['person', 'doc', 'day'].includes(of) || (of === 'row' && here.one('table', here.one('row', id)?.table)?.sell) ? name(of, id) : '') }
/** What stands in the shop, the newest first. */
export function leavesIn(here: World): Shown[] {
  const name = outName(here)
  return here.all('leaf').filter((one) => one.on).sort((a, z) => (a.day < z.day ? 1 : a.day > z.day ? -1 : z.at - a.at)).flatMap((one): Shown[] => {
    const said: Shown['said'] = {}
    for (const lang of ['en', 'vi'] as const) { const doc = here.one('doc', one.docs[lang]); if (doc && !doc.bin && doc.title.trim()) said[lang] = { title: doc.title.trim(), about: opening(doc.body, 158, name), body: doc.body as Block[], at: doc.at } }
    const sign = here.one('person', one.sign)?.name
    return said.en || said.vi ? [{ id: one.id, kind: one.kind, slug: one.slug, foot: !!one.foot, day: one.day, ...(sign ? { sign } : {}), said }] : []
  })
}
export const saidIn = (one: Shown, lang: Lang) => one.said[lang] ? { ...one.said[lang]!, lang } : lang === 'vi' ? { ...one.said.en!, lang: 'en' as const } : { ...one.said.vi!, lang: 'vi' as const }
type Bits = { type: string; text?: string; props?: { of: string; id: string } }[]
/** The things of a line that says nothing else: they stand there as goods, with picture and price. */
export function goodsOf(block: Block): string[] {
  const bits = (Array.isArray(block.content) ? block.content : []) as Bits, things = bits.filter((bit) => bit.type === 'mention' && bit.props?.of === 'row')
  return block.type === 'paragraph' && things.length && bits.every((bit) => things.includes(bit) || (bit.type === 'text' && !/[\p{L}\p{N}]/u.test(bit.text ?? ''))) ? things.map((bit) => bit.props!.id) : []
}
export const rowsIn = (body: unknown[]): string[] => [...new Set(mentionsOf(body).flatMap((one) => (one.startsWith('row:') ? [one.slice(4)] : [])))]
export interface Shot { block: string; url: string; words: string; file: string }
/** Every picture on a page, and the words under it. */
export const shotsIn = (body: unknown[]): Shot[] => (body as Block[]).flatMap((block) => [...(block.type === 'image' && block.props?.url ? [{ block: block.id, url: String(block.props.url), words: String(block.props.caption ?? '').trim(), file: String(block.props.name ?? '') }] : []), ...shotsIn(block.children ?? [])])
export const worded = (body: unknown[], id: string, words: string): Block[] => (body as Block[]).map((block) => (block.id === id ? { ...block, props: { ...block.props, caption: words } } : block.children?.length ? { ...block, children: worded(block.children, id, words) } : block))
/** What a picture shows, as far as the house knows: the thing it is a picture of, else the last heading above it. */
export function wordsFor(here: World, body: unknown[], shot: Shot, title: string): string {
  const file: Kept | undefined = here.one('file', shot.url.startsWith('kept:') ? shot.url.slice(5) : undefined), row: Row | undefined = here.one('row', file?.shows?.[0]); if (row) return nameOf(here as Box)('row', row.id)
  let last = title; for (const block of body as Block[]) { if (block.id === shot.block) break; if (block.type === 'heading') last = (block.content ?? []).map((bit) => (bit.type === 'text' ? bit.text : '')).join('').trim() || last }
  return last
}
export type LeafStop = 'slug' | 'taken' | 'docs' | 'day' | 'only'
/** Why it cannot stand in the shop. `only`: its words are for some of us alone. */
export function wrongLeaf(here: World, one: Leaf): LeafStop | undefined {
  if (!isSlug(one.slug)) return 'slug'
  if (here.all('leaf').some((each) => each.id !== one.id && each.slug === one.slug)) return 'taken'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(one.day)) return 'day'
  if (!one.on) return
  const docs = Object.values(one.docs).flatMap((id) => here.one('doc', id) ?? []).filter((doc) => !doc.bin)
  if (!docs.some((doc) => doc.title.trim())) return 'docs'
  return docs.some((doc) => aboveOf(here, doc).some((each) => each.only)) ? 'only' : undefined
}
function aboveOf(here: World, doc: Doc): Doc[] { const out = [doc], been = new Set([doc.id]); for (let at = here.one('doc', doc.parent ?? undefined); at && !been.has(at.id); at = here.one('doc', at.parent ?? undefined)) { been.add(at.id); out.push(at) } return out }
/** It is called something else now: its old address goes on working. */
export const renamed = (was: string, now: string, base = '/s'): Pick<Moved, 'from' | 'to'> => ({ from: `${base}/${leafPath(was)}`, to: `${base}/${leafPath(now)}` })
