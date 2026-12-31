// origin: siso build. The same for React: a button that is at work as long as `busy` says so, and the start of it all.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { touch } from './touch.ts'
import { isWorker, works } from './answer.ts'

/** Starts it once for the page, with the first part of the kit that is drawn. It is never ended: the page is. */
export function useTouch() { useEffect(() => { touch() }, []) }
/** The ring turns in the button as long as `busy`: where several wait for the same work, in the one that was pressed for it. How it went is said by whoever knows it: `act`, or the message. */
export function useWorks(el: RefObject<HTMLElement | null>, busy: boolean) {
  const end = useRef<ReturnType<typeof works>>(undefined)
  useLayoutEffect(() => {
    if (busy && el.current && isWorker(el.current)) end.current ??= works(el.current)
    if (!busy) { end.current?.(); end.current = undefined }
  }, [busy, el])
  useEffect(() => () => { end.current?.(); end.current = undefined }, [])
}
