// origin: own build. A card cut from paper. It is a plain picture until somebody looks at it, then its layers stand apart and move with them.
import { useRef, type CSSProperties, type PointerEvent, type ReactElement, type ReactNode } from 'react'
import { CARD_PICTURES, type CardArt, type CardPicture } from './cards.ts'
import { useWaking } from './use-waking.ts'
import './living.css'

export interface LivingProps {
  name: CardPicture
  /** Moves by itself: for the one card everybody looks at. Others wait for a pointer. */
  self?: boolean
  /** What it shows; left out where the words stand on the card. */
  label?: string
  /** What it has earned: a thin edge that catches the light. */
  metal?: 'bronze' | 'silver' | 'gold'
  className?: string
  /** What stands on the calm paper at its foot. */
  children?: ReactNode
}
export function Living({ name, self = false, label, metal, className, children }: LivingProps): ReactElement {
  const at = useRef<HTMLSpanElement>(null), art: CardArt = CARD_PICTURES[name], { up, rest } = useWaking(at, art, self)
  const mouse = (e: PointerEvent, go: () => void) => { if (!self && e.pointerType === 'mouse') go() }
  return <span className={['lv', className].filter(Boolean).join(' ')} data-card={name} data-square={art.square} data-metal={metal} style={{ '--lv-paper': art.paper, '--lv-ink': art.ink, '--lv-shade': art.shade ?? 0 } as CSSProperties} role={label ? 'img' : undefined} aria-label={label} onPointerEnter={(e) => mouse(e, () => up(false))} onPointerLeave={(e) => mouse(e, rest)}>
    <span className="lv-picture" ref={at}><img src={art.scene} alt="" loading="lazy" decoding="async" draggable={false} /></span>
    {children ? <span className="lv-foot">{children}</span> : null}
  </span>
}
