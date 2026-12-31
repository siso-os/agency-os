// origin: a partner's 6-shelf media matrix, made to hold for any shop or agency.
// Shows for every product or client job which needed pictures exist across the 6 shelves and which are missing;
// enforces link safety (http/https only, no invisible format chars, never server-fetched), brand-level inheritance,
// cross-filtered facet counts, and undoable soft-hide.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { World } from '../base/line.ts'
import { newId, type Clip, type Kept, type Row, type Table } from '../base/model.ts'
import type { MediaScope, MediaShelf } from './kinds.ts'
import { canPublishItem, todayDay } from './consent.ts'

export const MEDIA_SHELVES: readonly MediaShelf[] = [
  'product_originals', 'shoot_raw', 'shoot_final', 'final_posts', 'brand_assets', 'brand_certs',
]
export const MEDIA_SCOPES: readonly MediaScope[] = [
  'product', 'multi_product', 'brand', 'ad', 'customer_feedback', 'category',
]
export const DEFAULT_PRODUCT_REQUIRED: readonly MediaShelf[] = ['product_originals', 'shoot_final', 'final_posts']
export const DEFAULT_JOB_REQUIRED: readonly MediaShelf[] = ['shoot_raw', 'shoot_final', 'final_posts']

const INVISIBLE_CF = /\p{Cf}/u
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** Strips Unicode invisible format characters (`\p{Cf}`) from display names. */
export const stripInvisible = (text: string): string => text.replace(/\p{Cf}/gu, '').trim()

/** L-addr: accepts only http:// or https://, lowercases scheme, rejects invisible `\p{Cf}` characters. Never fetches the URL. */
export function sanitizeLink(rawUrl: string): { ok: true; url: string } | { ok: false; stop: 'empty' | 'invisible' | 'scheme' | 'invalid' } {
  const trimmed = rawUrl.trim()
  if (!trimmed) return { ok: false, stop: 'empty' }
  if (INVISIBLE_CF.test(trimmed)) return { ok: false, stop: 'invisible' }
  const schemeMatch = /^([a-z][a-z0-9+.-]*):\/\//i.exec(trimmed)
  if (!schemeMatch) return { ok: false, stop: 'scheme' }
  const scheme = schemeMatch[1]!.toLowerCase()
  if (scheme !== 'http' && scheme !== 'https') return { ok: false, stop: 'scheme' }
  const normalized = `${scheme}://${trimmed.slice(schemeMatch[0].length)}`
  try {
    const parsed = new URL(normalized)
    if (!parsed.hostname) return { ok: false, stop: 'invalid' }
  } catch {
    return { ok: false, stop: 'invalid' }
  }
  return { ok: true, url: normalized }
}

export type ShelfPlacementError = 'final_posts_link_only' | 'final_posts_meta' | 'invalid_url' | 'brand_required' | 'campaign_required'

/** Validates shelf, scope, and link rules before saving a file record (used on both client and server). */
export function validateShelfPlacement(file: Partial<Kept>): ShelfPlacementError | undefined {
  if (file.url !== undefined && file.url !== '') {
    if (!sanitizeLink(file.url).ok) return 'invalid_url'
  }
  if (file.shelf === 'final_posts') {
    if (file.source !== 'link' && !file.url) return 'final_posts_link_only'
    if (!file.url || !sanitizeLink(file.url).ok) return 'invalid_url'
    if (!file.channel?.trim() || (file.postedOn && !ISO_DAY.test(file.postedOn))) return 'final_posts_meta'
  }
  if ((file.shelf === 'brand_assets' || file.shelf === 'brand_certs') && !file.brand?.trim()) return 'brand_required'
  if (file.scope === 'ad' && !file.campaign?.trim()) return 'campaign_required'
  return undefined
}

const emptyCounts = (): Record<MediaShelf, number> => ({
  product_originals: 0, shoot_raw: 0, shoot_final: 0, final_posts: 0, brand_assets: 0, brand_certs: 0,
})

function brandOfRow(table: Table, row: Row): string {
  const field = table.fields.find((f) => /\b(brand|maker|thuong hieu|hang)\b/i.test(fold(f.name)))
  if (!field) return ''
  const raw = row.values[field.id]
  if (raw === null || raw === undefined || typeof raw === 'object') return ''
  return field.options?.find((o) => o.id === raw)?.label ?? String(raw).trim()
}

