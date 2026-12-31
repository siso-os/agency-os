// origin: siso build. A drawer (./regions.tsx) that opens puts the cursor where the work starts. Its own effect opened the
// dialog just before this one runs.
import { useEffect, type RefObject } from 'react'
import { startIn } from '../../parts/start-in.ts'

export function useDrawerStart(inside: RefObject<HTMLElement | null>, open: boolean): void {
  useEffect(() => {
    const dialog = open ? inside.current?.closest('dialog') : null
    if (dialog) startIn(dialog, dialog.querySelector<HTMLElement>('.dw-title'))
  }, [inside, open])
}
