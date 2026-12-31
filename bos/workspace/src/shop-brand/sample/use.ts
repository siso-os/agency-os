// origin: siso build. What the sample page keeps while it is open: where it stands, and the stand-in's book.
import { useCallback, useEffect, useRef, useState } from 'react'

/** The part of the address after `#/`. A plain `#place` is a place on the front page: from the page of a thing it goes there first. */
export function useHashRoute(): { at: string; asked(to: string): void } {
  const [at, set] = useState(() => (location.hash.startsWith('#/') ? location.hash.slice(1) : '/')), aim = useRef('')
  useEffect(() => {
    const hear = () => { const { hash } = location; if (hash.startsWith('#/')) { set(hash.slice(1)); if (hash !== '#/basket') scrollTo({ top: 0, behavior: 'instant' }); return } aim.current = hash.slice(1); set('/') }
    window.addEventListener('hashchange', hear); return () => window.removeEventListener('hashchange', hear)
  }, [])
  useEffect(() => { if (aim.current) { document.getElementById(aim.current)?.scrollIntoView(); aim.current = '' } })
  return { at, asked: (to) => { location.hash = to } }
}
/** Something that is drawn and also read between two drawings: who writes twice in one go reads what they wrote first. */
export function useKept<T>(first: () => T): [T, () => T, (next: T) => void] {
  const [now, set] = useState(first), latest = useRef(now)
  return [now, useCallback(() => latest.current, []), useCallback((next: T) => { latest.current = next; set(next) }, [])]
}
