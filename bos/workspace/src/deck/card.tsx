// uihub: agency-os Friday cards
// origin: own build. One helper as a card cut from paper. It lies with its door side up until it is turned, and earns a metal edge by working.
import type { PointerEvent, ReactNode } from 'react'
import { Living, isCardPicture } from '@siso-blocks/bos/cards'
import './card.css'

export interface HelperCardProps {
  /** The helper: its picture has the same name. */
  id: string
  name: string
  /** One short line under the name. */
  line?: ReactNode
  finish?: 'plain' | 'bronze' | 'silver' | 'gold'
  /** On the table, where it can be turned: door side up or not. Left out, the card has no other side. */
  closed?: boolean
  /** The one card everybody looks at: it moves by itself. */
  self?: boolean
}
const still = () => (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true)
function lean(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || still()) return
  const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5
  e.currentTarget.style.setProperty('--lean', `rotateX(${-y * 10}deg) rotateY(${x * 10}deg)`); e.currentTarget.style.setProperty('--shine', `${50 + x * 90}%`)
}
const level = (e: PointerEvent<HTMLElement>) => { e.currentTarget.style.removeProperty('--lean'); e.currentTarget.style.removeProperty('--shine') }

export function HelperCard({ id, name, line, finish = 'plain', closed, self = false }: HelperCardProps) {
  return <span className="fd-card" data-closed={closed || undefined} onPointerMove={lean} onPointerLeave={level}>
    <span className="fd-flip">
      {closed ? null : <Living name={isCardPicture(id) ? id : 'back'} self={self} metal={finish === 'plain' ? undefined : finish}><strong>{name}</strong>{line ? <small>{line}</small> : null}</Living>}
      {closed === undefined ? null : <span className="fd-back"><Living name="back" /></span>}
    </span>
  </span>
}
/** A helper nobody has met yet: only its door. */
export function ClosedDoor() { return <span className="fd-card fd-unmet" aria-hidden="true"><Living name="back" /></span> }
