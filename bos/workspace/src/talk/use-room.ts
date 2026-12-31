// origin: siso build. How a room moves: it opens where you stopped reading, stays at the end while you are at the end, and never
// pulls you away from what you read. Read is what has been on screen, not what was opened.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useAll, type Box } from '../base/box.ts'
import { replyOf } from './room-read.ts'

const NEAR = 90
/** Somebody is about to press something in it: what they point at does not move away under them. */
const aims = (pane: HTMLElement) => !!pane.querySelector(':is(button, a, label, summary):hover')
const atEnd = (pane: HTMLElement, near = NEAR) => pane.scrollHeight - pane.scrollTop - pane.clientHeight < near
/** `last` is the newest message, `mine` whether you wrote it, `to` a message to go to instead. */
export function useFeed(pane: RefObject<HTMLElement | null>, last: string, mine: boolean, to?: string): { end: boolean; toEnd: () => void } {
  const [end, setEnd] = useState(true), stick = useRef(true), known = useRef<string | null>(null)
  const toEnd = useCallback(() => { const at = pane.current; if (!at) return; stick.current = true; at.scrollTo({ top: at.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [pane])
  useLayoutEffect(() => {
    const at = pane.current
    if (!at) return
    const first = known.current === null, target = to ? at.querySelector(`#m-${CSS.escape(to)}`) : first ? at.querySelector('[data-fresh]') : null
    if (first && target) { at.scrollTop += target.getBoundingClientRect().top - at.getBoundingClientRect().top - (at.clientHeight - target.clientHeight) / 2; stick.current = atEnd(at) } else if (first || mine || (stick.current && !aims(at))) { at.scrollTop = at.scrollHeight; stick.current = true }
    else stick.current = atEnd(at, 8)
    known.current = last
    setEnd(stick.current)
  }, [pane, last, mine, to])
  useEffect(() => {
    const at = pane.current
    if (!at) return
    const move = () => { stick.current = atEnd(at); setEnd(stick.current) }
    // A picture that arrives late makes the room longer: whoever was at the end stays there.
    const grow = new ResizeObserver(() => { if (stick.current && !aims(at)) at.scrollTop = at.scrollHeight })
    at.addEventListener('scroll', move, { passive: true }); grow.observe(at); if (at.firstElementChild) grow.observe(at.firstElementChild)
    return () => { at.removeEventListener('scroll', move); grow.disconnect() }
  }, [pane])
  return { end, toEnd }
}
/** `on` is false while the end is out of sight, or when you said yourself that this is not read. */
export function useReadUpTo(box: Box, room: string, at: number, on: boolean, under?: string) {
  const notices = useAll('notice')
  useEffect(() => {
    if (!on) return
    const seen = () => {
      if (document.hidden || document.querySelector('.bos-catch[open], .ws-tour[data-place="talk"]')) return
      const now = box.one('room',room)
      if (!now) return
      if (!under) {
        if (at > (now.read[box.me] ?? 0)) box.quietly(() => box.patch('room',room,{ read:{...now.read,[box.me]:at} }))
        return
      }
      const read = notices.filter(n => {
        const m = replyOf(box,n)
        return m && m.room === room && m.under === under && m.at <= at
      })
      if (read.length) box.quietly(() => { for (const n of read) box.patch('notice',n.id,{read:true}) })
    }
    seen()
    document.addEventListener('visibilitychange',seen)
    return () => document.removeEventListener('visibilitychange',seen)
  }, [box, room, at, on, under, notices])
}
/** Whoever starts to change what they said is writing at its end, however they got there. */
export function useAtEnd(line: RefObject<HTMLTextAreaElement | null>, id: string | undefined) {
  useEffect(() => { if (!id) return; const later = requestAnimationFrame(() => { const now = line.current; if (now) { now.focus(); now.setSelectionRange(now.value.length, now.value.length) } }); return () => cancelAnimationFrame(later) }, [line, id])
}
