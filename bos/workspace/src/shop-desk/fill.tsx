// origin: siso build. What else a section of a brand's front holds: its picture, the things in it, a price for several, and what points bring.
import { ArrowUp, Plus } from 'lucide-react'
import { Select, Switch } from '@siso-blocks/bos/ui'
import type { Lang } from '../base/model.ts'
import { FIRST_DEAL, firstPlan } from '../shop-brand/begin.ts'
import { plainDeal, type Deal } from '../shop-brand/deals.ts'
import { reword, sayOf, type Front, type Item, type Section, type SectionKind } from '../shop-brand/front.ts'
import { plainPlan, type Plan } from '../shop-brand/rewards.ts'
import { Text } from '../shop-brand/sections.tsx'
import type { Goods } from '../shop/goods.ts'
import { AskOf } from './ask-of.tsx'
import { GameOf } from './game-of.tsx'
import { Away, Photo, Price, Whole } from './parts.tsx'
import { PickPicture } from './pictures.tsx'
import type { Says } from './say.ts'

const SHOT: SectionKind[] = ['hero', 'feature', 'numbers', 'closer', 'outfit', 'last'], ITEMS: SectionKind[] = ['answers', 'why', 'steps', 'proof', 'numbers', 'closer', 'story', 'press', 'said', 'rooms', 'questions'], GOODS: SectionKind[] = ['range', 'outfit', 'bundle'], PLAIN: SectionKind[] = ['numbers', 'press', 'said']

