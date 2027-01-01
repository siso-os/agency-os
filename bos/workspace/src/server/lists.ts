// origin: a partner's supplier page, taken over as code and set on the box. The lists suppliers keep at an address, read once a day before the shop opens where
// somebody switched that on, and at once when somebody asks; Google Sheets synced via service account on their poll interval (default 30 min); and those that are
// sent here, by a mail service or their own machine. What cannot be read changes nothing and what looks wrong waits for a person (`supply/hold.ts` / `supply/review.ts`):
// the last good list stays. Public links only open what anybody on the internet could open (`reach.ts`).
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Supply, type SupplyLine, type SupplyMap, type SupplyPart } from '../base/model.ts'
import { HOUR, dayIn, wall, zoneOf } from '../calendar/times.ts'
import { comesAlone, hold, shrunk, strange } from '../supply/hold.ts'
import { keepOriginal } from '../supply/archive-api.ts'
import {
  DEFAULT_MISSING_SKU_HOLD_PCT,
  DEFAULT_POLL_INTERVAL_MS,
  compare,
  createGoogleSheetPoller,
  evaluateSafetyHolds,
  holdPct,
  parseServiceAccountJson,
  type GoogleSheetSourceConfig,
  type SupplierStockLine,
  type SyncStructuredError,
} from '../supply/sheet-sync.ts'
import { READS, readInto, readWrong } from '../supply/lists.ts'
import { nightOf } from '../supply/night.ts'
import { countOf, readList, type List } from '../supply/read.ts'
import { cellsOf } from '../sheets-in/bring.ts'
import { readXlsx, wordsOf } from '../sheets-in/xlsx.ts'
import { NotThere, type Reach } from './reach.ts'

const FROM = 5, BIG = 12_000_000, SHEET = /\.(xlsx|csv|tsv|txt)$/i
const SA_ENV_DEFAULT = 'GOOGLE_SHEETS_SA_JSON'
const SA_ENV_POINTER = 'SUPPLIER_SHEETS_SA_ENV'
const SAFE_EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/

export type ServiceEmailState = 'known' | 'unknown' | 'missing'
export type SheetSyncStatus =
  | { enabled: true; reason: 'ok'; googleSheetSources: number; serviceEmail?: string; serviceEmailState: ServiceEmailState }
  | { enabled: false; reason: 'no_key' | 'invalid_key' | 'no_sources'; googleSheetSources: number; serviceEmail?: string; serviceEmailState: ServiceEmailState }

const SUPPLY_TO_SHEET_FIELD: Partial<Record<SupplyPart, string>> = {
  code: 'code', name: 'name', bars: 'barcode', left: 'quantity', price: 'costPrice', sell: 'retailPrice',
  due: 'arrivalDate', state: 'statusText', note: 'note', origin: 'origin', link: 'productUrl',
  picture: 'imageUrl', video: 'videoUrl', warranty: 'warranty', model: 'model', brand: 'brand', group: 'category',
}

type SupplyExtraPart = 'origin' | 'link' | 'picture' | 'video' | 'warranty' | 'model' | 'brand' | 'group'
const SHEET_EXTRA_TO_SUPPLY: readonly [keyof NonNullable<SupplierStockLine['extra']>, SupplyExtraPart][] = [
  ['origin', 'origin'], ['productUrl', 'link'], ['imageUrl', 'picture'], ['videoUrl', 'video'],
  ['warranty', 'warranty'], ['model', 'model'], ['brand', 'brand'], ['category', 'group'],
]

const isGoogleSheetSource = (one: Supply): boolean => one.way === 'link' && Boolean(one.sheetId?.trim())

const readRawServiceAccount = (env?: (name: string) => string | undefined): string => {
  if (!env) return ''
  const direct = env(SA_ENV_DEFAULT)?.trim()
  if (direct) return direct
  const pointed = env(SA_ENV_POINTER)?.trim()
  if (pointed && /^[A-Z_][A-Z0-9_]*$/.test(pointed)) return env(pointed)?.trim() ?? ''
  return ''
}

const toMinor = (value: number, currency: string): number | undefined => {
  if (!Number.isFinite(value) || value < 0) return undefined
  const scale = 10 ** minorDigits(currency)
  const minor = Math.round(value * scale)
  return Number.isSafeInteger(minor) && minor < 1e13 ? minor : undefined
}

const fromMinor = (value: number, currency: string): number => value / 10 ** minorDigits(currency)

