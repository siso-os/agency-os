// origin: a brand's shop we built (its scripts for looking closer, the pictures of a thing and the ten seconds) and a partner shop's scratch card.
// Everything on the shop's page that needs a clock, the pointer or the scroll. The page stands complete without any of it.
import { useCallback, useEffect, useRef, useState, type PointerEvent as Pressed, type RefObject } from 'react'

const calm = () => typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches
/** Says so when the page's script runs, which a page made on a server does not know. */
export function useAwake() { const [on, set] = useState(false); useEffect(() => set(true), []); return on }
/** True for a moment after `yes()`: a button says "Added" and then its own word again. */
export function useMoment(ms = 1600): [boolean, () => void] {
  const [on, set] = useState(0)
  useEffect(() => { if (!on) return; const timer = setTimeout(() => set(0), ms); return () => clearTimeout(timer) }, [on, ms])
  return [on > 0, useCallback(() => set((n) => n + 1), [])]
}

/** What takes the place of a question takes the keyboard with it, but not before somebody answered. */
export function useFocus<T extends HTMLElement>(step: number) {
  const box = useRef<T>(null), was = useRef(step)
  useEffect(() => { if (was.current !== step) { was.current = step; box.current?.focus({ preventScroll: true }) } }, [step])
  return box
}

const scrollerOf = (from: HTMLElement): HTMLElement | null => { for (let one = from.parentElement; one; one = one.parentElement) if (/auto|scroll/.test(getComputedStyle(one).overflowY) && one.scrollHeight > one.clientHeight) return one; return null }
/** The picture is held still while the page goes by, and moves in on one point after another. A press on a point goes there. */
export function useCloser(points: readonly { x: number; y: number }[]) {
  const box = useRef<HTMLElement>(null), view = useRef<HTMLDivElement>(null), pan = useRef<HTMLDivElement>(null), [near, setNear] = useState(-1), many = points.length
  useEffect(() => {
    const at = box.current; if (!at) return
    const roll = scrollerOf(at), heard = roll ?? window
    let frame = 0
    const see = () => { frame = 0; const tall = roll?.clientHeight ?? innerHeight, gone = (roll?.getBoundingClientRect().top ?? 0) - at.getBoundingClientRect().top, step = (at.offsetHeight - tall) / (many + .6); setNear(step <= 0 || gone < step * .6 ? -1 : Math.min(many - 1, Math.floor((gone - step * .6) / step))) }
    const hear = () => { frame ||= requestAnimationFrame(see) }
    see(); heard.addEventListener('scroll', hear, { passive: true }); window.addEventListener('resize', hear)
    return () => { cancelAnimationFrame(frame); heard.removeEventListener('scroll', hear); window.removeEventListener('resize', hear) }
  }, [many])
  useEffect(() => {
    const one = points[near], inner = pan.current, outer = view.current; if (!inner || !outer) return
    if (!one) { inner.style.transform = 'none'; return }
    const z = outer.clientWidth < 700 ? 2.3 : 2, hold = (v: number, size: number, room: number, from: number) => Math.min(-from, Math.max(room - from - size * z, v))
    inner.style.transform = `translate(${hold(outer.clientWidth / 2 - inner.offsetLeft - one.x / 100 * inner.offsetWidth * z, inner.offsetWidth, outer.clientWidth, inner.offsetLeft)}px, ${hold(outer.clientHeight / 2 - inner.offsetTop - one.y / 100 * inner.offsetHeight * z, inner.offsetHeight, outer.clientHeight, inner.offsetTop)}px) scale(${z})`
  }, [near, points])
  const go = (n: number) => { const at = box.current; if (!at) return; const roll = scrollerOf(at), tall = roll?.clientHeight ?? innerHeight, step = (at.offsetHeight - tall) / (many + .6), by = at.getBoundingClientRect().top - (roll?.getBoundingClientRect().top ?? 0) + step * (n + 1.1); if (step <= 0) setNear(n); else (roll ?? window).scrollBy({ top: by, behavior: calm() ? 'instant' : 'smooth' }) }
  return { box, view, pan, near, go }
}

