// Pure daily ad spend ingestion (CSV + JSON), strict validation, idempotent deduplication,
// conflict rejection, and currency-safe spend rollups for Meta, Google, and TikTok channels.
import {
  AD_CHANNELS,
  AdAttributionError,
  type AdChannel,
  type AdSpendLedgerState,
  type AdSpendRollupRow,
  type AdSpendRowInput,
  type CampaignSpendRollupRow,
  type ChannelSpendRollupRow,
  type DailySpendRollupRow,
  type IngestAdSpendCsvOptions,
  type IngestAdSpendOptions,
  type IngestAdSpendResult,
  type NormalizedAdSpendEntry,
  type ParseAdSpendCsvOptions,
  type SpendRollupFilter,
  type SpendRollupSummary,
} from './model.ts'

const CHANNEL_SET = new Set<string>(AD_CHANNELS)
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/
const CURRENCY_RE = /^[A-Z]{3}$/
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/
const INTEGER_STR_RE = /^\d+$/
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/

export function emptyAdSpendLedger(): AdSpendLedgerState {
  return Object.freeze({
    entries: Object.freeze([]),
    entriesByKey: new Map<string, NormalizedAdSpendEntry>(),
  })
}

export function assertAdChannel(value: unknown, field = 'channel'): AdChannel {
  if (typeof value !== 'string') {
    throw new AdAttributionError('INVALID_CHANNEL', `${field} must be a string`)
  }
  const normalized = value.trim().toLowerCase()
  if (!CHANNEL_SET.has(normalized)) {
    throw new AdAttributionError(
      'INVALID_CHANNEL',
      `${field} "${value}" must be one of: ${AD_CHANNELS.join(', ')}`,
    )
  }
  return normalized as AdChannel
}

export function assertIsoDate(value: unknown, field = 'date'): string {
  if (typeof value !== 'string') {
    throw new AdAttributionError('INVALID_DATE', `${field} must be a YYYY-MM-DD string`)
  }
  const trimmed = value.trim()
  const match = ISO_DATE_RE.exec(trimmed)
  if (!match) {
    throw new AdAttributionError('INVALID_DATE', `${field} "${value}" must match YYYY-MM-DD`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const utc = new Date(Date.UTC(year, month - 1, day))
  if (
    Number.isNaN(utc.getTime()) ||
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() + 1 !== month ||
    utc.getUTCDate() !== day
  ) {
    throw new AdAttributionError('INVALID_DATE', `${field} "${value}" is not a valid calendar date`)
  }
  return trimmed
}

export function parseIsoTimestampMs(value: unknown, field = 'timestamp'): { iso: string; ms: number } {
  if (typeof value !== 'string') {
    throw new AdAttributionError('INVALID_TIMESTAMP', `${field} must be an ISO-8601 timestamp string`)
  }
  const trimmed = value.trim()
  if (!ISO_TIMESTAMP_RE.test(trimmed)) {
    throw new AdAttributionError(
      'INVALID_TIMESTAMP',
      `${field} "${value}" must be a full ISO-8601 timestamp with timezone`,
    )
  }
  // Validate the calendar date portion strictly so dates like 2026-02-30 never silently roll over.
  assertIsoDate(trimmed.slice(0, 10), `${field}.date`)
  const ms = Date.parse(trimmed)
  if (!Number.isFinite(ms)) {
    throw new AdAttributionError('INVALID_TIMESTAMP', `${field} "${value}" could not be parsed`)
  }
  return { iso: trimmed, ms }
}

export function assertIsoCurrency(value: unknown, field = 'currency'): string {
  if (typeof value !== 'string') {
    throw new AdAttributionError('INVALID_CURRENCY', `${field} must be a 3-letter ISO-4217 code`)
  }
  const normalized = value.trim().toUpperCase()
  if (!CURRENCY_RE.test(normalized)) {
    throw new AdAttributionError('INVALID_CURRENCY', `${field} "${value}" must be a 3-letter ISO-4217 code`)
  }
  return normalized
}

export function assertIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new AdAttributionError('INVALID_IDENTIFIER', `${field} must be a non-empty identifier`)
  }
  const trimmed = value.trim()
  if (!ID_RE.test(trimmed)) {
    throw new AdAttributionError('INVALID_IDENTIFIER', `${field} "${value}" is not a valid identifier`)
  }
  return trimmed
}