function toGoogleSheetConfig(one: Supply): GoogleSheetSourceConfig {
  const columnMap: GoogleSheetSourceConfig['columnMap'] = {}
  for (const [part, header] of Object.entries(one.map ?? {}) as [SupplyPart, string | undefined][]) {
    const mapped = SUPPLY_TO_SHEET_FIELD[part]
    if (mapped && typeof header === 'string' && header.trim()) columnMap[mapped] = header
  }
  return {
    id: one.id,
    supplierId: one.seller,
    name: one.name,
    sheetId: one.sheetId!.trim(),
    tab: one.tab ?? null,
    headerRow: one.headerRow ?? 1,
    columnMap,
    stockKind: one.prices ? 'catalog' : 'inventory',
    currency: one.currency,
    decimalMark: one.decimalMark ?? ',',
    active: !one.off,
    pollIntervalMs: Math.max(50, one.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS),
  }
}

function toAcceptedStockLines(one: Supply): SupplierStockLine[] {
  return one.lines.map((line, index): SupplierStockLine => ({
    code: line.code,
    rowNumber: index + 2,
    name: line.name,
    currency: one.currency,
    ...(line.bars ? { barcode: line.bars } : {}),
    ...(line.left !== undefined ? { quantity: line.left } : {}),
    ...(line.price !== undefined ? { costPrice: fromMinor(line.price, one.currency) } : {}),
    ...(line.sell !== undefined ? { retailPrice: fromMinor(line.sell, one.currency) } : {}),
    ...(line.due ? { arrivalDate: line.due } : {}),
    ...(line.said ? { statusText: line.said } : {}),
    ...(line.has !== undefined ? { inStock: line.has } : {}),
    ...(line.note ? { note: line.note } : {}),
  }))
}

function toSupplyLines(lines: readonly SupplierStockLine[], currency: string): SupplyLine[] {
  return lines.map((line): SupplyLine => {
    const out: SupplyLine = { code: line.code, name: line.name }
    if (line.barcode) out.bars = line.barcode
    if (line.quantity !== undefined && Number.isFinite(line.quantity) && line.quantity >= 0) out.left = line.quantity
    if (line.inStock !== undefined) out.has = line.inStock
    if (line.statusText) {
      out.said = line.statusText.slice(0, 60)
      const parsed = countOf(line.statusText)
      if (parsed?.left !== undefined && out.left === undefined) out.left = parsed.left
      if (parsed?.has !== undefined && out.has === undefined) out.has = parsed.has
    }
    if (line.costPrice !== undefined) {
      const price = toMinor(line.costPrice, currency)
      if (price !== undefined) out.price = price
    }
    if (line.retailPrice !== undefined) {
      const sell = toMinor(line.retailPrice, currency)
      if (sell !== undefined) out.sell = sell
    }
    if (line.arrivalDate) out.due = line.arrivalDate
    if (line.note) out.note = line.note.slice(0, 200)
    if (line.extra) {
      for (const [src, dest] of SHEET_EXTRA_TO_SUPPLY) {
        const val = line.extra[src]
        if (!val) continue
        if (dest === 'link' || dest === 'picture' || dest === 'video') {
          if (/^https?:\/\/\S+\.\S+$/i.test(val)) out[dest] = val.slice(0, 1000)
        } else {
          out[dest] = val.slice(0, 120)
        }
      }
    }
    return out
  })
}

const mapSyncErrorCode = (error?: SyncStructuredError): string => {
  if (!error) return 'sheet_http'
  if (error.code === 'AUTH_ERROR' || error.status === 401 || error.status === 403) return 'sheet_auth'
  if (error.code === 'EMPTY_SHEET') return 'sheet_empty'
  if (error.code === 'HEADER_ROW_OUT_OF_RANGE') return 'sheet_header'
  if (error.code === 'MISSING_REQUIRED_COLUMNS') return 'sheet_columns'
  return 'sheet_http'
}

const clearAsk = (one: Supply): Supply => {
  const { ask: _ask, ...rest } = one
  return rest
}

