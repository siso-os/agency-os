// origin: own build. Pure widget-board layout engine for workspace Home, built on @siso-blocks/bos board primitives.
import {
  defaultBoardLayout,
  localBoardStore,
  mergeBoardLayout,
  moveBoardItem,
  type BoardLayout,
  type BoardLayoutStore,
  type BoardWidgetDef,
  type BoardWidgetSize,
} from '@siso-blocks/bos'

import type { HomeBoardChoice } from '../yours/index.ts'

export type HomeWidgetId =
  | 'needs'
  | 'cards'
  | 'shop_money'
  | 'steps'
  | 'shop_best'
  | 'today'
  | 'upcoming'
  | 'news'
  | 'goals'
  | 'people'
  | 'moves'

/** How wide a card lies on the three columns of a desk: one of them (called `half` since the days of two), two, or all three. */
export type HomeWidgetSpan = 'half' | 'wide' | 'full'
export type HomeWidgetDirection = 'up' | 'down'
export type HomeBoardLang = 'en' | 'vi'

export interface HomeWidgetDefinition {
  readonly id: HomeWidgetId
  readonly title: { readonly en: string; readonly vi: string }
  readonly span: HomeWidgetSpan
  /** The widths it reads well at, the narrowest first. */
  readonly spans: readonly HomeWidgetSpan[]
  readonly requiresShop?: boolean
  readonly requiresCapability?: string
  readonly defaultOrder: number
}

export interface HomeBoardContext {
  /** Whether the active business sells goods (shop mode). */
  readonly isShop: boolean
  /** Capability predicate or enabled capability IDs. Missing capability checks fail closed. */
  readonly hasCapability?: ((capability: string) => boolean) | readonly string[] | ReadonlySet<string>
  /** Optional alias for enabled capability IDs when not passing a predicate. */
  readonly capabilities?: readonly string[] | ReadonlySet<string>
}

export interface HomeBoardWidgetState {
  readonly id: HomeWidgetId
  readonly hidden: boolean
  readonly span: HomeWidgetSpan
}

export interface HomeBoardLayout {
  readonly version: 1
  readonly widgets: readonly HomeBoardWidgetState[]
}

export interface HomeBoardScope {
  readonly businessId: string
  readonly userId: string
}

const STORAGE_PREFIX = 'ws:home-board:v1'
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** Canonical catalog of workspace Home widgets in default order. */
export const HOME_WIDGET_CATALOG: readonly HomeWidgetDefinition[] = Object.freeze([
  Object.freeze({
    id: 'needs',
    title: Object.freeze({ en: 'Needs you', vi: 'Cần bạn' }),
    span: 'full',
    spans: Object.freeze(['wide', 'full'] as const),
    defaultOrder: 0,
  }),
  Object.freeze({
    id: 'shop_money',
    title: Object.freeze({ en: 'Business money', vi: 'Tiền của tiệm' }),
    span: 'full',
    spans: Object.freeze(['wide', 'full'] as const),
    requiresShop: true,
    defaultOrder: 1,
  }),
  Object.freeze({
    id: 'cards',
    title: Object.freeze({ en: 'Quick cards', vi: 'Thẻ nhanh' }),
    span: 'full',
    spans: Object.freeze(['full'] as const),
    defaultOrder: 2,
  }),
  Object.freeze({
    id: 'steps',
    title: Object.freeze({ en: 'Next steps', vi: 'Bước tiếp theo' }),
    span: 'full',
    spans: Object.freeze(['wide', 'full'] as const),
    defaultOrder: 3,
  }),
  Object.freeze({
    id: 'shop_best',
    title: Object.freeze({ en: 'Sold best this week', vi: 'Bán chạy tuần này' }),
    span: 'full',
    spans: Object.freeze(['wide', 'full'] as const),
    requiresShop: true,
    defaultOrder: 4,
  }),
  Object.freeze({
    id: 'today',
    title: Object.freeze({ en: 'Today', vi: 'Hôm nay' }),
    span: 'half',
    spans: Object.freeze(['half', 'wide'] as const),
    defaultOrder: 5,
  }),
  Object.freeze({
    id: 'upcoming',
    title: Object.freeze({ en: 'Coming up', vi: 'Việc sắp tới' }),
    span: 'half',
    spans: Object.freeze(['half', 'wide'] as const),
    defaultOrder: 6,
  }),
  Object.freeze({
    id: 'news',
    title: Object.freeze({ en: 'For you', vi: 'Cho bạn' }),
    span: 'half',
    spans: Object.freeze(['half', 'wide'] as const),
    defaultOrder: 7,
  }),
  Object.freeze({
    id: 'goals',
    title: Object.freeze({ en: 'Goals', vi: 'Mục tiêu' }),
    span: 'half',
    spans: Object.freeze(['half', 'wide', 'full'] as const),
    requiresCapability: 'numbers',
    defaultOrder: 8,
  }),
  Object.freeze({
    id: 'people',
    title: Object.freeze({ en: 'Your people', vi: 'Người của bạn' }),
    span: 'full',
    spans: Object.freeze(['wide', 'full'] as const),
    defaultOrder: 9,
  }),
  Object.freeze({
    id: 'moves',
    title: Object.freeze({ en: 'How it moves', vi: 'Tiến độ' }),
    span: 'full',
    spans: Object.freeze(['wide', 'full'] as const),
    defaultOrder: 10,
  }),
])

