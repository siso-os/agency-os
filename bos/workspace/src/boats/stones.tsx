// uihub: siso:agency-os
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { words } from '../base/words.ts'
import { route, skips } from './water.ts'

const useT = words(
  { skip: 'Skip a stone', record: 'Personal best', once: 'skip', many: 'skips' },
  { skip: 'Ném đá lia thia', record: 'Kỷ lục cá nhân', once: 'lần nảy', many: 'lần nảy' },
)

// A sliver of the wave facing the light flashes, the back falls into shadow.
// Leave the broken ends of each arc open and compress the far side.
export function ripple(c: CanvasRenderingContext2D, x: number, y: number, age: number, light: number, depth: number) {
  for (const delay of [0, 145]) {
    const a = (age - delay) / 920
    if (a <= 0 || a >= 1) continue
    const r = (3 + 45 * Math.sqrt(a)) * depth
    c.save()
    c.translate(x, y)
    c.scale(1, 0.13 * depth)
    for (let i = 0; i < 15; i++) {
      const start = i * 0.419 + Math.sin(i * 36 + x) * 0.09
      const shine = Math.max(0, Math.cos(start + 0.2) * Math.sign(light - x))
      const length = 0.11 + 0.24 * Math.abs(Math.sin(x + i * 12))
      c.globalAlpha = (1 - a) * (0.22 + 0.78 * shine)
      c.strokeStyle = i % 4 === 1 ? '#ffcb79' : '#fff4cf'
      c.lineWidth = (2 + shine * 3) * (1 - a * 0.45)
      c.beginPath()
      c.arc(0, 0, r, start, start + length)
      c.stroke()
    }
    c.restore()
  }
}
function throwStone(canvas: HTMLCanvasElement, x: number, end: number, count: number, done: () => void) {
  const night = canvas.closest('[data-night=true]')
  const light = night
    ? (canvas.parentElement?.querySelector('.ws-boat:last-child')?.getBoundingClientRect().right ?? 0) - canvas.getBoundingClientRect().left
    : canvas.clientWidth * 0.86
  const hops = route(x, end, count),
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    y = h - 14
  canvas.width = w * 2
  canvas.height = h * 2
  const c = canvas.getContext('2d')!
  c.scale(2, 2)
  const start = performance.now(),
    struck = new Set<number>()
  let frame = 0
  function animate(now: number) {
    const t = now - start
    c.clearRect(0, 0, w, h)
    for (const hop of hops) {
      const u = (t - hop.start) / hop.duration,
        age = t - hop.start - hop.duration
      if (u < 0 || age > 1065) continue
      if (u < 1) {
        const px = hop.from + (hop.to - hop.from) * u,
          py = y - 4 * hop.height * u * (1 - u)
        c.fillStyle = '#151825a0'
        c.beginPath()
        c.ellipse(px, y + 3, 5, 1, 0, 0, 7)
        c.fill()
        c.fillStyle = '#575265'
        c.strokeStyle = '#ffebbd'
        c.lineWidth = 1.35
        c.beginPath()
        c.ellipse(px, py, 6.8, 3.1, Math.sin(t * 0.035) * 0.4, 0, 7)
        c.fill()
        c.stroke()
        c.fillStyle = '#cfc2af'
        c.beginPath()
        c.ellipse(px - 1, py - 1, 3, 0.8, Math.sin(t * 0.035) * 0.4, 0, 7)
        c.fill()
        continue
      }
      if (!struck.has(hop.to)) {
        struck.add(hop.to)
        if (hop === hops.at(-1)) done()
        for (const boat of canvas.parentElement!.querySelectorAll('button.ws-boat')) {
          const distance = Math.abs(boat.getBoundingClientRect().left + boat.clientWidth / 2 - canvas.getBoundingClientRect().left - hop.to)
          if (distance < 64) boat.animate({ rotate: ['0deg', '-11deg', '8deg', '-3deg', '0deg'] }, { duration: 680, easing: 'ease-out' })
        }
      }
      ripple(c, hop.to, y, age, light, 1)
    }
    const last = hops.at(-1)!
    if (t < last.start + last.duration + 1065) frame = requestAnimationFrame(animate)
  }
  frame = requestAnimationFrame(animate)
  return () => {
    cancelAnimationFrame(frame)
    c.clearRect(0, 0, w, h)
  }
}
export function Stones({ owner, still, air, children }: { owner: string; still: boolean; air: boolean; children: ReactNode }) {
  const t = useT(),
    canvas = useRef<HTMLCanvasElement>(null),
    stop = useRef<() => void>(undefined)
  const thrown = useRef(false)
  const hand = useRef<{ id: number; x: number; y: number; at: number } | null>(null)
  const [result, setResult] = useState<{ x: number; label: string; compact: string }>()
  useEffect(() => () => stop.current?.(), [still])
  function toss(from: number, right: boolean, n: number) {
    const water = canvas.current!
    stop.current?.()
    setResult(undefined)
    let best = n
    const key = 'ws-stone:' + owner
    try {
      best = Math.max(n, Number(localStorage.getItem(key)) || 0)
      localStorage.setItem(key, String(best))
    } catch {
      /* private window */
    }
    // The last ring lies beyond the bow, below even the nearest hull.
    const x = right ? water.clientWidth * 0.78 : 54
    let timer: ReturnType<typeof setTimeout>
    const finish = () => {
      const label = n + ' ' + (n === 1 ? t.once : t.many)
      setResult({ x, label: label + ' · ' + t.record + ' ' + best, compact: label + ' · ★ ' + best })
      timer = setTimeout(() => setResult(undefined), still ? 2000 : 1065)
    }
    const cancel = still ? finish() : throwStone(water, from, x, n, finish)
    stop.current = () => {
      clearTimeout(timer)
      cancel?.()
    }
  }
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return
    thrown.current = false
    hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() }
    if (e.target instanceof Element) e.target.setPointerCapture(e.pointerId)
  }
  function up(e: PointerEvent) {
    const start = hand.current
    if (!start || start.id !== e.pointerId) return
    hand.current = null
    const dx = e.clientX - start.x,
      n = skips(dx, e.clientY - start.y, performance.now() - start.at)
    thrown.current = n > 0
    if (n) toss(Math.max(10, Math.min(e.currentTarget.clientWidth - 10, start.x - e.currentTarget.getBoundingClientRect().left)), dx > 0, n)
  }
  if (air) return <>{children}</>
  return (
    <span
      className="ws-stone-field"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={() => {
        hand.current = null
      }}
      onClickCapture={(e) => {
        if (thrown.current && e.detail) e.stopPropagation()
      }}
    >
      <button
        type="button"
        className="ws-skips"
        aria-label={t.skip}
        title={t.skip}
        onClick={(e) => {
          if (!e.detail) toss(12, true, 4)
        }}
      />
      <canvas ref={canvas} className="ws-stone" aria-hidden="true" />
      <span className="ws-skip-result" role="status" style={{ left: result?.x }}>
        {result && (
          <>
            <span aria-hidden="true">{result.compact}</span>
            <span className="sr-only">{result.label}</span>
          </>
        )}
      </span>
      {children}
    </span>
  )
}
