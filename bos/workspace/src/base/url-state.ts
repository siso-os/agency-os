// origin: siso build. URL-persisted filters, strict date/enum parsers, legacy tab aliasing, and deep-link panel jump highlight.
// Works cleanly with hash routing (`#/customers?owing=owing&stage=hot`) so a copied link always opens the exact same view.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { arrival } from './arrival.ts'
import { turning, useLeaving } from './words.ts'

/** Read query parameters from the hash (`#/page?a=1`), falling back to `location.search` if the hash has none. */
export function readHashQuery(
  hash = typeof location === 'undefined' ? '' : location.hash,
  search = typeof location === 'undefined' ? '' : location.search,
): URLSearchParams {
  const qIndex = hash.indexOf('?')
  if (qIndex >= 0) return new URLSearchParams(hash.slice(qIndex + 1))
  if (search && search.length > 1) return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  return new URLSearchParams()
}

/** Build the next hash string with sorted, non-empty params (no trailing `?` when empty). */
export function buildHashWithQuery(
  currentHash: string,
  params: Record<string, string | readonly string[] | null | undefined>,
): string {
  const base = (currentHash.split('?')[0] || '#/home')
  const next = new URLSearchParams()
  const keys = Object.keys(params).sort()
  for (const key of keys) {
    const val = params[key]
    if (typeof val === 'string') {
      const trimmed = val.trim()
      if (trimmed) next.set(key, trimmed.slice(0, 200))
    } else if (Array.isArray(val)) {
      for (const one of val) {
        const trimmed = typeof one === 'string' ? one.trim() : ''
        if (trimmed) next.append(key, trimmed.slice(0, 200))
      }
    }
  }
  const qs = next.toString()
  return qs ? `${base}?${qs}` : base
}

/** Write filter state into the hash address. It stays the same step of the way, so Back stays clean and finds the page as it was left. */
export function writeHashQuery(
  params: Record<string, string | readonly string[] | null | undefined>,
): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return
  // The address is already the next page's: a press on the page that still stands must not write into it.
  if (arrival() !== 'here') return
  const nextHash = buildHashWithQuery(location.hash, params)
  if (nextHash === location.hash) return
  const url = `${location.pathname}${location.search}${nextHash}`
  try {
    // With the number the browser holds for this step (base/turn.ts): without it the way back is taken for a new page, and stands at the top.
    history.replaceState(history.state, '', url)
    turning.same?.(nextHash)
  } catch {
    location.hash = nextHash
  }
}

/** Strict YYYY-MM-DD calendar date parser; returns empty string for malformed or impossible dates (e.g. 2026-02-31). */
export function parseIsoDate(raw: string | null | undefined): string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return ''
  const [y, m, d] = raw.split('-').map(Number) as [number, number, number]
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return ''
  return raw
}

/** Parse a `from`..`to` ISO date range, discarding inverted ranges (`from > to`). */
export function parseDateRange(
  params: URLSearchParams,
  fromKey = 'from',
  toKey = 'to',
): { from: string; to: string } {
  const from = parseIsoDate(params.get(fromKey))
  const to = parseIsoDate(params.get(toKey))
  if (from && to && from > to) return { from: '', to: '' }
  return { from, to }
}

/** Strict enum validator for URL params: ignores unknown hand-typed values cleanly. */
export function parseEnum<T extends string>(
  raw: string | null | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback
}

/** Resolve a tab parameter with support for retired legacy tab aliases. */
export function resolveTab<T extends string>(
  raw: string | null | undefined,
  allowed: readonly T[],
  fallback: T,
  aliases?: Readonly<Record<string, T>>,
): { tab: T; aliased: boolean } {
  if (!raw) return { tab: fallback, aliased: false }
  if ((allowed as readonly string[]).includes(raw)) return { tab: raw as T, aliased: false }
  const mapped = aliases?.[raw]
  if (mapped && (allowed as readonly string[]).includes(mapped)) return { tab: mapped, aliased: true }
  return { tab: fallback, aliased: false }
}