function codeOfRow(table: Table, row: Row): string {
  const field = table.fields.find((f) => /\b(code|sku|ma)\b/i.test(fold(f.name)))
  const raw = field ? row.values[field.id] : undefined
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
}

export interface ProductShelfRow {
  id: string
  name: string
  code: string
  brand: string
  counts: Record<MediaShelf, number>
  missing: MediaShelf[]
  complete: boolean
}

export interface ShelfMatrixFilter {
  required?: readonly MediaShelf[]
  onlyMissing?: boolean
  missingShelf?: MediaShelf
  brand?: string
  query?: string
  todayIso?: string
}

/**
 * 6-shelf media matrix for every sellable product.
 * Counts brand-level assets once per brand (O(1) inheritance per product) and excludes withdrawn/expired feedback from `final_posts`.
 */
export function productShelfMatrix(here: Pick<World, 'one' | 'all'>, filter: ShelfMatrixFilter = {}): ProductShelfRow[] {
  const todayIso = filter.todayIso ?? todayDay()
  const required = filter.required ?? here.one('house', 'house')?.requiredShelves?.product ?? DEFAULT_PRODUCT_REQUIRED
  const files = here.all('file').filter((f) => !f.bin && !f.of && !f.version?.old)

  // Pre-index brand-level assets ONCE per brand (O(1) lookup per product)
  const brandAssets = new Map<string, { brand_assets: number; brand_certs: number }>()
  // Pre-index product-linked files ONCE by product id
  const byProduct = new Map<string, Kept[]>()
  const byRef = new Map<string, Kept>()

  for (const f of files) {
    byRef.set(`kept:${f.id}`, f)
    if (f.url) byRef.set(f.url, f)
    if ((f.shelf === 'brand_assets' || f.shelf === 'brand_certs') && f.brand?.trim()) {
      const key = fold(f.brand).trim()
      const bucket = brandAssets.get(key) ?? { brand_assets: 0, brand_certs: 0 }
      bucket[f.shelf] += 1
      brandAssets.set(key, bucket)
    }
    for (const pid of f.shows ?? []) {
      const list = byProduct.get(pid)
      if (list) list.push(f)
      else byProduct.set(pid, [f])
    }
  }

  const sellTables = new Map(here.all('table').filter((t) => !!t.sell).map((t) => [t.id, t]))
  const q = fold(filter.query ?? '').trim()
  const brandFilter = fold(filter.brand ?? '').trim()
  const out: ProductShelfRow[] = []

  for (const row of here.all('row')) {
    if (row.bin) continue
    const table = sellTables.get(row.table)
    if (!table) continue
    const name = String(row.values[table.fields[0]!.id] ?? '').trim() || row.id
    const code = codeOfRow(table, row)
    const brand = brandOfRow(table, row)
    if (brandFilter && fold(brand).trim() !== brandFilter) continue
    if (q && !fold(`${name} ${code} ${brand}`).includes(q)) continue

    const counts = emptyCounts()
    const seenIds = new Set<string>()
    // Count files explicitly linked via `shows`
    for (const f of byProduct.get(row.id) ?? []) {
      seenIds.add(f.id)
      const shelf: MediaShelf = f.shelf ?? 'product_originals'
      if (shelf === 'final_posts' && f.scope === 'customer_feedback' && !canPublishItem(here, `file:${f.id}`, 'social', todayIso).ok) continue
      counts[shelf] += 1
    }
    // Also count legacy pictures sitting directly in the table's `sell.picture` column (if not already counted via `shows`)
    if (table.sell?.picture) {
      const refs = [row.values[table.sell.picture] ?? []].flat().map(String).filter(Boolean)
      for (const ref of refs) {
        const linked = byRef.get(ref)
        if (linked && seenIds.has(linked.id)) continue
        counts.product_originals += 1
      }
    }
    // Inherit brand assets & certs in O(1)
    if (brand) {
      const inherited = brandAssets.get(fold(brand).trim())
      if (inherited) {
        counts.brand_assets += inherited.brand_assets
        counts.brand_certs += inherited.brand_certs
      }
    }

    const missing = required.filter((shelf) => counts[shelf] === 0)
    const complete = missing.length === 0
    if (filter.onlyMissing && complete) continue
    if (filter.missingShelf && counts[filter.missingShelf] > 0) continue
    out.push({ id: row.id, name, code, brand, counts, missing, complete })
  }

  return out.sort((a, b) => b.missing.length - a.missing.length || a.name.localeCompare(b.name))
}