/** The pictures of a thing: one at a time on a wide page, a line that is swiped on a phone. */
export function useSlides(many: number) {
  const line = useRef<HTMLDivElement>(null), [at, set] = useState(0), lined = () => { const one = line.current; return !!one && one.scrollWidth > one.clientWidth + 4 }
  const show = (n: number) => { const next = (n + many) % many; if (lined()) line.current!.scrollTo({ left: next * line.current!.clientWidth, behavior: calm() ? 'instant' : 'smooth' }); set(next) }
  useEffect(() => {
    const one = line.current; if (!one) return
    let timer: ReturnType<typeof setTimeout>
    const hear = () => { clearTimeout(timer); timer = setTimeout(() => { if (one.scrollWidth > one.clientWidth + 4) set(Math.min(many - 1, Math.round(one.scrollLeft / one.clientWidth))) }, 60) }
    one.addEventListener('scroll', hear, { passive: true }); return () => { clearTimeout(timer); one.removeEventListener('scroll', hear) }
  }, [many])
  return { line, at: Math.min(at, Math.max(0, many - 1)), show }
}
/** True once this has been seen and is above the page: then the bar with the button comes. */
export function useGoneBy(of: RefObject<HTMLElement | null>) {
  const [gone, set] = useState(false)
  useEffect(() => { const one = of.current; if (!one || typeof IntersectionObserver === 'undefined') return; const eye = new IntersectionObserver(([seen]) => set(!seen!.isIntersecting && seen!.boundingClientRect.top < 0)); eye.observe(one); return () => eye.disconnect() }, [of])
  return gone
}

const WIDE = 560, HIGH = 320, OPEN_AT = .5
/** The layer that is rubbed off. `open` is said once, when half of it is gone. Its colours are those of the look. */
export function useScratch({ open, words, off }: { open(): void; words: [string, string]; off: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), last = useRef<{ x: number; y: number } | null>(null), down = useRef(false), rubbed = useRef(false), [big, small] = words
  useEffect(() => {
    const one = canvas.current, ink = one?.getContext('2d'); if (!one || !ink || off) return
    rubbed.current = false
    let live = true
    const draw = () => {
      if (!live || rubbed.current) return
      const by = Math.min(devicePixelRatio || 1, 2), read = getComputedStyle(one), foil = read.getPropertyValue('--br-pop').trim() || read.color, dark = read.getPropertyValue('--br-on-pop').trim() || read.backgroundColor
      one.width = WIDE * by; one.height = HIGH * by; ink.setTransform(by, 0, 0, by, 0, 0); ink.globalCompositeOperation = 'source-over'
      ink.fillStyle = foil; ink.fillRect(0, 0, WIDE, HIGH)
      ink.strokeStyle = 'white'; ink.globalAlpha = .22; ink.lineWidth = 6
      for (let x = -HIGH; x < WIDE; x += 28) { ink.beginPath(); ink.moveTo(x, 0); ink.lineTo(x + HIGH, HIGH); ink.stroke() }
      ink.globalAlpha = 1; ink.fillStyle = dark; ink.textAlign = 'center'; ink.textBaseline = 'middle'
      ink.font = `700 48px ${read.fontFamily}`; ink.fillText(big, WIDE / 2, HIGH / 2 - 18); ink.font = `500 26px ${read.fontFamily}`; ink.fillText(small, WIDE / 2, HIGH / 2 + 34)
    }
    // Letters that are still on their way are not there for a drawing: once they are, it is drawn once more, unless somebody rubs already.
    draw(); void document.fonts?.load(`700 44px ${getComputedStyle(one).fontFamily}`, big).then(draw, () => undefined)
    return () => { live = false }
  }, [off, big, small])
  const rub = (to: { clientX: number; clientY: number }) => {
    const one = canvas.current, ink = one?.getContext('2d'); if (!one || !ink) return
    const box = one.getBoundingClientRect(), x = (to.clientX - box.left) / box.width * WIDE, y = (to.clientY - box.top) / box.height * HIGH, from = last.current ?? { x, y }
    ink.globalCompositeOperation = 'destination-out'; ink.lineCap = 'round'; ink.lineJoin = 'round'; ink.lineWidth = 46
    ink.beginPath(); ink.moveTo(from.x, from.y); ink.lineTo(x, y); ink.stroke(); last.current = { x, y }; rubbed.current = true
  }
  const lift = () => {
    if (!down.current) return
    down.current = false; last.current = null
    const one = canvas.current, ink = one?.getContext('2d'); if (!one || !ink) return
    const { data } = ink.getImageData(0, 0, one.width, one.height); let clear = 0, all = 0
    for (let n = 3; n < data.length; n += 16) { all += 1; if (!data[n]) clear += 1 }
    if (all && clear / all >= OPEN_AT) open()
  }
  return { canvas, hands: { onPointerDown: (e: Pressed<HTMLCanvasElement>) => { down.current = true; last.current = null; e.currentTarget.setPointerCapture?.(e.pointerId); rub(e) }, onPointerMove: (e: Pressed<HTMLCanvasElement>) => { if (down.current) rub(e) }, onPointerUp: lift, onPointerCancel: lift } }
}

