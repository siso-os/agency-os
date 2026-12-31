// origin: siso build. The pages of the shop that are not the brand's own (the basket, the lists, the way to the end, an order) in the look of its front: the brand's
// bar and foot stand round them, and the colours, letters and corners the big shop reads (`shop.css`) are those of the look.
import type { CSSProperties, ReactNode } from 'react'
import { linked, type Front } from './front.ts'
import { coloursOf, dress, LOOKS } from './looks.ts'
import { Count, Foot, Top } from './parts/frame.tsx'
import { onOf, ShopHere, type Shop } from './shop.ts'

export const modeOf = (front: Front) => front.mode ?? LOOKS[front.look].mode
/** What a house's look says, said by the brand's instead. */
export function wear(front: Front): Record<string, string> {
  const c = coloursOf(front.look, front.mode, front.accent), { letters } = LOOKS[front.look]
  return {
    '--sys-surface': c.card, '--sys-canvas': c.paper, '--sys-surface-sunken': c.tile, '--sys-ink': c.ink, '--sys-ink-muted': c.mute, '--sys-line': c.line, '--sys-line-strong': c.edge,
    '--sys-action': c.accent, '--sys-ink-on-action': c.onAccent, '--sys-action-ink': c.mark, '--sys-action-mark': c.mark, '--sys-action-tint': `color-mix(in srgb, ${c.accent} 13%, ${c.card})`, '--sys-crit': c.bad, '--sys-crit-ink': c.bad,
    '--sys-font-body': letters.face!, '--sys-font-display': letters.display!, '--shop-deep': `color-mix(in oklab, ${c.accent}, ${c.night} 45%)`, '--shop-cream': '#ffffff', '--shop-r-control': '12px', '--shop-r-card': letters.round!, '--hd-h': '76px',
  }
}
export const worn = (front: Front): string => Object.entries(wear(front)).map(([name, value]) => `${name}:${value}`).join(';')

/** The bar and the foot of the brand round a page of the shop. `bare`: on the way to the end there is nothing to wander off to. */
export function Framed({ shop, bare, children }: { shop: Shop; bare?: boolean; children: ReactNode }) {
  const whole = linked(shop.front), { notice: _, ...calm } = whole, front: Front = bare ? { ...calm, menu: [], foot: { ...whole.foot, columns: [], social: [] } } : whole, on = onOf({ ...shop, front }, '-')
  const Part = ({ children: part }: { children: ReactNode }) => <div className="br" data-worn data-look={front.look} data-mode={modeOf(front)} lang={shop.lang} style={dress(front.look, front.mode, front.accent) as CSSProperties}>{part}</div>
  return <ShopHere value={on}><Part><Top /></Part><main id="br-main" tabIndex={-1} className="outline-none">{children}</main><Part><Foot /></Part></ShopHere>
}
/** How many are in the bag, as the brand's bar says it. */
export const CountHere = ({ shop }: { shop: Shop }) => <ShopHere value={onOf(shop)}><Count /></ShopHere>
