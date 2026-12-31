// origin: siso build. A picture held over the page and let go of on it: whose hands count, on which pages, and where it comes down.
import { useEffect, useRef, type RefObject } from 'react'
import { useListen } from '@siso-blocks/bos'
import { placeOf } from '@siso-blocks/bos/moments'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { triedOn } from '../base/trying.ts'
import { partsOf } from '../base/words.ts'
import { giveLogo, hold, stage, takeOff, wearHere } from './moment.ts'
import { useDressOpen } from './open.ts'

/** A picture may be held over the page, as far as a browser says what it is before it is let go of. */
export const picture = (data: Pick<DataTransfer, 'types' | 'items'> | null) => !!data?.types.includes('Files') && [...data.items].some((one) => one.kind === 'file' && (!one.type || one.type.startsWith('image/')))
/** The first page takes a logo by itself. On any other a file may be meant for the page, so there only while the app is being dressed. */
const onHome = () => { const [at = 'home'] = partsOf(location.hash); return at === 'home' }
/** Kept off the edge, so the logo lies whole on the glass. */
const inside = ({ x, y }: { x: number; y: number }) => ({ x: Math.min(innerWidth - 76, Math.max(76, x)), y: Math.min(innerHeight - 76, Math.max(76, y)) })

export function useHeld(tile: RefObject<HTMLElement | null>, bad: () => void) {
  const box = useBox(), me = useMe(), house = useHouse(), open = useDressOpen(), deep = useRef(0)
  const mine = me?.access === 'owner' && !house.keeps
  const may = (event: DragEvent) => mine && !event.defaultPrevented && picture(event.dataTransfer) && (open || onHome())
  // What the house itself changes meanwhile is put on again under what is tried on.
  useEffect(() => box.subscribe(() => { if (triedOn(box)) wearHere(box) }), [box])
  useListen('dragenter', (event) => { if (may(event)) { event.preventDefault(); deep.current += 1; hold(true) } })
  useListen('dragover', (event) => { if (may(event)) { event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'; if (stage().is !== 'over') hold(true) } })
  useListen('dragleave', (event) => { deep.current = Math.max(0, deep.current - 1); if (!event.relatedTarget) { deep.current = 0; hold(false) } })
  useListen('drop', (event) => {
    deep.current = 0
    if (stage().is !== 'over') return
    const file = event.dataTransfer?.files[0]; event.preventDefault(); if (!file) return hold(false)
    void giveLogo(box, file, inside(placeOf(event)), () => tile.current).then((good) => { if (!good) bad() })
  })
  useListen('keydown', (event) => { if (event.key === 'Escape' && stage().is === 'tried' && !document.querySelector('[role=dialog]')) { event.preventDefault(); void takeOff(box) } })
}
