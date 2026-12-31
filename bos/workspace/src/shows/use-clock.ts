// origin: siso build. Wall-clock synchronized second tick, 900 ms hold-to-start ring (with keyboard double-press), and one-shot moment timer.
import { useCallback, useEffect, useRef, useState } from 'react'
import { HOLD_MS } from './shows.ts'

/** Synchronized wall-clock timestamp rounded to the current second so every viewer sees the same second. */
export function useShowClock(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000) * 1000)
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined
    const tick = () => setNow(Math.floor(Date.now() / 1000) * 1000)
    const delay = 1000 - (Date.now() % 1000)
    const align = setTimeout(() => {
      tick()
      interval = setInterval(tick, 1000)
    }, delay)
    return () => {
      clearTimeout(align)
      if (interval) clearInterval(interval)
    }
  }, [])
  return now
}

/** Continuous 900 ms hold progress (0..1) for pointer holds, plus two-press confirmation for keyboard users. */
export function useHoldRing(onComplete: () => void, durationMs = HOLD_MS) {
  const [progress, setProgress] = useState(0)
  const [holding, setHolding] = useState(false)
  const [armed, setArmed] = useState(false)
  const rafRef = useRef<number | null>(null)
  const startRef = useRef<number | null>(null)
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const doneRef = useRef(onComplete)
  doneRef.current = onComplete

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    startRef.current = null
    setHolding(false)
    setProgress(0)
  }, [])

  const startHold = useCallback(() => {
    if (rafRef.current !== null) return
    setArmed(false)
    setHolding(true)
    startRef.current = performance.now()
    const step = (ts: number) => {
      if (startRef.current === null) return
      const pct = Math.min(1, (ts - startRef.current) / durationMs)
      setProgress(pct)
      if (pct >= 1) {
        cancelHold()
        doneRef.current()
        return
      }
      rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
  }, [cancelHold, durationMs])

  const keyPress = useCallback(() => {
    if (armed) {
      if (armTimer.current) clearTimeout(armTimer.current)
      setArmed(false)
      doneRef.current()
      return
    }
    setArmed(true)
    if (armTimer.current) clearTimeout(armTimer.current)
    armTimer.current = setTimeout(() => setArmed(false), 4000)
  }, [armed])

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    if (armTimer.current) clearTimeout(armTimer.current)
  }, [])

  return { progress, holding, armed, startHold, cancelHold, keyPress }
}

/** One-shot moment flash (on-air / off-air / goal-reached / money-arrives / shift-handed-over): never blocks clicks. */
export type ShowMoment = 'on-air' | 'off-air' | 'goal-reached' | 'money-arrives' | 'shift-handed-over'
export function useMomentFlash(durationMs = 1550) {
  const [moment, setMoment] = useState<ShowMoment | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const play = useCallback((name: ShowMoment) => {
    setMoment(name)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setMoment(null), durationMs)
  }, [durationMs])
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])
  return { moment, play }
}

/** Triggers `onPress` on Space bar when focus is not inside a text field, button, or dialog. */
export function useSpaceKey(enabled: boolean, onPress: () => void) {
  const ref = useRef(onPress)
  ref.current = onPress
  useEffect(() => {
    if (!enabled) return
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== ' ') return
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      const target = event.target as HTMLElement | null
      if (target && target.closest('input, textarea, select, button, a, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]')) return
      event.preventDefault()
      ref.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}
