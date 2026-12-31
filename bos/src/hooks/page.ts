// origin: siso build. What the parts need from the page around them: keys and presses, the size of a box, files opened in it.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react'

/** State that starts again from `given` whenever `key` changes: a draft that follows the record it was made from. */
export function useFollowing<T>(given: T, key: unknown = given): [T, Dispatch<SetStateAction<T>>] {
  const [own, setOwn] = useState(given), [from, setFrom] = useState({ key })
  if (Object.is(from.key, key)) return [own, setOwn]
  setFrom({ key }); setOwn(() => given)
  return [given, setOwn]
}
type Heard = WindowEventMap & Pick<DocumentEventMap, 'visibilitychange'>
/** Listens on the window while `on`. `hear` is always the newest one, so it may read whatever it likes. */
export function useListen<K extends keyof Heard>(type: K, hear: (event: Heard[K]) => void, on = true, capture = false) {
  const now = useRef(hear)
  now.current = hear
  useEffect(() => {
    if (!on) return
    const run = (event: Event) => now.current(event as Heard[K])
    window.addEventListener(type, run, capture)
    return () => window.removeEventListener(type, run, capture)
  }, [type, on, capture])
}
/** Measures a box before it is first seen and each time its size changes. `again` measures it afresh. */
export function useSized<T extends HTMLElement>(box: RefObject<T | null>, measure: (box: T) => void, again?: unknown) {
  const now = useRef(measure)
  now.current = measure
  useLayoutEffect(() => {
    const at = box.current
    if (!at) return
    const run = () => now.current(at)
    run()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(run)
    watch.observe(at)
    return () => watch.disconnect()
  }, [box, again])
}
/** Addresses for files the person picked, let go when the part leaves the page. */
export function useFileUrls(): { open: (file: Blob) => string; close: (url: string | null) => void } {
  const urls = useRef(new Set<string>())
  useEffect(() => () => { for (const url of urls.current) URL.revokeObjectURL(url) }, [])
  const open = useCallback((file: Blob) => { const url = URL.createObjectURL(file); urls.current.add(url); return url }, [])
  const close = useCallback((url: string | null) => { if (url && urls.current.delete(url)) URL.revokeObjectURL(url) }, [])
  return { open, close }
}
/** Light or dark as the page is worn now: its own choice first, then the device's. */
export function usePageMode(): 'light' | 'dark' {
  const [mode, setMode] = useState(readMode)
  useEffect(() => {
    const read = () => setMode(readMode()), watch = new MutationObserver(read), device = window.matchMedia?.('(prefers-color-scheme: dark)')
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-look'] })
    device?.addEventListener?.('change', read)
    return () => { watch.disconnect(); device?.removeEventListener?.('change', read) }
  }, [])
  return mode
}
function readMode(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light'
  const own = document.documentElement.dataset.mode
  return own === 'dark' || own === 'light' ? own : window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
/** Is the person typing in a field right now? */
export function useTypingNow(): boolean {
  const [typing, setTyping] = useState(() => typeof document !== 'undefined' && isField(document.activeElement))
  const read = () => setTyping(isField(document.activeElement))
  useListen('focusin', read); useListen('focusout', read)
  return typing
}
/** A field a person types in, so a one-key shortcut must leave it alone and a reload would lose words. */
export function isField(at: EventTarget | null | undefined): boolean {
  if (!(at instanceof Element)) return false
  return at.tagName === 'INPUT' || at.tagName === 'TEXTAREA' || at.tagName === 'SELECT' || (at as HTMLElement).isContentEditable === true || at.getAttribute('contenteditable') === 'true' || at.getAttribute('role') === 'textbox'
}
/** Is a phone's own keyboard over the page? */
export function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false)
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const look = () => setUp(window.innerHeight - view.height > 160 || view.height < 360)
    view.addEventListener('resize', look)
    return () => view.removeEventListener('resize', look)
  }, [])
  return up
}
/** An iPhone lays its keyboard over the page: `--kb` on the root says how much it covers, so a frame as high as the window can end above it. */
export function useKeyboardRoom() {
  useEffect(() => {
    const view = window.visualViewport
    if (!view || !window.matchMedia?.('(pointer: coarse)').matches) return
    const look = () => {
      const covers = view.scale > 1.01 ? 0 : window.innerHeight - view.height, up = covers > 120
      document.documentElement.style.setProperty('--kb', up ? `${Math.round(covers)}px` : '0px')
      if (up && view.offsetTop > 0) window.scrollTo(0, 0)
    }
    view.addEventListener('resize', look); view.addEventListener('scroll', look)
    return () => { view.removeEventListener('resize', look); view.removeEventListener('scroll', look); document.documentElement.style.removeProperty('--kb') }
  }, [])
}
/** Puts the focus on `find()` once `on`, `ms` later: a dialog or a finished step has the focus for a moment first. */
export function useFocusOn(on: boolean, find: () => HTMLElement | null | undefined, ms = 0) {
  const now = useRef(find)
  now.current = find
  useEffect(() => {
    if (!on) return
    const id = window.setTimeout(() => now.current()?.focus({ preventScroll: true }), ms)
    return () => window.clearTimeout(id)
  }, [on, ms])
}
/** A text box as tall as its words, between `least` and `most` px. */
export function useGrow(box: RefObject<HTMLTextAreaElement | null>, words: string, least: number, most: number) {
  useLayoutEffect(() => {
    const at = box.current
    if (!at) return
    at.style.height = 'auto'
    at.style.height = `${Math.min(most, Math.max(least, at.scrollHeight))}px`
  }, [box, words, least, most])
}
