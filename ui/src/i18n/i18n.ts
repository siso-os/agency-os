// origin: siso build (w32-i18n). Vietnamese and English for every screen, without a library: one locale for the whole
// page (the region's language by default: English until a host calls configureRegion, ../region/region.ts; a person's own
// choice is saved on the user and in localStorage, `lang` on
// <html>), typed message catalogs (a catalog's English must have every Vietnamese key, or tsc fails) and t(key, vars).
// The kit's own words live in ./kit.ts; a block's in its web/i18n.ts; a host's in its own catalog (defineCatalog).
// Importable alone as '@siso-blocks/ui/i18n' and typed without the DOM lib (the page's storage and <html> are read
// through `page` below), so a block's Node-side code and tests can use it without the browser kit in their type graph
// (a partner, 16 Nov 2026: sheets/web/lib.ts pulled the whole kit into sheets/test/univer.test.ts).
import { useMemo, useSyncExternalStore } from 'react'
import { getRegion, NEUTRAL_REGION, subscribeRegion } from '../region/region.ts'

/** What this file uses of a browser page: absent in Node, so every use is optional. */
const page = globalThis as {
  localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void }
  document?: { documentElement?: { lang: string } }
}

export type Locale = 'vi' | 'en'
export const LOCALES: readonly Locale[] = ['vi', 'en']
/** The language a page opens in with no region set (neutral); a host's region (configureRegion) replaces it. */
export const DEFAULT_LOCALE: Locale = NEUTRAL_REGION.locale
/** The language a page opens in now: the region's. */
export const defaultLocale = (): Locale => getRegion().locale
/** The default localStorage key for the chosen language. A host that keeps it under its own key calls
 *  setLocaleStorageKey once at start. */
export const LOCALE_STORAGE_KEY = 'blocks.lang'
let storageKey = LOCALE_STORAGE_KEY

export const isLocale = (value: unknown): value is Locale => value === 'vi' || value === 'en'
/** The Intl locale for a language: vi-VN (1.250.000, 07/11/2026) or en-GB (1,250,000, 7 Nov 2026). */
export const intlLocale = (locale: Locale) => (locale === 'en' ? 'en-GB' : 'vi-VN')

/** True once the page has a language of its own (a saved choice, an <html lang>, or a setLocale); until then the region's rules. */
let chosen = false

function readInitial(): Locale {
  try {
    const saved = page.localStorage?.getItem(storageKey)
    if (isLocale(saved)) {
      chosen = true
      return saved
    }
  } catch {
    // storage blocked (private mode): fall through
  }
  const lang = page.document?.documentElement?.lang?.toLowerCase()
  if (lang?.startsWith('en') || lang?.startsWith('vi')) chosen = true
  return lang?.startsWith('en') ? 'en' : lang?.startsWith('vi') ? 'vi' : defaultLocale()
}

let current: Locale = readInitial()
const listeners = new Set<() => void>()
// A host that calls configureRegion after this file loaded: a page nobody has picked a language for follows the region.
subscribeRegion(() => {
  const next = defaultLocale()
  if (chosen || next === current) return
  current = next
  const html = page.document?.documentElement
  if (html) html.lang = next
  for (const listener of listeners) listener()
})

function reflect(locale: Locale) {
  try {
    page.localStorage?.setItem(storageKey, locale)
  } catch {
    // storage blocked: the choice lasts for this page
  }
  const html = page.document?.documentElement
  if (html) html.lang = locale
}
if (page.document?.documentElement) page.document.documentElement.lang = current

/** The host's localStorage key for the language (a setting; default LOCALE_STORAGE_KEY). Call it once at start, before
 *  the first render: the choice already saved under that key takes effect at once, and later choices are saved there. */
export function setLocaleStorageKey(key: string) {
  if (!key || key === storageKey) return
  storageKey = key
  let saved: string | null | undefined
  try {
    saved = page.localStorage?.getItem(key)
  } catch {
    // storage blocked: keep the language the page has
  }
  if (isLocale(saved)) setLocale(saved)
}