const CATALOG_BY_ID = new Map<string, HomeWidgetDefinition>(
  HOME_WIDGET_CATALOG.map((def) => [def.id, def]),
)

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const isValidSpan = (value: unknown): value is HomeWidgetSpan =>
  value === 'half' || value === 'wide' || value === 'full'

const spanToBoardSize = (span: HomeWidgetSpan): BoardWidgetSize =>
  span === 'full' ? 'L' : 'M'

const boardSizeToSpan = (size: BoardWidgetSize | undefined, fallback: HomeWidgetSpan): HomeWidgetSpan => {
  if (size === 'L') return 'full'
  if (size === 'M' || size === 'S' || size === 'tall') return 'half'
  return fallback
}

function toBoardDefs(defs: readonly HomeWidgetDefinition[]): BoardWidgetDef[] {
  return defs.map((def) => ({
    id: def.id,
    title: def.title.en,
    size: spanToBoardSize(def.span),
    sizes: ['M', 'L'] as const,
    defaultOn: true,
    foldable: false,
    render: () => null,
  }))
}

function grantsCapability(context: HomeBoardContext, capability: string): boolean {
  const source = context.hasCapability ?? context.capabilities
  if (!source) return false
  if (typeof source === 'function') return Boolean(source(capability))
  if (source instanceof Set) return source.has(capability)
  return Array.isArray(source) ? source.includes(capability) : false
}

export function getHomeWidgetDefinition(id: string): HomeWidgetDefinition | undefined {
  if (FORBIDDEN_KEYS.has(id)) return undefined
  return CATALOG_BY_ID.get(id)
}

export function homeWidgetTitle(id: HomeWidgetId, lang: HomeBoardLang): string {
  const def = CATALOG_BY_ID.get(id)
  if (!def) return id
  return lang === 'vi' ? def.title.vi : def.title.en
}

/** Strict fail-closed mode and capability check for a widget definition. */
export function isWidgetAllowed(def: HomeWidgetDefinition, activeContext: HomeBoardContext): boolean {
  if (!activeContext || typeof activeContext !== 'object') return false
  if (def.requiresShop && activeContext.isShop !== true) return false
  if (def.requiresCapability && !grantsCapability(activeContext, def.requiresCapability)) return false
  return true
}

/** Returns all widgets permitted for the active business mode and capabilities, in canonical default order. */
export function activeHomeWidgets(activeContext: HomeBoardContext): readonly HomeWidgetDefinition[] {
  return HOME_WIDGET_CATALOG
    .filter((def) => isWidgetAllowed(def, activeContext))
    .sort((a, b) => a.defaultOrder - b.defaultOrder)
}

/** On a phone the greeting says the first thing that waits: the rest come right after the numbers, then the day, and the pages last. */
const PHONE_ORDER: readonly HomeWidgetId[] = ['shop_money', 'needs', 'today', 'upcoming', 'news', 'goals', 'people', 'moves', 'steps', 'shop_best', 'cards']

