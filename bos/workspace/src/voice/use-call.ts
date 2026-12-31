// origin: siso build. The call as the page draws it: again when something about it changes, and past React for what moves all the time.
import { useEffect, useLayoutEffect, useSyncExternalStore, type RefObject } from 'react'
import type { Point } from '../base/model.ts'
import type { Call } from './call.ts'
import type { Key } from './sound.ts'

/** Drawn again when the call changes. */
export function useCall(call: Call): Call { useSyncExternalStore(call.hear, call.shot); return call }
/** Who talks at this moment. */
export function useTalks(call: Call): readonly Key[] { return useSyncExternalStore(call.meter.hear, () => call.meter.talks) }
/** `--loud` on this element follows a voice. */
export function useLoud(of: RefObject<HTMLElement | null>, call: Call, key: Key) { useLayoutEffect(() => (of.current ? call.meter.show(of.current, key) : undefined), [of, call, key]) }
/** A camera or a screen, playing. */
export function useFilm(of: RefObject<HTMLVideoElement | null>, stream: MediaStream | null) {
  useLayoutEffect(() => { const film = of.current; if (!film) return; film.srcObject = stream; void film.play().catch(() => undefined); return () => { film.srcObject = null } }, [of, stream])
}

const TAU = Math.PI * 2, STILL = '(prefers-reduced-motion: reduce)'
/** The edge of the page above the call moves with the voices: each one lifts it in their own colour, right above their own face. */
export function useEdge(of: RefObject<HTMLCanvasElement | null>, faces: RefObject<HTMLElement | null>, call: Call) {
  useEffect(() => {
    const canvas = of.current, pen = canvas?.getContext('2d')
    if (!canvas || !pen || matchMedia(STILL).matches) return
    let wide = 0, tall = 0, flat = true, spots: { key: string; x: number; hue: string }[] = [], n = 0
    const measure = () => {
      const box = canvas.getBoundingClientRect(), fine = Math.min(2, devicePixelRatio || 1)
      if (box.width !== wide || box.height !== tall) { wide = box.width; tall = box.height; canvas.width = Math.round(wide * fine); canvas.height = Math.round(tall * fine); pen.setTransform(fine, 0, 0, fine, 0, 0) }
      spots = [...(faces.current?.querySelectorAll<HTMLElement>('[data-voice]') ?? [])].filter((one) => !one.hasAttribute('data-off')).map((one) => { const { left, width } = one.getBoundingClientRect(); return { key: one.dataset.voice!, x: left + width / 2 - box.left, hue: one.style.getPropertyValue('--h') || '250' } })
    }
    const wave = (x: number, across: number, high: number, turn: number, hue: string, alpha: number) => {
      pen.beginPath(); pen.moveTo(x - across, tall)
      for (let at = -across; at <= across; at += 5) { const near = Math.cos((at / across) * Math.PI / 2) ** 2; pen.lineTo(x + at, tall - high * near * (.74 + .26 * Math.sin(at / 13 + turn))) }
      pen.lineTo(x + across, tall); pen.closePath(); pen.fillStyle = `oklch(.68 .17 ${hue} / ${alpha})`; pen.fill()
    }
    return call.meter.each((now) => {
      const loud = spots.some(({ key }) => (call.meter.levels.get(key) ?? 0) > .03)
      if (n++ % 30 === 0) measure()
      if (!loud && flat) return
      pen.clearRect(0, 0, wide, tall); flat = !loud
      for (const { key, x, hue } of spots) {
        const level = (call.meter.levels.get(key) ?? 0) ** .8
        if (level <= .05) continue
        const across = Math.min(wide / 3, 62 + level * 88)
        wave(x, across * 1.35, level * tall * .62, -now / 160, hue, .34); wave(x, across, level * tall * .94, (now / 110) % TAU, hue, 1)
      }
    })
  }, [of, faces, call])
}

/** Somebody who points and then does not move fades after so long. */
const RESTS = 3_000, EVERY = 33
/** The arrows of everybody on a shared screen (each an element with `data-tab`), and yours, told to them. */
export function usePointers(of: RefObject<HTMLElement | null>, call: Call, on: string) {
  useEffect(() => {
    const root = of.current
    if (!root) return
    const gone = new Map<string, ReturnType<typeof setTimeout>>(), arrow = (tab: string) => root.querySelector<HTMLElement>(`[data-tab="${CSS.escape(tab)}"]`)
    const ring = (x: number, y: number, hue: string) => {
      const one = document.createElement('i')
      one.className = 'ws-tap'; one.style.setProperty('--h', hue); one.style.insetInlineStart = `${x * 100}%`; one.style.insetBlockStart = `${y * 100}%`
      root.append(one); one.addEventListener('animationend', () => one.remove()); setTimeout(() => one.remove(), 1_200)
    }
    const off = call.onPoint((tab, at) => {
      const one = arrow(tab)
      if (!one) return
      clearTimeout(gone.get(tab))
      if (at.off || at.on !== on) { delete one.dataset.on; return }
      one.style.insetInlineStart = `${at.x * 100}%`; one.style.insetBlockStart = `${at.y * 100}%`; one.dataset.on = ''
      if (at.tap) ring(at.x, at.y, one.style.getPropertyValue('--h'))
      gone.set(tab, setTimeout(() => { delete one.dataset.on }, RESTS))
    })
    let last = 0, waits: Point | null = null, timer: ReturnType<typeof setTimeout> | undefined
    const place = (event: PointerEvent): Point => { const { left, top, width, height } = root.getBoundingClientRect(); return { on, x: Math.min(1, Math.max(0, (event.clientX - left) / width)), y: Math.min(1, Math.max(0, (event.clientY - top) / height)) } }
    const send = () => { timer = undefined; if (waits) { call.point(waits); waits = null; last = Date.now() } }
    const move = (event: PointerEvent) => { waits = place(event); timer ??= setTimeout(send, Math.max(0, EVERY - (Date.now() - last))) }
    const leave = () => { clearTimeout(timer); timer = undefined; waits = null; call.point({ on, x: 0, y: 0, off: true }) }
    const tap = (event: PointerEvent) => { const at = place(event); call.point({ ...at, tap: true }); ring(at.x, at.y, root.dataset.hue ?? '250') }
    root.addEventListener('pointermove', move); root.addEventListener('pointerleave', leave); root.addEventListener('pointerdown', tap)
    return () => { off(); leave(); for (const one of gone.values()) clearTimeout(one); root.removeEventListener('pointermove', move); root.removeEventListener('pointerleave', leave); root.removeEventListener('pointerdown', tap) }
  }, [of, call, on])
}
/** M switches the microphone; Space opens it for as long as it is held. Not while somebody writes. */
export function useTalkKeys(call: Call) {
  useEffect(() => {
    let held = false
    const free = (event: KeyboardEvent) => { const at = event.target; return !(at instanceof HTMLElement && (at.isContentEditable || at.closest('input, textarea, select, button, a, [role="dialog"], [role="menu"]'))) && !event.metaKey && !event.ctrlKey && !event.altKey }
    const down = (event: KeyboardEvent) => {
      if (!free(event) || event.repeat) { if (held && event.key === ' ') event.preventDefault(); return }
      if (event.key.toLowerCase() === 'm') void call.talk(!call.mine.mic)
      else if (event.key === ' ') { event.preventDefault(); if (!call.mine.mic) { held = true; void call.talk(true) } }
    }
    const up = (event: KeyboardEvent) => { if (event.key === ' ' && held) { held = false; void call.talk(false) } }, blur = () => { if (held) { held = false; void call.talk(false) } }
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur)
    return () => { blur(); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur) }
  }, [call])
}
