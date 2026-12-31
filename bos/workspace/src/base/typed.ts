// What stands in a field is kept when the field is left. Going away leaves it as well: the page turns, the tab is closed, the phone locks.
import { useLayoutEffect, useRef, useState } from 'react'

const typing = () => { const at = document.activeElement; return at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement ? at : null }

let shut = ''
/** A sheet on a phone that closes takes its own step out of the way back. No page turns, so a field that a line of it just opened keeps the caret. */
export function stepBack(steps: number) { shut = location.href; setTimeout(() => { shut = '' }, 1000); history.go(steps) }
/** Listens before anybody else does, so a page still stands when what was typed on it is handed over. */
export function keepTyped() {
  let from: HTMLElement | null = null
  const leave = (event?: Event) => { const only = event?.type === 'popstate' && shut === location.href; if (event?.type === 'popstate') shut = ''; if (only) return; from = typing(); from?.blur() }
  // Whoever only looked at another tab goes on where they were.
  const seen = () => { if (document.hidden) leave(); else { if (from?.isConnected && document.activeElement === document.body) from.focus({ preventScroll: true }); from = null } }
  const turns = ['hashchange', 'popstate', 'pagehide'] as const
  for (const one of turns) window.addEventListener(one, leave, { capture: true })
  document.addEventListener('visibilitychange', seen)
  return () => { for (const one of turns) window.removeEventListener(one, leave, { capture: true }); document.removeEventListener('visibilitychange', seen) }
}
/** A field's own words, or null when they are what it had. Asked of the field itself: two keystrokes of a machine can fall between two drawings of the page. */
export const typedIn = (at: HTMLInputElement | HTMLTextAreaElement, had: string) => (at.value === had.replace(/\r\n?/g, '\n') ? null : at.value)
/** What is being typed and not handed over yet. A page that is drawn anew under somebody's fingers hands it over as well. */
export function useDraft(keep: (words: string) => void) {
  const [draft, draw] = useState<string | null>(null), now = useRef<{ draft: string | null; keep: typeof keep }>({ draft: null, keep })
  useLayoutEffect(() => { now.current.keep = keep })
  useLayoutEffect(() => { const last = now.current; return () => { if (last.draft !== null) last.keep(last.draft) } }, [])
  return [draft, (words: string | null) => { now.current.draft = words; draw(words) }] as const
}
