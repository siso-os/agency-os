// origin: siso build. Read-only bulk product photo queue for Haravan and matched supplier files:
// SKU/variant matching, SHA-256 content deduplication, missing-photo-first ordering, workspace media persistence,
// batch undo, fault-tolerant partial reads (429 / unreachable), and server-side product/supplier RBAC.
import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import type { Box } from '../../src/base/box.ts'
import { isOwner } from '../../src/base/line.ts'
import { rowName } from '../../src/base/links.ts'
import { newId, type Kept, type Person, type Row, type Table } from '../../src/base/model.ts'
import { byRef, twinOf } from '../../src/goods-pics/pics.ts'
import type { OwnMediaStore, ScopedKv } from '../../src/own/sdk.ts'
import { sniff } from '../../src/server/bytes.ts'
import { isOut } from '../../src/server/reach.ts'
import { sees } from '../../src/server/sight.ts'
import { standsAt } from '../../src/supply/pairs.ts'
import {
  canEditProductPhotos,
  canEditRowPhoto as checkRowPhoto,
  canSeeSuppliers as checkSuppliers,
  photoEditorTables,
} from './photo-rights.ts'
import { API, askerOf, readProductPhotos, type HaravanPhotoFault } from './wire.ts'

export { canEditProductPhotos, photoEditorTables }

const STATE_KEY = 'photos-state'
const MOST_IMAGE_BYTES = 12_000_000
const MAX_CACHE_BYTES = 64_000_000
const MAX_BATCHES = 100
const MAX_OFFERS = 5_000
const ALLOWED_IMAGE = /^image\/(?:png|jpeg|webp|gif|avif|bmp)$/

export type PhotoSource = 'haravan' | 'supplier'
export type PhotoOfferStatus = 'pending' | 'accepted' | 'refused'

export interface PhotoOffer {
  id: string
  rowId: string
  tableId: string
  pictureField: string
  sku: string
  source: PhotoSource
  /** Neutral label for Haravan; supplier display name for supplier rows (never sent when supplier sight is restricted). */
  sourceLabel: string
  /** Seller row ID for supplier rows; omitted for Haravan. */
  sellerId?: string
  url: string
  /** SHA-256 hex digest of the image content. */
  print: string
  mime: string
  size: number
  position: number
  createdAt: number
  status: PhotoOfferStatus
  fileId?: string
  decidedAt?: number
  decidedBy?: string
}

export interface PhotoBatchItem {
  offerId: string
  source: PhotoSource
  rowId: string
  tableId: string
  pictureField: string
  prevStatus: PhotoOfferStatus
  prevValue?: unknown
  hasPrevValue: boolean
  nextValue?: unknown
  fileId?: string
  createdFile?: boolean
  prevShows?: string[]
}

export interface PhotoBatch {
  id: string
  action: 'accept' | 'refuse'
  by: string
  at: number
  items: PhotoBatchItem[]
  undoneAt?: number
  undoneBy?: string
}

export interface PhotoSyncState {
  status: 'idle' | 'ok' | 'partial' | 'rate_limited' | 'unreachable' | 'unconfigured' | 'refused'
  lastReadAt?: number
  pagesRead: number
  nextPage: number
  truncated: boolean
  fault?: HaravanPhotoFault
}

interface StoredState {
  offers: PhotoOffer[]
  batches: PhotoBatch[]
  sync: PhotoSyncState
}

const EMPTY_STATE: StoredState = {
  offers: [],
  batches: [],
  sync: { status: 'idle', pagesRead: 0, nextPage: 1, truncated: false },
}

const sha256Hex = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex')
const refsOf = (value: unknown): string[] => (Array.isArray(value) ? value : value ? [value] : []).map(String).filter(Boolean)
const cloneValue = (value: unknown): unknown => (value === undefined ? undefined : structuredClone(value))
const foldText = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const jsonReply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

const extFor = (mime: string) =>
  ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/bmp': 'bmp' })[mime] ?? 'png'

const safeFileName = (sku: string, mime: string) => {
  const clean = sku.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'photo'
  return `${clean}.${extFor(mime)}`
}

function isSameLoopbackApi(url: URL, api: string | undefined): boolean {
  if (!api || !URL.canParse(api)) return false
  const apiUrl = new URL(api)
  return apiUrl.protocol === 'http:' && apiUrl.hostname === '127.0.0.1' && url.origin === apiUrl.origin
}

function isAllowedImageUrl(src: string, api: string | undefined): boolean {
  if (!src || !URL.canParse(src)) return false
  const url = new URL(src)
  if (url.username || url.password) return false
  if (isSameLoopbackApi(url, api)) return true
  if (url.protocol !== 'https:') return false
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false
  if (isIP(host) && !isOut(host)) return false
  return true
}

class ImageFetchError extends Error {
  readonly kind: 'rate_limited' | 'unreachable' | 'invalid'
  readonly waitMs?: number
  constructor(kind: 'rate_limited' | 'unreachable' | 'invalid', message: string, waitMs?: number) {
    super(message)
    this.kind = kind
    if (waitMs !== undefined) this.waitMs = waitMs
  }
}