export function assertNonNegativeMinor(value: unknown, field = 'spendMinor'): bigint {
  if (typeof value === 'bigint') {
    if (value < 0n) {
      throw new AdAttributionError('INVALID_MONEY', `${field} must be a non-negative integer minor amount`)
    }
    return value
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new AdAttributionError(
        'INVALID_MONEY',
        `${field} must be a non-negative safe integer (received ${String(value)})`,
      )
    }
    return BigInt(value)
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!INTEGER_STR_RE.test(trimmed)) {
      throw new AdAttributionError(
        'INVALID_MONEY',
        `${field} string "${value}" must be a non-negative integer without decimals or signs`,
      )
    }
    return BigInt(trimmed)
  }
  throw new AdAttributionError('INVALID_MONEY', `${field} must be a non-negative integer minor amount`)
}

function assertOptionalNonNegativeCount(value: unknown, field: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new AdAttributionError('INVALID_INPUT', `${field} must be a non-negative safe integer`)
    }
    return value
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!INTEGER_STR_RE.test(trimmed)) {
      throw new AdAttributionError('INVALID_INPUT', `${field} "${value}" must be a non-negative integer`)
    }
    const parsed = Number(trimmed)
    if (!Number.isSafeInteger(parsed)) {
      throw new AdAttributionError('INVALID_INPUT', `${field} "${value}" exceeds safe integer range`)
    }
    return parsed
  }
  throw new AdAttributionError('INVALID_INPUT', `${field} must be a non-negative integer`)
}

function assertOptionalLabel(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') {
    throw new AdAttributionError('INVALID_INPUT', `${field} must be a string`)
  }
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (trimmed.length > 200 || CONTROL_CHAR_RE.test(trimmed)) {
    throw new AdAttributionError('INVALID_INPUT', `${field} contains invalid characters or exceeds 200 chars`)
  }
  return trimmed
}

export function makeSpendDedupKey(channel: AdChannel, date: string, adId: string): string {
  return `${channel}|${date}|${adId}`
}

function normalizeSpendRow(row: AdSpendRowInput, ingestedAtIso: string, index: number): NormalizedAdSpendEntry {
  if (!row || typeof row !== 'object') {
    throw new AdAttributionError('INVALID_INPUT', `row[${index}] must be an object`)
  }
  const channel = assertAdChannel(row.channel, `row[${index}].channel`)
  const date = assertIsoDate(row.date, `row[${index}].date`)
  const campaignId = assertIdentifier(row.campaignId, `row[${index}].campaignId`)
  const adId = assertIdentifier(row.adId, `row[${index}].adId`)
  const spendMinor = assertNonNegativeMinor(row.spendMinor, `row[${index}].spendMinor`)
  const currency = assertIsoCurrency(row.currency, `row[${index}].currency`)
  const impressions = assertOptionalNonNegativeCount(row.impressions, `row[${index}].impressions`)
  const clicks = assertOptionalNonNegativeCount(row.clicks, `row[${index}].clicks`)
  const campaignName = assertOptionalLabel(row.campaignName, `row[${index}].campaignName`)
  const adName = assertOptionalLabel(row.adName, `row[${index}].adName`)

  return Object.freeze({
    dedupKey: makeSpendDedupKey(channel, date, adId),
    channel,
    date,
    campaignId,
    adId,
    spendMinor,
    currency,
    ...(impressions !== undefined ? { impressions } : {}),
    ...(clicks !== undefined ? { clicks } : {}),
    ...(campaignName !== undefined ? { campaignName } : {}),
    ...(adName !== undefined ? { adName } : {}),
    ingestedAtIso,
  })
}

function entriesConflict(existing: NormalizedAdSpendEntry, incoming: NormalizedAdSpendEntry): boolean {
  return (
    existing.spendMinor !== incoming.spendMinor ||
    existing.currency !== incoming.currency ||
    existing.campaignId !== incoming.campaignId
  )
}

