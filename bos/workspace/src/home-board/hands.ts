// origin: siso build. Hands on the cards of the first page: lift one and the others make room, draw its edge and they give way, or do the
// same with the keys. While a hand is on it the page is not drawn again: a line of style says the order (arrange.tsx), the cards glide to
// it, and only what comes of it is kept, as one step back.
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { COLUMNS, fairSpan, placeWidget, setWidgetSpan, showWidget, type HomeBoardLayout, type HomeWidgetId } from './engine.ts'
import { nearest, reach } from './pack.ts'
import { step } from './store.ts'

const GLIDE = 220, SETTLE = 260, OUT = 'cubic-bezier(.2, .8, .2, 1)', LONG = 280
export const calm = () => typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches

/** The cards that lie on this board, by name. */
export const cardsOf = (board: HTMLElement) => new Map([...board.querySelectorAll<HTMLElement>(':scope > [data-home-widget]')].map((one) => [one.dataset.homeWidget as HomeWidgetId, one]))
const seen = (one: HTMLElement) => one.offsetWidth > 0 && getComputedStyle(one).visibility !== 'hidden'
const still = (one: HTMLElement) => { for (const move of one.getAnimations()) if (move.id === 'ws-arr') move.cancel() }

/** Makes a change, and lets every card glide from where it was seen to where it lies now. It ends where it ends: nothing swings. */
export function glide(board: HTMLElement | null, change: () => void, held?: HTMLElement): void {
  if (!board || calm()) return change()
  const was = new Map([...cardsOf(board).values()].filter(seen).map((one) => [one, one.getBoundingClientRect()]))
  change()
  for (const one of cardsOf(board).values()) {
    if (one === held || !seen(one)) continue
    still(one)
    const from = was.get(one), to = one.getBoundingClientRect()
    if (!from) { one.animate({ opacity: [0, 1], scale: ['.96', '1'] }, { id: 'ws-arr', duration: 200, easing: OUT }); continue }
    const x = from.left - to.left, y = from.top - to.top
    if (Math.abs(x) > 1 || Math.abs(y) > 1) one.animate({ translate: [`${x}px ${y}px`, '0px 0px'] }, { id: 'ws-arr', duration: GLIDE, easing: OUT })
  }
}

