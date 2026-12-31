// origin: siso build. A button says inside itself how it went: a ring turns while it works, then a tick is drawn where the ring stood, or it shakes its
// head and the reason stands beside it. The button never changes its width. The mark takes the place of its sign when it has one; a button of words
// alone makes room beside them when it is wide enough, and is the mark for a moment when it is not. (The least time a ring is seen, so that a fast
// answer is no flash, is Arc's idea: uiarc.dev, action-swap, MIT.)
//
// `works(el)` starts it and gives back what ends it. `went(el, 'done' | 'no', why)` says it at once. `told('done' | 'no')` says it to whatever was
// pressed last, for a message that does not know its button: the kit's toast calls it, so every page has it without a word.
import { EASE, MOST, MOVE, still } from '../motion/time.ts'
import { feel } from './feel.ts'
import { inkless } from './ink.ts'
import { gestureOf } from './signs.ts'

export type How = 'done' | 'no'
/** What a handler can say about how it went: `true` it did, `false` it did not, or in words why not. Nothing: it says nothing. */
export type Answer = void | boolean | string

/** A reply that is here sooner than this needs no ring. */
const SOON_MS = 160
/** A ring that is shown is seen, and is no flash. */
const LEAST_MS = 420
/** How long the tick stands before the words are back. */
const STANDS_MS = 900
const WHY_MS = 5_000
const SVG = 'http://www.w3.org/2000/svg', RING = 2 * Math.PI * 8.5
const TICK = 'svg[data-icon*=check], svg[class*=check], svg[class*=Check], svg[data-tick]'

interface Mark { box: HTMLElement; ring: SVGCircleElement; tick: SVGPathElement; turn?: Animation; waits: number; undo: (() => void)[]; watch: MutationObserver }
interface State { mark?: Mark; how?: How; soon?: ReturnType<typeof setTimeout>; since: number; over?: ReturnType<typeof setTimeout>; ends?: ReturnType<typeof setTimeout> }
const states = new WeakMap<HTMLElement, State>()
const stateOf = (el: HTMLElement) => { let one = states.get(el); if (!one) states.set(el, one = { since: 0 }); return one }

/** Where the mark stands in a button, and what makes way for it. */
type Place = { x: number; y: number; size: number } & ({ way: 'sign'; sign: SVGElement } | { way: 'beside'; by: number } | { way: 'over' })
function placeIn(el: HTMLElement): Place {
  const box = el.getBoundingClientRect(), zoom = el.offsetWidth ? box.width / el.offsetWidth : 1
  const at = (x: number, y: number) => ({ x: (x - box.left) / zoom - el.clientLeft, y: (y - box.top) / zoom - el.clientTop })
  const sign = [...el.querySelectorAll<SVGElement>('svg')].find((one) => !one.closest('[data-touch-mark]') && one.getClientRects().length)
  if (sign) { const own = sign.getBoundingClientRect(); return { way: 'sign', sign, ...at(own.left + own.width / 2, own.top + own.height / 2), size: Math.max(14, Math.min(20, own.width / zoom)) } }
  const size = 16, words = document.createRange(); words.selectNodeContents(el)
  const text = words.getBoundingClientRect(), middle = at(text.left + text.width / 2, text.top + text.height / 2), free = (text.left - box.left) / zoom, by = size + 8
  if (!el.childElementCount && free > by + 10 && Math.abs((box.right - text.right) / zoom - free) < 4) return { way: 'beside', by, x: at(text.left, 0).x - by / 2 + size / 2, y: middle.y, size }
  return { way: 'over', x: middle.x, y: middle.y, size }
}
/** Only a button is told how it went, and only one with a line of words or a sign: a tile with a picture on it is not covered. */
const holds = (el: HTMLElement) => el.matches('button, [role=button], a') && el.offsetHeight <= 72 && el.offsetHeight > 0 && !el.querySelector('img, video')

