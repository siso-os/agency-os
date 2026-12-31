// origin: siso build. What the pages of the coach read, anew when something of it changes, and the keys of whoever looks.
import { useEffect, useMemo, useRef } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import type { Box } from '../base/box.ts'

/** Everything a look is made of. The box is asked again when any of it changes. */
export function useCoach(): { box: Box; now: number; beat: unknown } {
  const box = useBox(), now = useNow(60_000), rubric = useAll('rubric'), score = useAll('score'), focus = useAll('focus'), practice = useAll('practice'), person = useAll('person'), turn = useAll('turn'), call = useAll('call'), house = useAll('house')
  const beat = useMemo(() => ({ rubric, score, focus, practice, person, turn, call, house }), [rubric, score, focus, practice, person, turn, call, house])
  return { box, now, beat }
}

const WRITING = 'input, textarea, select, [contenteditable="true"]'
/** One letter does one thing, but never while somebody writes or something is open over the page. */
export function useKeys(does: Record<string, (() => void) | undefined>, on = true): void {
  const now = useRef(does); useEffect(() => { now.current = does })
  useEffect(() => {
    if (!on) return
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
      const at = event.target as HTMLElement, writes = at.matches?.(WRITING)
      if (writes ? event.key !== 'Enter' || !at.closest('[data-line]') : event.key === 'Enter' && !!at.closest?.('button, a')) return
      if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return
      if (writes) { event.preventDefault(); at.blur(); return }
      const act = now.current[event.key.length === 1 ? event.key.toLowerCase() : event.key]; if (!act) return
      event.preventDefault(); act()
    }
    window.addEventListener('keydown', press); return () => { window.removeEventListener('keydown', press) }
  }, [on])
}
/** The end of a talk stays in sight while it grows. */
export function useEnd(many: number) { const end = useRef<HTMLDivElement>(null); useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [many]); return end }
/** Opening it is reading it. */
export function useSeen(read: (() => void) | undefined) { const act = useRef(read); useEffect(() => { act.current = read }); const on = !!read; useEffect(() => { if (on) act.current?.() }, [on]) }
/** What came out is read from its beginning, however far down the lines went before. */
export function useTop() { const at = useRef<HTMLDivElement>(null); useEffect(() => { at.current?.closest('.ws-opened')?.scrollTo({ top: 0 }) }, []); return at }