interface DeskDeps {
  box: Box
  inTurn: <T>(run: () => Promise<T>) => Promise<T>
  changed?: (writer?: string, posted?: string) => void
  getKeys: () => Promise<Record<string, string> | null>
  fetch: typeof fetch
  media?: OwnMediaStore
  kv?: ScopedKv
  reach?: (address: string, most?: number, how?: { sealed?: boolean }) => Promise<{ bytes: Uint8Array<ArrayBuffer>; type: string; at: string }>
}

export interface PhotoDesk {
  handle(request: Request, whoId: string, signal: AbortSignal): Promise<Response>
}

export function createPhotoDesk({ box, inTurn, changed, getKeys, fetch: way, media, kv, reach }: DeskDeps): PhotoDesk {
  let memoryState: StoredState = structuredClone(EMPTY_STATE)
  const byteCache = new Map<string, { bytes: Uint8Array<ArrayBuffer>; mime: string }>()
  let cacheBytes = 0
  let reading = false

  const rememberBytes = (print: string, bytes: Uint8Array<ArrayBuffer>, mime: string) => {
    if (byteCache.has(print) || bytes.byteLength > 2_000_000) return
    while (cacheBytes + bytes.byteLength > MAX_CACHE_BYTES && byteCache.size > 0) {
      const oldest = byteCache.keys().next().value
      if (!oldest) break
      cacheBytes -= byteCache.get(oldest)!.bytes.byteLength
      byteCache.delete(oldest)
    }
    byteCache.set(print, { bytes, mime })
    cacheBytes += bytes.byteLength
  }

  async function loadState(): Promise<StoredState> {
    if (!kv) return memoryState
    const raw = await kv.get(STATE_KEY)
    if (!raw) return structuredClone(EMPTY_STATE)
    try {
      const parsed = JSON.parse(raw) as Partial<StoredState>
      return {
        offers: Array.isArray(parsed.offers) ? parsed.offers : [],
        batches: Array.isArray(parsed.batches) ? parsed.batches : [],
        sync: parsed.sync && typeof parsed.sync === 'object' ? { ...EMPTY_STATE.sync, ...parsed.sync } : { ...EMPTY_STATE.sync },
      }
    } catch {
      return structuredClone(EMPTY_STATE)
    }
  }

  async function saveState(state: StoredState): Promise<void> {
    const trimmed: StoredState = {
      offers: state.offers.slice(-MAX_OFFERS),
      batches: state.batches.slice(-MAX_BATCHES),
      sync: state.sync,
    }
    memoryState = trimmed
    if (kv) await kv.put(STATE_KEY, JSON.stringify(trimmed))
  }

  async function fetchImageBytes(src: string, api: string | undefined, signal: AbortSignal): Promise<{ bytes: Uint8Array<ArrayBuffer>; mime: string }> {
    if (!isAllowedImageUrl(src, api)) throw new ImageFetchError('invalid', 'Địa chỉ ảnh không hợp lệ.')
    const url = new URL(src)
    let rawBytes: Uint8Array<ArrayBuffer>
    if (!isSameLoopbackApi(url, api) && reach) {
      try {
        const got = await reach(src, MOST_IMAGE_BYTES, { sealed: true })
        rawBytes = got.bytes
      } catch {
        throw new ImageFetchError('unreachable', 'Không tải được ảnh từ cửa hàng.')
      }
    } else {
      let res: Response
      try {
        res = await way(src, {
          method: 'GET',
          redirect: 'error',
          signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
        })
      } catch {
        throw new ImageFetchError('unreachable', 'Không tải được ảnh từ cửa hàng.')
      }
      if (res.status === 429) {
        const retry = res.headers.get('retry-after') ?? ''
        const waitMs = Math.min(3_600_000, Math.max(1_000, Number(retry) * 1000 || Date.parse(retry) - Date.now() || 60_000))
        throw new ImageFetchError('rate_limited', 'Cửa hàng đang giới hạn lượt tải ảnh.', waitMs)
      }
      if (!res.ok) throw new ImageFetchError('unreachable', `Không tải được ảnh (mã ${res.status}).`)
      const declared = Number(res.headers.get('content-length') ?? 0)
      if (declared > MOST_IMAGE_BYTES) throw new ImageFetchError('invalid', 'Ảnh quá lớn.')
      const buf = await res.arrayBuffer()
      if (buf.byteLength > MOST_IMAGE_BYTES) throw new ImageFetchError('invalid', 'Ảnh quá lớn.')
      rawBytes = new Uint8Array(buf)
    }
    const detected = sniff(rawBytes)
    if (!detected || !ALLOWED_IMAGE.test(detected)) {
      throw new ImageFetchError('invalid', 'Tệp không phải là ảnh hợp lệ.')
    }
    return { bytes: rawBytes, mime: detected }
  }

  async function existingPrintsForRow(
    row: Row,
    pictureField: string,
    filesByRef: ReadonlyMap<string, Kept>,
    api: string | undefined,
    signal: AbortSignal,
    cache: Map<string, Set<string>>,
  ): Promise<Set<string>> {
    const cached = cache.get(row.id)
    if (cached) return cached
    const prints = new Set<string>()
    for (const ref of refsOf(row.values[pictureField])) {
      if (ref.startsWith('kept:')) {
        const fid = ref.slice(5)
        const file = box.one('file', fid)
        if (file?.print) {
          prints.add(file.print)
        } else if (media) {
          const stored = await media.get(fid)
          if (stored?.bytes) prints.add(sha256Hex(stored.bytes))
        }
        continue
      }
      const mapped = filesByRef.get(ref)
      if (mapped?.print) {
        prints.add(mapped.print)
        continue
      }
      prints.add(`url:${ref}`)
      if (isAllowedImageUrl(ref, api)) {
        try {
          const { bytes } = await fetchImageBytes(ref, api, signal)
          prints.add(sha256Hex(bytes))
        } catch {
          // Best effort: never block reading if an existing external image is down.
        }
      }
    }
    cache.set(row.id, prints)
    return prints
  }

  const canSeeSuppliers = (b: Box, me: Person) =>
    checkSuppliers(b, me, (of, item) => sees(b, me.id, of, item as never))
  const canEditRowPhoto = (b: Box, me: Person, row: Row, pictureField: string) =>
    checkRowPhoto(b, me, row, pictureField, (of, item) => sees(b, me.id, of, item as never))

  const offerVisibleTo = (me: Person, offer: PhotoOffer, allowSup: boolean): boolean => {
    if (offer.source === 'supplier' && !allowSup) return false
    const row = box.one('row', offer.rowId)
    if (!row || row.bin) return false
    if (!isOwner(me) && !sees(box, me.id, 'row', row)) return false
    return canEditRowPhoto(box, me, row, offer.pictureField)
  }

  function formatList(me: Person, state: StoredState, params: URLSearchParams) {
    const allowSup = canSeeSuppliers(box, me)
    const q = foldText((params.get('q') ?? '').trim())
    const sourceFilter = params.get('source') ?? ''
    const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
    const limit = Math.min(200, Math.max(1, Number.parseInt(params.get('limit') ?? '50', 10) || 50))

    const pending = state.offers
      .filter((offer) => offer.status === 'pending' && offerVisibleTo(me, offer, allowSup))
      .map((offer) => {
        const row = box.one('row', offer.rowId)!
        const table = box.one('table', offer.tableId)
        const productName = rowName(box, offer.rowId) || offer.sku
        const currentRefs = refsOf(row.values[offer.pictureField])
        const hasPhoto = currentRefs.length > 0
        const sku = offer.sku || (table?.sell?.code ? String(row.values[table.sell.code] ?? '').trim() : '')
        return {
          id: offer.id,
          rowId: offer.rowId,
          productName,
          sku,
          source: offer.source,
          sourceLabel: offer.source === 'haravan' ? 'Haravan' : offer.sourceLabel,
          hasPhoto,
          currentPhotoCount: currentRefs.length,
          mime: offer.mime,
          size: offer.size,
          position: offer.position,
          createdAt: offer.createdAt,
          previewUrl: `/api/own/haravan/photos/preview?id=${encodeURIComponent(offer.id)}`,
        }
      })

    const filtered = pending
      .filter((item) => {
        if (sourceFilter === 'haravan' && item.source !== 'haravan') return false
        if (sourceFilter === 'supplier' && (!allowSup || item.source !== 'supplier')) return false
        if (!q) return true
        return foldText(`${item.productName} ${item.sku} ${item.sourceLabel}`).includes(q)
      })
      .sort(
        (a, z) =>
          Number(a.hasPhoto) - Number(z.hasPhoto) ||
          a.productName.localeCompare(z.productName, 'vi') ||
          a.sku.localeCompare(z.sku) ||
          a.position - z.position ||
          a.createdAt - z.createdAt,
      )

    const start = (page - 1) * limit
    const items = filtered.slice(start, start + limit)
    const missingPhotoCount = filtered.filter((item) => !item.hasPhoto).length
    const supplierCount = allowSup ? pending.filter((item) => item.source === 'supplier').length : 0
    const haravanCount = pending.filter((item) => item.source === 'haravan').length

    const visibleBatches = state.batches
      .filter((batch) => !batch.undoneAt)
      .filter((batch) => allowSup || batch.items.every((item) => item.source !== 'supplier'))
      .filter((batch) => isOwner(me) || batch.by === me.id)
      .slice(-10)
      .reverse()
      .map((batch) => ({
        id: batch.id,
        action: batch.action,
        at: batch.at,
        count: batch.items.length,
      }))

    return {
      total: filtered.length,
      totalAllPending: pending.length,
      missingPhotoCount,
      haravanCount,
      supplierCount,
      page,
      limit,
      canSeeSuppliers: allowSup,
      items,
      batches: visibleBatches,
      sync: state.sync,
    }
  }

  async function runRead(me: Person, resume: boolean, signal: AbortSignal): Promise<Response> {
    if (reading) {
      const state = await loadState()
      return jsonReply({
        status: state.sync.status,
        added: 0,
        skippedExisting: 0,
        skippedDuplicate: 0,
        totalPending: formatList(me, state, new URLSearchParams('limit=1')).totalAllPending,
        sync: state.sync,
        busy: true,
      })
    }
    reading = true
    try {
      const held = await getKeys()
      const api = held?.api || API
      const state = await loadState()
      const allowSup = canSeeSuppliers(box, me)
      const editorTables = photoEditorTables(box, me)

      // Build SKU -> rows lookup using the exact trimmed code used for stock & price.
      const rowsBySku = new Map<string, { table: Table; row: Row; pictureField: string }[]>()
      for (const { table, pictureField, codeField } of editorTables) {
        if (!codeField) continue
        for (const row of box.all('row')) {
          if (row.table !== table.id || row.bin) continue
          const sku = String(row.values[codeField] ?? '').trim()
          if (!sku) continue
          const list = rowsBySku.get(sku) ?? []
          list.push({ table, row, pictureField })
          rowsBySku.set(sku, list)
        }
      }

      const filesByRef = byRef(box.all('file'))
      const rowPrintsCache = new Map<string, Set<string>>()
      const existingByContent = new Set(state.offers.map((offer) => `${offer.rowId}\0${offer.print}`))
      const existingBySrc = new Set(state.offers.map((offer) => `${offer.source}\0${offer.rowId}\0${offer.url}`))

      let added = 0
      let skippedExisting = 0
      let skippedDuplicate = 0
      let nextFault: HaravanPhotoFault | undefined
      let nextStatus: PhotoSyncState['status'] = 'ok'
      let pagesRead = resume ? state.sync.pagesRead : 0
      let nextPage = resume && state.sync.nextPage > 1 ? state.sync.nextPage : 1
      let truncated = false
      const now = Date.now()
      const newOffers: PhotoOffer[] = []

      // 1. Read-only scan from Haravan shop (GET only; keeps earlier pages on 429 or unreachable).
      if (held?.token) {
        const res = await readProductPhotos(
          askerOf({ token: held.token, api, fetch: way }),
          { startPage: nextPage, signal },
        )
        pagesRead += res.pagesRead
        nextPage = res.nextPage
        truncated = res.truncated
        if (res.fault) {
          nextFault = res.fault
          nextStatus = res.fault.kind
        } else if (res.truncated) {
          nextStatus = 'partial'
        }

        for (const candidate of res.photos) {
          const matchedRows = rowsBySku.get(candidate.sku)
          if (!matchedRows?.length) continue
          if (matchedRows.every(({ row }) => existingBySrc.has(`haravan\0${row.id}\0${candidate.src}`))) {
            skippedDuplicate += 1
            continue
          }
          if (!isAllowedImageUrl(candidate.src, api)) continue
          let fetched: { bytes: Uint8Array<ArrayBuffer>; mime: string }
          try {
            fetched = await fetchImageBytes(candidate.src, api, signal)
          } catch (error) {
            if (error instanceof ImageFetchError && error.kind === 'rate_limited') {
              const secs = Math.max(1, Math.ceil((error.waitMs ?? 60_000) / 1000))
              nextStatus = 'rate_limited'
              nextFault = {
                kind: 'rate_limited',
                waitMs: error.waitMs,
                status: 429,
                message: {
                  en: `Haravan is rate limiting image downloads. Kept what was read; try again in ${secs} s.`,
                  vi: `Haravan đang giới hạn lượt tải ảnh. Đã giữ lại những ảnh đọc được; thử lại sau ${secs} giây.`,
                },
              }
              break
            }
            if (error instanceof ImageFetchError && error.kind === 'unreachable' && !nextFault) {
              nextFault = {
                kind: 'unreachable',
                message: {
                  en: 'Some Haravan images could not be downloaded right now. Kept what was read; try again later.',
                  vi: 'Một vài ảnh trên Haravan chưa tải được lúc này. Đã giữ lại những ảnh đọc được; có thể thử lại sau.',
                },
              }
              nextStatus = 'partial'
            }
            continue
          }
          const print = sha256Hex(fetched.bytes)
          rememberBytes(print, fetched.bytes, fetched.mime)

          for (const { table, row, pictureField } of matchedRows) {
            const contentKey = `${row.id}\0${print}`
            const srcKey = `haravan\0${row.id}\0${candidate.src}`
            if (existingByContent.has(contentKey) || existingBySrc.has(srcKey)) {
              skippedDuplicate += 1
              continue
            }
            const existingPrints = await existingPrintsForRow(row, pictureField, filesByRef, api, signal, rowPrintsCache)
            if (existingPrints.has(print) || existingPrints.has(`url:${candidate.src}`)) {
              skippedExisting += 1
              continue
            }
            existingByContent.add(contentKey)
            existingBySrc.add(srcKey)
            const id = sha256Hex(Buffer.from(`haravan:${row.id}:${print}`)).slice(0, 24)
            newOffers.push({
              id,
              rowId: row.id,
              tableId: table.id,
              pictureField,
              sku: candidate.sku,
              source: 'haravan',
              sourceLabel: 'Haravan',
              url: candidate.src,
              print,
              mime: fetched.mime,
              size: fetched.bytes.byteLength,
              position: candidate.position,
              createdAt: now,
              status: 'pending',
            })
            added += 1
          }
        }
      } else {
        nextStatus = 'unconfigured'
        nextFault = {
          kind: 'unconfigured',
          message: {
            en: 'Haravan access token is not set up yet.',
            vi: 'Chưa cài mã truy cập Haravan.',
          },
        }
      }

      // 2. Also include photo suggestions from matched supplier files (never reading cost price).
      if (allowSup) {
        const pairByKey = new Map<string, string>()
        for (const pair of box.all('pair')) {
          const heldRow = standsAt(pair).held?.row
          if (heldRow) pairByKey.set(`${pair.seller}\0${pair.code}`, heldRow)
        }
        const editableTableMap = new Map(editorTables.map((t) => [t.table.id, t]))
        for (const list of box.all('supply')) {
          if (list.off) continue
          const supplierName = rowName(box, list.seller) || list.name
          for (const line of list.lines) {
            const picUrl = line.picture?.trim()
            if (!picUrl || !isAllowedImageUrl(picUrl, api)) continue
            const rowId = pairByKey.get(`${list.seller}\0${line.code}`)
            if (!rowId) continue
            const row = box.one('row', rowId)
            const meta = row && !row.bin ? editableTableMap.get(row.table) : undefined
            if (!row || !meta) continue
            if (existingBySrc.has(`supplier\0${row.id}\0${picUrl}`)) {
              skippedDuplicate += 1
              continue
            }
            let fetched: { bytes: Uint8Array<ArrayBuffer>; mime: string }
            try {
              fetched = await fetchImageBytes(picUrl, api, signal)
            } catch {
              continue
            }
            const print = sha256Hex(fetched.bytes)
            const contentKey = `${row.id}\0${print}`
            if (existingByContent.has(contentKey)) {
              skippedDuplicate += 1
              continue
            }
            const existingPrints = await existingPrintsForRow(row, meta.pictureField, filesByRef, api, signal, rowPrintsCache)
            if (existingPrints.has(print) || existingPrints.has(`url:${picUrl}`)) {
              skippedExisting += 1
              continue
            }
            rememberBytes(print, fetched.bytes, fetched.mime)
            existingByContent.add(contentKey)
            existingBySrc.add(`supplier\0${row.id}\0${picUrl}`)
            const sku = meta.codeField ? String(row.values[meta.codeField] ?? '').trim() : line.code
            const id = sha256Hex(Buffer.from(`supplier:${row.id}:${print}`)).slice(0, 24)
            newOffers.push({
              id,
              rowId: row.id,
              tableId: meta.table.id,
              pictureField: meta.pictureField,
              sku,
              source: 'supplier',
              sourceLabel: supplierName,
              sellerId: list.seller,
              url: picUrl,
              print,
              mime: fetched.mime,
              size: fetched.bytes.byteLength,
              position: 100,
              createdAt: now,
              status: 'pending',
            })
            added += 1
          }
        }
      }

      const updated: StoredState = {
        offers: [...state.offers, ...newOffers],
        batches: state.batches,
        sync: {
          status: nextStatus,
          lastReadAt: now,
          pagesRead,
          nextPage,
          truncated,
          ...(nextFault ? { fault: nextFault } : {}),
        },
      }
      await saveState(updated)
      const summary = formatList(me, updated, new URLSearchParams('limit=1'))
      return jsonReply({
        status: nextStatus,
        added,
        skippedExisting,
        skippedDuplicate,
        totalPending: summary.totalAllPending,
        ...(nextFault ? { fault: nextFault } : {}),
        sync: updated.sync,
      })
    } finally {
      reading = false
    }
  }

  function pickTargets(me: Person, state: StoredState, body: Record<string, unknown>): { offers: PhotoOffer[]; denied?: true } {
    const allowSup = canSeeSuppliers(box, me)
    if (body.all === true) {
      const q = foldText(typeof body.q === 'string' ? body.q.trim() : '')
      const sourceFilter = typeof body.source === 'string' ? body.source : ''
      const offers = state.offers.filter((offer) => {
        if (offer.status !== 'pending') return false
        if (!offerVisibleTo(me, offer, allowSup)) return false
        if (sourceFilter === 'haravan' && offer.source !== 'haravan') return false
        if (sourceFilter === 'supplier' && offer.source !== 'supplier') return false
        if (q) {
          const name = rowName(box, offer.rowId)
          if (!foldText(`${name} ${offer.sku} ${offer.sourceLabel}`).includes(q)) return false
        }
        return true
      })
      return { offers }
    }
    const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === 'string') : []
    const unique = [...new Set(ids)]
    const byId = new Map(state.offers.map((offer) => [offer.id, offer]))
    const picked: PhotoOffer[] = []
    for (const id of unique) {
      const offer = byId.get(id)
      if (!offer) continue
      if (offer.source === 'supplier' && !allowSup) return { offers: [], denied: true }
      const row = box.one('row', offer.rowId)
      if (!row || !canEditRowPhoto(box, me, row, offer.pictureField)) return { offers: [], denied: true }
      if (offer.status === 'pending') picked.push(offer)
    }
    return { offers: picked }
  }

  async function runAccept(me: Person, body: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
    if (!media) return jsonReply({ why: 'Chưa có nơi lưu tệp trong không gian làm việc.' }, 503)
    const held = await getKeys()
    const api = held?.api || API
    const state = await loadState()
    const picked = pickTargets(me, state, body)
    if (picked.denied) return jsonReply({ why: 'Bạn không có quyền duyệt ảnh này.' }, 403)
    if (!picked.offers.length) return jsonReply({ batchId: null, accepted: 0, skipped: 0, failed: 0, errors: [] })

    // Fetch/verify all candidate image bytes outside inTurn so workspace writes stay unblocked.
    const prepared = new Map<string, { bytes: Uint8Array<ArrayBuffer>; mime: string; print: string }>()
    const errors: { id: string; sku: string; message: string }[] = []
    for (const offer of picked.offers) {
      const cached = byteCache.get(offer.print)
      if (cached) {
        prepared.set(offer.id, { ...cached, print: offer.print })
        continue
      }
      try {
        const got = await fetchImageBytes(offer.url, api, signal)
        const print = sha256Hex(got.bytes)
        rememberBytes(print, got.bytes, got.mime)
        prepared.set(offer.id, { bytes: got.bytes, mime: got.mime, print })
      } catch (error) {
        errors.push({
          id: offer.id,
          sku: offer.sku,
          message: error instanceof ImageFetchError ? error.message : 'Không tải được ảnh.',
        })
      }
    }

    const batchId = newId()
    const now = Date.now()
    const items: PhotoBatchItem[] = []
    let skipped = 0

    await inTurn(async () => {
      const liveMe = box.one('person', me.id)
      if (!liveMe || !canEditProductPhotos(box, liveMe)) throw new Error('FORBIDDEN')
      const liveState = await loadState()
      const offerMap = new Map(liveState.offers.map((o) => [o.id, o]))
      const allowSup = canSeeSuppliers(box, liveMe)

      for (const target of picked.offers) {
        const data = prepared.get(target.id)
        const offer = offerMap.get(target.id)
        if (!data || !offer || offer.status !== 'pending') continue
        if (offer.source === 'supplier' && !allowSup) continue
        const row = box.one('row', offer.rowId)
        if (!row || row.bin || !canEditRowPhoto(box, liveMe, row, offer.pictureField)) continue

        const existingRefs = refsOf(row.values[offer.pictureField])
        const filesByRef = byRef(box.all('file'))
        const prints = await existingPrintsForRow(row, offer.pictureField, filesByRef, api, signal, new Map())
        if (prints.has(data.print)) {
          offer.status = 'accepted'
          offer.decidedAt = now
          offer.decidedBy = liveMe.id
          skipped += 1
          continue
        }

        // Reuse existing workspace media file if identical bytes already exist (deduplicates storage).
        const existingTwin = twinOf(box.all('file'), data.print)
        let fileId: string
        let createdFile = false
        let prevShows: string[] | undefined
        if (existingTwin && !existingTwin.bin && (await media.get(existingTwin.id))) {
          fileId = existingTwin.id
          prevShows = [...(existingTwin.shows ?? [])]
          if (!existingTwin.shows?.includes(row.id)) {
            box.patch('file', existingTwin.id, { shows: [...new Set([...(existingTwin.shows ?? []), row.id])] })
          }
        } else {
          fileId = newId()
          createdFile = true
          await media.put(fileId, { bytes: data.bytes, type: data.mime, by: liveMe.id })
          box.put('file', {
            id: fileId,
            name: safeFileName(offer.sku || offer.rowId, data.mime),
            folder: null,
            type: data.mime,
            size: data.bytes.byteLength,
            by: liveMe.id,
            at: now,
            shows: [row.id],
            print: data.print,
            source: offer.source === 'haravan' ? 'catalogue' : 'link',
          })
        }

        const hasPrevValue = Object.hasOwn(row.values, offer.pictureField) && row.values[offer.pictureField] !== undefined
        const prevValue = hasPrevValue ? cloneValue(row.values[offer.pictureField]) : undefined
        const nextRefs = [...new Set([...existingRefs, `kept:${fileId}`])]
        const nextValue = nextRefs.length > 1 ? nextRefs : nextRefs[0]!
        box.patch('row', row.id, { values: { ...row.values, [offer.pictureField]: nextValue }, by: liveMe.id, at: now })

        items.push({
          offerId: offer.id,
          source: offer.source,
          rowId: row.id,
          tableId: offer.tableId,
          pictureField: offer.pictureField,
          prevStatus: 'pending',
          hasPrevValue,
          prevValue,
          nextValue,
          fileId,
          createdFile,
          ...(prevShows ? { prevShows } : {}),
        })
        offer.status = 'accepted'
        offer.fileId = fileId
        offer.decidedAt = now
        offer.decidedBy = liveMe.id
      }

      if (items.length) {
        liveState.batches.push({ id: batchId, action: 'accept', by: liveMe.id, at: now, items })
      }
      await box.settled()
      await saveState(liveState)
    })

    if (items.length) changed?.(me.id)
    return jsonReply({
      batchId: items.length ? batchId : null,
      accepted: items.length,
      skipped,
      failed: errors.length,
      errors,
    })
  }

  async function runRefuse(me: Person, body: Record<string, unknown>): Promise<Response> {
    const state = await loadState()
    const picked = pickTargets(me, state, body)
    if (picked.denied) return jsonReply({ why: 'Bạn không có quyền từ chối ảnh này.' }, 403)
    if (!picked.offers.length) return jsonReply({ batchId: null, refused: 0 })

    const batchId = newId()
    const now = Date.now()
    const items: PhotoBatchItem[] = []
    await inTurn(async () => {
      const liveState = await loadState()
      const offerMap = new Map(liveState.offers.map((o) => [o.id, o]))
      for (const target of picked.offers) {
        const offer = offerMap.get(target.id)
        if (!offer || offer.status !== 'pending') continue
        items.push({
          offerId: offer.id,
          source: offer.source,
          rowId: offer.rowId,
          tableId: offer.tableId,
          pictureField: offer.pictureField,
          prevStatus: 'pending',
          hasPrevValue: false,
        })
        offer.status = 'refused'
        offer.decidedAt = now
        offer.decidedBy = me.id
      }
      if (items.length) {
        liveState.batches.push({ id: batchId, action: 'refuse', by: me.id, at: now, items })
      }
      await saveState(liveState)
    })
    if (items.length) changed?.(me.id)
    return jsonReply({ batchId: items.length ? batchId : null, refused: items.length })
  }

  async function runUndo(me: Person, body: Record<string, unknown>): Promise<Response> {
    const requestedId = typeof body.batchId === 'string' ? body.batchId : ''
    let undone = 0
    let errorStatus = 0
    let errorMsg = ''

    await inTurn(async () => {
      const liveMe = box.one('person', me.id)
      if (!liveMe || !canEditProductPhotos(box, liveMe)) {
        errorStatus = 403
        errorMsg = 'Bạn không có quyền hoàn tác ảnh sản phẩm.'
        return
      }
      const state = await loadState()
      const allowSup = canSeeSuppliers(box, liveMe)
      const batch = requestedId
        ? state.batches.find((b) => b.id === requestedId && !b.undoneAt)
        : [...state.batches].reverse().find((b) => !b.undoneAt && (isOwner(liveMe) || b.by === liveMe.id))
      if (!batch) {
        errorStatus = 404
        errorMsg = 'Không tìm thấy lô thao tác để hoàn tác.'
        return
      }
      if (!isOwner(liveMe) && batch.by !== liveMe.id) {
        errorStatus = 403
        errorMsg = 'Chỉ chủ hoặc người thực hiện mới hoàn tác được lô này.'
        return
      }
      if (!allowSup && batch.items.some((item) => item.source === 'supplier')) {
        errorStatus = 403
        errorMsg = 'Bạn không có quyền hoàn tác lô này.'
        return
      }
      if (batch.action === 'accept') {
        for (const item of batch.items) {
          const row = box.one('row', item.rowId)
          if (row && !canEditRowPhoto(box, liveMe, row, item.pictureField)) {
            errorStatus = 403
            errorMsg = 'Bạn không có quyền sửa ảnh của một hoặc nhiều sản phẩm trong lô này.'
            return
          }
        }
      }

      const offerMap = new Map(state.offers.map((o) => [o.id, o]))
      const now = Date.now()
      const filesToDrop: string[] = []

      for (const item of [...batch.items].reverse()) {
        if (batch.action === 'accept') {
          const row = box.one('row', item.rowId)
          if (row) {
            const values = { ...row.values }
            if (!item.hasPrevValue) delete values[item.pictureField]
            else values[item.pictureField] = cloneValue(item.prevValue)
            box.patch('row', row.id, { values, by: liveMe.id, at: now })
          }
          if (item.fileId) {
            const file = box.one('file', item.fileId)
            if (file) {
              if (item.createdFile) {
                const leftShows = (file.shows ?? []).filter((id) => id !== item.rowId)
                const refToken = `kept:${item.fileId}`
                const stillReferenced = box.all('row').some((r) => !r.bin && refsOf(r.values[item.pictureField]).includes(refToken))
                if (!leftShows.length && !stillReferenced) {
                  box.drop('file', item.fileId)
                  filesToDrop.push(item.fileId)
                } else {
                  box.patch('file', item.fileId, { shows: leftShows })
                }
              } else if (item.prevShows && !item.prevShows.includes(item.rowId)) {
                box.patch('file', item.fileId, { shows: (file.shows ?? []).filter((id) => id !== item.rowId) })
              }
            }
          }
        }
        const offer = offerMap.get(item.offerId)
        if (offer) {
          offer.status = item.prevStatus
          delete offer.fileId
          delete offer.decidedAt
          delete offer.decidedBy
        }
        undone += 1
      }

      batch.undoneAt = now
      batch.undoneBy = liveMe.id
      await box.settled()
      if (media) {
        for (const fid of filesToDrop) await media.drop(fid)
      }
      await saveState(state)
    })

    if (errorStatus) return jsonReply({ why: errorMsg }, errorStatus)
    changed?.(me.id)
    return jsonReply({ batchId: requestedId || null, undone })
  }

  async function runPreview(me: Person, offerId: string, signal: AbortSignal): Promise<Response> {
    const state = await loadState()
    const offer = state.offers.find((o) => o.id === offerId)
    if (!offer) return jsonReply({ why: 'Không tìm thấy ảnh này.' }, 404)
    const allowSup = canSeeSuppliers(box, me)
    if (offer.source === 'supplier' && !allowSup) return jsonReply({ why: 'Bạn không có quyền xem ảnh này.' }, 403)
    const row = box.one('row', offer.rowId)
    if (!row || !canEditRowPhoto(box, me, row, offer.pictureField)) {
      return jsonReply({ why: 'Bạn không có quyền xem ảnh này.' }, 403)
    }

    // Prefer already-stored workspace media when accepted.
    if (offer.fileId && media) {
      const kept = await media.get(offer.fileId)
      if (kept) {
        const mime = sniff(kept.bytes)
        if (mime && ALLOWED_IMAGE.test(mime)) {
          return new Response(kept.bytes, {
            headers: {
              'content-type': mime,
              'x-content-type-options': 'nosniff',
              'content-security-policy': 'sandbox',
              'cache-control': 'private, max-age=300',
            },
          })
        }
      }
    }
    const cached = byteCache.get(offer.print)
    if (cached) {
      return new Response(cached.bytes, {
        headers: {
          'content-type': cached.mime,
          'x-content-type-options': 'nosniff',
          'content-security-policy': 'sandbox',
          'cache-control': 'private, max-age=300',
        },
      })
    }
    const held = await getKeys()
    try {
      const got = await fetchImageBytes(offer.url, held?.api || API, signal)
      rememberBytes(offer.print, got.bytes, got.mime)
      return new Response(got.bytes, {
        headers: {
          'content-type': got.mime,
          'x-content-type-options': 'nosniff',
          'content-security-policy': 'sandbox',
          'cache-control': 'private, max-age=300',
        },
      })
    } catch (error) {
      return jsonReply(
        { why: error instanceof ImageFetchError ? error.message : 'Không tải được ảnh xem trước.' },
        error instanceof ImageFetchError && error.kind === 'rate_limited' ? 429 : 502,
      )
    }
  }

  return {
    async handle(request, whoId, signal) {
      const me = box.one('person', whoId)
      if (!me || !canEditProductPhotos(box, me)) {
        return jsonReply({ why: 'Bạn không có quyền sửa ảnh sản phẩm.' }, 403)
      }
      const url = new URL(request.url)
      const path = url.pathname
      const parseBody = async (): Promise<Record<string, unknown>> => {
        try {
          const got = await request.json()
          return got && typeof got === 'object' && !Array.isArray(got) ? (got as Record<string, unknown>) : {}
        } catch {
          return {}
        }
      }

      if (request.method === 'GET' && path === '/photos') {
        const state = await loadState()
        return jsonReply(formatList(me, state, url.searchParams))
      }
      if (request.method === 'GET' && path === '/photos/preview') {
        const id = url.searchParams.get('id') ?? ''
        if (!id) return jsonReply({ why: 'Thiếu mã ảnh.' }, 400)
        return runPreview(me, id, signal)
      }
      if (request.method === 'POST' && path === '/photos/read') {
        const body = await parseBody()
        return runRead(me, body.resume === true, signal)
      }
      if (request.method === 'POST' && path === '/photos/accept') {
        return runAccept(me, await parseBody(), signal)
      }
      if (request.method === 'POST' && path === '/photos/refuse') {
        return runRefuse(me, await parseBody())
      }
      if (request.method === 'POST' && path === '/photos/undo') {
        return runUndo(me, await parseBody())
      }
      return jsonReply({ why: 'Not found.' }, 404)
    },
  }
}