function place(el: HTMLElement, mark: Mark) {
  for (const back of mark.undo.splice(0)) back()
  const at = placeIn(el), ms = still() ? 0 : MOVE.quick
  if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; mark.undo.push(() => { el.style.removeProperty('position') }) }
  /** What stood there goes, as long as the mark does, and is back at once when the mark leaves: nobody looks at an empty button. */
  const away = (one: Element, gone: Keyframe, here: Keyframe, long = ms) => {
    const hides = one.animate([gone], { duration: long, easing: EASE.out, fill: 'forwards' })
    mark.undo.push(() => { hides.cancel(); if (!still()) one.animate([gone, here], { duration: long, easing: EASE.out }) })
  }
  mark.waits = still() || at.way === 'sign' ? 0 : MOVE.press // words make room first
  if (at.way === 'sign') away(at.sign, { opacity: 0, scale: '.6' }, { opacity: 1, scale: '1' })
  if (at.way === 'beside') away(el, { textIndent: `${at.by}px` }, { textIndent: '0px' }, still() ? 0 : MOVE.leave)
  if (at.way === 'over') { const inked = inkless(el, ms); mark.undo.push(() => inked(still() ? 0 : ms)); for (const one of el.children) if (one !== mark.box) away(one, { opacity: 0 }, { opacity: 1 }) }
  Object.assign(mark.box.style, { left: `${at.x - at.size / 2}px`, top: `${at.y - at.size / 2}px`, width: `${at.size}px`, height: `${at.size}px` })
  el.append(mark.box)
}
function draw(el: HTMLElement): Mark {
  const box = document.createElement('span'), svg = document.createElementNS(SVG, 'svg'), ring = document.createElementNS(SVG, 'circle'), tick = document.createElementNS(SVG, 'path')
  box.setAttribute('data-touch-mark', ''); box.setAttribute('aria-hidden', 'true')
  Object.assign(box.style, { position: 'absolute', display: 'block', pointerEvents: 'none', lineHeight: '0', color: 'inherit' })
  svg.setAttribute('viewBox', '0 0 24 24'); Object.assign(svg.style, { width: '100%', height: '100%', display: 'block', overflow: 'visible', fill: 'none', stroke: 'currentColor', strokeWidth: '2.4', strokeLinecap: 'round', strokeLinejoin: 'round', opacity: '1' })
  for (const [name, value] of [['cx', '12'], ['cy', '12'], ['r', '8.5']] as const) ring.setAttribute(name, value)
  tick.setAttribute('d', 'M5.5 12.6l4.2 4.2 8.8-9.4')
  Object.assign(ring.style, { strokeDasharray: `${RING * .28} ${RING}`, transformOrigin: '12px 12px', opacity: '0' }); tick.style.opacity = '0'
  svg.append(ring, tick); box.append(svg)
  const mark: Mark = { box, ring, tick, waits: 0, undo: [], watch: new MutationObserver(() => { if (!box.isConnected && el.isConnected) place(el, mark) }) }
  place(el, mark); mark.watch.observe(el, { childList: true })
  return mark
}
function turns(mark: Mark) {
  mark.ring.style.opacity = '1'
  if (!still()) mark.box.animate({ opacity: [0, 1], scale: ['.6', '1'] }, { duration: MOVE.quick, delay: mark.waits, easing: EASE.out, fill: 'backwards' })
  // Less movement asked for: it still has to be seen that something is going on, so it breathes and does not turn.
  mark.turn = still() ? mark.ring.animate({ opacity: [1, .35, 1] }, { duration: 1_600, iterations: Infinity }) : mark.ring.animate({ rotate: ['-90deg', '270deg'] }, { duration: 760, iterations: Infinity })
}
function ticks(mark: Mark, wait: number) {
  const { ring, tick } = mark, was = ring.style.opacity === '1', long = tick.getTotalLength?.() || 20
  tick.style.opacity = '1'
  if (still()) { mark.turn?.cancel(); ring.style.opacity = '0'; return }
  if (was) ring.animate([{ strokeDasharray: `${RING * .28} ${RING}`, opacity: 1 }, { strokeDasharray: `${RING} ${RING}`, opacity: 0 }], { duration: MOVE.leave, easing: EASE.out, fill: 'forwards' })
  tick.animate([{ strokeDasharray: `${long}`, strokeDashoffset: `${long}`, opacity: 0 }, { opacity: 1, offset: .01 }, { strokeDasharray: `${long}`, strokeDashoffset: '0', opacity: 1 }], { duration: MOVE.room, delay: was ? MOVE.press : wait, easing: EASE.out, fill: 'backwards' })
}
function wipe(el: HTMLElement, state: State) {
  const { mark } = state; if (!mark) return
  state.mark = undefined; mark.watch.disconnect(); for (const back of mark.undo.splice(0)) back()
  if (still() || !mark.box.isConnected) { mark.box.remove(); return }
  const gone = mark.box.animate({ opacity: [1, 0], scale: ['1', '.7'] }, { duration: MOVE.press, easing: EASE.out, fill: 'forwards' }); gone.onfinish = gone.oncancel = () => mark.box.remove()
}
const calm = (state: State) => { clearTimeout(state.soon); clearTimeout(state.over); clearTimeout(state.ends) }

