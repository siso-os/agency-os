// origin: siso build. SQLite-backed indexing, keyset paging and background FTS5 search for the four
// large workspace kinds (order, bill, payment, row). Additive only: never bumps `about.version`,
// never writes new keys into `about`, and adds no triggers on `items`, so an older app version
// opens and writes the same file without hand work.
import type { BoxBacking } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { KINDS, PAGED, type Bill, type Change, type Held, type Kind, type Kinds, type Order, type Role, type Row, type Table } from '../base/model.ts'
import { ERASED } from './chain.ts'
import type { Run, Written } from './sql.ts'

export type BigKind = (typeof PAGED)[number]
export type SearchBigKind = 'order' | 'bill' | 'row'
export const BIG_KINDS: ReadonlySet<Kind> = new Set<Kind>(PAGED)
export const SEARCH_BIG_KINDS: readonly SearchBigKind[] = ['order', 'bill', 'row']
const SMALL_KINDS: readonly Kind[] = KINDS.filter((kind) => !BIG_KINDS.has(kind))
const SMALL_SQL = `SELECT kind, value FROM items WHERE kind IN (${SMALL_KINDS.map(() => '?').join(', ')})`
// Walk only this range of log numbers. The index on (kind, item, n) would scan each kind again for every thousand lines.
export const formerSql = "SELECT kind, item, was FROM log NOT INDEXED WHERE n > ? AND n <= ? AND was IS NOT NULL AND kind IN ('row', 'person', 'thread', 'order', 'bill', 'visit', 'claim', 'errand', 'buyer', 'account', 'entry')"
const SCHEMA_VERSION = 'v2'
const CHUNK = 500
const DEFAULT_ORDERED_FTS_LIMIT = 5_000
const MAX_GRAMS_PER_DOC = 512

/** Field-id/name patterns carrying sensitive/restricted business data (cost, margin, secret, internal) stripped fail-closed from the public FTS index. */
const SENSITIVE_FIELD_RE = /(?:^|[_.\-\s])(?:secret|cost|cogs|margin|profit|markup|internal|private|salary|payroll|wage|commission|password|passcode|token|pin|ssn|tax[_-]?id|bank[_-]?account|supplier[_-]?price)(?:$|[_.\-\s])/i
const CJK_CHAR_RE = /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/u
const ALPHA_NUM_RUN_RE = /[\p{L}\p{N}]+/gu

export interface IndexTextPolicy {
  /** Explicit field ids hidden for at least one role and stripped from public search text. */
  hiddenFields?: ReadonlySet<string>
  /** Table definition (used to detect `seenBy`, `stock.cost`, and `money` columns). */
  table?: Table
  /** Roles in the workspace (used to detect `columns[field] === 'hidden'` or `money === 'hidden'`). */
  roles?: readonly Role[]
}

export interface SearchFtsOptions {
  /** Allowed table IDs for `kind === 'row'`. Empty array fails closed (0 hits). */
  tables?: readonly string[]
  /** Tables where the caller is authorized to search restricted/hidden fields (e.g. owner). Fail-closed default: none. */
  restrictedTables?: readonly string[]
  /** Explicitly allow searching restricted/hidden fields (fail-closed default: `false`). */
  includeRestricted?: boolean
  /** Upper bound on ordered FTS results to avoid unbounded sorts/allocations. */
  limit?: number
}

function encodeTableToken(tableId: string | undefined): string {
  if (!tableId) return 't0z'
  return `t${Buffer.from(tableId, 'utf8').toString('hex')}z`
}

function isMoneyLikeField(field: Table['fields'][number]): boolean {
  return field.type === 'money' || (field.type === 'sum' && !!field.currency) || (field.type === 'live' && (field.live ?? 'hours') !== 'hours')
}

export function hiddenFieldsForTable(table: Table | undefined, roles: readonly Role[] = []): Set<string> {
  const hidden = new Set<string>()
  if (table) {
    for (const field of table.fields) {
      if (field.seenBy !== undefined) hidden.add(field.id)
      if (table.stock?.cost && field.id === table.stock.cost) hidden.add(field.id)
      if (SENSITIVE_FIELD_RE.test(field.id) || SENSITIVE_FIELD_RE.test(field.name)) hidden.add(field.id)
      for (const role of roles) {
        const lot = role.tables?.[table.id]
        if (!lot) continue
        if (lot.columns?.[field.id] === 'hidden') hidden.add(field.id)
        if (lot.money === 'hidden' && isMoneyLikeField(field)) hidden.add(field.id)
      }
    }
    for (const role of roles) {
      const cols = role.tables?.[table.id]?.columns
      if (!cols) continue
      for (const [colId, state] of Object.entries(cols)) {
        if (state === 'hidden') hidden.add(colId)
      }
    }
  }
  return hidden
}

function splitIndexText(
  kind: SearchBigKind,
  item: Kinds[SearchBigKind] | null | undefined,
  policy?: IndexTextPolicy,
): { publicText: string; restrictedText: string; tableToken: string } {
  if (!item) return { publicText: '', restrictedText: '', tableToken: 't0z' }
  if (kind === 'row') {
    const row = item as Row
    const tableToken = encodeTableToken(row.table)
    if (row.bin) return { publicText: '', restrictedText: '', tableToken }
    const hidden = new Set<string>(policy?.hiddenFields ?? [])
    if (policy?.table || policy?.roles) {
      for (const id of hiddenFieldsForTable(policy.table, policy.roles)) hidden.add(id)
    }
    const publicParts: string[] = []
    const restrictedParts: string[] = []
    for (const [fieldId, val] of Object.entries(row.values ?? {})) {
      if (typeof val !== 'string' && typeof val !== 'number') continue
      const str = String(val)
      if (hidden.has(fieldId) || SENSITIVE_FIELD_RE.test(fieldId)) restrictedParts.push(str)
      else publicParts.push(str)
    }
    return {
      publicText: publicParts.length ? fold(publicParts.join(' ')).trim() : '',
      restrictedText: restrictedParts.length ? fold(restrictedParts.join(' ')).trim() : '',
      tableToken,
    }
  }
  const one = item as Order | Bill
  const lineWords = (one.lines ?? []).map((l) => l.words).join(' ')
  return {
    publicText: fold(`${one.who ?? ''} ${one.number ?? ''} ${lineWords}`).trim(),
    restrictedText: '',
    tableToken: 't0z',
  }
}

function shortGramsFor(foldedText: string): string {
  if (!foldedText) return ''
  const gramsSet = new Set<string>()
  const runs = foldedText.match(ALPHA_NUM_RUN_RE)
  if (!runs) return ''
  for (const run of runs) {
    const chars = [...run]
    const len = chars.length
    if (!len) continue
    if (len === 1) {
      if (gramsSet.size < MAX_GRAMS_PER_DOC) gramsSet.add(chars[0]!)
      continue
    }
    for (let i = 0; i < len; i += 1) {
      const ch = chars[i]!
      if (CJK_CHAR_RE.test(ch) && gramsSet.size < MAX_GRAMS_PER_DOC) gramsSet.add(ch)
      if (i + 1 < len && gramsSet.size < MAX_GRAMS_PER_DOC) gramsSet.add(ch + chars[i + 1]!)
    }
  }
  return [...gramsSet].join(' ')
}

function queryGramTerms(tokens: readonly string[]): string[] {
  const out = new Set<string>()
  for (const raw of tokens) {
    const runs = raw.match(ALPHA_NUM_RUN_RE)
    if (!runs) continue
    for (const run of runs) {
      const chars = [...run]
      if (chars.length === 1) {
        if (CJK_CHAR_RE.test(chars[0]!)) out.add(chars[0]!)
      } else if (chars.length === 2) {
        out.add(run)
      } else if (chars.length >= 3) {
        for (let i = 0; i + 1 < chars.length; i += 1) out.add(chars[i]! + chars[i + 1]!)
      }
    }
  }
  return [...out]
}
/** How the large kinds hang together, and who stands on them. Each is a small index of its own kind only. SQLite keeps them right itself, also when an
 *  older version of the app writes the file, so one can be missing (then it is slower) but never wrong. */