/** Produces the canonical default Home widget-board layout for the active context. `phone`: as it comes there. */
export function resetHomeBoardLayout(activeContext: HomeBoardContext, phone = false): HomeBoardLayout {
  const allowed = activeHomeWidgets(activeContext)
  const board = defaultBoardLayout(toBoardDefs(allowed))
  const byId = new Map(allowed.map((def) => [def.id, def]))
  const widgets: HomeBoardWidgetState[] = []
  for (const id of board.order) {
    const def = byId.get(id as HomeWidgetId)
    if (def) widgets.push({ id: def.id, hidden: false, span: def.span })
  }
  if (phone) widgets.sort((a, z) => PHONE_ORDER.indexOf(a.id) - PHONE_ORDER.indexOf(z.id))
  return { version: 1, widgets }
}

/** Converts a HomeBoardLayout to the shared @siso-blocks/bos BoardLayout representation. */
export function toBoardLayout(layout: HomeBoardLayout): BoardLayout {
  const order: string[] = []
  const hidden: string[] = []
  const sizes: Partial<Record<string, BoardWidgetSize>> = {}
  for (const widget of layout.widgets) {
    order.push(widget.id)
    if (widget.hidden) hidden.push(widget.id)
    sizes[widget.id] = spanToBoardSize(widget.span)
  }
  return { version: 1, order, hidden, folded: [], sizes }
}

/**
 * Reconciles a saved layout against the active context (fail-closed):
 * - Drops unknown widget IDs, duplicates, and any widget unauthorized for the active mode/capabilities.
 * - Preserves valid user order, hidden flags, and span overrides.
 * - Appends any newly available default widgets cleanly at the end in canonical default order.
 * - Falls back to the default layout on null, malformed, or wrong-version inputs.
 */
export function resolveHomeBoardLayout(savedLayout: unknown, activeContext: HomeBoardContext): HomeBoardLayout {
  const allowed = activeHomeWidgets(activeContext)
  const fallback = resetHomeBoardLayout(activeContext)
  if (!isPlainObject(savedLayout) || savedLayout.version !== 1) return fallback

  const allowedById = new Map<string, HomeWidgetDefinition>(allowed.map((def) => [def.id, def]))
  const resolved: HomeBoardWidgetState[] = []
  const seen = new Set<HomeWidgetId>()

  if (Array.isArray(savedLayout.widgets)) {
    for (const entry of savedLayout.widgets) {
      if (!isPlainObject(entry) || typeof entry.id !== 'string' || FORBIDDEN_KEYS.has(entry.id)) continue
      const def = allowedById.get(entry.id)
      if (!def || seen.has(def.id)) continue
      seen.add(def.id)
      resolved.push({
        id: def.id,
        hidden: typeof entry.hidden === 'boolean' ? entry.hidden : false,
        span: isValidSpan(entry.span) ? entry.span : def.span,
      })
    }
  } else if (Array.isArray(savedLayout.order)) {
    const merged = mergeBoardLayout(savedLayout, toBoardDefs(allowed))
    const hiddenSet = new Set(merged.hidden)
    for (const rawId of savedLayout.order) {
      if (typeof rawId !== 'string' || FORBIDDEN_KEYS.has(rawId)) continue
      const def = allowedById.get(rawId)
      if (!def || seen.has(def.id)) continue
      seen.add(def.id)
      resolved.push({
        id: def.id,
        hidden: hiddenSet.has(def.id),
        span: boardSizeToSpan(merged.sizes[def.id], def.span),
      })
    }
  } else {
    return fallback
  }

  for (const def of allowed) {
    if (!seen.has(def.id)) {
      resolved.push({ id: def.id, hidden: false, span: def.span })
    }
  }

  return { version: 1, widgets: resolved }
}

/** Moves a widget one step up or down; boundary moves and unknown IDs are safe no-ops. */
export function moveWidget(
  layout: HomeBoardLayout,
  widgetId: HomeWidgetId,
  direction: HomeWidgetDirection,
): HomeBoardLayout {
  const index = layout.widgets.findIndex((one) => one.id === widgetId)
  if (index === -1) return layout
  const target = direction === 'up' ? index - 1 : index + 1
  if (target < 0 || target >= layout.widgets.length) return layout

  const nextOrder = moveBoardItem(
    layout.widgets.map((one) => one.id),
    widgetId,
    target,
  )
  const byId = new Map(layout.widgets.map((one) => [one.id, one]))
  const widgets = nextOrder
    .map((id) => byId.get(id as HomeWidgetId))
    .filter((one): one is HomeBoardWidgetState => Boolean(one))
  return { version: 1, widgets }
}

