// origin: siso build. The foot of the page, for what must be read before it is lost: that this device has not kept what waits, and what a page that is gone left behind.
import { useEffect, useState, type ReactNode } from 'react'
import { CloudOff } from 'lucide-react'
import './left.css'

/** The page ends above it, however many lines it takes (`left.css`). */
const room = (foot: HTMLDivElement | null) => { if (!foot) return; const { style } = document.documentElement, fit = new ResizeObserver(() => style.setProperty('--ws-left-tall', `${foot.offsetHeight}px`)); fit.observe(foot); return () => { fit.disconnect(); style.removeProperty('--ws-left-tall') } }
/** `loose`: that it is not kept, in words. A phone shows no tooltip, so it stands on the page. Writing it down takes a moment: only what is still not kept after that is worth a word. */
export function Foot({ loose, children }: { loose?: string; children?: ReactNode }) {
  const [late, setLate] = useState(false)
  useEffect(() => { if (!loose) return; const wait = setTimeout(() => setLate(true), 1_000); return () => { clearTimeout(wait); setLate(false) } }, [loose])
  if (!children && !(loose && late)) return null
  return <div className="ws-left-foot" ref={room}>{loose && late ? <aside className="ws-left" data-loose=""><CloudOff aria-hidden="true" /><p>{loose}</p></aside> : null}{children}</div>
}
