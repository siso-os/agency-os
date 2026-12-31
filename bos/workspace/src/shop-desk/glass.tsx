// origin: siso build. The shop in a pane of its own, as wide as a desk or a phone, and which of its pages stands in it.
import { useRef } from 'react'
import { Monitor, Smartphone } from 'lucide-react'
import { useScale } from '../doors/use-window.ts'
import type { Goods } from '../shop/goods.ts'
import { useSay } from './say.ts'
import { useView, type View } from './use-view.ts'

export function Glass({ title, ...view }: View & { title: string }) { const frame = useRef<HTMLIFrameElement>(null), pane = useRef<HTMLDivElement>(null); useScale(pane, 1280); useView(frame, view); return <div ref={pane}><iframe ref={frame} title={title} /></div> }
export const oneOf = (goods: Goods) => { const one = goods.products.find((each) => each.state === 'in' && each.photos.length) ?? goods.products[0]; return one && `products/${one.slug}/${encodeURIComponent(one.id)}` }
/** Which page, and how wide. A page somebody went to by a link of the shop is none of these, and none is marked. */
export function Sizes({ narrow, onNarrow, hide, to, goods, onTo }: { narrow: boolean; onNarrow: (narrow: boolean) => void; hide?: boolean; to: string; goods: Goods; onTo: (to: string) => void }) {
  const t = useSay(), thing = oneOf(goods), pages = [['', t.first], ...(thing ? [[thing, t.thing], ['cart', t.basket], ['checkout', t.checkout]] : [])] as [string, string][]
  return <div className="ws-shopd-pages"><div className="ws-layers" role="group" aria-label={t.page}>{pages.map(([id, name]) => <button key={id} type="button" aria-pressed={to.split('?')[0] === id} onClick={() => onTo(id)}>{name}</button>)}</div>
    {hide ? null : <div className="ws-layers" role="group" aria-label={t.wide}><button type="button" aria-label={t.wide} title={t.wide} aria-pressed={!narrow} onClick={() => onNarrow(false)}><Monitor aria-hidden="true" /></button><button type="button" aria-label={t.phone} title={t.phone} aria-pressed={narrow} onClick={() => onNarrow(true)}><Smartphone aria-hidden="true" /></button></div>}</div>
}
