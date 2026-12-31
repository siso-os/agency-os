// origin: siso build. A drawn ground that may move: it draws thirty times a second at most, only while it is in sight, stands still for
// a person who asked for less motion, and takes the page's new colours the moment the look or the hour changes.
import { useEffect, type RefObject } from 'react'

export type Painter = (ctx: CanvasRenderingContext2D, at: { w: number; h: number; t: number; palette: ReturnType<typeof readCanvasPalette> }) => void
function readCanvasPalette(el: HTMLElement): { action: string; muted: string; line: string } {
  const probe = document.createElement('span')
  probe.style.cssText = 'position:absolute;inline-size:0;block-size:0;overflow:hidden;pointer-events:none;visibility:hidden'
  el.appendChild(probe)
  const sample = (cssColor: string) => {
    probe.style.color = cssColor
    return getComputedStyle(probe).color
  }
  const action = sample('var(--bd-c-accent)')
  const muted = sample('var(--bd-c-muted)')
  const line = sample('var(--bd-c-line)')
  probe.remove()
  return { action, muted, line }
}

export function useMovingCanvas(ref: RefObject<HTMLCanvasElement | null>, moving: boolean, paint: Painter) {
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const moves = moving && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let frame = 0, visible = true, last = 0, w = 0, h = 0, palette = readCanvasPalette(canvas.parentElement ?? canvas)
    const draw = (t: number) => { if (!w || !h) return; ctx.clearRect(0, 0, w, h); paint(ctx, { w, h, t, palette }) }
    const resize = () => {
      const box = canvas.getBoundingClientRect()
      if (!box.width || !box.height) return
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      w = box.width; h = box.height
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      palette = readCanvasPalette(canvas.parentElement ?? canvas)
      draw(last)
    }
    const tick = (now: number) => {
      if (!moves || !visible || document.hidden) return
      if (now - last >= 33.3) { last = now; draw(now) }
      frame = requestAnimationFrame(tick)
    }
    const go = () => { if (moves && visible && !document.hidden) { cancelAnimationFrame(frame); frame = requestAnimationFrame(tick) } }
    resize()
    const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => { visible = entries.at(-1)?.isIntersecting ?? true; go() })
    const worn = new MutationObserver(() => { palette = readCanvasPalette(canvas.parentElement ?? canvas); draw(last) })
    sized?.observe(canvas); seen?.observe(canvas); worn.observe(document.documentElement, { attributes: true, attributeFilter: ['data-look', 'data-mode'] })
    document.addEventListener('visibilitychange', go); go()
    return () => { cancelAnimationFrame(frame); sized?.disconnect(); seen?.disconnect(); worn.disconnect(); document.removeEventListener('visibilitychange', go) }
  }, [ref, moving, paint])
}