export interface JobShelfRow {
  id: string
  title: string
  client: string
  kind: Clip['kind']
  counts: Record<MediaShelf, number>
  missing: MediaShelf[]
  complete: boolean
}

/**
 * Missing-pictures matrix for agency client jobs (Studio clips & their linked shots, versions, published links and brand assets).
 */
export function jobShelfMatrix(here: Pick<World, 'one' | 'all'>, filter: ShelfMatrixFilter = {}): JobShelfRow[] {
  const todayIso = filter.todayIso ?? todayDay()
  const required = filter.required ?? here.one('house', 'house')?.requiredShelves?.job ?? DEFAULT_JOB_REQUIRED
  const files = here.all('file').filter((f) => !f.bin && !f.of && !f.version?.old)
  const brandAssets = new Map<string, { brand_assets: number; brand_certs: number }>()
  for (const f of files) {
    if ((f.shelf === 'brand_assets' || f.shelf === 'brand_certs') && f.brand?.trim()) {
      const key = fold(f.brand).trim()
      const b = brandAssets.get(key) ?? { brand_assets: 0, brand_certs: 0 }
      b[f.shelf] += 1
      brandAssets.set(key, b)
    }
  }

  const q = fold(filter.query ?? '').trim()
  const out: JobShelfRow[] = []

  for (const clip of here.all('clip')) {
    if (clip.bin) continue
    const client = clip.for?.label?.trim() || ''
    if (q && !fold(`${clip.title} ${client} ${clip.kind}`).includes(q)) continue

    const counts = emptyCounts()
    // Product originals if clip is for a product row
    if (clip.for?.of === 'row') {
      counts.product_originals = files.filter((f) => (f.shelf ?? 'product_originals') === 'product_originals' && f.shows?.includes(clip.for!.id)).length
    }
    // Shoot raw: shots with uploaded file or still
    counts.shoot_raw = clip.shots.filter((s) => !!(s.file || s.still)).length
    // Shoot final: cut versions or clip-tagged shoot_final files
    counts.shoot_final = clip.versions.filter((v) => !!(v.file || v.url)).length
      + files.filter((f) => f.shelf === 'shoot_final' && f.shows?.includes(clip.id)).length
    // Final posts: posted URLs (when consent holds) + linked final_posts files
    const clipConsentOk = canPublishItem(here, `clip:${clip.id}`, clip.kind === 'ad' ? 'ads' : 'social', todayIso).ok
    counts.final_posts = (clipConsentOk ? (clip.posted ?? []).filter((p) => !!p.url).length : 0)
      + files.filter((f) => f.shelf === 'final_posts' && f.shows?.includes(clip.id) && canPublishItem(here, `file:${f.id}`, 'social', todayIso).ok).length
    // Inherit brand assets for the client/brand label
    if (client) {
      const inherited = brandAssets.get(fold(client).trim())
      if (inherited) {
        counts.brand_assets += inherited.brand_assets
        counts.brand_certs += inherited.brand_certs
      }
    }

    const missing = required.filter((shelf) => counts[shelf] === 0)
    const complete = missing.length === 0
    if (filter.onlyMissing && complete) continue
    if (filter.missingShelf && counts[filter.missingShelf] > 0) continue
    out.push({ id: clip.id, title: clip.title, client, kind: clip.kind, counts, missing, complete })
  }

  return out.sort((a, b) => b.missing.length - a.missing.length || a.title.localeCompare(b.title))
}

/** Cross-filtered facet counts: each facet counts over search + all OTHER active filters, never itself. */
export interface FacetFilter { query?: string; shelf?: MediaShelf; scope?: MediaScope; source?: Kept['source']; brand?: string; channel?: string }
export interface FacetCounts {
  shelf: Record<string, number>
  scope: Record<string, number>
  source: Record<string, number>
  brand: Record<string, number>
  channel: Record<string, number>
}