/** The language now (outside React; components use useLocale so they re-render on a switch). */
export const getLocale = (): Locale => current

/** Switches the whole page's language: localStorage, <html lang> and every useLocale/useT re-renders. */
export function setLocale(next: Locale) {
  if (!isLocale(next)) return
  chosen = true
  reflect(next)
  if (next === current) return
  current = next
  for (const listener of listeners) listener()
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The language now, as React state. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, defaultLocale)
}

// ------------------------------------------------------------------ messages

/** One count-dependent message: Vietnamese has one form (give both the same), English has one/other. */
export interface Plural { one: string; other: string }
export type Message = string | Plural
export type Catalog = Record<string, Message>
export type Vars = Record<string, string | number | null | undefined>
/** The English (or any other) side of a catalog: exactly the Vietnamese keys, so a missing word is a type error. */
export type Messages<V extends Catalog> = { [K in keyof V]: Message }
/** Both sides of a catalog. `en` is typed from `vi`. */
export interface CatalogPair<V extends Catalog> { vi: V; en: Messages<V> }

export function defineCatalog<V extends Catalog>(vi: V, en: Messages<V>): CatalogPair<V> {
  return { vi, en }
}

const pluralRules = { vi: new Intl.PluralRules('vi-VN'), en: new Intl.PluralRules('en-GB') }

/** {name} placeholders in a message, sorted (the catalog test checks both sides use the same ones). */
export function placeholders(message: Message): string[] {
  const text = typeof message === 'string' ? message : `${message.one} ${message.other}`
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? ''))].sort()
}

/** A message with its {placeholders} filled; a Plural picks its form by vars.count (or vars.n). */
export function formatMessage(locale: Locale, message: Message, vars?: Vars): string {
  let text: string
  if (typeof message === 'string') text = message
  else {
    const count = Number(vars?.count ?? vars?.n ?? 0)
    text = pluralRules[locale].select(count) === 'one' ? message.one : message.other
  }
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = vars[key]
    return value == null ? whole : String(value)
  })
}

export type Translate<K extends string> = ((key: K, vars?: Vars) => string) & { locale: Locale }

/** t for one catalog in one language; a key missing from that side falls back to Vietnamese, then to the key. */
export function makeT<V extends Catalog>(catalog: CatalogPair<V>, locale: Locale = current): Translate<Extract<keyof V, string>> {
  const side = catalog[locale] as Catalog
  const fallback = catalog.vi as Catalog
  const lookup = (key: string, vars?: Vars) => {
    const message = side[key] ?? fallback[key]
    return message == null ? key : formatMessage(locale, message, vars)
  }
  return Object.assign(lookup, { locale }) as Translate<Extract<keyof V, string>>
}

/** t for one catalog that reads the language when it is called: for module-level helpers, label maps and column lists
 *  (the app root re-renders every screen on a switch). Inside a useMemo, add useLocale() to its deps. */
export function translator<V extends Catalog>(catalog: CatalogPair<V>): (key: Extract<keyof V, string>, vars?: Vars) => string {
  const byLocale = { vi: makeT(catalog, 'vi'), en: makeT(catalog, 'en') }
  return (key, vars) => byLocale[current](key, vars)
}

/** t for one catalog, re-rendering the component when the language switches. */
export function useT<V extends Catalog>(catalog: CatalogPair<V>): Translate<Extract<keyof V, string>> {
  const locale = useLocale()
  return useMemo(() => makeT(catalog, locale), [catalog, locale])
}

/** Pick by language for one-off pairs that are not worth a catalog key (`pick({ vi: 'Tạm', en: 'Draft' })`). */
export const pick = <T,>(pair: { vi: T; en: T }, locale: Locale = current): T => pair[locale]
