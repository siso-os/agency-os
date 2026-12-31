// origin: own build. Any picture that has its depth beside it, in a box of the picture's own shape: flat until it is awake, then its layers stand apart.
import { useEffect, useMemo, useRef, type ReactElement } from 'react'
import { useWaking } from './use-waking.ts'
import './living.css'

export interface LivingPictureProps {
  scene: string
  /** The same picture in greys, near is white. */
  depth: string
  /** Follows the pointer over it. Whoever holds the picture says when: a room under the mouse, a link that has the focus. */
  awake?: boolean
  /** Moves by itself until a pointer comes. */
  sway?: boolean
  /** How far its layers part: 1 for something the size of a card, about a quarter for a scene as wide as the page. */
  deep?: number
  className?: string
}
export function LivingPicture({ scene, depth, awake = false, sway = false, deep = 1, className }: LivingPictureProps): ReactElement {
  const at = useRef<HTMLSpanElement>(null), { up, rest } = useWaking(at, useMemo(() => ({ scene, depth }), [scene, depth]), false, deep)
  useEffect(() => { if (awake || sway) up(sway); else rest() }, [awake, sway, up, rest])
  return <span className={['lv-picture', className].filter(Boolean).join(' ')} ref={at}><img src={scene} alt="" loading="lazy" decoding="async" draggable={false} /></span>
}
