// origin: siso build. Which shop stands in front: the big one with its shelves, or a brand's own in one of its looks; and what a brand's front is made of.
import { useHouse } from '../base/box.ts'
import { FIRST_DEAL, firstPlan } from '../shop-brand/begin.ts'
import type { Front, Section, SectionKind } from '../shop-brand/front.ts'
import { PLAN } from '../shop-brand/rewards.ts'
import { JARS } from '../shop/perks.ts'
import type { LookId } from '../shop-brand/looks.ts'
import { Age, Dress, Looks, Sections, Text } from '../shop-brand/sections.tsx'
import { reword, sayOf } from '../shop-brand/front.ts'
import type { Tab } from './desk.tsx'
import { asksOf } from './ask-of.tsx'
import { Before } from './draft.tsx'
import { Fill } from './fill.tsx'
import { firstFront } from './first.ts'
import { Part } from './parts.tsx'
import { useSay } from './say.ts'

/** The front that is worn now, when it is a brand's. */
export const ownOf = (shop: Tab['site']['shop']): Front | undefined => (shop?.brand?.on ? shop.brand.front : undefined)
export function Which({ site, set, house, goods, onSee }: Tab) {
  const t = useSay(), { lang: ui } = useHouse(), shop = site.shop ?? {}, front = ownOf(shop)
  const pick = (look: LookId) => { const { mode: _, accent: __, ...was } = shop.brand?.front ?? firstFront(look, house, shop, goods); set({ brand: { on: true, front: shop.brand?.front.look === look ? shop.brand.front : { ...was, look } } }); onSee('') }
  return <Part title={t.which} line={front ? t.brandWhy : t.bigWhy}><Looks {...(front ? { front } : {})} ui={ui} onPick={pick}>
    <button type="button" aria-pressed={!front} onClick={() => { if (shop.brand) set({ brand: { ...shop.brand, on: false } }); onSee('') }}><i aria-hidden="true" className="ws-shopd-big"><u /><u /><u /><u /></i><b>{t.big}</b></button></Looks>
    {front ? <Dress front={front} ui={ui} write={(next) => set({ brand: { on: true, front: next } })} /> : null}</Part>
}
export function OwnLook(tab: Tab) {
  const { lang: ui } = useHouse(), front = ownOf(tab.site.shop)
  return <><Which {...tab} />{front ? <section className="ws-shopd-part"><Age front={front} ui={ui} write={(next) => tab.set({ brand: { on: true, front: next } })} /></section> : null}</>
}
export const Past = ({ site }: Tab) => <Before site={site} />
/** The first page of a brand's front, and the page of one thing: section by section. */
export function OwnFront({ site, set, lang, goods, house, onSee, onSpot }: Tab) {
  const t = useSay(), { lang: ui } = useHouse(), front = ownOf(site.shop)!, write = (said: Front) => { const jars = (list: Section[], was: Section[]) => list.map((one) => (one.kind === 'play' && !one.way && !was.some((each) => each.id === one.id) ? { ...one, way: JARS } : one)), next = { ...said, home: jars(said.home, front.home), item: said.item }, has = (kind: SectionKind) => next.home.some((one) => one.kind === kind) || next.item.some((one) => one.kind === kind); set({ brand: { on: true, front: { ...next, ...(has('bundle') && !next.deal ? { deal: FIRST_DEAL } : {}), ...(has('quiz') && !front.home.some((one) => one.kind === 'quiz') && !next.ask?.length ? { ask: asksOf(goods, lang, house.currency) } : {}), ...(has('rewards') && !next.plan || has('play') && !next.plan?.game ? { plan: { ...(next.plan ?? firstPlan(house.currency)), ...(has('play') ? { game: PLAN.game! } : {}) } } : {}) } } }) }, first = goods.products.find((one) => one.state === 'in' && one.photos.length) ?? goods.products[0]
  return <>
    <Sections front={front} lang={lang} ui={ui} write={write} see={onSpot} never={['letter']} onWhere={(where) => onSee(where === 'home' || !first ? '' : `products/${first.slug}/${encodeURIComponent(first.id)}`)}
      more={(of, put) => <Fill of={of} front={front} lang={lang} goods={goods} currency={house.currency} t={t} put={put} write={write} />} />
    <Part title={t.frontWords}><div className="ws-shopd-fill">
      <label><span>{t.name}</span><Text value={front.name} onKeep={(name) => { if (name.trim()) write({ ...front, name: name.trim() }) }} /></label>
      <label><span>{t.notice}</span><Text rows={2} value={(front.notice ?? []).map((one) => sayOf(one, lang)).join('\n')} onKeep={(text) => { const all = text.split('\n').map((one) => one.trim()).filter(Boolean).slice(0, 5); write({ ...front, notice: all.length ? all.map((one, n) => reword(front.notice?.[n], lang, one)) : undefined }) }} /></label>
      <label><span>{t.line}</span><Text rows={2} value={sayOf(front.foot.line, lang)} onKeep={(text) => write({ ...front, foot: { ...front.foot, line: text.trim() ? reword(front.foot.line, lang, text) : undefined } })} /></label>
      <label><span>{t.small}</span><Text rows={2} value={sayOf(front.foot.small, lang)} onKeep={(text) => write({ ...front, foot: { ...front.foot, small: text.trim() ? reword(front.foot.small, lang, text) : undefined } })} /></label></div></Part>
  </>
}
