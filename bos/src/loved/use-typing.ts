// origin: siso build. A phone's own keyboard needs the room its bar stands in, so the bar goes while somebody types. It comes back only when the
// press that ended the typing is over: the page moves when it does, and a button would slip away from under the finger on it.
import { useEffect, useRef, useState } from 'react'
import { useListen } from '../hooks/page.ts'

const FIELD = '.bos-notch-page :is(input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=file]), textarea, [contenteditable=true])', AFTER = 160
export function useTypingBelow(): boolean {
  const [typing, setTyping] = useState(false), held = useRef(false), wait = useRef(0)
  const look = () => { if (!held.current) setTyping(!!document.activeElement?.matches(FIELD)) }
  const soon = () => { window.clearTimeout(wait.current); wait.current = window.setTimeout(look, AFTER) }
  useListen('focusin', (event) => { window.clearTimeout(wait.current); if (event.target instanceof Element && event.target.matches(FIELD)) setTyping(true); else soon() })
  useListen('focusout', soon)
  useListen('pointerdown', () => { held.current = true }, true, true)
  const up = () => { held.current = false; if (typing) soon() }
  useListen('pointerup', up, true, true); useListen('pointercancel', up, true, true)
  // A field that is taken off the page with the words still in it says nothing when it goes.
  useEffect(() => { if (!typing) return; const again = window.setInterval(look, 500); return () => { window.clearInterval(again); window.clearTimeout(wait.current) } }, [typing])
  return typing
}
