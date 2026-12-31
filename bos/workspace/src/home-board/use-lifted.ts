// origin: siso build. The page while somebody arranges it: its cards are lifted and laid down again, and where the one in the hand will lie is marked.
import { useLayoutEffect, useState } from 'react'
import type { HomeBoardLayout } from './engine.ts'
import { cardsOf, glide, type Held } from './hands.ts'
import { boardNow, toTop } from './on-page.ts'

/** Lifts the cards while it is there. The mark is on the page itself, for the bar and the panel move with it. */
export function useLifted() {
  useLayoutEffect(() => {
    const root = document.documentElement, open = (event: AnimationEvent) => { if (event.animationName === 'ws-arr-lift') root.dataset.arranging = '' }
    glide(boardNow(), () => { root.dataset.arranging = 'opens'; toTop() }); addEventListener('animationend', open)
    return () => { removeEventListener('animationend', open); glide(boardNow(), () => { delete root.dataset.arranging; toTop() }) }
  }, [])
}
/** Where the card in the hand will lie, measured where the page has made room for it. */
export function useHole(board: HTMLElement | null, held: Held | null, draft: HomeBoardLayout | null) {
  const [hole, setHole] = useState<Record<'left' | 'top' | 'width' | 'height', number> | null>(null)
  useLayoutEffect(() => {
    const card = board && held?.how === 'move' && !held.away ? cardsOf(board).get(held.id) : undefined
    setHole(card ? { left: card.offsetLeft, top: card.offsetTop, width: card.offsetWidth, height: card.offsetHeight } : null)
  }, [board, held, draft])
  return hole
}