/** It shakes its head: three small steps to the side, and stands where it stood. */
export function shake(el: HTMLElement) {
  if (still() || typeof el.animate !== 'function') return
  el.animate({ translate: ['0px', '-4px', '3.5px', '-2.5px', '1.5px', '0px'] }, { duration: MOST, easing: 'ease-in-out', composite: 'add' })
}
let line: { box: HTMLElement; ends: () => void } | undefined
/** Why it did not go, in one line beside the button. It goes with the next press, with the page moving on, or by itself. */
export function sayWhy(el: HTMLElement, why: string) {
  line?.ends()
  const box = document.createElement('div'); box.setAttribute('data-touch-why', ''); box.setAttribute('role', 'alert'); box.setAttribute('popover', 'manual'); box.textContent = why
  // Inside an open dialog the page behind it is not read out, so the line goes in there with its button.
  ;(el.closest('dialog, [role=dialog], [role=alertdialog]') ?? document.body).append(box); box.showPopover?.()
  const at = el.getBoundingClientRect(), own = box.getBoundingClientRect(), under = at.bottom + 8 + own.height < innerHeight - 8, far = Math.max(12, Math.min(innerWidth - own.width - 12, at.left + at.width / 2 - own.width / 2))
  box.style.left = `${far}px`; box.style.top = `${under ? at.bottom + 8 : Math.max(8, at.top - own.height - 8)}px`
  if (!still()) box.animate({ opacity: [0, 1], translate: [`0 ${under ? -4 : 4}px`, '0 0'] }, { duration: MOVE.quick, easing: EASE.out })
  const ends = () => { clearTimeout(late); box.remove(); if (line?.box === box) line = undefined; for (const name of ['pointerdown', 'keydown', 'scroll', 'hashchange', 'resize']) window.removeEventListener(name, ends, { capture: true }) }
  const late = setTimeout(ends, WHY_MS); line = { box, ends }
  setTimeout(() => { if (line?.box === box) for (const name of ['pointerdown', 'keydown', 'scroll', 'hashchange', 'resize']) window.addEventListener(name, ends, { capture: true, passive: true }) }, MOVE.quick)
}

