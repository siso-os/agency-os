// origin: own build. When a paper card wakes and when it lies still again: one card at a time, and never after it has left the page.
import { useCallback, useEffect, useRef, type RefObject } from 'react'
import type { CardArt } from './cards.ts'

/** `self`: awake for as long as it is on the page. `up` and `rest` are for whoever points at it. */
export function useWaking(at: RefObject<HTMLElement | null>, art: Pick<CardArt, 'scene' | 'depth'>, self: boolean, deep = 1) {
  const sleep = useRef<(() => void) | undefined>(undefined), turn = useRef(0)
  const rest = useCallback(() => { turn.current += 1; sleep.current?.(); sleep.current = undefined }, [])
  const up = useCallback((sway: boolean) => {
    const { scene, depth } = art
    if (!depth) return
    rest()
    const mine = turn.current
    void import('./living.ts').then(({ wake }) => { if (at.current && mine === turn.current) sleep.current = wake(at.current, scene, depth, sway, deep) })
  }, [at, art, rest, deep])
  useEffect(() => { if (self) up(true); return rest }, [self, up, rest])
  return { up, rest }
}