const LINKS = {
  order: ['by', 'whose', 'row', 'promo.code'],
  bill: ['by', 'order', 'row', 'run', 'turns', 'key'],
  payment: ['order', 'bill', 'turns', 'key'],
  row: ['table'],
} as const
const isLink = (kind: Kind, field: string) => ((LINKS as Partial<Record<Kind, readonly string[]>>)[kind] ?? []).includes(field)
export type LinkField = 'by' | 'whose' | 'row' | 'order' | 'run' | 'bill' | 'table' | 'turns' | 'key' | 'promo.code'
/** The number of a paper of ours, without the blanks around it (`proof/numbers.ts`). */
const NUMBER = "trim(json_extract(value, '$.number'), char(9, 10, 11, 12, 13, 32, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288, 65279))"
/** The same number in two parts: how it begins, and the digits it ends in. So the highest of a series is the last one in its index. */
const SERIES = `rtrim(${NUMBER}, '0123456789')`, PLACE = `CAST(substr(${NUMBER}, length(${SERIES}) + 1) AS INTEGER)`
const LINK_INDEXES = (Object.keys(LINKS) as BigKind[]).flatMap((kind) => (LINKS[kind] as readonly string[]).map((field) => ({
  name: `items_${kind}_${field.replace('.', '_')}`,
  sql: `CREATE INDEX IF NOT EXISTS items_${kind}_${field.replace('.', '_')} ON items (json_extract(value, '$.${field}'), id) WHERE kind = '${kind}' AND json_extract(value, '$.${field}') IS NOT NULL`,
}))).concat([
  { name: 'items_order_number', sql: `CREATE INDEX IF NOT EXISTS items_order_number ON items (NUMBER, id) WHERE kind = 'order'` },
  { name: 'items_bill_number', sql: `CREATE INDEX IF NOT EXISTS items_bill_number ON items (NUMBER, id) WHERE kind = 'bill' AND json_extract(value, '$.way') = 'in'` },
  { name: 'items_order_series', sql: `CREATE INDEX IF NOT EXISTS items_order_series ON items (SERIES, PLACE, id) WHERE kind = 'order'` },
  { name: 'items_bill_series', sql: `CREATE INDEX IF NOT EXISTS items_bill_series ON items (SERIES, PLACE, id) WHERE kind = 'bill' AND json_extract(value, '$.way') = 'in'` },
].map((one) => ({ ...one, sql: one.sql.replace('SERIES', SERIES).replace('PLACE', PLACE).replace('NUMBER, id', `${NUMBER}, id`) })))
const ourPapers = (kind: 'order' | 'bill') => (kind === 'order' ? "kind = 'order'" : "kind = 'bill' AND json_extract(value, '$.way') = 'in'")
/** The kind and the field are written out, so SQLite sees that the small index fits. For several at once it does not take it by itself: it is named then,
 *  so only once the indexes are there (`linksReady`). */
export const linkSql = (kind: BigKind, field: LinkField, count = 1) => `SELECT id FROM items${count === 1 ? '' : ` INDEXED BY items_${kind}_${field.replace('.', '_')}`} WHERE kind = '${kind}' AND json_extract(value, '$.${field}') ${count === 1 ? '= ?' : 'IN (' + Array(count).fill('?').join(',') + ')'} ORDER BY id`
/** The ids first: asked for the record itself, SQLite goes through the whole kind instead of taking the small index. */
export const linkedSql = (kind: BigKind, field: LinkField, count = 1) => `SELECT value FROM items WHERE kind = '${kind}' AND id IN (${linkSql(kind, field, count).replace(' ORDER BY id', '')}) ORDER BY id`
/** The rest of one moment. Left to itself SQLite goes through the kind by id for it, so the index is named, once it is there (`datesReady`). */
export const sameMomentSql = (sorted: boolean) => `SELECT id, value FROM items${sorted ? ' INDEXED BY items_kind_at' : ''} WHERE kind = ? AND COALESCE(json_extract(value, '$.at'), 0) = ? AND id > ? ORDER BY id ASC LIMIT ?`
const MAX_LRU = 4_000

export const isBigKind = (kind: Kind): kind is BigKind => BIG_KINDS.has(kind)
export const isSearchBigKind = (kind: Kind): kind is SearchBigKind => kind === 'order' || kind === 'bill' || kind === 'row'

export interface BigKindStats { n: number; latest: number }

/** One line of the log, for whoever keeps something beside the records and wants to bring it up to date. `was`: what stood there before, only what changed. */
export interface Changed { n: number; of: Kind | typeof ERASED; item: string; was: Record<string, unknown> | null }

export interface BigTables {
  /** The number of the last change on the disk. */
  logN(): number
  /** Another one as soon as another process, or another connection of ours, wrote in the file, and when it is opened anew. */
  hand(): string
  /** What was written after `n`, oldest first. Nothing when it is more than `most`: then it is cheaper to start again. */
  changes(n: number, most: number): Changed[] | undefined
  /** Of so many lines of the log after `n`, those where something of somebody was another way before (`masks/former.ts`). */
  before(n: number): { to: number; end: boolean; lines: { of: string; item: string; was: object }[] }
  /** What was written after an hour, in the order of the clock, up to the change numbered `until`. The next ones begin after the last one given. */
  later(from: { at: number; n: number }, until: number, most: number): { n: number; change: Change }[]
  /** Are the links between the large kinds indexed? Until then nobody should look anything up by one. */
  linksReady(): boolean
  /** Can they be gone through by date without putting all of them in order first? */
  datesReady(): boolean
  /** The ids that have this value in this field, in order. */
  idsBy(kind: BigKind, field: LinkField, value: string): string[]
  /** The records that have this value in this field, in order. */
  grouped<K extends 'bill' | 'payment'>(kind: K, field: 'order' | 'bill', ids: readonly string[]): Map<string, Kinds[K][]>
  allBy<K extends BigKind>(kind: K, field: LinkField, value: string): Kinds[K][]
  /** `BoxBacking.begins`, by the index. Nothing when there are too many series of numbers for that. */
  begins<K extends 'order' | 'bill'>(kind: K): Kinds[K][] | undefined
  /** All that stands in this field, each once, as it was written. */
  valuesOf(kind: BigKind, field: LinkField): string[]
  /** Our own papers that have this number, in order. */
  numbered(kind: 'order' | 'bill', number: string): string[]
  /** The highest number that begins like this and goes on with nothing but digits. */
  highest(kind: 'order' | 'bill', head: string): number | undefined
  /** These records, without pushing out what is kept at hand for single look-ups. */
  many<K extends BigKind>(kind: K, ids: readonly string[]): Map<string, Kinds[K]>
  allSmall(): Promise<{ held: Held; at: number }>
  one<K extends BigKind>(kind: K, id: string): Kinds[K] | undefined
  getByIds<K extends BigKind>(kind: K, ids: readonly string[]): Map<string, Kinds[K]>
  allOf<K extends BigKind>(kind: K): Kinds[K][]
  page<K extends BigKind>(kind: K, afterId: string, limit: number): Kinds[K][]
  iterate<K extends BigKind>(kind: K, afterId?: string): Iterable<Kinds[K]>
  batches<K extends BigKind>(kind: K, batchSize: number): Generator<Kinds[K][]>
  stream(sql: string, ...args: (string | number | null)[]): Iterable<Record<string, unknown>>
  pageByAt<K extends BigKind>(kind: K, limit: number, afterAt?: number, afterId?: string): Kinds[K][]
  queryWhere<K extends BigKind>(kind: K, whereSql: string, ...args: (string | number | null)[]): Kinds[K][]
  existsWhere(kind: BigKind, whereSql: string, ...args: (string | number | null)[]): boolean
  countWhere(kind: BigKind, whereSql: string, ...args: (string | number | null)[]): number
  count(kind: BigKind): number
  stats(): Record<BigKind, BigKindStats>
  hasStats(): boolean
  hasPlacedOrder(): boolean
  head(): string
  readMeta(key: string): string | undefined
  writeMeta(key: string, value: string): void
  room(): { many: number; bytes: number }
  ftsReady(): boolean
  kindAtReady(): boolean
  ready(): Promise<void>
  /** Field ids stripped from the public FTS index for `tableId` (hidden by table schema, role ACLs, or sensitive key patterns). */
  hiddenFieldsOf(tableId: string): ReadonlySet<string>
  /** True only when `visibleTable` retains every declared hidden/restricted field of `tableId` (i.e. caller is authorized to search restricted fields). */
  canSeeRestrictedTable(tableId: string, visibleTable: Table): boolean
  searchFts(kind: SearchBigKind, tokens: readonly string[], limit: number, opts?: SearchFtsOptions): { rows: { id: string; at: number }[]; capped: boolean } | null
  searchFtsOrdered(kind: SearchBigKind, tokens: readonly string[], opts?: SearchFtsOptions): { id: string; at: number }[] | null
  onWrite(run: Run, step: readonly Written[]): void
  onErase(run: Run, step: readonly Written[]): void
  /** `always`: also when nothing is known to have been taken out since the start. */
  beforeTidy(run: Run, always?: boolean): void
  startBackground(): void
  close(): void
}

