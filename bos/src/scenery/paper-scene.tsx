// origin: own build. The scene of a paper card without its calm foot, in a room that keeps its size: beside the words of a page that has nothing yet, or at the end of a list that is done.
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { CARD_PICTURES, type CardArt, type CardPicture } from './cards.ts'
import { Living } from './living.tsx'
import './paper-scene.css'

export interface PaperSceneProps {
  name: CardPicture
  /** `small`: a stamp beside one line of words. */
  small?: boolean
  className?: string
}
/** Decoration only: the words beside it say it all. It moves while it is on the screen, and not for who asked for less movement. */
export function PaperScene({ name, small, className }: PaperSceneProps): ReactElement {
  const room = useRef<HTMLSpanElement>(null), [seen, see] = useState(false), art: CardArt = CARD_PICTURES[name]
  useEffect(() => {
    if (!room.current || !globalThis.IntersectionObserver) { see(true); return }
    const watch = new IntersectionObserver(([entry]) => see(!!entry?.isIntersecting))
    watch.observe(room.current)
    return () => watch.disconnect()
  }, [])
  return <span className={['lv-scene', className].filter(Boolean).join(' ')} data-square={art.square} data-small={small || undefined} aria-hidden="true" ref={room}>{seen && <Living name={name} self />}</span>
}
