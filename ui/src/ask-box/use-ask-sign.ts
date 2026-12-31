import { useEffect, useRef, type RefObject } from 'react'

/** Follow the answer only while it is being written or sample the active voice track. */
export function useAskSign(writing?: string, content?: RefObject<HTMLElement | null>, level?: () => number) {
  const sign = useRef<SVGSVGElement>(null)
  // Follow the end of the rendered line, including wraps, variable-width letters and right-to-left text.
  useEffect(() => {
    const eyes = sign.current?.querySelector<SVGPathElement>('[data-eyes]')
    if (!eyes || !writing || level || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const line = content?.current?.querySelector('.ask-turn:last-child .ask-say')
    if (!line) return
    const frame = requestAnimationFrame(() => {
      const rect = line.getBoundingClientRect(), range = document.createRange()
      range.selectNodeContents(line)
      const lines = range.getClientRects(), end = lines[lines.length - 1]
      if (!end || !rect.width) return
      const edge = getComputedStyle(line).direction === 'rtl' ? end.left : end.right
      const x = Math.max(-1, Math.min(1, 2 * (edge - rect.left) / rect.width - 1))
      eyes.style.transform = `translate(${x}px, 1px)`
    })
    return () => { cancelAnimationFrame(frame); eyes.style.removeProperty('transform') }
  }, [writing, content, level])
  useEffect(() => {
    const svg = sign.current
    if (!svg || !level) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const sample = () => {
      svg.style.setProperty('--volume', String(Math.min(1, Math.max(0, level()))))
      frame = requestAnimationFrame(sample)
    }
    const sync = () => {
      cancelAnimationFrame(frame)
      if (!motion.matches) sample()
      else svg.style.removeProperty('--volume')
    }
    sync()
    motion.addEventListener('change', sync)
    return () => { cancelAnimationFrame(frame); motion.removeEventListener('change', sync); svg.style.removeProperty('--volume') }
  }, [level])
  return sign
}
