// origin: siso build. The front of the shop on the web as it is worn, and the one somebody is still working on. A draft is seen by nobody outside. It goes live
// whole, with one press, and what stood there before is kept, so it can be put back. Only what is worn goes with it: ways, places and money stay as they are.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import type { Lang, Site } from '../base/model.ts'
import { ABOUT, sayOf, type Front, type Section } from '../shop-brand/front.ts'
import { LOOKS } from '../shop-brand/looks.ts'
import { HOME, WORN, said, type Dress, type HomePart, type Shopfront, type Worn } from '../shop/settings.ts'

/** So many earlier fronts are kept. */
export const KEEPS = 6
const pickWorn = (set: Shopfront | undefined): Worn => Object.fromEntries(WORN.flatMap((key) => (set?.[key] === undefined ? [] : [[key, set[key]]])))
/** What is worn, with something of it changed. What is taken away is gone, not empty. */
export const wornPart = (was: Worn, part: Partial<Shopfront>): Worn => pickWorn({ ...was, ...part })
/** What is live. */
export const liveOf = (site: Site): Omit<Dress, 'by' | 'at'> => ({ shop: pickWorn(site.shop), ...(site.look ? { look: site.look } : {}), ...(site.mode ? { mode: site.mode } : {}) })
/** What is being worked on: the draft, or what is live while there is none. */
export const wornNow = (site: Site): Omit<Dress, 'by' | 'at'> => (site.next ? { shop: site.next.shop, ...(site.next.look ? { look: site.next.look } : {}), ...(site.next.mode ? { mode: site.next.mode } : {}) } : liveOf(site))
/** The shop with these clothes on, everything else as it is. */
export function dressed(site: Site, { shop, look, mode }: Omit<Dress, 'by' | 'at'>): Site {
  const rest = Object.fromEntries(Object.entries(site.shop ?? {}).filter(([key]) => !(WORN as readonly string[]).includes(key))) as Shopfront, { look: _look, mode: _mode, ...bare } = site
  return { ...bare, ...(look ? { look } : {}), ...(mode ? { mode } : {}), shop: { ...rest, ...shop } }
}
const isSame = (a: Omit<Dress, 'by' | 'at'>, z: Omit<Dress, 'by' | 'at'>) => same({ shop: a.shop, look: a.look, mode: a.mode }, { shop: z.shop, look: z.look, mode: z.mode })
/** Is there something that is not live yet? */
export const isDraft = (site: Site): boolean => !!site.next && !isSame(wornNow(site), liveOf(site))

/** Works on the draft. One that says the same as what is live is none. */
export function work(box: Box, id: string, edit: (now: Omit<Dress, 'by' | 'at'>) => Omit<Dress, 'by' | 'at'>, now = Date.now()): void {
  const site = box.one('site', id); if (!site) return
  const next = edit(wornNow(site))
  box.patch('site', id, { next: isSame(next, liveOf(site)) ? undefined : { ...next, by: box.me, at: now } })
}
const past = (site: Site, by: string, at: number): Dress[] => [{ ...liveOf(site), by, at }, ...(site.before ?? [])].slice(0, KEEPS)
/** The draft is what everybody sees from now on. */
export function goLive(box: Box, id: string, now = Date.now()): boolean {
  const site = box.one('site', id); if (!site || !isDraft(site)) return false
  box.put('site', { ...dressed(site, wornNow(site)), next: undefined, before: past(site, box.me, now) }); return true
}
/** As it was before: what stands there now is kept too, so this can be taken back as well. */
export function putBack(box: Box, id: string, at: number, now = Date.now()): boolean {
  const site = box.one('site', id), one = site?.before?.find((each) => each.at === at); if (!site || !one) return false
  box.put('site', { ...dressed(site, one), next: undefined, before: past({ ...site, before: site.before!.filter((each) => each.at !== at) }, box.me, now) }); return true
}
export const throwAway = (box: Box, id: string) => box.patch('site', id, { next: undefined })