/** Says at once how it went. */
export function went(el: HTMLElement, how: How, why?: string) {
  if (!el.isConnected || typeof el.animate !== 'function') return
  const state = stateOf(el), shown = state.mark && !state.how ? LEAST_MS - (performance.now() - state.since) : 0
  calm(state); state.how = how; el.removeAttribute('aria-busy')
  const say = () => {
    if (!el.isConnected) return wipe(el, state)
    feel(how)
    if (how === 'no') { wipe(el, state); shake(el); if (why) sayWhy(el, why); state.how = undefined; return }
    // The page draws a tick of its own there: then that is the answer.
    if (el.querySelector(TICK) || !holds(el)) { wipe(el, state); state.how = undefined; return }
    const wait = state.mark ? 0 : gestureOf(el)
    const go = () => { if (!el.isConnected || el.querySelector(TICK)) { wipe(el, state); state.how = undefined; return } state.mark ??= draw(el); ticks(state.mark, 40); state.ends = setTimeout(() => { wipe(el, state); state.how = undefined }, STANDS_MS) }
    if (wait) state.over = setTimeout(go, wait); else go()
  }
  if (shown > 0) state.over = setTimeout(say, shown); else say()
}
/** It is at work from now on. Gives back what says how it went; with nothing said, it just stops working. */
export function works(el: HTMLElement): (how?: How, why?: string) => void {
  const state = stateOf(el); calm(state); if (state.how) { wipe(el, state); state.how = undefined }
  let over = false
  el.setAttribute('aria-busy', 'true')
  state.soon = setTimeout(() => { if (!el.isConnected || !holds(el)) return; state.since = performance.now(); state.mark ??= draw(el); turns(state.mark) }, SOON_MS)
  return (how, why) => {
    if (over) return
    over = true
    if (state.how) return
    if (how) return went(el, how, why)
    calm(state); el.removeAttribute('aria-busy')
    const left = state.mark ? LEAST_MS - (performance.now() - state.since) : 0
    if (left > 0) state.over = setTimeout(() => { if (!state.how) wipe(el, state) }, left); else wipe(el, state)
  }
}
/** Follows a promise: the ring turns until it is here, and what it says is said. A failure stays a failure for whoever watches for those. */
export function follow(el: HTMLElement, going: PromiseLike<unknown>, says = false): Promise<void> {
  const end = works(el)
  return Promise.resolve(going).then((said) => { if (!says || said === undefined || said === null) end(); else if (typeof said === 'string') end('no', said); else end(said === false ? 'no' : 'done') }, (error: unknown) => { end('no'); throw error })
}

interface Press { el: HTMLElement; when: number }
let presses: Press[] = [], last: Press | undefined
/** What starts to work this soon after a press works because of it. */
const BY_IT_MS = 1_000
/** Several buttons wait for one piece of work, and one of them was pressed for it: is it this one? With no press just before, it is. */
export const isWorker = (el: HTMLElement) => !last || last.el === el || !last.el.isConnected || performance.now() - last.when > BY_IT_MS
/** A message that comes later than this after a press is not the answer to it. */
const LATE_MS = 4_000
/** At once: nothing else can have asked for it. */
const NOW_MS = 120
/** Whose answer a message is that comes now. Two buttons pressed and neither answered yet: nobody can know, so nobody is told. */
export function whose(now = performance.now(), all: readonly Press[] = presses): HTMLElement | undefined {
  const last = all.at(-1); if (!last || now - last.when > LATE_MS) return
  if (now - last.when > NOW_MS && all.some((one) => one.el !== last.el && now - one.when <= LATE_MS)) return
  return last.el
}
export function told(how: How) {
  if (!presses.length || typeof document === 'undefined') return
  let el = whose(); presses = []
  if (!el) return
  // After the page has been drawn with the news: the button may be gone by then, and a menu has given the way back to what opened it.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!el!.isConnected || !el!.getClientRects().length) { const back = document.activeElement; el = back instanceof HTMLElement && back.matches('button[aria-haspopup]') ? back : undefined }
    if (el) went(el, how)
  }))
}
const BUTTON = 'button, [role=button], [role=menuitem]', NOT = '[role=tab], [role=option], [role=switch], [role=radio], [role=checkbox]'
/** Notes what was pressed, so that a message can find it. Gives back what ends it. */
export function notePresses(): () => void {
  if (typeof document === 'undefined') return () => {}
  const note = (event: Event) => {
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>(BUTTON) : null, now = performance.now()
    if (!el || el.matches(NOT)) return
    last = { el, when: now }; presses = [...presses.filter((one) => now - one.when < LATE_MS), last]
  }
  window.addEventListener('click', note, { capture: true, passive: true })
  return () => { window.removeEventListener('click', note, { capture: true }); presses = []; last = undefined }
}