export function bigBoxBacking(big: BigTables): BoxBacking {
  return {
    has: (kind) => BIG_KINDS.has(kind),
    one: (kind, id) => big.one(kind as BigKind, id) as never,
    all: (kind) => big.allOf(kind as BigKind) as never,
    count: (kind) => big.count(kind as BigKind),
    numbers: (kind) => (big.linksReady() && (kind === 'order' || kind === 'bill') ? { has: (number) => big.numbered(kind, number), highest: (head) => big.highest(kind, head) } : undefined),
    linked: (kind, field, value) => (big.linksReady() && isLink(kind, field) ? big.allBy(kind as BigKind, field as LinkField, value) as never : undefined),
    begins: (kind) => (big.linksReady() && big.kindAtReady() ? big.begins(kind) : undefined),
    values: (kind, field) => (big.linksReady() && isLink(kind, field) ? big.valuesOf(kind as BigKind, field as LinkField) : undefined),
    between: (kind, from, until) => (big.kindAtReady() ? big.queryWhere(kind as BigKind, "COALESCE(json_extract(value, '$.at'), 0) BETWEEN ? AND ?", from, until) as never : undefined),
  }
}

/** Extracts the public folded search text for a searchable big kind, stripping restricted/hidden/cost/margin/secret fields BEFORE indexing. */
export function indexTextFor(kind: SearchBigKind, item: Kinds[SearchBigKind] | null | undefined, policy?: IndexTextPolicy): string {
  return splitIndexText(kind, item, policy).publicText
}

function ftsClauseForScope(
  kind: SearchBigKind,
  terms: readonly string[],
  publicCol: string,
  bothCols: string,
  opts?: SearchFtsOptions,
): string | null {
  if (!terms.length) return null
  const esc = (tok: string) => `"${tok.replaceAll('"', '""')}"`
  const termExpr = terms.map(esc).join(' AND ')
  if (kind === 'row' && opts?.tables !== undefined) {
    if (!opts.tables.length) return null
    const restrictedSet = new Set(opts.includeRestricted ? opts.tables : (opts.restrictedTables ?? []))
    const pubOnly = opts.tables.filter((id) => !restrictedSet.has(id))
    const withRes = opts.tables.filter((id) => restrictedSet.has(id))
    const parts: string[] = []
    if (pubOnly.length) {
      parts.push(`(tbl:(${pubOnly.map((id) => esc(encodeTableToken(id))).join(' OR ')}) AND ${publicCol}:(${termExpr}))`)
    }
    if (withRes.length) {
      parts.push(`(tbl:(${withRes.map((id) => esc(encodeTableToken(id))).join(' OR ')}) AND ${bothCols}:(${termExpr}))`)
    }
    if (!parts.length) return null
    return `kind:${esc(kind)} AND (${parts.join(' OR ')})`
  }
  const col = opts?.includeRestricted ? bothCols : publicCol
  return `kind:${esc(kind)} AND ${col}:(${termExpr})`
}

function atOf(item: unknown): number {
  if (item && typeof item === 'object' && 'at' in item && typeof (item as { at?: unknown }).at === 'number') {
    return (item as { at: number }).at
  }
  return 0
}

