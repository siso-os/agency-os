// origin: siso build
// Pointer-driven 3D tilt and specular highlight tracking hook for AwardCard (no layout thrash, CSS vars only).
import { useCallback, useEffect, useRef, useState } from 'react'

export interface TiltHandlers {
  ref: React.RefObject<HTMLDivElement | null>
  tilting: boolean
  onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void
  onPointerLeave: () => void
  onPointerEnter: () => void
}

const MAX_DEG = 13

export function useTilt(enabled = true): TiltHandlers {
  const ref = useRef<HTMLDivElement | null>(null)
  const [tilting, setTilting] = useState(false)
  const frameRef = useRef<number | null>(null)
  const nextRef = useRef<{ rx: number; ry: number; px: number; py: number } | null>(null)

  const applyVars = useCallback((rx: number, ry: number, px: number, py: number) => {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--aw-rx', `${rx.toFixed(2)}deg`)
    el.style.setProperty('--aw-ry', `${ry.toFixed(2)}deg`)
    el.style.setProperty('--aw-px', `${(px * 100).toFixed(1)}%`)
    el.style.setProperty('--aw-py', `${(py * 100).toFixed(1)}%`)
    el.style.setProperty('--aw-glare', '1')
  }, [])

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!enabled || event.pointerType === 'touch') return
      const el = ref.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
      const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
      const ry = (px - 0.5) * 2 * MAX_DEG
      const rx = (0.5 - py) * 2 * MAX_DEG
      nextRef.current = { rx, ry, px, py }
      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = null
          const next = nextRef.current
          if (next) applyVars(next.rx, next.ry, next.px, next.py)
        })
      }
    },
    [applyVars, enabled],
  )

  const onPointerEnter = useCallback(() => {
    if (enabled) setTilting(true)
  }, [enabled])

  const onPointerLeave = useCallback(() => {
    setTilting(false)
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    const el = ref.current
    if (!el) return
    el.style.setProperty('--aw-rx', '0deg')
    el.style.setProperty('--aw-ry', '0deg')
    el.style.setProperty('--aw-px', '30%')
    el.style.setProperty('--aw-py', '22%')
    el.style.setProperty('--aw-glare', '0')
  }, [])

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  return { ref, tilting, onPointerMove, onPointerLeave, onPointerEnter }
}
