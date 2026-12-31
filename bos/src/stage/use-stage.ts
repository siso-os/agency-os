// origin: siso build. Brings the solid thing in behind its still picture, and turns it. Not on a phone, not where somebody asked for less movement or fewer
// bytes, not before it is on the screen, and not before the page has nothing else to do: there the picture simply stays.
import { useEffect, useState, type RefObject } from 'react'
import type { Hand } from './draw.ts'
import type { Model } from './glb.ts'
import type { Role, Spot } from './shapes.ts'
import type { ThingName } from './things.ts'

/** How it stands when nobody touches it, in degrees: round, and tipped to you. */
export interface Rest { round: number; tip: number }
const TINTS: Record<Role, string> = { main: 'var(--sys-action)', deep: 'color-mix(in oklab, var(--sys-action-mark) 74%, var(--sys-shade))', soft: 'color-mix(in oklab, var(--sys-action-mark) 32%, var(--sys-surface))', gold: 'var(--metal-gold)', paper: 'var(--sys-ink-on-action)' }
const heavy = () => matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse), (max-width: 640px)').matches || !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData

/** The look's colours where the thing stands, as light: a browser may answer in any way of writing a colour, so it is painted once and read back. */
function tintsAt(host: HTMLElement): Record<Role, [number, number, number, number]> {
  const brush = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!, probe = host.appendChild(document.createElement('i')), open = (n: number) => { const v = n / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }
  const all = Object.fromEntries(Object.entries(TINTS).map(([role, value]) => { probe.style.color = value; brush.fillStyle = getComputedStyle(probe).color; brush.fillRect(0, 0, 1, 1); const [r = 0, g = 0, b = 0] = brush.getImageData(0, 0, 1, 1).data; return [role, [open(r), open(g), open(b), 1]] }))
  probe.remove()
  return all as Record<Role, [number, number, number, number]>
}
async function fetched(src: string, stop: AbortSignal): Promise<Model> {
  const [{ readGlb, MOST_BYTES }, answer] = await Promise.all([import('./glb.ts'), fetch(src, { signal: stop })])
  if (!answer.ok || Number(answer.headers.get('content-length') ?? 0) > MOST_BYTES) throw new Error('no model there')
  return readGlb(await answer.arrayBuffer())
}

/** `turnable`: by hand and with the arrows, all the way round. Otherwise it looks after the pointer a little and comes back. */
export function useStage(host: RefObject<HTMLElement | null>, { thing, src, rest: { round, tip }, turnable }: { thing?: ThingName; src?: string; rest: Rest; turnable?: boolean }): boolean {
  const [live, setLive] = useState(false)
  useEffect(() => {
    const stage = host.current, canvas = stage?.querySelector('canvas')
    if (!stage || !canvas || heavy()) return
    const stop = new AbortController(), on = { signal: stop.signal }, at = { round: round - 200, tip }, to = { round, tip }
    let hand: Hand | undefined, frame = 0, before = 0, pace = 3.4, held = false
    const turn = (now: number) => {
      const share = 1 - Math.exp(-Math.min(.05, (now - before) / 1000) * pace); before = now
      at.round += (to.round - at.round) * share; at.tip += (to.tip - at.tip) * share; hand?.show(at.round, at.tip)
      frame = Math.abs(to.round - at.round) + Math.abs(to.tip - at.tip) > .05 ? requestAnimationFrame(turn) : 0
    }
    const go = () => { if (!hand || frame) return; before = performance.now(); frame = requestAnimationFrame(turn) }
    const bring = async () => {
      const { handOn } = await import('./draw.ts'), tints = thing ? tintsAt(stage) : undefined
      let model: Model
      if (thing) { const [{ THINGS }, { standing }] = await Promise.all([import('./things.ts'), import('./shapes.ts')]); model = standing(THINGS[thing](), tints!) } else model = await fetched(src!, stop.signal)
      if (stop.signal.aborted) return
      hand = handOn(canvas, model)
      if (!hand) return
      hand.show(at.round, at.tip); setLive(true); go()
    }
    const follow = (event: PointerEvent) => {
      const box = stage.getBoundingClientRect(); pace = 7
      if (held) { to.round += event.movementX * .7; to.tip = Math.max(-30, Math.min(60, to.tip + event.movementY * .4)) } else if (!turnable) { to.round = round + ((event.clientX - box.left) / box.width - .5) * 76; to.tip = tip + ((event.clientY - box.top) / box.height - .5) * 18 }
      go()
    }
    stage.addEventListener('pointermove', follow, on); stage.addEventListener('pointerleave', () => { if (turnable) return; to.round = round; to.tip = tip; pace = 4; go() }, on)
    if (turnable) {
      stage.addEventListener('pointerdown', (event) => { held = true; stage.setPointerCapture(event.pointerId) }, on); for (const name of ['pointerup', 'pointercancel'] as const) stage.addEventListener(name, () => { held = false }, on)
      stage.addEventListener('keydown', (event) => { const way = { ArrowLeft: -30, ArrowRight: 30 }[event.key]; if (way) { event.preventDefault(); to.round += way; pace = 7; go() } }, on)
    }
    canvas.addEventListener('webglcontextlost', () => { hand = undefined; setLive(false) }, on); addEventListener('resize', go, on)
    const soon = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 200)), seen = new IntersectionObserver(([one]) => { if (!one?.isIntersecting) return; seen.disconnect(); soon(() => { if (!stop.signal.aborted) bring().catch(() => undefined) }) })
    seen.observe(stage)
    return () => { stop.abort(); seen.disconnect(); cancelAnimationFrame(frame); hand?.end(); setLive(false) }
  }, [host, thing, src, round, tip, turnable])
  return live
}
