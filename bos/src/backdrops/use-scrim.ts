// origin: siso build. The shade a picture needs under words, read from a picture the browser already held when the part was drawn.
import { useEffect, type RefObject } from 'react'
import { sampleImageScrim, type ScrimResult } from './scrim.ts'
import type { BackdropSide } from './types.ts'

export function useScrim(image: RefObject<HTMLImageElement | null>, url: string, [x, y]: [number, number], side: BackdropSide | undefined, read: (got: { url: string; result: ScrimResult }) => void) {
  useEffect(() => {
    const at = image.current
    if (!url || !at?.complete || !at.naturalWidth) return
    const result = sampleImageScrim(at, [x, y], side)
    if (result) read({ url, result })
  }, [image, url, x, y, side, read])
}