/** Toggles a widget's hidden flag; unknown IDs are safe no-ops. */
export function toggleWidgetVisibility(
  layout: HomeBoardLayout,
  widgetId: HomeWidgetId,
): HomeBoardLayout {
  if (!layout.widgets.some((one) => one.id === widgetId)) return layout
  return {
    version: 1,
    widgets: layout.widgets.map((one) =>
      one.id === widgetId ? { ...one, hidden: !one.hidden } : one,
    ),
  }
}

/** Puts a widget at a place among those that are shown; the ones put away keep theirs. Unknown IDs are safe no-ops. */
export function placeWidget(layout: HomeBoardLayout, widgetId: HomeWidgetId, place: number): HomeBoardLayout {
  const mine = layout.widgets.find((one) => one.id === widgetId)
  if (!mine) return layout
  const rest = layout.widgets.filter((one) => one.id !== widgetId), shown = rest.filter((one) => !one.hidden)
  const before = shown[Math.max(0, place)], at = before ? rest.indexOf(before) : rest.length
  const widgets = [...rest.slice(0, at), mine, ...rest.slice(at)]
  return widgets.every((one, index) => one === layout.widgets[index]) ? layout : { version: 1, widgets }
}

/** Puts a widget away, or takes it out again to a place among those that are shown. */
export function showWidget(layout: HomeBoardLayout, widgetId: HomeWidgetId, shown: boolean, place?: number): HomeBoardLayout {
  const mine = layout.widgets.find((one) => one.id === widgetId)
  if (!mine || mine.hidden === !shown) return layout
  const next: HomeBoardLayout = { version: 1, widgets: layout.widgets.map((one) => (one.id === widgetId ? { ...one, hidden: !shown } : one)) }
  return shown && place !== undefined ? placeWidget(next, widgetId, place) : next
}

/** The nearest width it reads well at. */
export function fairSpan(widgetId: HomeWidgetId, columns: number): HomeWidgetSpan {
  const { spans } = CATALOG_BY_ID.get(widgetId) ?? { spans: ['full'] as const }
  return [...spans].sort((a, z) => Math.abs(COLUMNS[a] - columns) - Math.abs(COLUMNS[z] - columns))[0]!
}
export const COLUMNS: Record<HomeWidgetSpan, number> = { half: 1, wide: 2, full: 3 }

/** The same page, without what `other` has put away. */
export const withoutAway = (layout: HomeBoardLayout, other: HomeBoardChoice): HomeBoardLayout => {
  const off = new Set(other.filter((one) => one.off).map((one) => one.id))
  return off.size ? { version: 1, widgets: layout.widgets.map((one) => (off.has(one.id) ? { ...one, hidden: true } : one)) } : layout
}

/** As it is kept with a person, and read back. */
export const toChoice = (layout: HomeBoardLayout): HomeBoardChoice => layout.widgets.map(({ id, span, hidden }) => ({ id, span, ...(hidden ? { off: true as const } : {}) }))
export const fromChoice = (kept: HomeBoardChoice): { version: 1; widgets: { id: string; span: HomeWidgetSpan; hidden: boolean }[] } => ({ version: 1, widgets: kept.map(({ id, span, off }) => ({ id, span, hidden: !!off })) })

/** Sets a widget's span ('half' | 'wide' | 'full'); invalid spans and unknown IDs are safe no-ops. */
export function setWidgetSpan(
  layout: HomeBoardLayout,
  widgetId: HomeWidgetId,
  span: HomeWidgetSpan,
): HomeBoardLayout {
  if (!isValidSpan(span)) return layout
  const current = layout.widgets.find((one) => one.id === widgetId)
  if (!current || current.span === span) return layout
  return {
    version: 1,
    widgets: layout.widgets.map((one) =>
      one.id === widgetId ? { ...one, span } : one,
    ),
  }
}

/** Returns true when layout matches the untouched default order, visibility, and spans for activeContext. */
export function isDefaultHomeBoardLayout(
  layout: HomeBoardLayout,
  activeContext: HomeBoardContext,
  phone = false,
): boolean {
  const baseline = resetHomeBoardLayout(activeContext, phone)
  if (layout.widgets.length !== baseline.widgets.length) return false
  return layout.widgets.every((one, index) => {
    const base = baseline.widgets[index]
    return base !== undefined && one.id === base.id && one.hidden === base.hidden && one.span === base.span
  })
}

