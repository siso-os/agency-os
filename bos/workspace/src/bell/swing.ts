// origin: siso build. The bell swings once when a question comes that was not there before: never for one that comes back, and never on arrival.
import { useEffect, useRef } from 'react'
import type { Need } from '../needs.ts'

export const HUNG = { transformOrigin: '50% 10%' }
/** Up on one side, down past the middle, and to rest. */
const SWING = [0, 14, -10, 5, -2, 0].map((deg) => ({ rotate: `${deg}deg` }))
export function useSwing(needs: readonly Need[], coming: boolean) {
  const bell = useRef<SVGSVGElement>(null), known = useRef<Set<string>>(null)
  useEffect(() => {
    if (coming) return
    const had = known.current; known.current = new Set([...(had ?? []), ...needs.map((one) => one.id)])
    if (had && needs.some((one) => !had.has(one.id)) && !matchMedia('(prefers-reduced-motion: reduce)').matches) bell.current?.animate?.(SWING, { duration: 520, easing: 'ease-in-out' })
  }, [needs, coming])
  return bell
}