export function createBigTables({ run, readRun, stream, readSnapshot, whole, writersOpen }: {
  run: Run
  readRun?: Run
  stream?: Run
  readSnapshot?: <T>(work: (r: Run) => T) => T
  whole: (work: () => void) => void
  writersOpen?: () => boolean
}): BigTables {
  const read: Run = readRun ?? run
  const streamRows: Run = stream ?? read
  const inRead = <T>(work: (r: Run) => T): T => (readSnapshot ? readSnapshot(work) : work(read))
  const first = (sql: string, ...args: (string | number | null)[]) => {
    for (const row of read(sql, ...args)) return row
    return undefined
  }
  const writerFirst = (sql: string, ...args: (string | number | null)[]) => {
    for (const row of run(sql, ...args)) return row
    return undefined
  }
  const hasTable = (r: Run, name: string) => {
    for (const _ of r("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name)) return true
    return false
  }
  const hasIndex = (r: Run, name: string) => {
    for (const _ of r("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = ?", name)) return true
    return false
  }
  const hasColumn = (r: Run, table: string, col: string) => {
    for (const row of r(`PRAGMA table_info(${table})`)) {
      if (String(row.name) === col) return true
    }
    return false
  }
  const getState = (r: Run, key: string): string | undefined => {
    if (!hasTable(r, 'items_index_state')) return undefined
    for (const row of r('SELECT value FROM items_index_state WHERE key = ?', key)) return String(row.value)
    return undefined
  }
  const setState = (r: Run, key: string, value: string) => {
    r('INSERT OR REPLACE INTO items_index_state (key, value) VALUES (?, ?)', key, value)
  }
  const currentHead = (r: Run): string => {
    if (hasTable(r, 'about')) {
      for (const row of r("SELECT value FROM about WHERE key = 'head'")) return String(row.value)
    }
    return ''
  }
  const currentLogN = (r: Run): number => {
    for (const row of r('SELECT MAX(n) AS n FROM log')) return Number(row.n ?? 0)
    return 0
  }

  // Cached table & role ACL metadata so `putFtsRow` strips hidden/restricted fields BEFORE indexing.
  let policyLoaded = false
  const tableMap = new Map<string, Table>()
  const roleMap = new Map<string, Role>()
  const hiddenByTable = new Map<string, Set<string>>()

  const recomputeHiddenMap = () => {
    hiddenByTable.clear()
    const roles = [...roleMap.values()]
    for (const [id, table] of tableMap) {
      hiddenByTable.set(id, hiddenFieldsForTable(table, roles))
    }
    // Also capture role-hidden columns even for tables not yet loaded into tableMap.
    for (const role of roles) {
      for (const [tableId, lot] of Object.entries(role.tables ?? {})) {
        if (!lot?.columns) continue
        let set = hiddenByTable.get(tableId)
        for (const [colId, state] of Object.entries(lot.columns)) {
          if (state === 'hidden') {
            if (!set) hiddenByTable.set(tableId, (set = new Set()))
            set.add(colId)
          }
        }
      }
    }
  }

  const ensurePolicyLoaded = (r: Run) => {
    if (policyLoaded) return
    policyLoaded = true
    tableMap.clear()
    roleMap.clear()
    if (hasTable(r, 'items')) {
      for (const row of r("SELECT kind, id, value FROM items WHERE kind IN ('table', 'role')")) {
        try {
          const parsed = JSON.parse(String(row.value)) as Table | Role
          if (String(row.kind) === 'table') tableMap.set(String(row.id), parsed as Table)
          else roleMap.set(String(row.id), parsed as Role)
        } catch { /* ignore malformed */ }
      }
    }
    recomputeHiddenMap()
  }

  const policyFor = (r: Run, kind: SearchBigKind, item: Kinds[SearchBigKind] | null): IndexTextPolicy | undefined => {
    if (kind !== 'row' || !item) return undefined
    ensurePolicyLoaded(r)
    const tableId = (item as Row).table
    return { hiddenFields: hiddenByTable.get(tableId), table: tableMap.get(tableId) }
  }

  let closed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let bgRunning = false
  let bgNotBefore = 0
  let kindAtIsReady = hasIndex(read, 'items_kind_at')
  let linksAreReady = LINK_INDEXES.every((one) => hasIndex(read, one.name))
  let ftsTableExists =
    hasTable(read, 'items_fts') &&
    hasTable(read, 'items_fts_map') &&
    hasTable(read, 'items_fts_tok') &&
    hasTable(read, 'items_fts_tok_map') &&
    hasColumn(read, 'items_fts', 'restricted_text')
  let ftsIsReady = false
  let cursorKind = ''
  let cursorId = ''
  let needsFtsRebuild = false
  let cachedStats: Record<BigKind, BigKindStats> | null = null
  let cachedPlacedOrder: boolean | null = null

  // Check if a persisted index from a previous run is already up to date (instant on restart!).
  if (ftsTableExists && kindAtIsReady && getState(read, 'schema') === SCHEMA_VERSION && getState(read, 'fts_ready') === '1') {
    const savedHead = getState(read, 'head') ?? ''
    const savedN = Number(getState(read, 'synced_n') ?? -1)
    const nowHead = currentHead(read)
    const nowN = currentLogN(read)
    if (savedHead === nowHead && savedN === nowN) {
      ftsIsReady = true
      const rawCounts = getState(read, 'counts')
      if (rawCounts) {
        try { cachedStats = JSON.parse(rawCounts) as Record<BigKind, BigKindStats> } catch { cachedStats = null }
      }
      const rawPlaced = getState(read, 'placed_order')
      if (rawPlaced) {
        try {
          const parsed = JSON.parse(rawPlaced) as { head?: string; has?: boolean }
          if (parsed.head === nowHead && typeof parsed.has === 'boolean') cachedPlacedOrder = parsed.has
        } catch { cachedPlacedOrder = null }
      }
    }
  }

  let resolveReady!: () => void
  const readyPromise = new Promise<void>((res) => { resolveReady = res })
  if (ftsIsReady && linksAreReady) resolveReady()

  // Small bounded LRU for single-item PK lookups (`box.one(bigKind, id)`).
  const lru = new Map<string, Kinds[BigKind] | null>()
  const lruGet = <K extends BigKind>(kind: K, id: string): Kinds[K] | null | undefined => {
    const k = `${kind}/${id}`
    const hit = lru.get(k)
    if (hit === undefined) return undefined
    lru.delete(k)
    lru.set(k, hit)
    return hit as Kinds[K] | null
  }
  const lruSet = (kind: BigKind, id: string, value: Kinds[BigKind] | null) => {
    const k = `${kind}/${id}`
    lru.delete(k)
    lru.set(k, value)
    if (lru.size > MAX_LRU) lru.delete(lru.keys().next().value!)
  }

  const putFtsRow = (r: Run, kind: SearchBigKind, id: string, item: Kinds[SearchBigKind] | null) => {
    let oldDocId: number | undefined
    for (const row of r('SELECT docid FROM items_fts_map WHERE kind = ? AND id = ?', kind, id)) oldDocId = Number(row.docid)
    if (oldDocId !== undefined) {
      r('DELETE FROM items_fts WHERE rowid = ?', oldDocId)
      r('DELETE FROM items_fts_map WHERE kind = ? AND id = ?', kind, id)
    }
    let oldTokId: number | undefined
    for (const row of r('SELECT docid FROM items_fts_tok_map WHERE kind = ? AND id = ?', kind, id)) oldTokId = Number(row.docid)
    if (oldTokId !== undefined) {
      r('DELETE FROM items_fts_tok WHERE rowid = ?', oldTokId)
      r('DELETE FROM items_fts_tok_map WHERE kind = ? AND id = ?', kind, id)
    }
    const { publicText, restrictedText, tableToken } = splitIndexText(kind, item, policyFor(r, kind, item))
    if (!publicText && !restrictedText) return
    const at = atOf(item)
    r('INSERT INTO items_fts (kind, tbl, id, at, text, restricted_text) VALUES (?, ?, ?, ?, ?, ?)', kind, tableToken, id, at, publicText, restrictedText)
    let docid = 0
    for (const row of r('SELECT last_insert_rowid() AS id')) docid = Number(row.id)
    r('INSERT OR REPLACE INTO items_fts_map (kind, id, docid) VALUES (?, ?, ?)', kind, id, docid)

    const pubGrams = shortGramsFor(publicText)
    const resGrams = shortGramsFor(restrictedText)
    if (pubGrams || resGrams) {
      r(
        'INSERT INTO items_fts_tok (kind, tbl, id, at, grams, restricted_grams) VALUES (?, ?, ?, ?, ?, ?)',
        kind,
        tableToken,
        id,
        at,
        pubGrams,
        resGrams,
      )
      let tokId = 0
      for (const row of r('SELECT last_insert_rowid() AS id')) tokId = Number(row.id)
      r('INSERT OR REPLACE INTO items_fts_tok_map (kind, id, docid) VALUES (?, ?, ?)', kind, id, tokId)
    }
  }

  const computeStats = (r: Run): Record<BigKind, BigKindStats> => {
    const out: Record<BigKind, BigKindStats> = {
      order: { n: 0, latest: 0 },
      bill: { n: 0, latest: 0 },
      payment: { n: 0, latest: 0 },
      row: { n: 0, latest: 0 },
    }
    if (kindAtIsReady) {
      for (const kind of PAGED) {
        let n = 0
        for (const row of r('SELECT COUNT(*) AS n FROM items WHERE kind = ?', kind)) n = Number(row.n ?? 0)
        let latest = 0
        if (n > 0) {
          for (const row of r("SELECT COALESCE(json_extract(value, '$.at'), 0) AS at FROM items WHERE kind = ? ORDER BY COALESCE(json_extract(value, '$.at'), 0) DESC, id ASC LIMIT 1", kind)) {
            latest = Number(row.at ?? 0)
          }
        }
        out[kind] = { n, latest }
      }
    } else {
      for (const row of r("SELECT kind, COUNT(*) AS n, MAX(COALESCE(json_extract(value, '$.at'), 0)) AS latest FROM items WHERE kind IN ('order', 'bill', 'payment', 'row') GROUP BY kind")) {
        const k = String(row.kind) as BigKind
        out[k] = { n: Number(row.n ?? 0), latest: Number(row.latest ?? 0) }
      }
    }
    return out
  }

  const ensureStats = (): Record<BigKind, BigKindStats> => {
    if (!cachedStats) cachedStats = computeStats(read)
    return cachedStats
  }

  const beforeCursor = (kind: SearchBigKind, id: string): boolean => {
    if (!cursorKind) return false
    return kind < cursorKind || (kind === cursorKind && id <= cursorId)
  }

  const updateCachedStatsForWrite = (r: Run, step: readonly Written[]) => {
    if (!cachedStats) return
    for (const one of step) {
      if (!isBigKind(one.of)) continue
      const st = cachedStats[one.of]
      const existed = one.was !== null
      const exists = one.whole !== null
      if (!exists) {
        // Recompute count/latest lazily after a delete so max `at` stays exact even with slimmed `was`.
        cachedStats = null
        if (ftsIsReady && hasTable(r, 'items_index_state')) r("DELETE FROM items_index_state WHERE key = 'counts'")
        return
      }
      if (!existed) st.n += 1
      const a = atOf(one.whole)
      if (a > st.latest) st.latest = a
    }
    if (ftsIsReady && hasTable(r, 'items_index_state')) {
      setState(r, 'counts', JSON.stringify(cachedStats))
    }
  }

  const persistMeta = (key: string, value: string) => {
    if (closed || (writersOpen && !writersOpen()) || !hasTable(run, 'items_index_state')) return
    try { whole(() => { setState(run, key, value) }) } catch { /* ignore on busy/read-only/full */ }
  }

  const computePlacedOrder = (): boolean => {
    const nowHead = currentHead(read)
    const raw = getState(read, 'placed_order')
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { head?: string; has?: boolean }
        if (parsed.head === nowHead && typeof parsed.has === 'boolean') return parsed.has
      } catch { /* fall through */ }
    }
    const has = !!first(`SELECT 1 FROM items WHERE kind = 'order' AND instr(value, '"placed"') > 0 LIMIT 1`)
    persistMeta('placed_order', JSON.stringify({ head: nowHead, has }))
    return has
  }

  const onWrite = (r: Run, step: readonly Written[]) => {
    let policyChanged = false
    let prevHiddenSnapshot: Map<string, string> | undefined
    if (step.some((one) => one.of === 'table' || one.of === 'role')) {
      ensurePolicyLoaded(r)
      prevHiddenSnapshot = new Map([...hiddenByTable].map(([k, v]) => [k, [...v].sort().join('\0')]))
      for (const one of step) {
        if (one.of === 'table') {
          if (one.whole) tableMap.set(one.item, one.whole as Table)
          else tableMap.delete(one.item)
          policyChanged = true
        } else if (one.of === 'role') {
          if (one.whole) roleMap.set(one.item, one.whole as Role)
          else roleMap.delete(one.item)
          policyChanged = true
        }
      }
      if (policyChanged) recomputeHiddenMap()
    }
    let touchedBig = false
    let touchedOrder = false
    for (const one of step) {
      if (!isBigKind(one.of)) continue
      touchedBig = true
      if (one.of === 'order') touchedOrder = true
      lruSet(one.of, one.item, (one.whole as Kinds[BigKind] | null) ?? null)
      if (ftsTableExists && isSearchBigKind(one.of) && (ftsIsReady || beforeCursor(one.of, one.item))) {
        putFtsRow(r, one.of, one.item, (one.whole as Kinds[SearchBigKind] | null) ?? null)
      }
    }
    if (policyChanged && prevHiddenSnapshot && ftsTableExists && ftsIsReady) {
      // If a table or role changed which columns are hidden, re-index rows of the affected table(s) so ACL isolation stays exact.
      const affectedTables: string[] = []
      const allTableIds = new Set([...prevHiddenSnapshot.keys(), ...hiddenByTable.keys()])
      for (const tid of allTableIds) {
        const before = prevHiddenSnapshot.get(tid) ?? ''
        const after = [...(hiddenByTable.get(tid) ?? [])].sort().join('\0')
        if (before !== after) affectedTables.push(tid)
      }
      for (const tid of affectedTables) {
        const rows = [...r("SELECT id, value FROM items WHERE kind = 'row' AND json_extract(value, '$.table') = ?", tid)]
        for (const row of rows) {
          putFtsRow(r, 'row', String(row.id), JSON.parse(String(row.value)) as Row)
        }
      }
    }
    if (touchedBig) updateCachedStatsForWrite(r, step)
    if (touchedOrder && cachedPlacedOrder !== null) {
      // Looking through all orders again is only needed when the one that was placed may be gone.
      const orders = step.filter((one) => one.of === 'order'), placed = (one: unknown) => !!one && typeof one === 'object' && 'placed' in one
      if (orders.some((one) => placed(one.whole))) cachedPlacedOrder = true
      else if (cachedPlacedOrder && orders.some((one) => placed(one.was))) cachedPlacedOrder = null
    }
    if (hasTable(r, 'items_index_state')) {
      if (touchedOrder && cachedPlacedOrder === null) r("DELETE FROM items_index_state WHERE key = 'placed_order'")
      else if (touchedOrder) setState(r, 'placed_order', JSON.stringify({ head: currentHead(r), has: cachedPlacedOrder }))
      if (ftsIsReady) {
        setState(r, 'head', currentHead(r))
        setState(r, 'synced_n', String(currentLogN(r)))
      }
    }
  }

  const onErase = (r: Run, step: readonly Written[]) => {
    cachedStats = null
    cachedPlacedOrder = null
    for (const one of step) {
      if (!isBigKind(one.of)) continue
      lruSet(one.of, one.item, (one.whole as Kinds[BigKind] | null) ?? null)
      if (ftsTableExists && isSearchBigKind(one.of)) {
        putFtsRow(r, one.of, one.item, (one.whole as Kinds[SearchBigKind] | null) ?? null)
        needsFtsRebuild = true
      }
    }
    if (hasTable(r, 'items_index_state')) {
      r("DELETE FROM items_index_state WHERE key IN ('counts', 'overview_daily', 'placed_order')")
      if (ftsIsReady) {
        setState(r, 'head', currentHead(r))
        setState(r, 'synced_n', String(currentLogN(r)))
      }
    }
  }

  const beforeTidy = (r: Run, always = false) => {
    if ((needsFtsRebuild || always) && ftsTableExists) {
      r("INSERT INTO items_fts(items_fts) VALUES('rebuild')")
      if (hasTable(r, 'items_fts_tok')) r("INSERT INTO items_fts_tok(items_fts_tok) VALUES('rebuild')")
      needsFtsRebuild = false
    }
  }

  // Background incremental builder: runs in small chunks separated by timers so server startup
  // and interactive traffic never wait on a full index build.
  const ensureTables = () => {
    whole(() => {
      run('CREATE TABLE IF NOT EXISTS items_index_state (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID')
      run('CREATE TABLE IF NOT EXISTS items_fts_map (kind TEXT NOT NULL, id TEXT NOT NULL, docid INTEGER NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID')
      run('CREATE TABLE IF NOT EXISTS items_fts_tok_map (kind TEXT NOT NULL, id TEXT NOT NULL, docid INTEGER NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID')
      if (hasTable(run, 'items_fts') && !hasColumn(run, 'items_fts', 'restricted_text')) {
        run('DROP TABLE IF EXISTS items_fts')
        run('DELETE FROM items_fts_map')
        run('DROP TABLE IF EXISTS items_fts_tok')
        run('DELETE FROM items_fts_tok_map')
        setState(run, 'fts_ready', '0')
      }
      if (!hasTable(run, 'items_fts')) {
        run("CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(kind, tbl, id UNINDEXED, at UNINDEXED, text, restricted_text, tokenize='trigram')")
      }
      if (!hasTable(run, 'items_fts_tok')) {
        run("CREATE VIRTUAL TABLE IF NOT EXISTS items_fts_tok USING fts5(kind, tbl, id UNINDEXED, at UNINDEXED, grams, restricted_grams, tokenize='unicode61 remove_diacritics 0')")
      }
      ftsTableExists = true
    })
  }

  const resetFts = () => {
    whole(() => {
      run('DELETE FROM items_fts')
      run('DELETE FROM items_fts_map')
      run('DELETE FROM items_fts_tok')
      run('DELETE FROM items_fts_tok_map')
      setState(run, 'schema', SCHEMA_VERSION)
      setState(run, 'fts_ready', '0')
      setState(run, 'fts_cursor', '')
      run("DELETE FROM items_index_state WHERE key IN ('head', 'synced_n', 'counts')")
    })
    ftsIsReady = false
    cursorKind = ''
    cursorId = ''
  }

  const tryCatchUpFromLog = (): boolean => {
    if (getState(run, 'schema') !== SCHEMA_VERSION || getState(run, 'fts_ready') !== '1') return false
    const savedN = Number(getState(run, 'synced_n') ?? -1)
    const nowN = currentLogN(run)
    if (savedN < 0 || nowN < savedN || nowN - savedN > 2_000) return false
    const entries = [...run('SELECT n, kind, item FROM log WHERE n > ? AND n <= ? ORDER BY n', savedN, nowN)]
    if (entries.some((e) => String(e.kind) === ERASED || String(e.kind) === 'table' || String(e.kind) === 'role')) return false
    whole(() => {
      const seen = new Set<string>()
      for (const e of entries) {
        const k = String(e.kind) as Kind
        const id = String(e.item)
        if (!isSearchBigKind(k)) continue
        const key = `${k}/${id}`
        if (seen.has(key)) continue
        seen.add(key)
        const row = writerFirst('SELECT value FROM items WHERE kind = ? AND id = ?', k, id)
        const item = row ? (JSON.parse(String(row.value)) as Kinds[SearchBigKind]) : null
        putFtsRow(run, k, id, item)
      }
      const st = computeStats(run)
      cachedStats = st
      setState(run, 'head', currentHead(run))
      setState(run, 'synced_n', String(nowN))
      setState(run, 'counts', JSON.stringify(st))
    })
    ftsIsReady = true
    return true
  }

  let phase: 'init' | 'links' | 'kind_at' | 'backfill' | 'done' = ftsIsReady && linksAreReady ? 'done' : 'init'
  const finish = () => {
    phase = 'done'
    bgRunning = false
    resolveReady()
  }

  const schedule = (ms: number) => {
    if (closed || phase === 'done') return
    if (timer) clearTimeout(timer)
    timer = setTimeout(tick, ms)
    ;(timer as { unref?: () => void }).unref?.()
  }

  const deferBackground = (ms = 800) => {
    if (closed || phase === 'done') return
    const until = Date.now() + ms
    if (until > bgNotBefore) bgNotBefore = until
  }

  /** Makes one index that is missing. True when none was. */
  const nextLink = (): boolean => {
    const next = linksAreReady ? undefined : LINK_INDEXES.find((one) => !hasIndex(run, one.name))
    if (next) whole(() => { run(next.sql) })
    else linksAreReady = true
    return linksAreReady
  }

  const tick = () => {
    timer = undefined
    if (closed || phase === 'done') return
    if (writersOpen && !writersOpen()) {
      bgRunning = false
      return
    }
    const wait = bgNotBefore - Date.now()
    // The links and the order by date do not step aside for whoever works: every opening and its figures need them, and on a busy day their turn would never come.
    if (wait > 0 && linksAreReady && kindAtIsReady) {
      schedule(wait)
      return
    }
    try {
      if (phase === 'init') {
        ensureTables()
        phase = 'links'
        schedule(0)
        return
      }
      if (phase === 'links') {
        // One index at a time, so whoever works meanwhile waits for one of them at most.
        if (!nextLink()) {
          schedule(2)
          return
        }
        if (ftsIsReady || (kindAtIsReady && tryCatchUpFromLog())) {
          finish()
          return
        }
        phase = kindAtIsReady ? 'backfill' : 'kind_at'
        if (phase === 'backfill') {
          if (getState(run, 'schema') === SCHEMA_VERSION && getState(run, 'fts_ready') === '0') {
            const cur = getState(run, 'fts_cursor') ?? ''
            const tab = cur.indexOf('\t')
            cursorKind = tab >= 0 ? cur.slice(0, tab) : ''
            cursorId = tab >= 0 ? cur.slice(tab + 1) : ''
          } else {
            resetFts()
          }
        }
        schedule(0)
        return
      }
      if (phase === 'kind_at') {
        whole(() => {
          run("CREATE INDEX IF NOT EXISTS items_kind_at ON items (kind, COALESCE(json_extract(value, '$.at'), 0) DESC, id)")
          setState(run, 'kind_at_ready', '1')
        })
        kindAtIsReady = true
        if (tryCatchUpFromLog()) {
          finish()
          return
        }
        if (getState(run, 'schema') === SCHEMA_VERSION && getState(run, 'fts_ready') === '0') {
          const cur = getState(run, 'fts_cursor') ?? ''
          const tab = cur.indexOf('\t')
          cursorKind = tab >= 0 ? cur.slice(0, tab) : ''
          cursorId = tab >= 0 ? cur.slice(tab + 1) : ''
        } else {
          resetFts()
        }
        phase = 'backfill'
        schedule(2)
        return
      }
      if (phase === 'backfill') {
        const chunkSize = bgNotBefore === 0 ? CHUNK * 2 : CHUNK
        const rows = [
          ...read(
            "SELECT kind, id, value FROM items WHERE kind IN ('order', 'bill', 'row') AND (kind > ? OR (kind = ? AND id > ?)) ORDER BY kind, id LIMIT ?",
            cursorKind,
            cursorKind,
            cursorId,
            chunkSize,
          ),
        ]
        let finished = false
        whole(() => {
          for (const row of rows) {
            const k = String(row.kind) as SearchBigKind
            const id = String(row.id)
            const item = JSON.parse(String(row.value)) as Kinds[SearchBigKind]
            putFtsRow(run, k, id, item)
            cursorKind = k
            cursorId = id
          }
          if (rows.length < chunkSize) {
            const st = computeStats(run)
            cachedStats = st
            setState(run, 'schema', SCHEMA_VERSION)
            setState(run, 'fts_ready', '1')
            setState(run, 'fts_cursor', '')
            setState(run, 'head', currentHead(run))
            setState(run, 'synced_n', String(currentLogN(run)))
            setState(run, 'counts', JSON.stringify(st))
            ftsIsReady = true
            finished = true
          } else {
            setState(run, 'fts_cursor', `${cursorKind}\t${cursorId}`)
          }
        })
        if (finished) {
          finish()
          return
        }
        schedule(bgNotBefore === 0 ? 0 : 4)
      }
    } catch {
      // Never crash the server on disk-full, busy lock, or read-only probe during background indexing.
      // The old fallback path continues answering while background indexing waits or stops.
      bgRunning = false
    }
  }

  let opened = 0
  const startBackground = () => {
    opened += 1
    // An older version kept its figures here, with whole bills in them. Nobody reads or renews them now.
    if (!closed && (!writersOpen || writersOpen()) && hasTable(run, 'items_index_state') && getState(run, 'overview_daily') !== undefined) whole(() => { run("DELETE FROM items_index_state WHERE key = 'overview_daily'") })
    if (closed || phase === 'done' || bgRunning) return
    if (writersOpen && !writersOpen()) return
    bgRunning = true
    // Let initial server open and first /api/boot finish before background index chunks start.
    deferBackground(3_000)
    schedule(3_000)
  }

  return {
    async allSmall() {
      deferBackground(3_000)
      // Once for a file, before the server says it is ready: a few seconds for hundreds of thousands of records, nothing after that.
      if (!writersOpen || writersOpen()) while (!closed && !nextLink()) await new Promise((done) => setImmediate(done))
      return inRead((r) => {
        const held: Record<string, unknown[]> = {}
        for (const { kind, value } of r(SMALL_SQL, ...SMALL_KINDS)) {
          ;(held[String(kind)] ??= []).push(JSON.parse(String(value)))
        }
        return { held: held as Held, at: currentLogN(r) }
      })
    },
    one<K extends BigKind>(kind: K, id: string): Kinds[K] | undefined {
      const hit = lruGet(kind, id)
      if (hit !== undefined) return hit ?? undefined
      const row = first('SELECT value FROM items WHERE kind = ? AND id = ?', kind, id)
      const parsed = row ? (JSON.parse(String(row.value)) as Kinds[K]) : null
      lruSet(kind, id, parsed)
      return parsed ?? undefined
    },
    getByIds<K extends BigKind>(kind: K, ids: readonly string[]): Map<string, Kinds[K]> {
      const out = new Map<string, Kinds[K]>()
      const missing: string[] = []
      for (const id of ids) {
        const hit = lruGet(kind, id)
        if (hit !== undefined) {
          if (hit) out.set(id, hit)
        } else {
          missing.push(id)
        }
      }
      for (let i = 0; i < missing.length; i += 200) {
        const slice = missing.slice(i, i + 200)
        const sql = `SELECT id, value FROM items WHERE kind = ? AND id IN (${slice.map(() => '?').join(', ')})`
        const found = new Set<string>()
        for (const row of read(sql, kind, ...slice)) {
          const id = String(row.id)
          const parsed = JSON.parse(String(row.value)) as Kinds[K]
          found.add(id)
          lruSet(kind, id, parsed)
          out.set(id, parsed)
        }
        for (const id of slice) if (!found.has(id)) lruSet(kind, id, null)
      }
      return out
    },
    allOf<K extends BigKind>(kind: K): Kinds[K][] {
      const out: Kinds[K][] = []
      for (const { value } of read('SELECT kind, value FROM items WHERE kind = ? ORDER BY id ASC', kind)) {
        out.push(JSON.parse(String(value)) as Kinds[K])
      }
      return out
    },
    page<K extends BigKind>(kind: K, afterId: string, limit: number): Kinds[K][] {
      const rows = afterId
        ? read('SELECT id, value FROM items WHERE kind = ? AND id > ? ORDER BY id ASC LIMIT ?', kind, afterId, limit)
        : read('SELECT id, value FROM items WHERE kind = ? ORDER BY id ASC LIMIT ?', kind, limit)
      const out: Kinds[K][] = []
      for (const row of rows) out.push(JSON.parse(String(row.value)) as Kinds[K])
      return out
    },
    *iterate<K extends BigKind>(kind: K, afterId = ''): Iterable<Kinds[K]> {
      deferBackground(2_000)
      const rows = afterId
        ? streamRows('SELECT kind, id, value FROM items WHERE kind = ? AND id > ? ORDER BY id ASC', kind, afterId)
        : streamRows('SELECT kind, id, value FROM items WHERE kind = ? ORDER BY id ASC', kind)
      for (const row of rows) yield JSON.parse(String(row.value)) as Kinds[K]
    },
    *batches<K extends BigKind>(kind: K, batchSize: number): Generator<Kinds[K][]> {
      deferBackground(2_000)
      let lastId = ''
      let hasLast = false
      for (;;) {
        const row = hasLast
          ? first("SELECT MAX(id) AS last, '[' || group_concat(value, ',') || ']' AS arr FROM (SELECT id, value FROM items WHERE kind = ? AND id > ? ORDER BY id ASC LIMIT ?)", kind, lastId, batchSize)
          : first("SELECT MAX(id) AS last, '[' || group_concat(value, ',') || ']' AS arr FROM (SELECT id, value FROM items WHERE kind = ? ORDER BY id ASC LIMIT ?)", kind, batchSize)
        if (!row || typeof row.arr !== 'string' || !row.arr) break
        const batch = JSON.parse(row.arr) as Kinds[K][]
        yield batch
        if (batch.length < batchSize) break
        lastId = String(row.last)
        hasLast = true
      }
    },
    stream(sql: string, ...args: (string | number | null)[]): Iterable<Record<string, unknown>> {
      deferBackground(2_000)
      return streamRows(sql, ...args)
    },
    pageByAt<K extends BigKind>(kind: K, limit: number, afterAt?: number, afterId?: string): Kinds[K][] {
      const AT = "COALESCE(json_extract(value, '$.at'), 0)", out: Kinds[K][] = []
      const take = (rows: Iterable<Record<string, unknown>>) => { for (const row of rows) out.push(JSON.parse(String(row.value)) as Kinds[K]) }
      if (afterAt === undefined) take(read(`SELECT id, value FROM items WHERE kind = ? ORDER BY ${AT} DESC, id ASC LIMIT ?`, kind, limit))
      else {
        // Two questions that each begin at their place in the index. Asked as one with OR, it is walked from the newest every time: the last page took 0.3 s.
        take(read(sameMomentSql(kindAtIsReady), kind, afterAt, afterId ?? '', limit))
        if (out.length < limit) take(read(`SELECT id, value FROM items WHERE kind = ? AND ${AT} < ? ORDER BY ${AT} DESC, id ASC LIMIT ?`, kind, afterAt, limit - out.length))
      }
      return out
    },
    queryWhere<K extends BigKind>(kind: K, whereSql: string, ...args: (string | number | null)[]): Kinds[K][] {
      const out: Kinds[K][] = []
      for (const row of read(`SELECT kind, id, value FROM items WHERE kind = ? AND (${whereSql})`, kind, ...args)) {
        out.push(JSON.parse(String(row.value)) as Kinds[K])
      }
      return out
    },
    existsWhere(kind: BigKind, whereSql: string, ...args: (string | number | null)[]): boolean {
      return !!first(`SELECT 1 FROM items WHERE kind = ? AND (${whereSql}) LIMIT 1`, kind, ...args)
    },
    countWhere(kind: BigKind, whereSql: string, ...args: (string | number | null)[]): number {
      return Number(first(`SELECT COUNT(*) AS n FROM items WHERE kind = ? AND (${whereSql})`, kind, ...args)?.n ?? 0)
    },
    logN: () => currentLogN(read),
    // Keep PRAGMA data_version on the writer connection so our own writes do not look like an external process.
    hand: () => `${opened} ${String(writerFirst('PRAGMA data_version')?.data_version)}`,
    changes(n: number, most: number): Changed[] | undefined {
      const out: Changed[] = []
      for (const row of read('SELECT n, kind, item, was FROM log WHERE n > ? ORDER BY n LIMIT ?', n, most + 1)) {
        const was = typeof row.was === 'string' ? (JSON.parse(row.was) as unknown) : null
        out.push({ n: Number(row.n), of: String(row.kind) as Changed['of'], item: String(row.item), was: was && typeof was === 'object' ? (was as Record<string, unknown>) : null })
      }
      return out.length > most ? undefined : out
    },
    before(n) {
      // By number, so that lines nobody needs are passed over a few at a time as well.
      const to = n + 1_000, lines = [...read(formerSql, n, to)]
      return { to, end: to >= currentLogN(read), lines: lines.map((one) => ({ of: String(one.kind), item: String(one.item), was: JSON.parse(String(one.was)) as object })) }
    },
    later(from, until, most) {
      const of = (value: unknown) => (typeof value === 'string' ? (JSON.parse(value) as Change['now']) : null)
      return [...read(`SELECT n, id, kind, item, who, at, was, now FROM log WHERE (at, n) > (?, ?) AND n <= ? AND kind <> ? ORDER BY at, n LIMIT ?`, from.at, Number.isFinite(from.n) ? from.n : Number.MAX_SAFE_INTEGER, until, ERASED, most)].map((one) => ({ n: Number(one.n), change: { id: String(one.id), of: one.kind as Kind, item: String(one.item), by: String(one.who), at: Number(one.at), was: of(one.was), now: of(one.now) } as Change }))
    },
    linksReady: () => linksAreReady,
    datesReady: () => kindAtIsReady,
    idsBy(kind: BigKind, field: LinkField, value: string): string[] {
      const out: string[] = []
      for (const row of read(linkSql(kind, field), value)) out.push(String(row.id))
      return out
    },
    grouped<K extends 'bill' | 'payment'>(kind: K, field: 'order' | 'bill', ids: readonly string[]) {
      const out = new Map<string, Kinds[K][]>()
      // Before the indexes are there each is looked for by itself, whatever that costs.
      const most = linksAreReady ? 500 : 1
      for (let i = 0; i < ids.length; i += most) {
        const slice = ids.slice(i, i + most)
        const sql = linkedSql(kind, field, slice.length)
        for (const row of read(sql, ...slice)) {
          const one = JSON.parse(String(row.value)) as Kinds[K], id = (one as Kinds['payment'])[field]!
          const list = out.get(id)
          if (list) list.push(one); else out.set(id, [one])
        }
      }
      return out
    },
    allBy<K extends BigKind>(kind: K, field: LinkField, value: string): Kinds[K][] {
      const out: Kinds[K][] = []
      for (const row of read(linkedSql(kind, field), value)) out.push(JSON.parse(String(row.value)) as Kinds[K])
      return out
    },
    valuesOf(kind: BigKind, field: LinkField): string[] {
      // From one to the next: a code that ten thousand orders have is looked at once.
      const at = `json_extract(value, '$.${field}')`, from = `items INDEXED BY items_${kind}_${field.replace('.', '_')}`, out: string[] = []
      for (let next = first(`SELECT ${at} AS v FROM ${from} WHERE kind = '${kind}' AND ${at} IS NOT NULL ORDER BY ${at} LIMIT 1`); next; next = first(`SELECT ${at} AS v FROM ${from} WHERE kind = '${kind}' AND ${at} > ? ORDER BY ${at} LIMIT 1`, next.v as string)) out.push(String(next.v))
      return out
    },
    numbered(kind: 'order' | 'bill', number: string): string[] {
      const out: string[] = []
      for (const row of read(`SELECT id FROM items INDEXED BY items_${kind}_number WHERE ${ourPapers(kind)} AND ${NUMBER} = ? ORDER BY id`, number)) out.push(String(row.id))
      return out
    },
    begins<K extends 'order' | 'bill'>(kind: K): Kinds[K][] | undefined {
      const out = new Map<string, Kinds[K]>(), from = `FROM items INDEXED BY items_${kind}_series WHERE ${ourPapers(kind)}`, take = (value: unknown) => { const one = JSON.parse(String(value)) as Kinds[K]; out.set(one.id, one); return one }
      const till = (one: Kinds[K]) => kind === 'order' && !!(one as Kinds['order']).drawer
      if (kind === 'order') {
        // Of the same moment the last one counts, as in the whole list.
        let last: Kinds[K] | undefined, seen = 0
        for (let at: Kinds[K] | undefined; ;) {
          const some = this.pageByAt(kind, 100, at?.at, at?.id)
          for (const one of some) { if (last && one.at !== last.at) break; if (!till(one)) last = one }
          at = some.at(-1); seen += some.length
          if (!at || some.length < 100 || (last && at.at !== last.at)) break
          if (seen > 2_000) return undefined
        }
        if (last) out.set(last.id, last)
      } else for (const way of ['in', 'out']) {
        // Only its tax is taken from it. With none among so many, a new one begins as the first of its way does.
        const row = first("SELECT value FROM (SELECT id, value FROM items WHERE kind = 'bill' ORDER BY id DESC LIMIT 5000) WHERE json_extract(value, '$.way') = ? ORDER BY id DESC LIMIT 1", way); if (row) take(row.value)
      }
      let row = first(`SELECT ${SERIES} AS head ${from} AND ${SERIES} >= '' ORDER BY ${SERIES} LIMIT 1`)
      for (let n = 0; row; n += 1) {
        if (n > 300) return undefined
        const head = String(row.head), top = read(`SELECT id ${from} AND ${SERIES} = ? AND length(${NUMBER}) - length(${SERIES}) BETWEEN 1 AND 12 ORDER BY ${PLACE} DESC, id DESC LIMIT 20`, head)
        let any = 0, found = false
        for (const { id } of top) { any += 1; const one = this.one(kind, String(id)); if (one && !till(one)) { out.set(one.id, one); found = true; break } }
        if (!found && any === 20) return undefined
        row = first(`SELECT ${SERIES} AS head ${from} AND ${SERIES} > ? ORDER BY ${SERIES} LIMIT 1`, head)
      }
      return [...out.values()].sort((a, z) => (a.id < z.id ? -1 : 1))
    },
    highest(kind: 'order' | 'bill', head: string): number | undefined {
      // Digits before the digits (a number of more than twelve) are no series of their own: rare, and looked for one by one.
      if (!/\d$/.test(head)) {
        const row = first(`SELECT ${PLACE} AS n FROM items INDEXED BY items_${kind}_series WHERE ${ourPapers(kind)} AND ${SERIES} = ? AND length(${NUMBER}) - length(${SERIES}) BETWEEN 1 AND 12 ORDER BY ${PLACE} DESC LIMIT 1`, head)
        return typeof row?.n === 'number' ? row.n : undefined
      }
      const rest = `substr(${NUMBER}, ${[...head].length + 1})`
      const row = first(`SELECT MAX(CAST(${rest} AS INTEGER)) AS n FROM items WHERE ${ourPapers(kind)} AND ${NUMBER} > ? AND ${NUMBER} < ? AND length(${rest}) BETWEEN 1 AND 12 AND ${rest} NOT GLOB '*[^0-9]*'`, head, `${head}:`)
      return typeof row?.n === 'number' ? row.n : undefined
    },
    many<K extends BigKind>(kind: K, ids: readonly string[]): Map<string, Kinds[K]> {
      const out = new Map<string, Kinds[K]>()
      const missing: string[] = []
      for (const id of ids) {
        const hit = lru.get(`${kind}/${id}`)
        if (hit === undefined) missing.push(id)
        else if (hit) out.set(id, hit as Kinds[K])
      }
      for (let i = 0; i < missing.length; i += 200) {
        const slice = missing.slice(i, i + 200)
        for (const row of read(`SELECT id, value FROM items WHERE kind = ? AND id IN (${slice.map(() => '?').join(', ')})`, kind, ...slice)) {
          out.set(String(row.id), JSON.parse(String(row.value)) as Kinds[K])
        }
      }
      return out
    },
    count(kind: BigKind): number {
      return ensureStats()[kind].n
    },
    stats(): Record<BigKind, BigKindStats> {
      deferBackground(800)
      const st = ensureStats()
      return {
        order: { ...st.order },
        bill: { ...st.bill },
        payment: { ...st.payment },
        row: { ...st.row },
      }
    },
    hasStats(): boolean {
      return cachedStats !== null
    },
    hasPlacedOrder(): boolean {
      if (cachedPlacedOrder === null) {
        cachedPlacedOrder = computePlacedOrder()
        if (ftsIsReady) persistMeta('placed_order', JSON.stringify({ head: currentHead(read), has: cachedPlacedOrder }))
      }
      return cachedPlacedOrder
    },
    head(): string {
      return currentHead(read)
    },
    readMeta(key: string): string | undefined {
      return getState(read, key)
    },
    writeMeta(key: string, value: string): void {
      persistMeta(key, value)
    },
    room(): { many: number; bytes: number } {
      const row = first('SELECT COUNT(*) AS many, COALESCE(SUM(length(value)), 0) AS bytes FROM items')
      return { many: Number(row?.many ?? 0), bytes: Number(row?.bytes ?? 0) }
    },
    ftsReady: () => ftsIsReady,
    kindAtReady: () => kindAtIsReady,
    ready: () => {
      if (!closed && phase !== 'done') {
        bgNotBefore = 0
        if (timer) {
          clearTimeout(timer)
          timer = undefined
          schedule(0)
        }
      }
      return readyPromise
    },
    hiddenFieldsOf(tableId: string): ReadonlySet<string> {
      ensurePolicyLoaded(read)
      return hiddenByTable.get(tableId) ?? new Set<string>()
    },
    canSeeRestrictedTable(tableId: string, visibleTable: Table): boolean {
      ensurePolicyLoaded(read)
      const hidden = hiddenByTable.get(tableId)
      if (!hidden || !hidden.size) return false
      const fullTable = tableMap.get(tableId)
      const visibleIds = new Set((visibleTable.fields ?? []).map((f) => f.id))
      const declaredHidden = fullTable
        ? fullTable.fields.filter((f) => hidden.has(f.id)).map((f) => f.id)
        : [...hidden]
      if (!declaredHidden.length) return false
      return declaredHidden.every((id) => visibleIds.has(id))
    },
    searchFts(kind: SearchBigKind, tokens: readonly string[], limit: number, opts?: SearchFtsOptions) {
      if (!ftsIsReady || !tokens.length) return null
      if (kind === 'row' && opts?.tables !== undefined && opts.tables.length === 0) return { rows: [], capped: false }
      const clean = tokens.map((t) => fold(t).trim()).filter((t) => t.length > 0 && !/[\x00-\x1f]/.test(t))
      if (!clean.length) return null
      const allTri = clean.every((t) => [...t].length >= 3)
      if (allTri) {
        const match = ftsClauseForScope(kind, clean, 'text', '{text restricted_text}', opts)
        if (!match) return { rows: [], capped: false }
        const raw = [...read('SELECT id, at FROM items_fts WHERE items_fts MATCH ? LIMIT ?', match, limit + 1)]
        const capped = raw.length > limit
        const slice = capped ? raw.slice(0, limit) : raw
        return { rows: slice.map((r) => ({ id: String(r.id), at: Number(r.at ?? 0) })), capped }
      }
      // 1-2 char Vietnamese monosyllables ("ao", "ly", "da", "ca") & CJK tokens ("茶", "咖啡"): query items_fts_tok.
      const grams = queryGramTerms(clean)
      if (!grams.length) return null
      const match = ftsClauseForScope(kind, grams, 'grams', '{grams restricted_grams}', opts)
      if (!match) return { rows: [], capped: false }
      const raw = [...read('SELECT id, at FROM items_fts_tok WHERE items_fts_tok MATCH ? LIMIT ?', match, limit + 1)]
      const capped = raw.length > limit
      const slice = capped ? raw.slice(0, limit) : raw
      return { rows: slice.map((r) => ({ id: String(r.id), at: Number(r.at ?? 0) })), capped }
    },
    searchFtsOrdered(kind: SearchBigKind, tokens: readonly string[], opts?: SearchFtsOptions) {
      if (!ftsIsReady || !tokens.length) return null
      if (kind === 'row' && opts?.tables !== undefined && opts.tables.length === 0) return []
      const clean = tokens.map((t) => fold(t).trim()).filter((t) => t.length > 0 && !/[\x00-\x1f]/.test(t))
      if (!clean.length) return null
      const maxRows = opts?.limit ?? DEFAULT_ORDERED_FTS_LIMIT
      const allTri = clean.every((t) => [...t].length >= 3)
      if (allTri) {
        const match = ftsClauseForScope(kind, clean, 'text', '{text restricted_text}', opts)
        if (!match) return []
        const raw = [...read('SELECT id, at FROM items_fts WHERE items_fts MATCH ? ORDER BY CAST(at AS INTEGER) DESC, id ASC LIMIT ?', match, maxRows)]
        return raw.map((r) => ({ id: String(r.id), at: Number(r.at ?? 0) }))
      }
      const grams = queryGramTerms(clean)
      if (!grams.length) return null
      const match = ftsClauseForScope(kind, grams, 'grams', '{grams restricted_grams}', opts)
      if (!match) return []
      const raw = [...read('SELECT id, at FROM items_fts_tok WHERE items_fts_tok MATCH ? ORDER BY CAST(at AS INTEGER) DESC, id ASC LIMIT ?', match, maxRows)]
      return raw.map((r) => ({ id: String(r.id), at: Number(r.at ?? 0) }))
    },
    onWrite,
    onErase,
    beforeTidy,
    startBackground,
    close() {
      closed = true
      bgRunning = false
      if (timer) { clearTimeout(timer); timer = undefined }
      resolveReady()
    },
  }
}
