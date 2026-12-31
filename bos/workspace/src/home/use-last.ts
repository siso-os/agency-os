// origin: siso build. When this person last had the workspace open on this device, so that somebody who was away for a week is told so. Read once when
// the page opens, and written down again while it stands.
import { useEffect, useState } from 'react'

const EVERY = 10 * 60_000, kept = new Map<string, number | undefined>()
function lastOf(key: string): number | undefined {
  if (!kept.has(key)) { let at: number | undefined; try { at = Number(localStorage.getItem(key)) || undefined } catch { /* this browser keeps nothing: then nobody was away */ } kept.set(key, at) }
  return kept.get(key)
}
export function useLast(me: string): number | undefined {
  const key = `ws-last-${me}`, [last, setLast] = useState(() => lastOf(key))
  useEffect(() => { setLast(lastOf(key)); const note = () => { if (!document.hidden) try { localStorage.setItem(key, String(Date.now())) } catch { /* the same */ } }, every = setInterval(note, EVERY); note(); return () => clearInterval(every) }, [key])
  return last
}