export function facetCounts(files: readonly Kept[], active: FacetFilter = {}): FacetCounts {
  const live = files.filter((f) => !f.bin && !f.of && !f.version?.old)
  const q = fold(active.query ?? '').trim()
  const matches = (f: Kept, skip?: keyof FacetFilter) => {
    if (q && !fold(`${f.name} ${f.brand ?? ''} ${f.channel ?? ''} ${f.url ?? ''}`).includes(q)) return false
    if (skip !== 'shelf' && active.shelf && (f.shelf ?? 'product_originals') !== active.shelf) return false
    if (skip !== 'scope' && active.scope && (f.scope ?? 'product') !== active.scope) return false
    if (skip !== 'source' && active.source && (f.source ?? 'upload') !== active.source) return false
    if (skip !== 'brand' && active.brand && fold(f.brand ?? '').trim() !== fold(active.brand).trim()) return false
    if (skip !== 'channel' && active.channel && (f.channel ?? '') !== active.channel) return false
    return true
  }
  const tally = (skip: keyof FacetFilter, pick: (f: Kept) => string | undefined) => {
    const out: Record<string, number> = {}
    for (const f of live) {
      if (!matches(f, skip)) continue
      const k = pick(f)
      if (k) out[k] = (out[k] ?? 0) + 1
    }
    return out
  }
  return {
    shelf: tally('shelf', (f) => f.shelf ?? 'product_originals'),
    scope: tally('scope', (f) => f.scope ?? 'product'),
    source: tally('source', (f) => f.source ?? 'upload'),
    brand: tally('brand', (f) => f.brand?.trim() || undefined),
    channel: tally('channel', (f) => f.channel?.trim() || undefined),
  }
}

export interface AddLinkInput {
  name: string
  url: string
  shelf: MediaShelf
  scope?: MediaScope
  channel?: string
  postedOn?: string
  brand?: string
  campaign?: string
  shows?: string[]
}

/** Saves an external media/post link safely (http/https only, `\p{Cf}` rejected, never server-fetched). */
export function addMediaLink(box: Box, input: AddLinkInput, now = Date.now()): { ok: true; file: Kept } | { ok: false; stop: ShelfPlacementError | 'name' } {
  const name = stripInvisible(input.name)
  if (!name) return { ok: false, stop: 'name' }
  const clean = sanitizeLink(input.url)
  if (!clean.ok) return { ok: false, stop: 'invalid_url' }
  const candidate: Kept = {
    id: newId(), name, folder: null, type: 'text/uri-list', size: 0, by: box.me, at: now,
    url: clean.url, source: 'link', shelf: input.shelf, scope: input.scope ?? 'product',
    ...(input.channel?.trim() ? { channel: input.channel.trim() } : {}),
    ...(input.postedOn?.trim() ? { postedOn: input.postedOn.trim() } : {}),
    ...(input.brand?.trim() ? { brand: input.brand.trim() } : {}),
    ...(input.campaign?.trim() ? { campaign: input.campaign.trim() } : {}),
    ...(input.shows?.length ? { shows: [...new Set(input.shows)] } : {}),
  }
  const err = validateShelfPlacement(candidate)
  if (err) return { ok: false, stop: err }
  return { ok: true, file: box.put('file', candidate) }
}

/** Soft-hides a media item (100% undoable via `box.undo()`), returning how many products lose an inherited brand asset if applicable. */
export function hideMedia(box: Box, fileId: string, now = Date.now()): { ok: boolean; affectedBrandProducts: number } {
  const file = box.one('file', fileId)
  if (!file || file.bin) return { ok: false, affectedBrandProducts: 0 }
  let affectedBrandProducts = 0
  if ((file.shelf === 'brand_assets' || file.shelf === 'brand_certs') && file.brand?.trim()) {
    const key = fold(file.brand).trim()
    const sellTables = new Map(box.all('table').filter((t) => !!t.sell).map((t) => [t.id, t]))
    for (const row of box.all('row')) {
      const table = sellTables.get(row.table)
      if (!row.bin && table && fold(brandOfRow(table, row)).trim() === key) affectedBrandProducts += 1
    }
  }
  box.patch('file', fileId, { bin: now })
  return { ok: true, affectedBrandProducts }
}

/** Restores a soft-hidden media item back into the library. */
export function restoreMedia(box: Box, fileId: string): boolean {
  const file = box.one('file', fileId)
  if (!file || !file.bin) return false
  box.patch('file', fileId, { bin: undefined })
  return true
}
