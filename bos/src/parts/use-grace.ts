// origin: siso build. The wait of ./grace.tsx. Its clock is not the page's: what was answered goes on when the part it was answered in has closed, and is taken back
// or sent, but never dropped.
import { createElement, useCallback } from 'react'
import { GRACE_MS, GraceRing, type GraceEnd, type GraceOptions } from './grace.tsx'
import { useToast } from './kit.ts'
import { usePartT } from './words.ts'

export interface Waits { id: string; /** Now, without the rest of the wait. */ go: () => void; back: () => void }

const waiting: Waits[] = [], out = (one: Waits) => { const at = waiting.indexOf(one); if (at < 0) return false; waiting.splice(at, 1); if (!waiting.length) deaf(); return true }
/** All that still waits goes now, in the order it was said. */
export const goNow = () => { for (const one of [...waiting]) one.go() }
const typing = (on: EventTarget | null) => on instanceof Element && !!on.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
const key = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z' && !typing(event.target)) { event.preventDefault(); event.stopImmediatePropagation(); waiting.at(-1)?.back() } }
const hidden = () => { if (document.visibilityState === 'hidden') goNow() }
const hear = () => { addEventListener('keydown', key, true); addEventListener('pagehide', goNow); document.addEventListener('visibilitychange', hidden) }
const deaf = () => { removeEventListener('keydown', key, true); removeEventListener('pagehide', goNow); document.removeEventListener('visibilitychange', hidden) }

/** Pointed at with a mouse, or reached by keyboard: nobody is hurried. */
const looked = (id: string, at: readonly Element[] = []) => [document.querySelector(`[data-grace="${id}"]`)?.closest('li'), ...at.map((one) => one.querySelector('[data-undo]'))].some((one) => !!one && ((matchMedia('(hover: hover)').matches && one.matches(':hover')) || one.contains(document.activeElement)))
/** Tells whether any of them is in the window, and again when that changes. One that has left the page is not. */
function watch(at: readonly Element[], tell: (seen: boolean) => void) {
  const seen = new Set<Element>(), eye = new IntersectionObserver((all) => { for (const one of all) if (one.isIntersecting) seen.add(one.target); else seen.delete(one.target); tell(seen.size > 0) }, { threshold: 0.5 })
  for (const one of at) eye.observe(one)
  return () => eye.disconnect()
}
let voice: HTMLElement | undefined
/** What the row says to the eye, for whoever hears the page. */
function aloud(words: string) {
  if (!voice?.isConnected) { voice = document.createElement('div'); voice.className = 'sr-only'; voice.setAttribute('role', 'status'); document.body.append(voice) }
  const it = voice; it.textContent = ''; setTimeout(() => { it.textContent = words }, 60)
}

/** `const grace = useGrace()`, then where the button is: `grace({ title, line, go, back })`. */
export function useGrace(): (options: GraceOptions) => Waits {
  const { toast, update, dismiss } = useToast(), t = usePartT()
  return useCallback(({ title, line, go, back, undone, at, ms = GRACE_MS }) => {
    const mark = Math.random().toString(36).slice(2), STEP = 100
    const rows = at?.length && typeof IntersectionObserver !== 'undefined' ? at : undefined
    let left = ms, seen = !!rows, blind = () => {}
    const end = () => { clearInterval(clock); return out(one) }
    const box = () => { one.id = toast({ type: 'info', title, description: line, duration: Infinity, icon: createElement('span', { 'data-grace': mark }, createElement(GraceRing, { ms, gone: ms - left })), action: { label: t('undo'), onClick: () => one.back() } }) }
    const one: Waits = {
      id: '',
      go: () => {
        if (!end()) return
        // It mostly goes faster than a wait can be read.
        const slow = setTimeout(() => one.id && update(one.id, { type: 'loading', icon: undefined, description: undefined, action: undefined }), 250)
        const says = ({ type = 'success', title, line, tell, icon, action }: GraceEnd) => {
          clearTimeout(slow); blind()
          // The row shows that it was done; what was not done is said, wherever they look.
          if (seen && !one.id && type === 'success' && !tell) return aloud(title)
          const all = { type, title, description: line, icon, action, duration: undefined }
          if (!one.id) toast(all); else if (type === 'warning' || type === 'error') toast({ id: one.id, ...all }); else update(one.id, all)
        }
        const wrong = (error: unknown) => says({ type: 'error', title, line: (error instanceof Error && error.message) || t('saveFailed') })
        try { const is = go(); if (is instanceof Promise) is.then(says, wrong); else says(is) } catch (error) { wrong(error) }
      },
      back: () => { if (!end()) return; blind(); back(); if (!one.id) return aloud(undone ?? t('undone')); update(one.id, { type: 'info', title: undone ?? t('undone'), description: undefined, icon: undefined, action: undefined, duration: 2200 }) },
    }
    const clock = setInterval(() => { if (looked(mark, rows)) return; left -= STEP; if (left <= 0) one.go() }, STEP)
    if (!waiting.length) hear()
    waiting.push(one)
    if (!rows) box()
    else {
      aloud(`${title}. ${line}`)
      blind = watch(rows, (now) => { if (now === seen) return; seen = now; if (!waiting.includes(one)) return; if (!now) box(); else if (one.id) { dismiss(one.id); one.id = '' } })
    }
    return one
  }, [toast, update, dismiss, t])
}
