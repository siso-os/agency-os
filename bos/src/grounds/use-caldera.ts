// origin: siso build
// Shared weak-device detector and lazy WebGL2 runner for Caldera + lazy WebGL runner for Dusk Tide.
import { useEffect, useState, type RefObject } from 'react'
import { readGroundPalette } from './palette.ts'
import type { CalderaHandle } from './caldera.ts'

const MAX_DPR = 1.5
const FRAME_MS = 1000 / 30
const STILL_TIME = 1.25

/** Treat constrained CPUs, low-memory phones or Data Saver users as weak machines (render one settled pose). */
export function isWeakDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  if (nav.connection?.saveData) return true
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 2) return true
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return true
  return false
}

export function useCalderaGround(
  ref: RefObject<HTMLCanvasElement | null>,
  still: boolean,
  quiet: boolean,
): boolean {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const host = canvas.parentElement ?? canvas
    let cancelled = false
    let handle: CalderaHandle | null = null
    let rafId = 0
    let visible = true
    let lost = false
    let lastDraw = 0
    let elapsed = STILL_TIME
    let px = 0
    let py = 0
    let tx = 0
    let ty = 0
    let palette = readGroundPalette(host)

    const reduceQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const weak = isWeakDevice()
    let shouldMove = !still && !weak && !(reduceQuery?.matches ?? false)

    const drawNow = () => {
      if (!handle || lost || !canvas.width || !canvas.height) return
      handle.draw(elapsed, px, py, quiet, palette)
    }

    const resize = () => {
      if (!handle || lost) return
      const rect = host.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) return
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.sqrt(1280 * 720 / Math.max(1, rect.width * rect.height)))
      const w = Math.max(1, Math.round(rect.width * Math.max(0.75, dpr)))
      const h = Math.max(1, Math.round(rect.height * Math.max(0.75, dpr)))
      if (canvas.width !== w || canvas.height !== h) handle.resize(w, h)
      palette = readGroundPalette(host)
      drawNow()
    }

    const tick = (now: number) => {
      if (!shouldMove || !visible || document.hidden || lost || !handle) {
        rafId = 0
        return
      }
      const delta = now - lastDraw
      if (delta >= FRAME_MS) {
        lastDraw = now
        elapsed = (elapsed + Math.min(delta, 100) * 0.001) % 6
        const ease = 1 - Math.exp(-Math.min(delta, 100) * 0.005)
        px += (tx - px) * ease
        py += (ty - py) * ease
        drawNow()
      }
      rafId = requestAnimationFrame(tick)
    }

    const syncRun = () => {
      if (shouldMove && visible && !document.hidden && !lost && handle) {
        if (!rafId) {
          lastDraw = performance.now()
          rafId = requestAnimationFrame(tick)
        }
      } else if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const onPointer = (e: PointerEvent) => {
      if (!shouldMove || !e.isPrimary) return
      const r = host.getBoundingClientRect()
      if (!r.width || !r.height) return
      tx = (2 * (e.clientX - r.left) / r.width - 1) * 0.7
      ty = (1 - 2 * (e.clientY - r.top) / r.height) * 0.7
    }
    const onLeave = () => { tx = 0; ty = 0 }
    const onTheme = () => { palette = readGroundPalette(host); drawNow() }
    const onReduce = () => {
      shouldMove = !still && !weak && !(reduceQuery?.matches ?? false)
      if (!shouldMove) { px = 0; py = 0; tx = 0; ty = 0; elapsed = STILL_TIME; drawNow() }
      syncRun()
    }
    const onLost = (e: Event) => {
      e.preventDefault()
      lost = true
      setReady(false)
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0 }
    }

    const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      visible = entries.at(-1)?.isIntersecting ?? true
      syncRun()
    })
    const worn = new MutationObserver(onTheme)

    void import('./caldera.ts').then(({ createCaldera }) => {
      if (cancelled) return
      handle = createCaldera(canvas)
      if (!handle) { setReady(false); return }
      resize()
      setReady(true)
      syncRun()
      sized?.observe(host)
      seen?.observe(host)
      worn.observe(document.documentElement, { attributes: true, attributeFilter: ['data-look', 'data-mode', 'data-look-mode', 'style', 'class'] })
    })

    host.addEventListener('pointermove', onPointer)
    host.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('webglcontextlost', onLost)
    document.addEventListener('visibilitychange', syncRun)
    reduceQuery?.addEventListener('change', onReduce)

    return () => {
      cancelled = true
      if (rafId) cancelAnimationFrame(rafId)
      sized?.disconnect()
      seen?.disconnect()
      worn.disconnect()
      host.removeEventListener('pointermove', onPointer)
      host.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('webglcontextlost', onLost)
      document.removeEventListener('visibilitychange', syncRun)
      reduceQuery?.removeEventListener('change', onReduce)
      handle?.dispose()
    }
  }, [ref, still, quiet])

  return ready
}