/** A sheet somebody shares by its page is asked for as the file it can hand out. */
export function fileOf(url: string): string {
  const at = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/.exec(url.trim()), sheet = /[#&?]gid=(\d+)/.exec(url)
  return at && !/\/export\?|\/pub\b/.test(url) ? `https://docs.google.com/spreadsheets/d/${at[1]}/export?format=csv${sheet ? `&gid=${sheet[1]}` : ''}` : url.trim()
}
/** Asked for; or, where it comes by itself, every poll interval for Google Sheets or a new day past five for public links; or retry after an error. */
export function dueNow(one: Supply, now: number, zone: string): boolean {
  if (one.way !== 'link' || one.off) return false
  const last = one.reads.at(-1)
  if (isGoogleSheetSource(one)) {
    const lastTried = Math.max(last?.at ?? 0, one.lastCheckedAt ?? 0, one.lastAttemptAt ?? 0)
    if (one.ask && one.ask > lastTried) return true
    if (!comesAlone(one)) return false
    if (!lastTried) return true
    const interval = Math.max(50, one.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS)
    return now - lastTried >= (last?.wrong && !one.held && !last.no ? Math.min(interval, HOUR) : interval)
  }
  if (!one.url) return false
  if (one.ask && one.ask > (last?.at ?? 0)) return true
  if (!comesAlone(one)) return false
  if (!last) return true
  // One that waits for somebody was read well: the next one comes tomorrow.
  return last.wrong && !one.held && !last.no ? now - last.at >= HOUR : dayIn(last.at, zone) < dayIn(now, zone) && new Date(wall(now, zone)).getUTCHours() >= FROM
}
interface Lists {
  keep?: Parameters<typeof keepOriginal>[0]
  box: Box
  reach: Reach | undefined
  inTurn: <T>(run: () => Promise<T>) => Promise<T>
  env?: (name: string) => string | undefined
  fetch?: typeof globalThis.fetch
}
export function openLists({ box, reach, inTurn, keep, env, fetch: fetchFn }: Lists) {
  let inflight: Promise<number> | null = null
  let cachedRaw = ''
  let cachedBase = ''
  let cachedPoller: ReturnType<typeof createGoogleSheetPoller> | null = null
  let cachedKeyState: 'no_key' | 'invalid_key' | 'ok' = 'no_key'
  let cachedEmail = ''

  const resolvePoller = () => {
    const raw = readRawServiceAccount(env)
    const apiBase = env?.('GOOGLE_SHEETS_API_BASE')?.trim() || 'https://sheets.googleapis.com'
    if (raw === cachedRaw && apiBase === cachedBase) return { poller: cachedPoller, keyState: cachedKeyState, email: cachedEmail }
    cachedRaw = raw
    cachedBase = apiBase
    if (!raw) {
      cachedPoller = null
      cachedKeyState = 'no_key'
      cachedEmail = ''
      return { poller: null, keyState: cachedKeyState, email: cachedEmail }
    }
    try {
      const sa = parseServiceAccountJson(raw)
      cachedPoller = createGoogleSheetPoller({
        serviceAccount: sa,
        sources: [],
        fetch: fetchFn,
        apiBase,
      })
      cachedKeyState = 'ok'
      // Expose only a strictly validated email address; never guess from invalid JSON and never return private_key.
      cachedEmail = SAFE_EMAIL.test(sa.client_email) ? sa.client_email : ''
    } catch {
      cachedPoller = null
      cachedKeyState = 'invalid_key'
      cachedEmail = ''
    }
    return { poller: cachedPoller, keyState: cachedKeyState, email: cachedEmail }
  }

  function status(): SheetSyncStatus {
    const googleSheetSources = box.all('supply').filter((one) => isGoogleSheetSource(one) && !one.off).length
    const { keyState, email } = resolvePoller()
    const emailPart: { serviceEmail?: string; serviceEmailState: ServiceEmailState } =
      keyState === 'no_key'
        ? { serviceEmailState: 'missing' }
        : email
          ? { serviceEmail: email, serviceEmailState: 'known' }
          : { serviceEmailState: 'unknown' }
    if (keyState === 'no_key') return { enabled: false, reason: 'no_key', googleSheetSources, ...emailPart }
    if (keyState === 'invalid_key') return { enabled: false, reason: 'invalid_key', googleSheetSources, ...emailPart }
    if (googleSheetSources === 0) return { enabled: false, reason: 'no_sources', googleSheetSources: 0, ...emailPart }
    return { enabled: true, reason: 'ok', googleSheetSources, ...emailPart }
  }

  /** A file, or a page where a file should be: it wants a sign-in, or it is the page about the file. */
  const understand = async (one: Supply, bytes: Uint8Array<ArrayBuffer>, type = ''): Promise<List | string> => {
    try {
      const packed = bytes[0] === 0x50 && bytes[1] === 0x4b
      if (!packed && (/html/i.test(type) || /^\s*<(!doctype|html)/i.test(new TextDecoder().decode(bytes.subarray(0, 200))))) return 'page'
      const list = readList(packed ? await readXlsx(bytes, { supplier: true }) : [{ name: one.name, cells: cellsOf(wordsOf(bytes)) }], { ...(one.map ? { map: one.map } : {}), currency: one.currency, fixed: true })
      return 'wrong' in list ? list.wrong : list.needsUnit?.length ? 'unit' : list
    } catch { return 'head' }
  }
  const read = async (one: Supply): Promise<List | string> => { try { const { bytes, type } = await reach!(fileOf(one.url!), BIG); return await understand(one, bytes, type) } catch (error) { return error instanceof NotThere ? error.why : 'head' } }
  /** The list as it stands now, with what came: taken, held, or only told of. */
  const settle = (still: Supply, got: List | string, by: { by: string; at: number; file?: string }): Supply => { if (typeof got === 'string') return readWrong(still, got, by); const why = still.read === undefined ? [] : strange(still.lines, got.lines).filter(issue => issue.what !== 'jump'); return why.length ? hold(still, got, why, by) : readInto(still, got, by) }

  async function pullGoogleSheet(one: Supply, now: number): Promise<number> {
    const { poller, keyState } = resolvePoller()
    const asked = Boolean(one.ask && one.ask > (one.reads.at(-1)?.at ?? 0))
    const by = { by: 'server', at: Math.max(now, one.ask ?? 0) }
    if (!poller) {
      if (!asked) return 0
      await inTurn(async () => {
        const still = box.one('supply', one.id)
        if (!still || !isGoogleSheetSource(still) || still.off) return
        box.put('supply', { ...readWrong(still, keyState === 'invalid_key' ? 'sheet_bad_key' : 'sheet_no_key', by), lastAttemptAt: by.at, lastSkipReason: keyState === 'invalid_key' ? 'invalid_key' : 'no_key' })
        await box.settled()
      })
      return 1
    }

    const config = toGoogleSheetConfig(one)
    const accepted = toAcceptedStockLines(one)
    poller.hydrateSourceState(one.id, {
      lastPolledAt: Math.max(one.reads.at(-1)?.at ?? 0, one.lastCheckedAt ?? 0) || undefined,
      lastChecksum: one.lastChecksum,
      acceptedLines: accepted,
    })

    const outcome = await poller.pollSource(config, by.at)
    await inTurn(async () => {
      const still = box.one('supply', one.id)
      if (!still || still.sheetId !== one.sheetId || still.tab !== one.tab || still.headerRow !== one.headerRow || still.off) return

      if (outcome.status === 'error') {
        const { lastSkipReason: _skip, ...failed } = readWrong(still, mapSyncErrorCode(outcome.error), by)
        box.put('supply', { ...failed, lastAttemptAt: by.at })
        await box.settled()
        return
      }

      if (outcome.status === 'skipped') {
        const last = still.reads.at(-1)
        const needsRecovery = Boolean(still.held || (last?.wrong && !last.no))
        const { held: _held, lastSkipReason: _skip, ...withoutHeld } = clearAsk(still)
        const stamped: Supply = { ...withoutHeld, read: by.at, lastCheckedAt: by.at, lastAttemptAt: by.at }
        const next: Supply = needsRecovery
          ? { ...stamped, reads: [...stamped.reads, { id: newId(), at: by.at, by: 'server', many: still.lines.length }].slice(-READS) }
          : stamped
        box.put('supply', next)
        await box.settled()
        return
      }

      const rawLines = outcome.lines ?? []
      const supplyLines = toSupplyLines(rawLines, still.currency)
      const list: Pick<List, 'lines' | 'odd' | 'map' | 'currency' | 'prices'> = {
        lines: supplyLines,
        odd: [],
        map: (still.map ?? {}) as SupplyMap,
        currency: still.currency,
        prices: Boolean(still.prices),
      }

      // Check both safety holds with per-source thresholds (never looser than 30% price jump / 10% missing SKUs).
      const holds = outcome.holds?.length
        ? outcome.holds
        : evaluateSafetyHolds(toAcceptedStockLines(still), rawLines, {
            priceJumpPct: holdPct(still),
            missingSkuPct: still.missingHoldPct ?? DEFAULT_MISSING_SKU_HOLD_PCT,
          })
      const missingHold = holds.find((h) => h.code === 'missing_skus')
      const partial = still.read !== undefined && still.lines.length > 0 && compare(still, supplyLines).isPartialList

      if (missingHold || partial) {
        if (still.held?.checksum && outcome.checksum && still.held.checksum === outcome.checksum) {
          if (asked) { box.put('supply', clearAsk(still)); await box.settled() }
          return
        }
        const wasCount = still.lines.length
        const nowCount = supplyLines.length
        const missingCount = missingHold?.code === 'missing_skus' ? missingHold.missingCount : compare(still, supplyLines).missing
        const isShrunk = shrunk(still.lines, supplyLines)
        const issue = isShrunk
          ? { what: 'few' as const, was: wasCount, now: nowCount }
          : { what: 'missing' as const, was: wasCount, now: nowCount, missing: missingCount }
        const { lastSkipReason: _skip, ...heldNext } = hold(still, list, [issue], by, outcome.checksum ? { checksum: outcome.checksum } : undefined)
        box.put('supply', { ...heldNext, lastAttemptAt: by.at })
        await box.settled()
        return
      }

      // Applied or price_jump only: route through readInto -> guarded() so >30% per-line price jumps stay at old price
      // in heldPrices awaiting second-person approval while accepted stock updates reach the same single store.
      const night = nightOf(box, still.seller, by.at)
      const { lastSkipReason: _skip, ...next } = readInto(still, list, by)
      box.put('supply', { ...next, lastCheckedAt: by.at, lastAttemptAt: by.at, ...(outcome.checksum ? { lastChecksum: outcome.checksum } : {}) })
      night?.()
      await box.settled()
    })
    return 1
  }

  async function look(now = Date.now()): Promise<number> {
    if (inflight) {
      await inflight.catch(() => 0)
    }
    if (inflight) return 0
    const run = (async () => {
      let many = 0
      for (const one of box.all('supply').filter((each) => dueNow(each, now, zoneOf(box)))) {
        if (isGoogleSheetSource(one)) {
          many += await pullGoogleSheet(one, now)
          continue
        }
        if (!reach) continue
        many += 1; const got = await read(one), by = { by: 'server', at: Math.max(now, one.ask ?? 0) }
        await inTurn(async () => {
          const still = box.one('supply', one.id); if (!still || still.url !== one.url || still.off) return
          // What is new in it waits for the morning. It changes nothing by itself.
          const night = typeof got === 'string' ? undefined : nightOf(box, still.seller, by.at)
          box.put('supply', settle(still, got, by)); night?.(); await box.settled()
        })
      }
      return many
    })()
    inflight = run
    try {
      return await run
    } finally {
      if (inflight === run) inflight = null
    }
  }
  /** Somebody's machine hands a list in at its address: the file as it is, or one of the files of a mail that a mail service passes on. Nobody is told more than that it came. */
  async function drop(request: Request, key: string, body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>): Promise<number> {
    if (request.method !== 'POST' && request.method !== 'PUT') return 405
    const one = key.length > 20 ? box.all('supply').find((each) => each.drop === key) : undefined; if (!one || one.off || !comesAlone(one)) return 404
    const bytes = await body(request, BIG); if (!bytes) return 413
    const type = request.headers.get('content-type') ?? '', named = /filename="?([^";]+)/i.exec(request.headers.get('content-disposition') ?? '')?.[1]; let file = named, inside = bytes, kind = type
    if (/^multipart\/form-data/i.test(type)) {
      const form = await new Response(bytes, { headers: { 'content-type': type } }).formData().catch(() => null), files = form ? [...form.values()].filter((each): each is File => typeof each !== 'string' && each.size > 0) : [], sheet = files.find((each) => SHEET.test(each.name))
      if (!form) return 400; if (!sheet) return 202
      file = sheet.name; inside = new Uint8Array(await sheet.arrayBuffer()); kind = sheet.type
    }
    const got = await understand(one, inside, kind)
    await inTurn(async () => {
      const still = box.one('supply', one.id)
      if (!still || still.drop !== key || still.off || !comesAlone(still)) return
      const next = settle(still, got, { by:'server', at:Date.now(), ...(file ? { file:file.slice(0,200) } : {}) })
      const name = file?.slice(0,200) || (inside[0] === 0x50 && inside[1] === 0x4b ? 'list.xlsx' : 'list.csv')
      const night = typeof got === 'string' ? undefined : nightOf(box, still.seller, Date.now())
      box.put('supply', keep && typeof got !== 'string' ? await keepOriginal(keep,next,got,inside,kind,name) : next)
      night?.(); await box.settled()
    })
    return 202
  }
  return { look, drop, status }
}