function compareEntries(a: NormalizedAdSpendEntry, b: NormalizedAdSpendEntry): number {
  return (
    a.date.localeCompare(b.date) ||
    a.channel.localeCompare(b.channel) ||
    a.campaignId.localeCompare(b.campaignId) ||
    a.adId.localeCompare(b.adId)
  )
}

/**
 * Pure idempotent ingestion of structured ad spend rows into an immutable ledger.
 * Identical `(channel, date, adId)` replays are skipped; conflicting duplicates fail closed.
 */
export function ingestAdSpendRows(
  state: AdSpendLedgerState,
  rows: readonly AdSpendRowInput[],
  options: IngestAdSpendOptions,
): IngestAdSpendResult {
  if (!state || !(state.entriesByKey instanceof Map)) {
    throw new AdAttributionError('INVALID_INPUT', 'state must be a valid AdSpendLedgerState')
  }
  if (!Array.isArray(rows)) {
    throw new AdAttributionError('INVALID_INPUT', 'rows must be an array')
  }
  const { iso: ingestedAtIso } = parseIsoTimestampMs(options?.ingestedAtIso, 'options.ingestedAtIso')

  const nextMap = new Map<string, NormalizedAdSpendEntry>(state.entriesByKey)
  const addedKeys: string[] = []
  const skippedKeys: string[] = []

  for (let i = 0; i < rows.length; i += 1) {
    const entry = normalizeSpendRow(rows[i]!, ingestedAtIso, i)
    const existing = nextMap.get(entry.dedupKey)
    if (existing) {
      if (entriesConflict(existing, entry)) {
        throw new AdAttributionError(
          'CONFLICTING_DUPLICATE_SPEND',
          `conflicting duplicate spend for (${entry.channel}, ${entry.date}, ${entry.adId}): existing ${existing.spendMinor.toString()} ${existing.currency} (campaign ${existing.campaignId}) vs incoming ${entry.spendMinor.toString()} ${entry.currency} (campaign ${entry.campaignId})`,
        )
      }
      skippedKeys.push(entry.dedupKey)
      continue
    }
    nextMap.set(entry.dedupKey, entry)
    addedKeys.push(entry.dedupKey)
  }

  const nextEntries = [...nextMap.values()].sort(compareEntries)
  return Object.freeze({
    state: Object.freeze({
      entries: Object.freeze(nextEntries),
      entriesByKey: nextMap,
    }),
    addedCount: addedKeys.length,
    duplicateSkippedCount: skippedKeys.length,
    addedKeys: Object.freeze(addedKeys),
    skippedKeys: Object.freeze(skippedKeys),
  })
}

/**
 * RFC-4180 CSV parser handling UTF-8 BOM, quoted fields, escaped quotes, and CRLF/LF.
 * Fails closed on unclosed quotes or ragged rows.
 */
function parseCsvRecords(rawCsv: string): string[][] {
  if (typeof rawCsv !== 'string') {
    throw new AdAttributionError('INVALID_CSV', 'CSV input must be a string')
  }
  const text = rawCsv.charCodeAt(0) === 0xfeff ? rawCsv.slice(1) : rawCsv
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
          const next = text[i + 1]
          if (next !== undefined && next !== ',' && next !== '\r' && next !== '\n') {
            throw new AdAttributionError('INVALID_CSV', `unexpected character "${next}" after closing quote`)
          }
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      if (field.length > 0) {
        throw new AdAttributionError('INVALID_CSV', 'unexpected quote inside unquoted CSV field')
      }
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      if (row.some((cell) => cell.trim() !== '')) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  if (inQuotes) {
    throw new AdAttributionError('INVALID_CSV', 'unclosed quote in CSV input')
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    if (row.some((cell) => cell.trim() !== '')) rows.push(row)
  }
  return rows
}

type CanonicalCsvColumn =
  | 'channel'
  | 'date'
  | 'campaignId'
  | 'adId'
  | 'spendMinor'
  | 'currency'
  | 'impressions'
  | 'clicks'
  | 'campaignName'
  | 'adName'

