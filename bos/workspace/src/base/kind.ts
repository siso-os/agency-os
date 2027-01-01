// origin: siso build. The tiny first-page contract every module's `kinds.ts` implements: record types, menu placement,
// role part, and links. Pure TypeScript, zero React/server code, and no words or rules that can wait (`said-kind.ts`).

// Merged by the kinds files that own these optional fields. No runtime registry or placeholder data.
export interface HouseFields {}
export interface RowFields {}
export interface SourceFields {}
export interface SourceCalls {
  get<T>(path: string): Promise<T>
  send<T>(path: string, body?: unknown, method?: string): Promise<T>
  raw(path: string, init?: RequestInit): Promise<Response>
  doors: boolean
}

/** Built-in workspace UI languages with bundled string catalogs. */
export type BuiltinLang = 'en' | 'vi'
/** Backward-compatible workspace language type; use `LocaleCode` for arbitrary BCP-47 locale tags. */
export type Lang = BuiltinLang
/** Any BCP-47 language/locale tag (e.g. 'en', 'vi', 'th', 'id', 'ja', 'zh-Hans', 'en-GB', 'vi-VN'). */
export type LocaleCode = BuiltinLang | (string & {})

const DEFAULT_INTL_FOR_PRIMARY: Readonly<Record<string, string>> = {
  en: 'en-GB',
  vi: 'vi-VN',
}

/**
 * Canonicalizes a BCP-47 locale tag for `Intl` APIs, preserving explicit script/region subtags
 * (e.g. 'zh-Hans', 'en-GB', 'vi-VN', 'th', 'id', 'ja') and falling back deterministically to `fallback`.
 */
export function normalizeLocaleTag(lang: LocaleCode | null | undefined, fallback = 'en-GB'): string {
  if (typeof lang !== 'string') return fallback
  const trimmed = lang.trim().replace(/_/g, '-')
  if (!trimmed) return fallback
  try {
    const canonical = Intl.getCanonicalLocales(trimmed)[0]
    if (!canonical) return fallback
    return DEFAULT_INTL_FOR_PRIMARY[canonical.toLowerCase()] ?? canonical
  } catch {
    return fallback
  }
}

/** Resolves any BCP-47 locale tag to a built-in UI catalog language ('en' | 'vi'), falling back deterministically to 'en'. */
export function resolveLang(lang: LocaleCode | null | undefined): Lang {
  const tag = normalizeLocaleTag(lang)
  const primary = tag.split('-')[0]?.toLowerCase()
  return primary === 'vi' ? 'vi' : 'en'
}

/** Ordered BCP-47 fallback chain for catalog lookups (e.g. 'zh-Hans-SG' -> ['zh-Hans-SG', 'zh-Hans', 'zh', 'en']). */
export function localeFallbackChain(lang: LocaleCode | null | undefined): string[] {
  const raw = typeof lang === 'string' ? lang.trim().replace(/_/g, '-') : ''
  let canonical = ''
  if (raw) {
    try { canonical = Intl.getCanonicalLocales(raw)[0] ?? '' } catch { canonical = '' }
  }
  const out: string[] = []
  const push = (tag: string) => { if (tag && !out.includes(tag)) out.push(tag) }
  if (canonical) {
    const parts = canonical.split('-')
    for (let i = parts.length; i >= 1; i -= 1) push(parts.slice(0, i).join('-'))
  }
  push('en')
  return out
}

/** The words made for each language, kept: an effect that waits on them would run again at every draw if they were a new object each time. */
const made = new WeakMap<object, { from: readonly object[]; out: Record<string, string> }[]>()
/**
 * Resolves UI strings for any BCP-47 locale tag, walking the locale fallback chain key-by-key
 * and falling back deterministically to `catalogs.en` for any missing key.
 */
export function resolveWords<T extends Record<string, string>>(
  catalogs: { readonly en: T; readonly vi?: Partial<Record<keyof T, string>> } & Partial<Record<string, Partial<Record<keyof T, string>>>>,
  lang: LocaleCode | null | undefined,
): T {
  const chain = localeFallbackChain(lang)
  const lookup = new Map<string, Partial<Record<keyof T, string>>>()
  for (const [key, value] of Object.entries(catalogs)) if (value) lookup.set(key.toLowerCase(), value)
  const candidates = chain.map((tag) => lookup.get(tag.toLowerCase())).filter((one): one is Partial<Record<keyof T, string>> => !!one)
  if (candidates.length === 1 && candidates[0] === catalogs.en) return catalogs.en
  const kept = made.get(catalogs.en) ?? [], had = kept.find((one) => one.from.length === candidates.length && one.from.every((table, i) => table === candidates[i]))
  if (had) return had.out as T
  const out: Record<string, string> = { ...catalogs.en }
  for (const key of Object.keys(catalogs.en) as (keyof T & string)[]) {
    for (const table of candidates) {
      const value = table[key]
      if (value !== undefined) { out[key] = value; break }
    }
  }
  made.set(catalogs.en, [...kept, { from: candidates, out }])
  return out as T
}
export type Reach = 'rows' | 'pages' | 'talk' | 'customers' | 'days' | 'money' | 'setup' | 'people' | 'delete'
export type RolePart = 'customers' | 'orders' | 'days' | 'plan' | 'hours' | 'wages' | 'owed' | 'bills' | 'docs' | 'files' | 'checks' | 'numbers' | 'screens' | 'boards' | 'jobs' | 'outside' | 'marketing'
export type MenuGroup = 'day' | 'keep' | 'sell' | 'shelf' | 'purse' | 'push' | 'team' | 'self'
export type SideGroup = 'sell' | 'shelf' | 'purse' | 'push' | 'team' | 'keep' | 'self' | 'alone'