// Reactive hash query subscription
const listeners = new Set<() => void>()
let cachedHash = '', cachedParams = new URLSearchParams()
const emit = () => { for (const fn of listeners) fn() }
const getSnap = () => {
  const cur = typeof location === 'undefined' ? '' : `${location.search}|${location.hash}`
  if (cur !== cachedHash) { cachedHash = cur; cachedParams = readHashQuery() }
  return cachedParams
}
const subscribe = (fn: () => void) => {
  if (!listeners.size && typeof window !== 'undefined') {
    window.addEventListener('hashchange', emit)
    window.addEventListener('popstate', emit)
  }
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
    if (!listeners.size && typeof window !== 'undefined') {
      window.removeEventListener('hashchange', emit)
      window.removeEventListener('popstate', emit)
    }
  }
}

/** The query of this page's address. While the next page is on its way it stays as it was, so nothing here jumps to its first tab. */
export function useHashQuery(): URLSearchParams {
  const live = useSyncExternalStore(subscribe, getSnap, getSnap), kept = useRef(live), leaving = useLeaving()
  useLayoutEffect(() => { if (!leaving) kept.current = live })
  return leaving ? kept.current : live
}

/** Deep-link jump to a settings/page panel (`[data-panel="id"]` or `#id`), waiting via MutationObserver if lazy-mounted,
 *  re-scrolling once at 700 ms after async data settles, and outlining with `data-jump-hit` for 2500 ms. */
export function jumpToPanel(
  panelId: string,
  opts?: { timeoutMs?: number; resyncMs?: number; highlightMs?: number; root?: ParentNode },
): () => void {
  if (typeof document === 'undefined' || !panelId) return () => {}
  let decoded = panelId
  try { decoded = decodeURIComponent(panelId) } catch { /* keep raw if malformed % */ }
  const timeoutMs = opts?.timeoutMs ?? 8000
  const resyncMs = opts?.resyncMs ?? 700
  const highlightMs = opts?.highlightMs ?? 2500
  const root = opts?.root ?? document
  let stopped = false
  let observer: MutationObserver | undefined
  let waitTimer: ReturnType<typeof setTimeout> | undefined
  let resyncTimer: ReturnType<typeof setTimeout> | undefined
  let clearTimer: ReturnType<typeof setTimeout> | undefined
  let hitEl: HTMLElement | null = null

  const find = (): HTMLElement | null => {
    const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(decoded) : decoded.replace(/["\\]/g, '\\$&')
    return root.querySelector<HTMLElement>(`[data-panel="${escaped}"], #${escaped}`)
  }

  const cleanup = () => {
    stopped = true
    observer?.disconnect()
    clearTimeout(waitTimer)
    clearTimeout(resyncTimer)
    clearTimeout(clearTimer)
    if (hitEl) hitEl.removeAttribute('data-jump-hit')
  }

  const land = (el: HTMLElement) => {
    if (stopped) return
    observer?.disconnect()
    clearTimeout(waitTimer)
    hitEl = el
    el.style.scrollMarginTop = '5rem'
    el.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    el.setAttribute('data-jump-hit', '')
    resyncTimer = setTimeout(() => { if (!stopped) el.scrollIntoView?.({ block: 'nearest' }) }, resyncMs)
    clearTimer = setTimeout(() => { if (hitEl) hitEl.removeAttribute('data-jump-hit') }, highlightMs)
  }

  const immediate = find()
  if (immediate) {
    land(immediate)
  } else if (typeof MutationObserver !== 'undefined') {
    observer = new MutationObserver(() => {
      const target = find()
      if (target) land(target)
    })
    const host = root instanceof Document ? root.body : root
    if (host) observer.observe(host, { childList: true, subtree: true })
    waitTimer = setTimeout(() => { observer?.disconnect() }, timeoutMs)
  }

  return cleanup
}