const HEADER_ALIASES: Readonly<Record<string, CanonicalCsvColumn>> = {
  channel: 'channel',
  platform: 'channel',
  network: 'channel',
  date: 'date',
  day: 'date',
  date_start: 'date',
  stat_time_day: 'date',
  campaign_id: 'campaignId',
  campaignid: 'campaignId',
  ad_id: 'adId',
  adid: 'adId',
  spend_minor: 'spendMinor',
  spendminor: 'spendMinor',
  cost_minor: 'spendMinor',
  spend: 'spendMinor',
  amount_spent: 'spendMinor',
  cost: 'spendMinor',
  currency: 'currency',
  currency_code: 'currency',
  impressions: 'impressions',
  clicks: 'clicks',
  campaign_name: 'campaignName',
  campaignname: 'campaignName',
  ad_name: 'adName',
  adname: 'adName',
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[\s-]+/g, '_')
}

/**
 * Pure offline parser for structured Meta, Google, or TikTok daily ad spend CSV exports.
 */
export function parseAdSpendCsv(csvText: string, options: ParseAdSpendCsvOptions = {}): readonly AdSpendRowInput[] {
  const rows = parseCsvRecords(csvText)
  if (rows.length < 1) {
    throw new AdAttributionError('INVALID_CSV', 'CSV input has no header row')
  }

  const defaultChannel =
    options.defaultChannel !== undefined ? assertAdChannel(options.defaultChannel, 'defaultChannel') : undefined
  const defaultCurrency =
    options.defaultCurrency !== undefined ? assertIsoCurrency(options.defaultCurrency, 'defaultCurrency') : undefined

  const headerRow = rows[0]!
  const colIndex = new Map<CanonicalCsvColumn, number>()
  for (let i = 0; i < headerRow.length; i += 1) {
    const key = HEADER_ALIASES[normalizeHeader(headerRow[i]!)]
    if (key && !colIndex.has(key)) {
      colIndex.set(key, i)
    }
  }

  const requiredCols: CanonicalCsvColumn[] = ['date', 'campaignId', 'adId', 'spendMinor']
  for (const col of requiredCols) {
    if (!colIndex.has(col)) {
      throw new AdAttributionError('INVALID_CSV', `CSV header is missing required column for "${col}"`)
    }
  }
  if (!colIndex.has('channel') && !defaultChannel) {
    throw new AdAttributionError('INVALID_CHANNEL', 'CSV has no channel column and no defaultChannel was provided')
  }
  if (!colIndex.has('currency') && !defaultCurrency) {
    throw new AdAttributionError('INVALID_CURRENCY', 'CSV has no currency column and no defaultCurrency was provided')
  }

  const parsed: AdSpendRowInput[] = []
  for (let r = 1; r < rows.length; r += 1) {
    const cells = rows[r]!
    if (cells.length !== headerRow.length) {
      throw new AdAttributionError(
        'INVALID_CSV',
        `CSV row ${r + 1} has ${cells.length} columns; expected ${headerRow.length}`,
      )
    }
    const cell = (col: CanonicalCsvColumn): string | undefined => {
      const idx = colIndex.get(col)
      return idx === undefined ? undefined : cells[idx]!.trim()
    }

    const rawImpressions = cell('impressions')
    const rawClicks = cell('clicks')
    const rawCampaignName = cell('campaignName')
    const rawAdName = cell('adName')

    parsed.push(
      Object.freeze({
        channel: cell('channel') || defaultChannel!,
        date: cell('date')!,
        campaignId: cell('campaignId')!,
        adId: cell('adId')!,
        spendMinor: cell('spendMinor')!,
        currency: cell('currency') || defaultCurrency!,
        ...(rawImpressions ? { impressions: assertOptionalNonNegativeCount(rawImpressions, `row[${r - 1}].impressions`) } : {}),
        ...(rawClicks ? { clicks: assertOptionalNonNegativeCount(rawClicks, `row[${r - 1}].clicks`) } : {}),
        ...(rawCampaignName ? { campaignName: rawCampaignName } : {}),
        ...(rawAdName ? { adName: rawAdName } : {}),
      }),
    )
  }

  return Object.freeze(parsed)
}