interface Given { of: Section; front: Front; lang: Lang; goods: Goods; currency: string; t: Says; put: (part: Partial<Omit<Section, 'id' | 'kind'>>) => void; write: (front: Front) => void }
export function Fill({ of, front, lang, goods, currency, t, put, write }: Given) {
  const items = of.items ?? [], set = (at: number, part: Partial<Item>) => put({ items: items.map((one, n) => (n === at ? { ...one, ...part } : one)) }), has = ITEMS.includes(of.kind)
  return <div className="ws-shopd-fill">
    {SHOT.includes(of.kind) ? <div className="ws-shopd-field"><span>{t.picture}</span><div className="ws-shopd-photo">{of.shot ? <Photo of={of.shot.src} /> : null}<PickPicture label={t.picture} value={of.shot?.src} onPick={(src) => put({ shot: { src, ...(of.shot?.alt ? { alt: of.shot.alt } : {}) } })} />{of.shot ? <Away label={`${t.out}: ${t.picture}`} onClick={() => put({ shot: undefined })} /> : null}</div></div> : null}
    {of.links?.map((one, n) => <label key={n}><span>{t.buttons}</span><Text value={sayOf(one.say, lang)} onKeep={(text) => put({ links: of.links!.map((each, k) => (k === n ? { ...each, say: reword(each.say, lang, text) } : each)) })} /></label>)}
    {GOODS.includes(of.kind) ? <Chosen all={goods} value={of.goods} t={t} onKeep={(rows) => put({ goods: rows })} /> : null}
    {has ? <div className="ws-shopd-field"><span>{t.inside}</span><ol className="ws-shopd-items">{items.map((one, n) => <li key={n}>
      <label><span>{of.kind === 'press' ? t.by_ : t.title}</span><Text value={sayOf(one.title, lang)} onKeep={(text) => set(n, { title: reword(one.title, lang, text) })} /></label><label><span>{t.say}</span><Text rows={2} value={sayOf(one.say, lang)} onKeep={(text) => set(n, { say: text.trim() ? reword(one.say, lang, text) : undefined })} /></label>
      {of.kind === 'said' ? <><label><span>{t.by_}</span><Text value={one.by ?? ''} onKeep={(by) => set(n, { by: by.trim() || undefined })} /></label><Whole label={t.stars} least={1} most={5} value={one.stars} onKeep={(stars) => set(n, { stars })} /></> : null}
      {of.kind === 'closer' ? <div className="ws-shopd-pair"><Whole label={`${t.across}, %`} most={100} value={one.x} onKeep={(x) => set(n, { x })} /><Whole label={`${t.down_}, %`} most={100} value={one.y} onKeep={(y) => set(n, { y })} /></div> : null}
      {of.kind === 'proof' ? <Switch label={t.not} checked={!!one.not} onCheckedChange={(not) => set(n, { not: not || undefined })} /> : null}
      {of.kind === 'rooms' ? <label><span>{t.product}</span><Select value={one.good ?? ''} onChange={(event) => set(n, { good: event.target.value || undefined })}><option value="">{t.noProduct}</option>{goods.products.map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</Select></label> : null}
      {of.kind === 'rooms' || of.kind === 'steps' ? <div className="ws-shopd-photo">{one.shot ? <Photo of={one.shot.src} /> : null}<PickPicture label={t.picture} value={one.shot?.src} onPick={(src) => set(n, { shot: { src } })} /></div> : null}
      <span className="ws-shopd-order">{n ? <button type="button" className="ws-quiet" aria-label={`↑ ${sayOf(one.title, lang)}`} onClick={() => put({ items: items.toSpliced(n, 1).toSpliced(n - 1, 0, one) })}><ArrowUp aria-hidden="true" /></button> : null}<Away label={`${t.out}: ${sayOf(one.title, lang)}`} onClick={() => put({ items: items.toSpliced(n, 1) })} /></span></li>)}</ol>
      <button type="button" className="ws-quiet" onClick={() => put({ items: [...items, { title: { [lang]: PLAIN.includes(of.kind) ? '' : t.title }, ...(of.kind === 'closer' ? { x: 50, y: 50 } : {}) }] })}><Plus aria-hidden="true" />{t.addOne}</button></div> : null}
    {of.kind === 'bundle' ? <DealOf deal={front.deal} t={t} onKeep={(deal) => write({ ...front, deal })} /> : null}
    {of.kind === 'play' ? <GameOf of={of} front={front} t={t} write={write} /> : null}
    {of.kind === 'quiz' ? <AskOf front={front} lang={lang} goods={goods} currency={currency} t={t} write={write} /> : null}
    {of.kind === 'rewards' ? <PlanOf plan={front.plan} lang={lang} currency={currency} t={t} onKeep={(plan) => write({ ...front, plan })} /> : null}
  </div>
}
/** All of them, or those that are ticked, in the order they were. */
function Chosen({ all, value, t, onKeep }: { all: Goods; value: string[] | undefined; t: Says; onKeep: (rows: string[] | undefined) => void }) {
  const own = (one: Goods['products'][number]) => value?.find((id) => id === one.id || one.variants.some((each) => each.id === id))
  return <div className="ws-shopd-field"><span>{t.goods}</span><div className="ws-layers" role="group" aria-label={t.goods}><button type="button" aria-pressed={!value} onClick={() => onKeep(undefined)}>{t.everything}</button><button type="button" aria-pressed={!!value} onClick={() => onKeep(value ?? all.products.slice(0, 4).map((one) => one.id))}>{t.chosen}</button></div>
    {value ? <ul className="ws-shopd-ticks">{all.products.slice(0, 200).map((one) => { const on = own(one); return <li key={one.id}><label><input type="checkbox" checked={!!on} onChange={() => onKeep(on ? value.filter((id) => id !== on) : [...value, one.id])} /><Photo of={one.photos[0]} /><span>{one.name}</span></label></li> })}</ul> : null}</div>
}
function DealOf({ deal, t, onKeep }: { deal: Deal | undefined; t: Says; onKeep: (deal: Deal) => void }) {
  const now = deal ?? FIRST_DEAL, set = (next: Deal) => onKeep(plainDeal(next)), pack = (at: number, part: Partial<Deal['packs'][number]>) => set({ ...now, packs: now.packs.map((one, n) => (n === at ? { ...one, ...part } : one)) }), last = now.packs.at(-1)
  return <div className="ws-shopd-field"><span>{t.packs}</span><ul className="ws-shopd-rows">{now.packs.map((one, n) => <li key={one.many}><Whole label={t.many} least={1} most={99} value={one.many} onKeep={(many) => many && pack(n, { many })} /><Whole label={t.off} most={90} value={one.off} onKeep={(off) => pack(n, { off: off ?? 0 })} />{now.packs.length > 1 ? <Away label={`${t.out}: ${one.many}`} onClick={() => set({ ...now, packs: now.packs.toSpliced(n, 1) })} /> : null}</li>)}</ul>
    <button type="button" className="ws-quiet" onClick={() => set({ ...now, packs: [...now.packs, { many: (last?.many ?? 0) + 3, off: Math.min(90, (last?.off ?? 0) + 5) }] })}><Plus aria-hidden="true" />{deal ? t.addPack : t.addOne}</button>
    <Switch label={t.again} checked={!!now.again} onCheckedChange={(on) => set({ packs: now.packs, ...(on ? { again: { weeks: [4, 8], off: 5 } } : {}) })} />
    {now.again ? <div className="ws-shopd-pair"><label><span>{t.weeks}</span><Text value={now.again.weeks.join(', ')} onKeep={(text) => { const weeks = text.split(/\D+/).map(Number).filter((n) => n > 0 && n <= 52); if (weeks.length) set({ ...now, again: { ...now.again!, weeks } }) }} /></label><Whole label={t.againOff} most={90} value={now.again.off} onKeep={(off) => set({ ...now, again: { ...now.again!, off: off ?? 0 } })} /></div> : null}</div>
}
function PlanOf({ plan, lang, currency, t, onKeep }: { plan: Plan | undefined; lang: Lang; currency: string; t: Says; onKeep: (plan: Plan) => void }) {
  const now = plan ?? firstPlan(currency), set = (next: Plan) => onKeep(plainPlan(next)), gift = (at: number, part: Partial<Plan['gifts'][number]>) => set({ ...now, gifts: now.gifts.map((one, n) => (n === at ? { ...one, ...part } : one)) })
  return <div className="ws-shopd-field"><Price label={t.per} currency={currency} value={now.per} onKeep={(per) => per && set({ ...now, per })} /><span>{t.gifts}</span><ul className="ws-shopd-items">{now.gifts.map((one, n) => <li key={one.id}><label><span>{t.name}</span><Text value={sayOf(one.name, lang)} onKeep={(text) => gift(n, { name: reword(one.name, lang, text) })} /></label><div className="ws-shopd-pair"><Whole label={t.points} least={1} most={1_000_000} value={one.points} onKeep={(points) => points && gift(n, { points })} /><Price label={t.money} currency={currency} value={one.off} onKeep={(off) => gift(n, { off })} /></div><Away label={`${t.out}: ${sayOf(one.name, lang)}`} onClick={() => set({ ...now, gifts: now.gifts.toSpliced(n, 1) })} /></li>)}</ul>
    <button type="button" className="ws-quiet" onClick={() => set({ ...now, gifts: [...now.gifts, { ...firstPlan(currency).gifts[0]!, id: `g${Date.now().toString(36)}`, points: 100 * (now.gifts.length + 1) }] })}><Plus aria-hidden="true" />{plan ? t.addGift : t.addOne}</button><p className="ws-shopd-none">{t.cardWhy}</p></div>
}