function normalizeScopePart(value: string, label: string): string {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) throw new TypeError(`Home board scope requires a non-empty ${label}`)
  return trimmed
}

/** Collision-free storage key scoped strictly to (businessId, userId). */
export function homeBoardStorageKey(businessId: string, userId: string): string {
  const b = normalizeScopePart(businessId, 'businessId')
  const u = normalizeScopePart(userId, 'userId')
  return `${STORAGE_PREFIX}:${encodeURIComponent(b)}:${encodeURIComponent(u)}`
}

/** Serializes a HomeBoardLayout together with its (businessId, userId) scope envelope. */
export function serializeHomeBoardLayout(layout: HomeBoardLayout, scope: HomeBoardScope): string {
  const businessId = normalizeScopePart(scope.businessId, 'businessId')
  const userId = normalizeScopePart(scope.userId, 'userId')
  return JSON.stringify({
    version: 1,
    businessId,
    userId,
    board: toBoardLayout(layout),
    widgets: layout.widgets,
  })
}

/**
 * Safely parses and resolves a serialized HomeBoardLayout for (businessId, userId).
 * Fails closed to the default layout on invalid JSON, wrong version, or cross-user / cross-business scope mismatch.
 */
export function parseHomeBoardLayout(
  raw: string | null | undefined,
  scope: HomeBoardScope,
  activeContext: HomeBoardContext,
): HomeBoardLayout {
  const fallback = resetHomeBoardLayout(activeContext)
  if (typeof raw !== 'string' || !raw.trim()) return fallback
  let expectedBusiness: string
  let expectedUser: string
  try {
    expectedBusiness = normalizeScopePart(scope.businessId, 'businessId')
    expectedUser = normalizeScopePart(scope.userId, 'userId')
  } catch {
    return fallback
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return fallback
  }
  if (!isPlainObject(parsed) || parsed.version !== 1) return fallback
  if (parsed.businessId !== expectedBusiness || parsed.userId !== expectedUser) return fallback

  return resolveHomeBoardLayout(parsed, activeContext)
}

/** Creates a @siso-blocks/bos BoardLayoutStore scoped to (businessId, userId), or null if scope is blank. */
export function createHomeBoardStore(scope: HomeBoardScope): BoardLayoutStore | null {
  try {
    return localBoardStore(homeBoardStorageKey(scope.businessId, scope.userId))
  } catch {
    return null
  }
}

function browserStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

/** Reads and resolves the signed-in user's Home board layout from storage; safe in SSR and private browsing. */
export function loadHomeBoardLayout(
  scope: HomeBoardScope,
  activeContext: HomeBoardContext,
  storage: Pick<Storage, 'getItem'> | null | undefined = undefined,
): HomeBoardLayout {
  const fallback = resetHomeBoardLayout(activeContext)
  const target = storage === undefined ? browserStorage() : storage
  if (!target) return fallback
  try {
    const key = homeBoardStorageKey(scope.businessId, scope.userId)
    return parseHomeBoardLayout(target.getItem(key), scope, activeContext)
  } catch {
    return fallback
  }
}

/** Persists the signed-in user's Home board layout to storage; safe in SSR and quota-limited environments. */
export function saveHomeBoardLayout(
  scope: HomeBoardScope,
  layout: HomeBoardLayout,
  storage: Pick<Storage, 'setItem'> | null | undefined = undefined,
): boolean {
  const target = storage === undefined ? browserStorage() : storage
  if (!target) return false
  try {
    const key = homeBoardStorageKey(scope.businessId, scope.userId)
    target.setItem(key, serializeHomeBoardLayout(layout, scope))
    return true
  } catch {
    return false
  }
}

/** Removes the persisted Home board layout for (businessId, userId). */
export function clearHomeBoardLayout(
  scope: HomeBoardScope,
  storage: Pick<Storage, 'removeItem'> | null | undefined = undefined,
): boolean {
  const target = storage === undefined ? browserStorage() : storage
  if (!target) return false
  try {
    const key = homeBoardStorageKey(scope.businessId, scope.userId)
    target.removeItem(key)
    return true
  } catch {
    return false
  }
}