export type Why =
  | 'busy' | 'never' | 'unfit' | 'lead' | 'coach' | 'show' | 'onething' | 'promised' | 'sealed'
  | 'everyday' | 'closing' | 'gone' | 'guest' | 'owner' | 'above' | 'last' | 'name' | 'theirs' | 'pen'
  | 'circle' | 'price' | 'typed' | 'own' | 'reader' | 'fixed' | 'agent' | 'open' | 'server' | 'role'
  | 'unpicked' | 'give' | 'held' | 'goods' | 'step' | 'learn' | 'nothing' | 'stepped' | 'unready'
  | 'unfilled' | 'waits' | 'said' | 'alike' | 'moved' | 'shut' | 'early' | 'rest' | 'recount' | 'seen'
  | 'righted' | 'fixes' | 'handed' | 'agreed' | 'first' | 'tell' | 'stopped' | 'pii'

/** Hash address builder, shared with `base/words.ts` so `kinds.ts` needs no React. */
export const to = (...at: (string | number | undefined)[]) =>
  `#/${at.filter((one) => one !== undefined && one !== '').map((one) => encodeURIComponent(String(one))).join('/')}`

/** The same page, at one comment on it. */
export const saidAt = (href: string, at?: string) => (at ? `${href}?said=${encodeURIComponent(at)}` : href)

export interface LinkBox {
  readonly me?: string
  one(of: string, id: string | null | undefined): unknown
  all(of: string): readonly unknown[]
}

export interface KindLink<T> {
  href(id: string, box: LinkBox, at?: string): string
  name?(one: T, box: LinkBox): string
}

export interface KindMeta<T> {
  readonly _type?: readonly [T]
  readonly part: RolePart | 'rows' | null
  readonly link?: KindLink<T>
}

export function kind<T>(part: RolePart | 'rows' | null): KindMeta<T>
export function kind<T>(part: RolePart | 'rows' | null, link: KindLink<T>): KindMeta<T> & { readonly link: KindLink<T> }
export function kind<T>(part: RolePart | 'rows' | null, link?: KindLink<T>): KindMeta<T> {
  return link ? { part, link } : { part }
}

export interface ModulePageMeta {
  readonly part?: RolePart
  readonly few?: true
  readonly aside?: true
  readonly always?: true
  readonly group: MenuGroup
  readonly sideGroup?: SideGroup | null
  /** The place it stands behind in the menu's group; each stands behind another one, so the order does not hang on who is read first. */ readonly after?: string
}

export type RecordOf<S> = S extends { readonly _type?: readonly [infer T] } ? T : never

export type ModuleKindsMap<M> = M extends { readonly kinds: infer K }
  ? { [P in keyof K]: RecordOf<K[P]> }
  : Record<never, never>

export const defineModuleKinds = <
  const Id extends string,
  const K extends { [P in keyof K]: KindMeta<RecordOf<K[P]>> },
  const Page extends ModulePageMeta | undefined = undefined,
  const Asks extends true | undefined = undefined,
  const Finds extends true | undefined = undefined,
>(spec: {
  readonly id: Id
  readonly page?: Page
  readonly kinds: K
  readonly source?: (calls: SourceCalls) => SourceFields
  readonly asks?: Asks
  readonly finds?: Finds
}) => spec

export type GatheredKey<Mods> = {
  [M in keyof Mods]: Mods[M] extends { readonly kinds: infer K } ? keyof K & string : never
}[keyof Mods]

type GatheredRecord<Mods, K extends PropertyKey> = {
  [M in keyof Mods]: Mods[M] extends { readonly kinds: infer MK } ? (K extends keyof MK ? RecordOf<MK[K]> : never) : never
}[keyof Mods]

export type GatheredKindsOf<Mods> = { [K in GatheredKey<Mods>]: GatheredRecord<Mods, K> }

export type LinkedKey<Mods> = {
  [M in keyof Mods]: Mods[M] extends { readonly kinds: infer K }
    ? { [P in keyof K]: K[P] extends { readonly link: object } ? P & string : never }[keyof K]
    : never
}[keyof Mods]

export type PageModuleKey<Mods> = {
  [M in keyof Mods]: Mods[M] extends { readonly page?: infer P }
    ? [Exclude<P, undefined>] extends [never] ? never : M
    : never
}[keyof Mods]

export type AskModuleId<Mods> = {
  [M in keyof Mods]: Mods[M] extends { readonly id: infer Id extends string; readonly asks?: infer A }
    ? [Exclude<A, undefined>] extends [never] ? never : Id
    : never
}[keyof Mods]

export type FindModuleId<Mods> = {
  [M in keyof Mods]: Mods[M] extends { readonly id: infer Id extends string; readonly finds?: infer F }
    ? [Exclude<F, undefined>] extends [never] ? never : Id
    : never
}[keyof Mods]
