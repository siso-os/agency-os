// origin: siso build
// Shared timing, visibility, reduced-motion and completion hooks for all moments, waiting states, rolling figures and pulses.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** Follows the user's reduced-motion preference live. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return reduced
}

/** True only while the element is on screen and the browser tab is visible, so nothing moves unseen. */
export function useMomentActive(ref: RefObject<Element | null>): boolean {
  const [onScreen, setOnScreen] = useState(true)
  const [tabVisible, setTabVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden',
  )

  useEffect(() => {
    if (typeof document === 'undefined') return
    const onVis = () => setTabVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setOnScreen(entry.isIntersecting)
      },
      { threshold: 0.01 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [ref])

  return onScreen && tabVisible
}

/** Fires `onRest` once when a moment finishes its duration, pausing elapsed time off screen or in hidden tabs. */
export function useMomentRest(
  durationMs: number,
  active: boolean,
  reduced: boolean,
  still: boolean,
  playKey: string | number | undefined,
  onRest?: () => void,
): boolean {
  const [settled, setSettled] = useState<boolean>(() => still || reduced)
  const callbackRef = useRef(onRest)
  callbackRef.current = onRest
  const firedKeyRef = useRef<string | null>(null)
  const remainingRef = useRef<number>(durationMs)
  const runTokenRef = useRef<string>('')

  useEffect(() => {
    const token = `${playKey ?? '0'}:${durationMs}:${still ? 1 : 0}:${reduced ? 1 : 0}`
    if (runTokenRef.current !== token) {
      runTokenRef.current = token
      remainingRef.current = durationMs
    }
    if (still || reduced) {
      setSettled(true)
      if (firedKeyRef.current !== token) {
        firedKeyRef.current = token
        callbackRef.current?.()
      }
      return
    }
    if (firedKeyRef.current === token) {
      setSettled(true)
      return
    }
    setSettled(false)
    if (!active) return
    const startedAt = Date.now()
    const wait = Math.max(0, remainingRef.current)
    const timer = window.setTimeout(() => {
      remainingRef.current = 0
      setSettled(true)
      if (firedKeyRef.current !== token) {
        firedKeyRef.current = token
        callbackRef.current?.()
      }
    }, wait)
    return () => {
      window.clearTimeout(timer)
      if (firedKeyRef.current !== token) {
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAt))
      }
    }
  }, [durationMs, active, reduced, still, playKey])

  return settled
}

/** Delays showing a loader so fast operations never flash one (defaults to 250 ms). */
export function useDelayedShow(show: boolean, delayMs: number): boolean {
  const [visible, setVisible] = useState<boolean>(() => show && delayMs <= 0)
  useEffect(() => {
    if (!show) {
      setVisible(false)
      return
    }
    if (delayMs <= 0) {
      setVisible(true)
      return
    }
    setVisible(false)
    const timer = window.setTimeout(() => setVisible(true), delayMs)
    return () => window.clearTimeout(timer)
  }, [show, delayMs])
  return visible
}

/** The size a drawing stands in, in whole pixels, known before it is first painted. `again` is what makes it stand anew. */
export function useFrameSize(ref: RefObject<Element | null>, again?: string | number): { width: number; height: number } {
  const [size, setSize] = useState({ width: 800, height: 500 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => {
      const { width, height } = el.getBoundingClientRect(), next = { width: Math.round(width), height: Math.round(height) }
      if (next.width && next.height) setSize((now) => (now.width === next.width && now.height === next.height ? now : next))
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref, again])
  return size
}