const DARK = 3000, TEN = 10_000, LONG = 30_000
export interface Ten { state: 'still' | 'runs' | 'dark' | 'done'; ms: number; /** How far from ten, in thousandths; under nothing is too short. */ off: number }
/** The clock that is stopped on ten without looking. */
export function useTen(done: () => void) {
  const [now, set] = useState<Ten>({ state: 'still', ms: 0, off: 0 }), began = useRef(0), said = useRef(done); useEffect(() => { said.current = done })
  const runs = now.state === 'runs' || now.state === 'dark'
  const stop = useCallback(() => { if (!began.current) return; const ms = Math.round(performance.now() - began.current); began.current = 0; set({ state: 'done', ms, off: ms - TEN }); if (ms < LONG) said.current() }, [])
  useEffect(() => {
    if (!runs) return
    let frame = 0
    const draw = () => { const ms = performance.now() - began.current; if (ms > LONG) { stop(); return } set((was) => (ms >= DARK && was.state === 'dark' ? was : { state: ms >= DARK ? 'dark' : 'runs', ms, off: 0 })); frame = requestAnimationFrame(draw) }
    frame = requestAnimationFrame(draw); return () => cancelAnimationFrame(frame)
  }, [runs, stop])
  return { now, press: () => { if (began.current) { stop(); return } began.current = performance.now(); set({ state: 'runs', ms: 0, off: 0 }) } }
}

const KEY = 'shop-age'
/** The question at the door. It is asked again after thirty days, and nothing else about anybody is kept. */
export function useAge(age: number | undefined) {
  const door = useRef<HTMLDialogElement>(null), [state, set] = useState<'asks' | 'young' | 'in'>(age ? 'asks' : 'in')
  useEffect(() => {
    if (!age) { set('in'); return }
    let kept = ''; try { kept = localStorage.getItem(KEY) ?? '' } catch { /* It asks each time then. */ }
    const [years, until] = kept.split(':').map(Number); set(years! >= age && until! > Date.now() ? 'in' : 'asks')
  }, [age])
  // The server sends the door open, so it stands there without a script too. With one it also holds the keyboard, and Escape does not open it.
  const shut = () => { const one = door.current; if (!one?.showModal) return; one.removeAttribute('open'); one.showModal() }
  useEffect(() => { if (state === 'asks') shut() }, [state])
  return { door, state, shut, yes: () => { try { localStorage.setItem(KEY, `${age}:${Date.now() + 30 * 86_400_000}`) } catch { /* As above. */ } set('in') }, no: () => set('young') }
}

/** Beside the list of sections stands the shop. The one that is worked on is brought into sight there, once it is drawn. */
export function useSeen() {
  const view = useRef<HTMLDivElement>(null), [ask, set] = useState({ id: '', n: 0 })
  useEffect(() => { const one = ask.id ? view.current?.querySelector(`[id="${CSS.escape(ask.id)}"]`) : null; if (one && view.current) view.current.scrollBy({ top: one.getBoundingClientRect().top - view.current.getBoundingClientRect().top - 60, behavior: calm() ? 'instant' : 'smooth' }) }, [ask])
  return { view, see: useCallback((id: string) => set(({ n }) => ({ id, n: n + 1 })), []) }
}