export function ingestAdSpendCsv(
  state: AdSpendLedgerState,
  csvText: string,
  options: IngestAdSpendCsvOptions,
): IngestAdSpendResult {
  const rows = parseAdSpendCsv(csvText, {
    ...(options.defaultChannel !== undefined ? { defaultChannel: options.defaultChannel } : {}),
    ...(options.defaultCurrency !== undefined ? { defaultCurrency: options.defaultCurrency } : {}),
  })
  return ingestAdSpendRows(state, rows, { ingestedAtIso: options.ingestedAtIso })
}

/**
 * Pure daily and range spend rollup by `(channel, campaignId, adId)`, `(channel, campaignId)`,
 * `channel`, and `date`. Fails closed if matched rows span multiple currencies.
 */
export function rollupAdSpend(
  source: AdSpendLedgerState | readonly NormalizedAdSpendEntry[],
  filter: SpendRollupFilter = {},
): SpendRollupSummary {
  const allEntries = Array.isArray(source) ? source : (source as AdSpendLedgerState).entries
  if (!Array.isArray(allEntries)) {
    throw new AdAttributionError('INVALID_INPUT', 'source must be an AdSpendLedgerState or entry array')
  }

  const fromDate = filter.fromDate !== undefined ? assertIsoDate(filter.fromDate, 'filter.fromDate') : undefined
  const toDate = filter.toDate !== undefined ? assertIsoDate(filter.toDate, 'filter.toDate') : undefined
  if (fromDate && toDate && fromDate > toDate) {
    throw new AdAttributionError('INVALID_DATE', `filter.fromDate (${fromDate}) cannot exceed filter.toDate (${toDate})`)
  }
  const channel = filter.channel !== undefined ? assertAdChannel(filter.channel, 'filter.channel') : undefined
  const campaignId = filter.campaignId !== undefined ? assertIdentifier(filter.campaignId, 'filter.campaignId') : undefined
  const adId = filter.adId !== undefined ? assertIdentifier(filter.adId, 'filter.adId') : undefined
  const currencyFilter = filter.currency !== undefined ? assertIsoCurrency(filter.currency, 'filter.currency') : undefined

  const matched = allEntries.filter((entry) => {
    if (fromDate && entry.date < fromDate) return false
    if (toDate && entry.date > toDate) return false
    if (channel && entry.channel !== channel) return false
    if (campaignId && entry.campaignId !== campaignId) return false
    if (adId && entry.adId !== adId) return false
    if (currencyFilter && entry.currency !== currencyFilter) return false
    return true
  })

  if (matched.length === 0) {
    return Object.freeze({
      currency: currencyFilter ?? null,
      totalSpendMinor: 0n,
      entryCount: 0,
      byAd: Object.freeze([]),
      byCampaign: Object.freeze([]),
      byChannel: Object.freeze([]),
      byDate: Object.freeze([]),
    })
  }

  const currencies = new Set(matched.map((e) => e.currency))
  if (currencies.size > 1) {
    throw new AdAttributionError(
      'MIXED_CURRENCY_SUM',
      `cannot sum ad spend across mixed currencies (${[...currencies].sort().join(', ')}) without explicit currency filter or conversion`,
    )
  }
  const currency = matched[0]!.currency

  let totalSpendMinor = 0n
  const adMap = new Map<
    string,
    {
      channel: AdChannel
      campaignId: string
      adId: string
      totalSpendMinor: bigint
      dates: Set<string>
      firstDate: string
      lastDate: string
    }
  >()
  const campaignMap = new Map<
    string,
    {
      channel: AdChannel
      campaignId: string
      totalSpendMinor: bigint
      ads: Set<string>
      dates: Set<string>
    }
  >()
  const channelMap = new Map<
    AdChannel,
    {
      totalSpendMinor: bigint
      campaigns: Set<string>
      ads: Set<string>
    }
  >()
  const dateMap = new Map<string, { totalSpendMinor: bigint; entryCount: number }>()

  for (const entry of matched) {
    totalSpendMinor += entry.spendMinor

    const adKey = `${entry.channel}|${entry.campaignId}|${entry.adId}`
    let adBucket = adMap.get(adKey)
    if (!adBucket) {
      adBucket = {
        channel: entry.channel,
        campaignId: entry.campaignId,
        adId: entry.adId,
        totalSpendMinor: 0n,
        dates: new Set<string>(),
        firstDate: entry.date,
        lastDate: entry.date,
      }
      adMap.set(adKey, adBucket)
    }
    adBucket.totalSpendMinor += entry.spendMinor
    adBucket.dates.add(entry.date)
    if (entry.date < adBucket.firstDate) adBucket.firstDate = entry.date
    if (entry.date > adBucket.lastDate) adBucket.lastDate = entry.date

    const campKey = `${entry.channel}|${entry.campaignId}`
    let campBucket = campaignMap.get(campKey)
    if (!campBucket) {
      campBucket = {
        channel: entry.channel,
        campaignId: entry.campaignId,
        totalSpendMinor: 0n,
        ads: new Set<string>(),
        dates: new Set<string>(),
      }
      campaignMap.set(campKey, campBucket)
    }
    campBucket.totalSpendMinor += entry.spendMinor
    campBucket.ads.add(entry.adId)
    campBucket.dates.add(entry.date)

    let chanBucket = channelMap.get(entry.channel)
    if (!chanBucket) {
      chanBucket = {
        totalSpendMinor: 0n,
        campaigns: new Set<string>(),
        ads: new Set<string>(),
      }
      channelMap.set(entry.channel, chanBucket)
    }
    chanBucket.totalSpendMinor += entry.spendMinor
    chanBucket.campaigns.add(entry.campaignId)
    chanBucket.ads.add(entry.adId)

    let dateBucket = dateMap.get(entry.date)
    if (!dateBucket) {
      dateBucket = { totalSpendMinor: 0n, entryCount: 0 }
      dateMap.set(entry.date, dateBucket)
    }
    dateBucket.totalSpendMinor += entry.spendMinor
    dateBucket.entryCount += 1
  }

  const byAd: AdSpendRollupRow[] = [...adMap.values()]
    .sort(
      (a, b) =>
        a.channel.localeCompare(b.channel) ||
        a.campaignId.localeCompare(b.campaignId) ||
        a.adId.localeCompare(b.adId),
    )
    .map((b) =>
      Object.freeze({
        channel: b.channel,
        campaignId: b.campaignId,
        adId: b.adId,
        currency,
        totalSpendMinor: b.totalSpendMinor,
        dayCount: b.dates.size,
        firstDate: b.firstDate,
        lastDate: b.lastDate,
      }),
    )

  const byCampaign: CampaignSpendRollupRow[] = [...campaignMap.values()]
    .sort((a, b) => a.channel.localeCompare(b.channel) || a.campaignId.localeCompare(b.campaignId))
    .map((b) =>
      Object.freeze({
        channel: b.channel,
        campaignId: b.campaignId,
        currency,
        totalSpendMinor: b.totalSpendMinor,
        adCount: b.ads.size,
        dayCount: b.dates.size,
      }),
    )

  const byChannel: ChannelSpendRollupRow[] = [...channelMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ch, b]) =>
      Object.freeze({
        channel: ch,
        currency,
        totalSpendMinor: b.totalSpendMinor,
        campaignCount: b.campaigns.size,
        adCount: b.ads.size,
      }),
    )

  const byDate: DailySpendRollupRow[] = [...dateMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, b]) =>
      Object.freeze({
        date,
        currency,
        totalSpendMinor: b.totalSpendMinor,
        entryCount: b.entryCount,
      }),
    )

  return Object.freeze({
    currency,
    totalSpendMinor,
    entryCount: matched.length,
    byAd: Object.freeze(byAd),
    byCampaign: Object.freeze(byCampaign),
    byChannel: Object.freeze(byChannel),
    byDate: Object.freeze(byDate),
  })
}
