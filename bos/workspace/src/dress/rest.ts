// origin: siso build. A choice in the studio: rest on it and the whole page shows it, go on and the page is as it was, press and it is picked.
import { useEffect, useMemo, useRef, type FocusEvent, type PointerEvent } from 'react'
import { placeOf } from '@siso-blocks/bos/moments'
import { useBox } from '../base/box.ts'
import type { Tried } from '../base/trying.ts'
import { pick, show } from './moment.ts'

/** Passing over is not resting: a hand on its way to another one changes nothing. */
const REST = 90
export function useRest() {
  const box = useBox(), wait = useRef(0), shown = useRef(false)
  useEffect(() => () => { clearTimeout(wait.current); if (shown.current) show(box, null) }, [box])
  return useMemo(() => {
    const on = (part: Tried, after: number) => { clearTimeout(wait.current); wait.current = window.setTimeout(() => { shown.current = true; show(box, part) }, after) }
    const off = () => { clearTimeout(wait.current); if (!shown.current) return; shown.current = false; wait.current = window.setTimeout(() => { show(box, null) }, 30) }
    /** What goes round the button of this part. */
    const over = (part: Tried) => ({
      onPointerEnter: (event: PointerEvent) => { if (event.pointerType === 'mouse') on(part, REST) }, onPointerLeave: off,
      onFocus: (event: FocusEvent) => { if ((event.target as Element).matches(':focus-visible')) on(part, REST) }, onBlur: off,
    })
    const take = (part: Tried, event: Parameters<typeof placeOf>[0]) => { clearTimeout(wait.current); void pick(box, part, placeOf(event)); shown.current = false }
    return { over, take }
  }, [box])
}
