// origin: siso build. How a trophy turns in the hand: where it is, where it is going, how fast it was flicked, and one picture after
// another only while it moves. The part around it only draws.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { FRONT, LEAN, canTurn } from './stands.ts'
import { openTurning, type Cut, type Turning } from './turning-clay.ts'

/** Once round takes this long, and in the first of it the words are cut in: the shelf has the block without them. */
const WHOLE = Math.PI * 2, ROUND = 1400, CUT = 220
/** A colour of the page as three numbers, whatever way it was written. */
function rgbOf(at: Element): [number, number, number] { const page = document.createElement('canvas'); page.width = page.height = 1; const on = page.getContext('2d', { willReadFrequently: true })!; on.fillStyle = getComputedStyle(at).color; on.fillRect(0, 0, 1, 1); const [r, g, b] = on.getImageData(0, 0, 1, 1).data; return [r! / 255, g! / 255, b! / 255] }

/** @param after How long it keeps still first: while it is still on its way out of the cabinet. */
export function useTurning(name: string, cut: Omit<Cut, 'font'>, after = 0) {
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [ready, setReady] = useState(false), [behind, setBehind] = useState(false)
  /** Where it is, where it is going, how fast it was flicked, and the turn it makes by itself when it comes out. */
  const at = useRef({ yaw: FRONT, pitch: LEAN, toYaw: FRONT, toPitch: LEAN, speed: 0, held: null as null | { x: number; y: number; yaw: number; when: number }, frame: 0, thing: null as Turning | null, tint: [1, 1, 1] as [number, number, number], scale: 2, last: 0, out: null as null | { at: number } })
  const words = [cut.front, ...cut.back].join('\n')
  const run = () => { const is = at.current; if (!is.frame && is.thing) is.frame = requestAnimationFrame(step) }
  const step = (now: number) => {
    const is = at.current, page = canvas.current; is.frame = 0; if (!is.thing || !page) return
    const took = is.last ? now - is.last : 16, dt = Math.min(40, took); let deep = 1; is.last = now
    if (is.out) {
      is.out.at ||= now; const t = Math.min(1, (now - is.out.at - after) / ROUND); if (t < 0) { run(); return } deep = Math.min(1, (t * ROUND) / CUT)
      // Off slowly from exactly where the picture stood, quick past its back, and slowly to a stop.
      is.yaw = FRONT - WHOLE * (1 - t) ** 3 * (1 + 3 * t); if (t === 1) is.out = null
    } else {
      if (!is.held) { is.toYaw += is.speed * dt; is.speed *= Math.pow(.9955, dt); if (Math.abs(is.speed) < .0002) is.speed = 0 }
      const ease = 1 - Math.pow(is.held ? .955 : .988, dt); is.yaw += (is.toYaw - is.yaw) * ease; is.pitch += (is.toPitch - is.pitch) * ease
    }
    const moving = !!is.out || !!is.held || !!is.speed || Math.abs(is.toYaw - is.yaw) > .0015 || Math.abs(is.toPitch - is.pitch) > .0015
    // A slow card draws it smaller while it moves, and sharp again when it stands still.
    const sharp = Math.min(2, devicePixelRatio || 1); if (moving && took > 40 && took < 400) is.scale = Math.max(.6, is.scale * .8); const want = Math.round(page.clientWidth * (moving ? Math.min(sharp, is.scale) : sharp)); if (page.width !== want) page.width = page.height = want
    is.thing.draw(is.yaw, is.pitch, is.tint, deep); const turned = !is.out && Math.cos(is.yaw - FRONT) < 0; setBehind((was) => (was === turned ? was : turned))
    if (moving) run(); else is.last = 0
  }
  useEffect(() => {
    const page = canvas.current, is = at.current; if (!page || !stage.current || !canTurn(name)) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, style = getComputedStyle(stage.current); page.width = page.height = Math.round(page.clientWidth * Math.min(2, devicePixelRatio || 1)); is.tint = rgbOf(stage.current)
    const thing = openTurning(page, name, { ...cut, font: style.fontFamily }); if (!thing) return
    let start = 0
    const wait = (now: number) => {
      start ||= now; is.frame = 0; const made = thing.ready(); if (made === null) return; if (!made) { is.frame = requestAnimationFrame(wait); return }
      // It stands as the picture stood, and then turns round once, so nobody has to be told that it can. Made late, it turns at once, and from the start.
      is.thing = thing; is.yaw = is.toYaw = FRONT; is.pitch = is.toPitch = LEAN; is.scale = 2; is.out = still || is.held ? null : { at: Math.max(start, now - after) }; thing.draw(is.yaw, is.pitch, is.tint, is.out ? 0 : 1); setReady(true); run()
    }
    is.frame = requestAnimationFrame(wait)
    return () => { cancelAnimationFrame(is.frame); is.frame = 0; thing.close(); is.thing = null; setReady(false) }
  }, [name, words])
  /** A hand on it ends the turn it makes by itself. */
  const take = () => { const is = at.current; if (is.out) { is.out = null; is.toYaw = is.yaw } return is }
  const round = (by: number) => { const is = take(); is.speed = 0; is.toYaw += by; is.toPitch = LEAN; run() }
  const flip = () => { const is = take(), n = Math.round((is.toYaw - FRONT) / WHOLE); is.speed = 0; is.toPitch = LEAN + (behind ? 0 : .05); is.toYaw = behind ? FRONT + n * WHOLE : n * WHOLE + Math.PI + (is.toYaw - FRONT - n * WHOLE < 0 ? -WHOLE : 0); run() }
  const down = (event: PointerEvent<HTMLDivElement>) => { event.currentTarget.setPointerCapture(event.pointerId); const is = take(); is.speed = 0; is.held = { x: event.clientX, y: event.clientY, yaw: is.toYaw, when: event.timeStamp }; run() }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const is = at.current, box = event.currentTarget.getBoundingClientRect()
    if (is.held) { const by = (event.clientX - is.held.x) / box.width, gone = Math.max(1, event.timeStamp - is.held.when), next = is.held.yaw - by * 4.4; is.speed = is.speed * .4 + ((next - is.toYaw) / gone) * .6; is.toYaw = next; is.toPitch = Math.max(-.7, Math.min(.3, is.toPitch - ((event.clientY - is.held.y) / box.height) * 1.2)); is.held = { x: event.clientX, y: event.clientY, yaw: next, when: event.timeStamp } }
    else if (event.pointerType === 'mouse' && !is.speed && !is.out) { const n = Math.round((is.toYaw - FRONT) / WHOLE) * WHOLE; if (Math.abs(is.toYaw - n - FRONT) < .7) { is.toYaw = n + FRONT - ((event.clientX - box.left) / box.width - .5) * .9; is.toPitch = LEAN - ((event.clientY - box.top) / box.height - .5) * .3 } }
    run()
  }
  const up = () => { const is = at.current; if (!is.held) return; if (matchMedia('(prefers-reduced-motion: reduce)').matches) is.speed = 0; is.held = null; is.toPitch = LEAN; run() }
  const key = (event: KeyboardEvent) => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); round(event.key === 'ArrowLeft' ? .5 : -.5) } }
  return { stage, canvas, ready, behind, flip, hands: { onKeyDown: key, onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } }
}
