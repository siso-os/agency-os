// origin: siso build. The light of the hour on the frame round a page that is still on its way, for the tab of Home. On the first page: nothing here draws a sky.
import { useLayoutEffect, type RefObject } from 'react'
import { FOOT, dropFoot, frameOf, wearFoot } from './tab.ts'

export function useFirstLight(at: RefObject<HTMLElement | null>, light: Record<string, string>, now: number, zone: string): void {
  useLayoutEffect(() => {
    const frame = frameOf(at.current)
    if (!frame) return
    for (const [name, value] of Object.entries(light)) frame.style.setProperty(name, value)
    wearFoot(frame, FOOT)
    return () => dropFoot(frame, FOOT)
  }, [now, zone])
}
