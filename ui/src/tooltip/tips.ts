// origin: siso build. One small dark line for the whole page, in place of the browser's grey `title=`. Mounted once (<Tips />) it takes over every
// `title` there is, and what <Tip> marks with `data-tip`. It waits 400 ms the first time; then it follows at once from one thing to the next. It shows the
// keys of what it speaks of (`data-tip-keys`, else `aria-keyshortcuts`), stands above or below it and never on it, comes to the keyboard as to the mouse,
// goes on Escape or a press, and says nothing when the words can be read there already.

const WAIT = 400
/** After one was read, the next needs no wait for this long. */
const WARM = 350
const GAP = 7, EDGE = 8

const isMac = () => /mac|iphone|ipad/i.test((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? '')
const MAC: Record<string, string> = { mod: '⌘', meta: '⌘', cmd: '⌘', control: '⌃', ctrl: '⌃', alt: '⌥', option: '⌥', shift: '⇧' }
const ELSE: Record<string, string> = { mod: 'Ctrl', meta: 'Ctrl', cmd: 'Ctrl', control: 'Ctrl', option: 'Alt' }
const EACH: Record<string, string> = { enter: '↵', escape: 'Esc', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→', backspace: '⌫', space: 'Space' }
/** "Mod+K" as the keys of this machine: ⌘ K on a Mac, Ctrl K elsewhere. Two ways to press it are written with a space between; the first is shown. */
export function keysOf(said: string, mac = isMac()): string[] {
  return (said.trim().split(/\s+/)[0] ?? '').split('+').filter(Boolean).map((one) => { const key = one.toLowerCase(); return (mac ? MAC[key] : ELSE[key]) ?? EACH[key] ?? (one.length === 1 ? one.toUpperCase() : one[0]!.toUpperCase() + one.slice(1)) })
}

const plain = (text: string) => text.replace(/\s+/g, ' ').trim()
/** Words cut short somewhere in it: then the tip has them whole. */
function cut(at: HTMLElement): boolean {
  const all = [at, ...at.querySelectorAll<HTMLElement>('*')].slice(0, 16)
  return all.some((one) => one.clientWidth > 0 && (one.scrollWidth > one.clientWidth + 1 || one.scrollHeight > one.clientHeight + 4) && getComputedStyle(one).overflow !== 'visible')
}

export interface Box { left: number; top: number; right: number; bottom: number }
/** Where the tip stands: above what it speaks of, or below, or beside it; never on it, and always whole on the glass. */
export function placeTip(of: Box, tip: { width: number; height: number }, glass: { width: number; height: number }, side: string = 'top', pointer?: number): { left: number; top: number; side: 'top' | 'bottom' | 'left' | 'right' } {
  const room = { top: of.top - EDGE - GAP, bottom: glass.height - of.bottom - EDGE - GAP, left: of.left - EDGE - GAP, right: glass.width - of.right - EDGE - GAP }
  const fits = { top: room.top >= tip.height, bottom: room.bottom >= tip.height, left: room.left >= tip.width, right: room.right >= tip.width }
  const over = side === 'bottom' ? ['bottom', 'top', 'right', 'left'] as const : side === 'left' ? ['left', 'right', 'top', 'bottom'] as const : side === 'right' ? ['right', 'left', 'top', 'bottom'] as const : ['top', 'bottom', 'right', 'left'] as const
  const on = over.find((one) => fits[one]) ?? 'top', keep = (at: number, size: number, all: number) => Math.round(Math.max(EDGE, Math.min(at, all - size - EDGE)))
  // Something wide (a whole row) is spoken of where the pointer is, not at its far middle.
  const middle = pointer !== undefined && of.right - of.left > 280 ? Math.max(of.left, Math.min(pointer, of.right)) : (of.left + of.right) / 2
  if (on === 'left' || on === 'right') return { side: on, top: keep((of.top + of.bottom - tip.height) / 2, tip.height, glass.height), left: Math.round(on === 'left' ? of.left - GAP - tip.width : of.right + GAP) }
  return { side: on, left: keep(middle - tip.width / 2, tip.width, glass.width), top: fits[on] ? Math.round(on === 'top' ? of.top - GAP - tip.height : of.bottom + GAP) : EDGE }
}

let watched = 0, stop: (() => void) | null = null
/** Starts the tips of this page; the answer stops them. Asked for twice, they still run once. */
export function watchTips(): () => void {
  if (typeof document === 'undefined') return () => {}
  if (!watched++) stop = start()
  let on = true
  return () => { if (on) { on = false; if (!--watched) { stop?.(); stop = null } } }
}

function start(): () => void {
  let at: HTMLElement | null = null, tip: HTMLElement | null = null, timer = 0, gone = -Infinity, shown = false, pressed: Element | null = null, x: number | undefined, still = -Infinity
  /** The browser's own `title`, kept aside while the pointer is on it: else its grey box comes too. */
  let kept: { title: string; named: boolean } | null = null

  const node = () => {
    if (tip?.isConnected) return tip
    tip = document.createElement('div'); tip.className = 'kit-tip'; tip.id = 'kit-tip'; tip.setAttribute('role', 'tooltip'); tip.setAttribute('popover', 'manual')
    document.body.append(tip)
    return tip
  }
  const back = () => {
    if (at && kept) { if (!at.hasAttribute('title')) at.setAttribute('title', kept.title); if (kept.named) at.removeAttribute('aria-label') }
    kept = null
  }
  const hide = () => {
    clearTimeout(timer)
    if (shown) { shown = false; gone = performance.now(); if (tip) delete tip.dataset.on; const was = tip; setTimeout(() => { if (!shown && was?.matches(':popover-open')) was.hidePopover() }, 120) }
    if (at?.getAttribute('aria-describedby') === 'kit-tip') at.removeAttribute('aria-describedby')
  }
  const leave = () => { hide(); back(); at = null }
  const show = () => {
    if (!at?.isConnected) return leave()
    if (at.getAttribute('aria-expanded') === 'true' || at.closest('[data-tip="off"]')) return
    const keys = at.dataset.tipKeys ?? at.getAttribute('aria-keyshortcuts') ?? '', said = keysOf(keys).join('')
    // A title that ends in its keys, "Search (Ctrl K)", loses them here: they stand beside it as keys.
    const text = plain(at.dataset.tip ?? kept?.title ?? '').replace(/\s*\(([^()]*)\)$/, (whole, inside: string) => (keys && inside.replace(/[\s+]+/g, '') === said ? '' : whole))
    if (!text && !keys) return
    // It would only say again what can be read there.
    if (!keys && text === plain(at.innerText ?? at.textContent ?? '') && !cut(at)) return
    const on = node(), from = shown || performance.now() - gone < WARM
    on.replaceChildren(document.createTextNode(text), ...(keys ? [keysOf(keys).reduce((all, one) => { const key = document.createElement('kbd'); key.textContent = one; all.append(key); return all }, document.createElement('span'))] : []))
    if ('showPopover' in on) { if (on.matches(':popover-open') && !shown) on.hidePopover(); if (!on.matches(':popover-open')) on.showPopover() } // last come, on top: also over a dialog
    const to = placeTip(at.getBoundingClientRect(), { width: on.offsetWidth, height: on.offsetHeight }, { width: innerWidth, height: innerHeight }, at.dataset.tipSide, x)
    on.dataset.side = to.side; on.toggleAttribute('data-warm', from)
    on.style.left = `${to.left}px`; on.style.top = `${to.top}px`
    if (!from) { delete on.dataset.on; void on.offsetWidth }
    on.dataset.on = ''; shown = true
    if (!at.hasAttribute('aria-describedby') && !kept?.named) at.setAttribute('aria-describedby', 'kit-tip')
  }
  const enter = (target: EventTarget | null, pointer?: number) => {
    const next = target instanceof Element ? target.closest<HTMLElement>('[data-tip], [title]') : null
    x = pointer
    if (next === at) return
    const warm = shown || performance.now() - gone < WARM
    leave()
    if (!(next instanceof HTMLElement) || next === pressed || next.tagName === 'IFRAME') return
    at = next
    const title = next.getAttribute('title')
    if (title) {
      // What has no other name keeps this one while its title is away.
      const named = !next.hasAttribute('aria-label') && !next.hasAttribute('aria-labelledby') && !plain(next.textContent ?? '')
      kept = { title, named }; next.removeAttribute('title'); if (named) next.setAttribute('aria-label', title)
    }
    timer = window.setTimeout(show, warm ? 0 : WAIT)
  }
  const over = (event: PointerEvent) => { if (event.pointerType !== 'touch') { if (pressed && !(event.target instanceof Node && pressed.contains(event.target))) pressed = null; enter(event.target, event.clientX) } }
  const out = (event: PointerEvent) => { if (!event.relatedTarget) { pressed = null; leave() } }
  const down = (event: Event) => { still = performance.now(); const was = at; leave(); pressed = was ?? (event.target instanceof Element ? event.target.closest('[data-tip], [title]') : null) }
  // Focus that comes back by itself (a menu shut, a dialog closed) asked for nothing.
  const focus = (event: FocusEvent) => { const on = event.target; if (performance.now() - still > 600 && on instanceof Element && on.matches(':focus-visible') && !on.matches('input, textarea, select, [contenteditable]')) enter(on) }
  const blur = () => { if (at && !at.matches(':hover')) leave() }
  const key = (event: KeyboardEvent) => { if (event.key !== 'Tab' && !event.key.startsWith('Arrow')) still = performance.now(); if (event.key !== 'Tab' && !['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) hide() }
  const scroll = (event: Event) => { if (at && event.target instanceof Node && event.target.contains(at)) leave() }
  const list: [string, EventListener][] = [['pointerover', over as EventListener], ['pointerout', out as EventListener], ['pointerdown', down], ['focusin', focus as EventListener], ['focusout', blur], ['keydown', key as EventListener], ['scroll', scroll]]
  for (const [name, on] of list) document.addEventListener(name, on, { capture: true, passive: true })
  window.addEventListener('blur', leave)
  return () => { leave(); for (const [name, on] of list) document.removeEventListener(name, on, { capture: true }); window.removeEventListener('blur', leave); tip?.remove(); tip = null }
}
