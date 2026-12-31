// origin: siso build. One press puts right what is wrong with a page of the shop. Everything it does is one step, and undo takes it back.
import type { Box } from '../base/box.ts'
import { newId, type Heading, type Lang, type Leaf, type Moved } from '../base/model.ts'
import { putVersion, refOf, type Parcel } from '../goods-pics/pics.ts'
import type { Shopfront } from '../shop/settings.ts'
import { shopsOf } from '../shop/shops.ts'
import { setValue } from '../fields/values.ts'
import { renamed, worded, wrongLeaf, type LeafStop } from './leaf.ts'
import { straight } from './moved.ts'
import { ownTitle, plainAbout, titleOf, type Page, type Stand, type Wrong } from './pages.ts'

/** What a press would write, so it can be read before. Nothing: somebody has to write it themselves. */
export function offerFor(stand: Stand, page: Page, wrong: Wrong): string | undefined {
  const thing = page.id.startsWith('p:') ? stand.goods.byId.get(page.id.slice(2)) : undefined, shelf = thing && stand.goods.groupBy.get(thing.group)?.name
  if (wrong.is === 'about') return thing ? plainAbout(thing, shelf) || undefined : undefined
  if (wrong.is === 'title') return thing ? ownTitle(thing, stand.goods.products, shelf) : undefined
  if (wrong.is === 'words') return wrong.says
  if (wrong.is === 'out') return insteadOf(stand, wrong)?.name
}
/** What else may stand on that spot and can be had. */
function insteadOf({ set, goods }: Stand, wrong: Extract<Wrong, { is: 'out' }>): { row: string; name: string } | undefined {
  const scene = set.scenes?.find((one) => one.id === wrong.scene), all = scene?.sets?.[0]?.with ?? {}, taken = new Set(Object.values(all))
  for (const { row } of scene?.spots.find((one) => one.id === wrong.spot)?.things ?? []) { const one = goods.of.get(row), its = one?.variants.find((each) => each.id === row); if (one && its && its.state !== 'out' && !taken.has(row)) return { row, name: [one.name, its.label].filter(Boolean).join(', ') } }
}
export function heading(box: Box, id: string, part: Partial<Pick<Heading, 'title' | 'about'>>, now = Date.now()): void {
  const had = box.one('heading', id); if (had) box.patch('heading', id, { ...part, at: now }); else box.put('heading', { id, ...part, by: box.me, at: now })
}
/** Yes: it is done. No: it takes a person, or a browser that draws the picture again (`use-found.ts`). */
export function mend(box: Box, stand: Stand, page: Page, wrong: Wrong): boolean {
  const offer = offerFor(stand, page, wrong), { lang } = stand
  if (wrong.is === 'about' && offer) {
    const row = box.one('row', page.id.slice(2)), field = row && box.one('table', row.table)?.sell?.words
    if (row && field) setValue(box, row, field, offer); else heading(box, page.id, { about: { [lang]: offer } })
    return true
  }
  if (wrong.is === 'title' && offer) { heading(box, page.id, { title: { ...stand.headings.get(page.id)?.title, [lang]: offer } }); return true }
  if (wrong.is === 'words') { const doc = box.one('doc', wrong.doc); if (!doc) return false; box.patch('doc', doc.id, { body: worded(doc.body, wrong.block, wrong.says), at: Date.now() }); return true }
  if (wrong.is === 'alone') { box.patch('leaf', page.id.slice(2), { foot: true }); return true }
  if (wrong.is === 'out') {
    const next = insteadOf(stand, wrong)?.row, shop: Shopfront = box.one('site', stand.site.id)?.shop ?? {}
    box.patch('site', stand.site.id, { shop: { ...shop, scenes: shop.scenes?.map((scene) => (scene.id !== wrong.scene ? scene : { ...scene, sets: scene.sets?.map((one, n) => { if (n) return one; const { [wrong.spot]: _, ...rest } = one.with; return { ...one, with: next ? { ...rest, [wrong.spot]: next } : rest } }) })) } })
    return true
  }
  return false
}
/** A lighter copy of a picture stands wherever the heavy one did: with the things, on the pages of words, at the top of the shop. */
export function lighter(box: Box, ref: string, copy: Parcel, may: (row: string, field: string) => boolean): void {
  const was = ref.startsWith('kept:') ? box.one('file', ref.slice(5)) : undefined, to = `kept:${copy.id}`
  box.together(() => {
    if (was) putVersion(box, was, copy, (row, field) => may(row.id, field)); else box.put('file', { ...copy, folder: null, by: box.me, at: Date.now() })
    const from = was ? refOf(was) : ref
    for (const row of box.all('row')) { const field = box.one('table', row.table)?.sell?.picture, has = field ? [row.values[field] ?? []].flat().map(String) : []; if (field && has.includes(from) && may(row.id, field)) { const next = has.map((one) => (one === from ? to : one)); setValue(box, row, field, next.length > 1 ? next : next[0]) } }
    for (const leaf of box.all('leaf')) for (const id of Object.values(leaf.docs)) { const doc = box.one('doc', id), body = doc && JSON.stringify(doc.body); if (doc && body?.includes(JSON.stringify(from))) box.patch('doc', doc.id, { body: JSON.parse(body.replaceAll(JSON.stringify(from), JSON.stringify(to))) as unknown[] }) }
    for (const site of shopsOf(box)) { const { shop } = site; if (shop && (shop.cover === from || shop.scenes?.some((one) => one.picture === from))) box.patch('site', site.id, { shop: { ...shop, ...(shop.cover === from ? { cover: to } : {}), ...(shop.scenes ? { scenes: shop.scenes.map((one) => (one.picture === from ? { ...one, picture: to } : one)) } : {}) } }) }
  })
}
/** An old address from now on leads there, and what led to it goes straight on. */
export function lead(box: Box, { from, to }: Pick<Moved, 'from' | 'to'>, now = Date.now()): Moved {
  return box.together(() => { for (const one of straight(box.all('moved'), { from, to })) box.patch('moved', one.id, { to: one.to }); return box.put('moved', { id: newId(), from, to, by: box.me, at: now }) })
}
/** Into the shop, out of it, or under another address: the old one goes on working once somebody can have it. */
export function setLeaf(box: Box, id: string, part: Partial<Leaf>, now = Date.now()): LeafStop | undefined {
  const was = box.one('leaf', id); if (!was) return 'docs'
  const next = { ...was, ...part, at: now }, stop = wrongLeaf(box, next); if (stop) return stop
  box.together(() => {
    box.patch('leaf', id, { ...part, at: now })
    if (was.on && next.on && was.slug !== next.slug) {
      const { from, to } = renamed(was.slug, next.slug), back = box.all('moved').find((one) => one.from === to); if (back) box.drop('moved', back.id)
      if (!box.all('moved').some((one) => one.from === from)) lead(box, { from, to }, now)
    }
  })
}
export const titleHere = (stand: Stand, page: Page, lang: Lang = stand.lang) => titleOf(stand.headings.get(page.id), lang, page.name)
