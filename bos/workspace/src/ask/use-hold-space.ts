// origin: siso build. Space, held: `open` is called once it is meant, and the panel then listens for as long as it stays down.
import { useRef } from 'react'
import { useListen, useTimer } from '@siso-blocks/bos'
import { HELD, spaceIsFree, spoken, turnPage } from './spoken.ts'

export function useHoldSpace(open: () => void, on: boolean, field?: { accepts: (at: EventTarget | null) => boolean; release: () => void }) {
  const held = useRef(false)
  const release = () => {
    if (!held.current) return
    held.current = false
    if (field) field.release(); else spoken.set(false)
  }
  const timer = useTimer(), from = useRef<{ at: EventTarget | null; back: boolean } | null>(null)
  useListen('keydown', (event) => {
    if (event.key !== ' ') { if (from.current) { timer.stop(); from.current = null } return }
    if (event.repeat) { if (from.current || held.current) event.preventDefault(); return }
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || !(field ? field.accepts(event.target) : spaceIsFree(event.target))) return
    event.preventDefault(); from.current = { at: event.target, back: event.shiftKey }
    timer.start(() => { from.current = null; held.current = true; if (!field) spoken.set(true); open() }, HELD)
  }, on, !!field)
  useListen('keyup', (event) => { if (event.key !== ' ') return; timer.stop(); const had = from.current; from.current = null; if (had && !(had.at instanceof HTMLInputElement)) turnPage(had.at, had.back); release() })
  useListen('blur', () => { timer.stop(); from.current = null; release() })
}

export { HELD, spaceIsFree } from './spoken.ts'