const SAYS = {
  en: { front: 'The front is {name} now', big: 'the big shop', look: 'Colours', words: 'Words', cover: 'Picture', on: 'Shows {name}', off: 'Hides {name}', added: 'New: {name}', gone: 'Without {name}', order: 'Another order', said: 'Changed: {name}', deal: 'Price for several', plan: 'Rewards card', age: 'Question of age', frame: 'Name, menu and foot', rooms: 'Rooms' },
  vi: { front: 'Mặt tiền giờ là {name}', big: 'cửa hàng lớn', look: 'Màu sắc', words: 'Lời văn', cover: 'Hình', on: 'Hiện {name}', off: 'Ẩn {name}', added: 'Mới: {name}', gone: 'Bỏ {name}', order: 'Thứ tự khác', said: 'Đã sửa: {name}', deal: 'Giá mua nhiều', plan: 'Thẻ tích điểm', age: 'Câu hỏi tuổi', frame: 'Tên, danh mục và chân trang', rooms: 'Phòng mẫu' },
} as const
/** What a part of the big shop's first page is called. */
export const PART: Record<HomePart, Record<Lang, string>> = {
  top: { en: 'The big picture', vi: 'Hình lớn' }, seen: { en: 'What they looked at', vi: 'Món đã xem' }, banner: { en: 'Promises', vi: 'Lời hứa' }, tiles: { en: 'Shelves with pictures', vi: 'Kệ hàng có hình' },
  deals: { en: 'On sale', vi: 'Đang giảm giá' }, rooms: { en: 'Rooms to furnish', vi: 'Phòng tự bày' }, groups: { en: 'Shelf by shelf', vi: 'Từng kệ hàng' }, brands: { en: 'Makers', vi: 'Hãng' },
}
/** Every part of the first page, in its order, those nobody spoke of at the end. */
export const partsIn = (set: Worn): { id: HomePart; off?: boolean }[] => { const had = (set.home ?? []).filter((one) => HOME.includes(one.id)); return [...had, ...HOME.filter((id) => !had.some((one) => one.id === id)).map((id) => ({ id }))] }
function between<T extends { id: string }>(t: (typeof SAYS)[Lang], was: readonly T[], now: readonly T[], name: (one: T) => string, on: (one: T) => boolean, bare: (one: T) => unknown): string[] {
  const out: string[] = [], put = (words: string, one: T) => out.push(words.replace('{name}', name(one)))
  for (const one of now) { const had = was.find((each) => each.id === one.id); if (!had) put(t.added, one); else if (on(had) !== on(one)) put(on(one) ? t.on : t.off, one); else if (!same(bare(had), bare(one))) put(t.said, one) }
  for (const one of was) if (!now.some((each) => each.id === one.id)) put(t.gone, one)
  const order = (all: readonly T[], other: readonly T[]) => all.filter((one) => other.some((each) => each.id === one.id)).map((one) => one.id).join()
  if (order(was, now) !== order(now, was)) out.push(t.order)
  return out
}
/** What is different, in a few words each: for whoever says yes to it. */
/** What a front is called: the look of a brand's own, or the big shop. */
export const nameOf = (one: Omit<Dress, 'by' | 'at'>, lang: Lang): string => { const front = one.shop.brand?.on ? one.shop.brand.front : undefined; return front ? LOOKS[front.look].name[lang] : SAYS[lang].big }
export function differs(was: Omit<Dress, 'by' | 'at'>, now: Omit<Dress, 'by' | 'at'>, lang: Lang): string[] {
  const t = SAYS[lang], out: string[] = [], a = was.shop, z = now.shop, own = (one: Worn) => (one.brand?.on ? one.brand.front : undefined), before = own(a), after = own(z)
  const name = (front: Front | undefined) => (front ? LOOKS[front.look].name[lang] : t.big)
  if (!!before !== !!after || before?.look !== after?.look) out.push(t.front.replace('{name}', name(after)))
  if (after) {
    const had = before ?? a.brand?.front ?? after, section = (one: Section) => { const called = ABOUT[one.kind].name[lang], line = sayOf(one.title, lang).replace(/[*\n]/g, ' ').trim(); return line && line !== called ? `${called} “${line.slice(0, 40)}”` : called }
    if (had.look === after.look && (had.mode !== after.mode || had.accent !== after.accent)) out.push(t.look)
    for (const where of ['home', 'item'] as const) out.push(...between(t, had[where], after[where], section, (one) => one.on, ({ on: _, ...rest }) => rest))
    if (!same(had.deal, after.deal)) out.push(t.deal)
    if (!same(had.plan, after.plan)) out.push(t.plan)
    if (!same(had.gate, after.gate)) out.push(t.age)
    if (!same([had.name, had.logo, had.menu, had.foot, had.notice], [after.name, after.logo, after.menu, after.foot, after.notice])) out.push(t.frame)
  } else {
    if (was.look !== now.look || was.mode !== now.mode || a.bar !== z.bar || a.card !== z.card || a.across !== z.across) out.push(t.look)
    if (['tagline', 'title', 'line'].some((key) => !same(a[key as 'title'], z[key as 'title']))) { const line = said(z.title, lang); out.push(line && !same(a.title, z.title) ? `${t.words}: “${line.slice(0, 60)}”` : t.words) }
    if (a.cover !== z.cover) out.push(t.cover)
    if (!same(a.scenes, z.scenes)) out.push(t.rooms)
    out.push(...between(t, partsIn(a), partsIn(z), (one) => PART[one.id][lang], (one) => !one.off, () => 0))
  }
  return [...new Set(out)]
}