/** Keeps a step, and brings the card it was about to where it is seen. */
export const keepStep = (on: HTMLElement | null, next: HomeBoardLayout, id?: HomeWidgetId | null) => {
  flushSync(() => { step(next) })
  if (on && id) cardsOf(on).get(id)?.scrollIntoView?.({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
}

const trayBox = () => document.querySelector('[data-home-tray]')?.getBoundingClientRect()
const trayTop = () => trayBox()?.top ?? Infinity
const hides = (layout: HomeBoardLayout, id: HomeWidgetId) => !!layout.widgets.find((one) => one.id === id)?.hidden
/** How many columns somebody means who has drawn the edge this far. */
export const columnsAt = (width: number, column: number, gap: number) => Math.max(1, Math.min(3, Math.round((width + gap) / (column + gap))))

interface Grip { id: HomeWidgetId; how: 'move' | 'size'; card: HTMLElement; x: number; y: number; dx: number; dy: number; draft: HomeBoardLayout; away: boolean; pointer: number; /** What rolls when the hand is at its edge. */ page: HTMLElement | null }
export interface Held { id: HomeWidgetId; how: 'move' | 'size'; /** Over the tray: let go of here it is put away. */ away: boolean }

/** `board`: the element the cards lie in. `layout`: as it is kept. */
export function useHands(board: HTMLElement | null, layout: HomeBoardLayout | null, phone: boolean) {
  const [draft, setDraft] = useState<HomeBoardLayout | null>(null), [held, setHeld] = useState<Held | null>(null)
  const grip = useRef<Grip | null>(null), stop = useRef<(() => void) | null>(null)
  const now = useRef({ board, layout, phone }); now.current = { board, layout, phone }
  // Once a card is lifted the finger carries it, and the page does not go along. This has to listen before the finger comes down: an iPhone
  // heeds no listener that is added later.
  const [hold] = useState(() => (event: Event) => { if (grip.current && event.cancelable) event.preventDefault() })
  useEffect(() => {
    addEventListener('touchmove', hold, { passive: false }); addEventListener('contextmenu', hold)
    return () => { removeEventListener('touchmove', hold); removeEventListener('contextmenu', hold); stop.current?.() }
  }, [hold])

  /** Where the top of the card is seen. On a phone never lower than its first line above the tray: whoever goes further down still sees what they carry. */
  const topOf = (at: Grip) => Math.min(at.y - at.dy, now.current.phone ? trayTop() - 60 : Infinity)
  /** What the place of the hand says now. On a desk the tray stands beside the page: there it is what lies under the hand. */
  const says = (at: Grip) => {
    const page = at.page?.getBoundingClientRect() ?? { top: -Infinity, bottom: Infinity }
    if (now.current.phone) return reach(at.y, page, trayBox())
    return document.elementsFromPoint(at.x, at.y).some((one) => one.closest('[data-home-tray]')) ? { away: true, roll: 0 } : reach(at.y, page)
  }
  /** The card stands under the hand, wherever its place on the board is by now. */
  const follow = () => {
    const at = grip.current, on = now.current.board?.getBoundingClientRect(); if (!at || !on || at.how === 'size') return
    const { style } = document.documentElement; style.setProperty('--hand-x', `${at.x}px`); style.setProperty('--hand-y', `${at.y}px`)
    // A phone has one column: there it goes up and down, and stays whole.
    at.card.style.translate = `${now.current.phone ? 0 : at.x - at.dx - on.left - at.card.offsetLeft}px ${topOf(at) - on.top - at.card.offsetTop}px`
  }
  const put = (next: HomeBoardLayout) => {
    const at = grip.current; if (!at || next === at.draft) return
    at.draft = next; glide(now.current.board, () => { flushSync(() => { setDraft(next) }) }, at.how === 'move' ? at.card : undefined); follow()
  }
  const place = () => {
    const at = grip.current, on = now.current.board, box = on?.getBoundingClientRect(); if (!at || !on || !box) return
    if (at.how === 'size') {
      // On a tablet the board has two columns: both of them is the whole width.
      const look = getComputedStyle(on), gap = parseFloat(look.columnGap) || 0, all = look.gridTemplateColumns.split(' ').length, inner = on.clientWidth - (parseFloat(look.paddingInlineStart) || 0) * 2
      const many = columnsAt(at.x - box.left - at.card.offsetLeft, (inner - gap * (all - 1)) / all, gap)
      return put(setWidgetSpan(at.draft, at.id, fairSpan(at.id, many >= all ? 3 : many)))
    }
    const { away } = says(at)
    if (away !== at.away) { at.away = away; document.documentElement.toggleAttribute('data-carried', away); setHeld({ id: at.id, how: at.how, away }) }
    follow(); if (away) return
    if (hides(at.draft, at.id)) {
      // Out of the tray it has room on the page from here on. The others go straight to where they make that room, not by way of the top.
      const out = showWidget(at.draft, at.id, true, 0); at.draft = out; glide(on, () => { flushSync(() => { setDraft(out) }) }, at.card)
      still(at.card); at.dx = at.card.offsetWidth / 2; follow()
    }
    // Of the cards that are to be seen; where one lies among all that are shown is counted from the one it goes before.
    const cards = cardsOf(on), look = getComputedStyle(on), gap = { x: parseFloat(look.columnGap) || 0, y: parseFloat(look.rowGap) || 0 }, columns = look.gridTemplateColumns.split(' ').length, from = { x: parseFloat(look.paddingInlineStart) || 0, y: parseFloat(look.paddingBlockStart) || 0 }
    const seen = at.draft.widgets.filter((one) => !one.hidden && cards.has(one.id)), lies = seen.map(({ id, span }) => ({ id, wide: COLUMNS[span], high: cards.get(id)!.offsetHeight }))
    const column = (on.clientWidth - from.x * 2 - gap.x * (columns - 1)) / columns, held = { x: at.x - at.dx - box.left + at.card.offsetWidth / 2, y: topOf(at) - box.top + at.card.offsetHeight / 2 }
    const to = nearest(lies, at.id, held, { columns, column, gap, from }); if (to < 0 || lies[to]!.id === at.id) return
    const before = lies.filter((one) => one.id !== at.id)[to]?.id, shown = at.draft.widgets.filter((one) => !one.hidden && one.id !== at.id)
    put(placeWidget(at.draft, at.id, before ? shown.findIndex((one) => one.id === before) : shown.length))
  }
  const end = (kept: boolean) => {
    const at = grip.current, on = now.current.board; stop.current?.(); if (!at || !on) return
    grip.current = null; const root = document.documentElement; root.style.removeProperty('--hand-x'); root.style.removeProperty('--hand-y')
    const from = at.card.getBoundingClientRect(), next = !kept ? now.current.layout! : at.away ? showWidget(now.current.layout!, at.id, false) : at.draft
    delete at.card.dataset.held
    glide(on, () => { at.card.style.translate = ''; keepStep(on, next, now.current.phone && !at.away ? at.id : null); flushSync(() => { setHeld(null); setDraft(null) }) }, at.card)
    if (at.how === 'size' || at.away || calm()) return
    // It is laid down where it belongs: from the hand to its place, in one movement.
    const to = at.card.getBoundingClientRect(); still(at.card)
    at.card.animate({ translate: [`${from.left - to.left}px ${from.top - to.top}px`, '0px 0px'], scale: ['1.015', '1'], zIndex: ['3', '3'] }, { id: 'ws-arr', duration: SETTLE, easing: OUT })
  }
  const begin = (id: HomeWidgetId, how: Grip['how'], point: { x: number; y: number; pointer: number }) => {
    const { board: on, layout: kept } = now.current; if (!on || !kept || grip.current) return
    const card = cardsOf(on).get(id); if (!card) return
    let frame = 0, page: HTMLElement | null = on.parentElement; while (page && !/auto|scroll/.test(getComputedStyle(page).overflowY)) page = page.parentElement
    still(card); const at = card.getBoundingClientRect(), taken = hides(kept, id), root = document.documentElement
    grip.current = { id, how, card, x: point.x, y: point.y, dx: taken ? at.width / 2 : point.x - at.left, dy: taken ? 28 : point.y - at.top, draft: kept, away: false, pointer: point.pointer, page }
    // From here on every card has its ground at once (arrange.css), and under a hand that takes one out of it the tray of a phone sinks at once.
    root.dataset.arranging = ''; card.dataset.held = how; if (how === 'move') root.dataset.lifted = taken ? 'out' : ''
    flushSync(() => { setHeld({ id, how, away: false }); setDraft(kept) })
    // At the edge of the page it goes on by itself, the faster the nearer. On a phone the page ends where the tray begins.
    const roll = () => {
      frame = requestAnimationFrame(roll); const held = grip.current; if (!held || held.how === 'size') return
      const { away, roll: by } = says(held); if (away !== held.away) place()
      if (!by || away || !page) return
      // Not past the last of the cards: under them there is nothing to lay it on. On a phone the place after it stays in sight.
      const bottom = Math.min(page.getBoundingClientRect().bottom, now.current.phone ? trayTop() : Infinity), low = now.current.phone ? 130 : 90
      if (by > 0 && now.current.board && Math.max(...[...cardsOf(now.current.board).values()].filter((one) => one !== held.card && seen(one)).map((one) => one.getBoundingClientRect().bottom)) < bottom - low) return
      const was = page.scrollTop; page.scrollTop += by * 15; if (page.scrollTop !== was) place()
    }
    const move = (event: PointerEvent) => { const held = grip.current; if (!held || event.pointerId !== held.pointer) return; held.x = event.clientX; held.y = event.clientY; place() }
    const up = (event: PointerEvent) => { if (event.pointerId === grip.current?.pointer) end(event.type === 'pointerup') }
    const keys = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); end(false) } }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('keydown', keys, true)
    stop.current = () => { cancelAnimationFrame(frame); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('keydown', keys, true); for (const name of ['data-carried', 'data-lifted']) document.documentElement.removeAttribute(name); stop.current = null }
    frame = requestAnimationFrame(roll); follow()
  }
  /** A press on a card. A mouse lifts it once it moves, a finger once it has rested: until then it may be scrolling. At the handle it is at once, and out of the tray as soon as it leaves the way the tray scrolls. */
  const press = (id: HomeWidgetId, how: Grip['how'], event: { clientX: number; clientY: number; pointerId: number; pointerType: string; button: number; target: EventTarget }, at: 'handle' | 'card' | 'tray') => {
    if (event.button || grip.current) return
    const from = { x: event.clientX, y: event.clientY, pointer: event.pointerId }, finger = event.pointerType === 'touch'
    // What is taken out of the tray leaves the page's tree, and a finger goes on speaking to what it came down on, and to nothing above it.
    if (finger) event.target.addEventListener('touchmove', hold, { passive: false })
    const go = (x: number, y: number) => {
      off(); begin(id, how, { ...from, x, y }); place()
    }
    if (at === 'handle' && finger) return begin(id, how, from)
    const timer = finger ? setTimeout(() => { go(from.x, from.y) }, LONG) : undefined
    const move = (event: PointerEvent) => {
      if (event.pointerId !== from.pointer) return
      const x = Math.abs(event.clientX - from.x), y = Math.abs(event.clientY - from.y), leaves = at === 'tray' && (now.current.phone ? from.y - event.clientY > x : x > y)
      if (Math.hypot(x, y) > (finger ? 9 : 4)) { if (finger && !leaves) off(); else go(event.clientX, event.clientY) }
    }
    const off = () => { clearTimeout(timer); removeEventListener('pointermove', move); removeEventListener('pointerup', off); removeEventListener('pointercancel', off) }
    addEventListener('pointermove', move); addEventListener('pointerup', off); addEventListener('pointercancel', off)
  }
  /** The same with the keys: arrows move it, with Shift they change its width, Delete puts it away. Gives the page as it is then, if the key was one of these. */
  const keyed = (id: HomeWidgetId, event: { key: string; shiftKey: boolean }): HomeBoardLayout | undefined => {
    const { layout: kept, board: on, phone: narrow } = now.current; if (!kept) return undefined
    const shown = kept.widgets.filter((one) => !one.hidden), at = shown.findIndex((one) => one.id === id), way = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
    let next: HomeBoardLayout | undefined
    if (way && event.shiftKey) next = narrow ? kept : setWidgetSpan(kept, id, widthBeside(kept, id, way))
    else if (way) {
      // Past the next one that is to be seen: a card with nothing in it today is not on the page, and to step over it alone would move nothing.
      const cards = on && cardsOf(on); let to = at + way; while (cards && shown[to] && !cards.has(shown[to]!.id)) to += way
      next = shown[to] ? placeWidget(kept, id, to) : kept
    }
    else if (event.key === 'Home') next = placeWidget(kept, id, 0)
    else if (event.key === 'End') next = placeWidget(kept, id, shown.length)
    else if (event.key === 'Delete' || event.key === 'Backspace') next = showWidget(kept, id, false)
    // What is put away is nowhere to be looked for.
    if (next) glide(on, () => { keepStep(on, next, next.widgets.some((one) => one.id === id && !one.hidden) ? id : null) })
    return next
  }
  return { draft: draft ?? layout, held, press, keyed }
}
/** The next width it reads well at, wider or narrower. */
export function widthBeside(layout: HomeBoardLayout, id: HomeWidgetId, way: number) {
  const { span } = layout.widgets.find((one) => one.id === id)!, at = COLUMNS[span]
  for (let columns = at + way; columns >= 1 && columns <= 3; columns += way) { const next = fairSpan(id, columns); if (Math.sign(COLUMNS[next] - at) === Math.sign(way)) return next }
  return span
}
