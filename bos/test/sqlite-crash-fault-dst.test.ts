// Real SQLite disaster-recovery and crash-fault crucible for business.db:
// 1. N-version schema upgrade preservation (v0, v1, v3, v4 -> latest) with exact BigInt monetary & stock conservation.
// 2. Real child-process SIGKILL mid-transaction durability in WAL mode (zero lost ACKs, zero torn transactions).
// 3. Corrupt-page, corrupt-WAL, and truncated-backup fail-closed refusal leaving the live database untouched.
// 4. Clean backup -> restore roundtrip with 100% data/money equality and outbound safety hold enforcement.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Bill, Held, Order, Payment, Person, Row, Table, Trip } from '../workspace/src/base/model.ts'
import { bookOf, trial } from '../workspace/src/order-rules/book.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { tieAll } from '../workspace/src/server/chain.ts'
import { checkCopy, goBack, HOLD, holdOf, raiseFile, sqliteKeep, type FileKeep } from '../workspace/src/server/keep.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { BESIDE, type Run, type Written } from '../workspace/src/server/sql.ts'
import { STEPS } from '../workspace/src/server/steps.ts'
import { snapshotOnce } from '../workspace/ops/restore/backup-sqlite.mjs'
import { restoreSqlite } from '../workspace/ops/restore/restore-sqlite.mjs'

const NOON = Date.parse('2026-12-20T12:00:00Z')
const COMMON_RESTORE_URL = new URL('../workspace/ops/restore/common.mjs', import.meta.url).href
const SAMPLE_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode('dr-receipt-asset')])

const tempDirs: string[] = []
const openKeeps: FileKeep[] = []

function makeScratch(prefix = 'bos-sqlite-dr-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function trackKeep(keep: FileKeep): FileKeep {
  openKeeps.push(keep)
  return keep
}

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  for (const keep of openKeeps.splice(0)) {
    await keep.close().catch(() => {})
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function sha256File(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

function readPragmaIntegrity(dbFile: string): string[] {
  const db = new DatabaseSync(dbFile, { readOnly: true })
  try {
    return db.prepare('PRAGMA integrity_check').all().map((row) => String(row.integrity_check))
  } finally {
    db.close()
  }
}

function readSchemaVersion(dbFile: string): number {
  const db = new DatabaseSync(dbFile, { readOnly: true })
  try {
    const row = db.prepare("SELECT value FROM about WHERE key = 'version'").get()
    return Number(row?.value ?? 0)
  } finally {
    db.close()
  }
}

function sqlitePageSize(bytes: Buffer): number {
  const raw = bytes.readUInt16BE(16)
  return raw === 1 ? 65536 : raw
}

interface MonetaryCensus {
  counts: Record<string, number>
  orderGrossMinor: bigint
  billGrossMinor: bigint
  paymentNetMinor: bigint
  paymentInMinor: bigint
  paymentBackMinor: bigint
  stockNetUnits: bigint
  stockNetValueMinor: bigint
  journalDebitMinor: bigint
  journalCreditMinor: bigint
  trialBalance: number
  canonicalDigest: string
}

function computeHeldCensus(held: Held, currency = 'GBP'): MonetaryCensus {
  const counts: Record<string, number> = {}
  const canonicalRows: string[] = []
  for (const kind of Object.keys(held).sort()) {
    const list = (held[kind as keyof Held] ?? []) as { id: string }[]
    counts[kind] = list.length
    for (const item of [...list].sort((a, b) => a.id.localeCompare(b.id))) {
      canonicalRows.push(`${kind}:${item.id}:${JSON.stringify(item)}`)
    }
  }

  let orderGrossMinor = 0n
  for (const order of (held.order ?? []) as Order[]) {
    for (const line of order.lines) {
      orderGrossMinor += BigInt(line.count) * BigInt(line.price)
    }
  }

  let billGrossMinor = 0n
  for (const bill of (held.bill ?? []) as Bill[]) {
    for (const line of bill.lines) {
      billGrossMinor += BigInt(line.count) * BigInt(line.price)
    }
  }

  let paymentInMinor = 0n
  let paymentBackMinor = 0n
  const payments = (held.payment ?? []) as Payment[]
  for (const payment of payments) {
    const amt = BigInt(payment.amount)
    if (payment.dir === 'in') paymentInMinor += amt
    else paymentBackMinor += amt
  }
  const paymentNetMinor = paymentInMinor - paymentBackMinor

  const batchUnitCost = new Map<string, bigint>()
  for (const batch of (held.batch ?? []) as Batch[]) {
    batchUnitCost.set(batch.id, BigInt(batch.cents ?? 0))
  }
  let stockNetUnits = 0n
  let stockNetValueMinor = 0n
  for (const trip of (held.trip ?? []) as Trip[]) {
    const qty = BigInt(trip.n)
    const unitCost = BigInt(trip.cents ?? Number(batchUnitCost.get(trip.batch) ?? 0n))
    if (trip.do === 'in') {
      stockNetUnits += qty
      stockNetValueMinor += qty * unitCost
    } else if (trip.do === 'out') {
      stockNetUnits -= qty
      stockNetValueMinor -= qty * unitCost
    }
  }

  const ledger = bookOf(payments, currency)
  let journalDebitMinor = 0n
  let journalCreditMinor = 0n
  for (const value of ledger.balances.values()) {
    if (value > 0) journalDebitMinor += BigInt(value)
    else if (value < 0) journalCreditMinor += BigInt(-value)
  }

  return {
    counts,
    orderGrossMinor,
    billGrossMinor,
    paymentNetMinor,
    paymentInMinor,
    paymentBackMinor,
    stockNetUnits,
    stockNetValueMinor,
    journalDebitMinor,
    journalCreditMinor,
    trialBalance: trial(ledger),
    canonicalDigest: createHash('sha256').update(canonicalRows.join('\n')).digest('hex'),
  }
}

function buildRichBusinessFixture(): Held {
  const base = bare({ name: 'Northwind Supply', currency: 'GBP' }, { id: 'ann', name: 'Ann' })
  const staff: Person[] = [
    ...(base.person ?? []),
    { id: 'bob', name: 'Bob', role: 'Ops', team: 'Warehouse', email: 'bob@northwind.test', access: 'member' },
    { id: 'claire', name: 'Claire', role: 'Finance', team: 'Ledger', email: 'claire@northwind.test', access: 'owner' },
  ]
  const customersTable: Table = {
    id: 'customers',
    name: 'Customers',
    one: 'Customer',
    icon: 'Users',
    order: 1,
    by: 'ann',
    at: 1,
    views: [],
    fields: [
      { id: 'n', name: 'Name', type: 'text' },
      { id: 'e', name: 'Email', type: 'email' },
      { id: 'p', name: 'Phone', type: 'phone' },
    ],
  }
  const catalogTable: Table = {
    id: 'catalog',
    name: 'Catalog',
    one: 'Item',
    icon: 'Package',
    order: 2,
    by: 'ann',
    at: 1,
    views: [],
    fields: [
      { id: 'n', name: 'Name', type: 'text' },
      { id: 'sku', name: 'SKU', type: 'text' },
    ],
  }
  const rows: Row[] = [
    { id: 'cust-1', table: 'customers', order: 1, values: { n: 'Harbor Bistro', e: 'billing@harbor.test', p: '+44 20 7946 0011' }, by: 'ann', at: 2, made: 2 },
    { id: 'cust-2', table: 'customers', order: 2, values: { n: 'Cedar Roasters', e: 'ap@cedar.test', p: '+44 20 7946 0022' }, by: 'ann', at: 2, made: 2 },
    { id: 'cust-3', table: 'customers', order: 3, values: { n: 'Linden Market', e: 'orders@linden.test', p: '+44 20 7946 0033' }, by: 'bob', at: 3, made: 3 },
    { id: 'sku-desk', table: 'catalog', order: 1, values: { n: 'Oak Counter Desk', sku: 'OAK-DSK-01' }, by: 'ann', at: 2, made: 2 },
    { id: 'sku-lamp', table: 'catalog', order: 2, values: { n: 'Brass Task Lamp', sku: 'BRS-LMP-02' }, by: 'ann', at: 2, made: 2 },
  ]
  const orders: Order[] = [
    {
      id: 'ord-1001',
      number: 'ORD-1001',
      who: 'Harbor Bistro',
      row: 'cust-1',
      currency: 'GBP',
      state: 'confirmed',
      steps: [{ id: 'st-1', to: 'confirmed', by: 'ann', at: 10 }],
      lines: [
        { id: 'ol-1', words: 'Oak Counter Desk', count: 3, price: 42_500, tax: '20', stock: 'sku-desk' },
        { id: 'ol-2', words: 'Brass Task Lamp', count: 6, price: 8_950, tax: '20', stock: 'sku-lamp' },
      ],
      by: 'ann',
      at: 10,
    },
    {
      id: 'ord-1002',
      number: 'ORD-1002',
      who: 'Cedar Roasters',
      row: 'cust-2',
      currency: 'GBP',
      state: 'ready',
      steps: [{ id: 'st-2', to: 'ready', by: 'bob', at: 20 }],
      lines: [
        { id: 'ol-3', words: 'Oak Counter Desk', count: 2, price: 42_500, tax: '20', stock: 'sku-desk' },
      ],
      by: 'bob',
      at: 20,
    },
    {
      id: 'ord-1003',
      number: 'ORD-1003',
      who: 'Linden Market',
      row: 'cust-3',
      currency: 'GBP',
      state: 'over',
      steps: [{ id: 'st-3', to: 'over', by: 'claire', at: 30 }],
      lines: [
        { id: 'ol-4', words: 'Brass Task Lamp', count: 10, price: 8_950, tax: '20', stock: 'sku-lamp' },
      ],
      by: 'claire',
      at: 30,
    },
  ]
  const bills: Bill[] = [
    {
      id: 'bill-2001',
      way: 'in',
      number: 'INV-2001',
      who: 'Harbor Bistro',
      email: 'billing@harbor.test',
      row: 'cust-1',
      order: 'ord-1001',
      lines: [
        { id: 'bl-1', words: 'Oak Counter Desk', count: 3, price: 42_500 },
        { id: 'bl-2', words: 'Brass Task Lamp', count: 6, price: 8_950 },
      ],
      tax: '20',
      currency: 'GBP',
      sent: '2026-12-01',
      due: '2026-12-15',
      state: 'sent',
      by: 'ann',
      at: 12,
    },
    {
      id: 'bill-2002',
      way: 'in',
      number: 'INV-2002',
      who: 'Cedar Roasters',
      email: 'ap@cedar.test',
      row: 'cust-2',
      order: 'ord-1002',
      lines: [{ id: 'bl-3', words: 'Oak Counter Desk', count: 2, price: 42_500 }],
      tax: '20',
      currency: 'GBP',
      sent: '2026-12-05',
      due: '2026-12-19',
      state: 'paid',
      by: 'claire',
      at: 22,
    },
  ]
  const payments: Payment[] = [
    { id: 'pay-3001', dir: 'in', way: 'transfer', for: 'deposit', amount: 127_500, currency: 'GBP', order: 'ord-1001', bill: 'bill-2001', by: 'claire', at: 15 },
    { id: 'pay-3002', dir: 'in', way: 'card', for: 'rest', amount: 53_700, currency: 'GBP', order: 'ord-1001', bill: 'bill-2001', by: 'claire', at: 16 },
    { id: 'pay-3003', dir: 'in', way: 'cash', for: 'rest', amount: 85_000, currency: 'GBP', order: 'ord-1002', bill: 'bill-2002', by: 'ann', at: 24 },
    { id: 'pay-3004', dir: 'in', way: 'card', for: 'rest', amount: 89_500, currency: 'GBP', order: 'ord-1003', by: 'claire', at: 32 },
    // Duplicate mistake payment + exact balancing reversal pair (double-entry conservation).
    { id: 'pay-3005', dir: 'in', way: 'card', for: 'part', amount: 15_000, currency: 'GBP', order: 'ord-1003', by: 'bob', at: 33 },
    { id: 'pay-3006', dir: 'back', way: 'card', for: 'part', amount: 15_000, currency: 'GBP', order: 'ord-1003', turns: 'pay-3005', why: 'Duplicate charge reversed', by: 'claire', at: 34 },
    // Independent partial refund.
    { id: 'pay-3007', dir: 'back', way: 'transfer', for: 'part', amount: 8_950, currency: 'GBP', order: 'ord-1001', bill: 'bill-2001', why: 'Returned one lamp', by: 'claire', at: 35 },
  ]
  const batches: Batch[] = [
    { id: 'bat-desk-1', row: 'sku-desk', code: 'LOT-DSK-26A', came: '2026-11-20', cents: 24_000, by: 'bob', at: 4 },
    { id: 'bat-lamp-1', row: 'sku-lamp', code: 'LOT-LMP-26A', came: '2026-11-22', cents: 4_100, by: 'bob', at: 5 },
  ]
  const trips: Trip[] = [
    { id: 'trp-1', row: 'sku-desk', batch: 'bat-desk-1', do: 'in', n: 20, on: '2026-11-20', cents: 24_000, at: 6, by: 'bob' },
    { id: 'trp-2', row: 'sku-lamp', batch: 'bat-lamp-1', do: 'in', n: 50, on: '2026-11-22', cents: 4_100, at: 7, by: 'bob' },
    { id: 'trp-3', row: 'sku-desk', batch: 'bat-desk-1', do: 'out', n: 5, on: '2026-12-05', cents: 24_000, order: 'ord-1001', at: 18, by: 'bob' },
    { id: 'trp-4', row: 'sku-lamp', batch: 'bat-lamp-1', do: 'out', n: 16, on: '2026-12-10', cents: 4_100, order: 'ord-1003', at: 31, by: 'bob' },
  ]
  return {
    ...base,
    person: staff,
    table: [...(base.table ?? []), customersTable, catalogTable],
    row: rows,
    order: orders,
    bill: bills,
    payment: payments,
    batch: batches,
    trip: trips,
  }
}

/**
 * Seeds a real SQLite business.db at an older historical schema version (0, 1, 3, or 4)
 * with orders, payments, bills, customers, stock ledger, binary files, secrets, and journal rows.
 */
function seedHistoricalBusinessDb(dir: string, version: 0 | 1 | 3 | 4): {
  held: Held
  census: MonetaryCensus
  logCount: number
  refundJournalMinor: bigint
} {
  const held = buildRichBusinessFixture()
  const census = computeHeldCensus(held, 'GBP')
  const dbPath = join(dir, 'business.db')
  const db = new DatabaseSync(dbPath)
  const run: Run = (sql, ...args) => db.prepare(sql).all(...args) as Record<string, unknown>[]
  let refundJournalMinor = 0n
  let logCount = 0

  try {
    db.exec('BEGIN IMMEDIATE')
    // Base pre-steps schema (v0): identical to the earliest release before steps.ts existed.
    db.exec(`
      CREATE TABLE items (kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID;
      CREATE TABLE log (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, item TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, was TEXT, now TEXT);
      CREATE INDEX log_item ON log (kind, item, n);
      CREATE INDEX log_at ON log (at, n);
      CREATE TABLE files (id TEXT PRIMARY KEY, type TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, bytes BLOB NOT NULL);
      CREATE TABLE pieces (id TEXT NOT NULL, n INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (id, n)) WITHOUT ROWID;
      CREATE TABLE secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
    `)
    if (version >= 1) {
      db.exec(BESIDE)
    }

    const insertItem = db.prepare('INSERT INTO items (kind, id, value) VALUES (?, ?, ?)')
    const insertLog = db.prepare('INSERT INTO log (n, id, kind, item, who, at, was, now) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)')
    for (const kind of Object.keys(held).sort()) {
      const list = (held[kind as keyof Held] ?? []) as { id: string }[]
      for (const item of list) {
        const json = JSON.stringify(item)
        insertItem.run(kind, item.id, json)
        logCount += 1
        insertLog.run(logCount, `seed-chg-${logCount}`, kind, item.id, 'ann', 100 + logCount, json)
      }
    }
    db.prepare('INSERT INTO files (id, type, who, at, bytes) VALUES (?, ?, ?, ?, ?)').run('file-receipt-1', 'image/png', 'ann', 50, SAMPLE_PNG)
    db.prepare("INSERT INTO secrets (key, value) VALUES ('vault/test-marker', '{\"ok\":true}')").run()

    if (version >= 1) {
      db.exec('CREATE TABLE IF NOT EXISTS about (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID')
      for (let i = 0; i < version; i += 1) {
        STEPS[i]!.run(run, {
          read: (value) => (typeof value === 'string' ? value : null),
          keep: (_n, _side, words) => words,
        })
      }
      if (version === 1) {
        // Step 1 already ran tieAll; ensure head & version reflect v1.
        tieAll(run)
      }
      db.prepare("INSERT OR REPLACE INTO about (key, value) VALUES ('version', ?)").run(String(version))
      if (version >= 4) {
        // Seed balanced double-entry journal postings in refund_posting (debit == credit > 0).
        db.prepare('INSERT INTO refund_posting (effect, currency, debit, credit) VALUES (?, ?, ?, ?)').run('eff-ref-1', 'GBP', 8_950, 8_950)
        db.prepare('INSERT INTO refund_posting (effect, currency, debit, credit) VALUES (?, ?, ?, ?)').run('eff-ref-2', 'GBP', 15_000, 15_000)
        refundJournalMinor = 23_950n
      }
    }
    db.exec('COMMIT')
  } finally {
    db.close()
  }

  return { held, census, logCount, refundJournalMinor }
}

async function seedLiveStoreWithKeep(dir: string): Promise<{ held: Held; census: MonetaryCensus; nextN: number }> {
  const held = buildRichBusinessFixture()
  const census = computeHeldCensus(held, 'GBP')
  const keep = trackKeep(sqliteKeep(dir))
  const steps: Written[] = []
  let n = 0
  for (const kind of Object.keys(held).sort()) {
    const list = (held[kind as keyof Held] ?? []) as { id: string }[]
    for (const item of list) {
      n += 1
      steps.push({
        n,
        id: `live-init-${n}`,
        of: kind as Written['of'],
        item: item.id,
        by: 'ann',
        at: NOON + n,
        was: null,
        now: item as Written['now'],
        whole: item as Written['whole'],
      })
    }
  }
  await keep.write(steps)
  await keep.putFile('file-receipt-1', { bytes: SAMPLE_PNG, type: 'image/png', by: 'ann' })
  await keep.secrets.put('vault/test-marker', '{"ok":true}')
  await keep.close()
  openKeeps.pop()
  return { held, census, nextN: n + 1 }
}

function flipSqlitePageByte(filePath: string): void {
  const bytes = Buffer.from(readFileSync(filePath))
  const pageSize = sqlitePageSize(bytes)
  // Resolve an actual B-tree root page (`items`) rather than hardcoding page 2: under
  // `PRAGMA auto_vacuum = INCREMENTAL`, page 2 is SQLite's pointer-map (ptrmap) page (0x01),
  // whereas `items` sits on page 3 (or page 2 when auto_vacuum is disabled).
  let rootPage = 0
  const db = new DatabaseSync(filePath, { readOnly: true })
  try {
    const row = db.prepare("SELECT rootpage FROM sqlite_master WHERE type = 'table' AND name = 'items'").get()
    rootPage = Number(row?.rootpage ?? 0)
  } finally {
    db.close()
  }
  expect(rootPage).toBeGreaterThanOrEqual(2)
  const offset = (rootPage - 1) * pageSize
  expect(bytes.length).toBeGreaterThanOrEqual(offset + pageSize)
  // Byte 0 of a real B-tree page is its page-type flag (0x02/0x05/0x0a/0x0d).
  // Setting it to 0xFF deterministically breaks B-tree structure and triggers PRAGMA integrity_check failure.
  expect([0x02, 0x05, 0x0a, 0x0d]).toContain(bytes[offset])
  bytes[offset] = 0xff
  writeFileSync(filePath, bytes)
}

describe('N-version SQLite schema upgrade preservation', () => {
  for (const startVersion of [0, 1, 3, 4] as const) {
    it(`upgrades real business.db from schema v${startVersion} -> v${STEPS.length} with 100% row, BigInt monetary, stock, and journal conservation`, async () => {
      const dir = makeScratch(`bos-upgrade-v${startVersion}-`)
      const { census: before, logCount, refundJournalMinor } = seedHistoricalBusinessDb(dir, startVersion)
      expect(before.trialBalance).toBe(0)
      expect(before.journalDebitMinor).toBe(before.journalCreditMinor)

      // Open via real Agency OS boot path (triggers layAside pre-migration backup + WAL + raise()).
      const keep = trackKeep(sqliteKeep(dir))
      const afterAll = await keep.all()
      const logCheck = await keep.checkLog()
      const fileAsset = await keep.file('file-receipt-1')
      const secretVal = await keep.secrets.get('vault/test-marker')
      await keep.close()
      openKeeps.pop()

      const dbPath = join(dir, 'business.db')
      expect(readPragmaIntegrity(dbPath)).toEqual(['ok'])
      expect(readSchemaVersion(dbPath)).toBe(STEPS.length)
      expect(logCheck).toMatchObject({ ok: true, many: logCount })
      expect(fileAsset?.bytes).toEqual(SAMPLE_PNG)
      expect(secretVal).toBe('{"ok":true}')

      const after = computeHeldCensus(afterAll.held, 'GBP')
      expect(after.counts).toEqual(before.counts)
      expect(after.orderGrossMinor).toBe(before.orderGrossMinor)
      expect(after.billGrossMinor).toBe(before.billGrossMinor)
      expect(after.paymentInMinor).toBe(before.paymentInMinor)
      expect(after.paymentBackMinor).toBe(before.paymentBackMinor)
      expect(after.paymentNetMinor).toBe(before.paymentNetMinor)
      expect(after.stockNetUnits).toBe(before.stockNetUnits)
      expect(after.stockNetValueMinor).toBe(before.stockNetValueMinor)
      expect(after.journalDebitMinor).toBe(before.journalDebitMinor)
      expect(after.journalCreditMinor).toBe(before.journalCreditMinor)
      expect(after.trialBalance).toBe(0)
      expect(after.canonicalDigest).toBe(before.canonicalDigest)

      // Verify pre-migration automatic backup was laid aside and passes checkCopy().
      const copiesDir = join(dir, 'copies')
      const laidAside = readdirSync(copiesDir).filter((name) => name.startsWith(`before-step-${STEPS.length}-`))
      expect(laidAside).toHaveLength(1)
      expect(checkCopy(join(copiesDir, laidAside[0]!)).things).toBeGreaterThan(0)

      // Verify refund_posting double-entry journal rows survived v4 -> latest.
      if (startVersion === 4) {
        const db = new DatabaseSync(dbPath, { readOnly: true })
        try {
          const sum = db.prepare('SELECT COALESCE(SUM(debit), 0) AS d, COALESCE(SUM(credit), 0) AS c FROM refund_posting').get() as { d: number; c: number }
          expect(BigInt(sum.d)).toBe(refundJournalMinor)
          expect(BigInt(sum.c)).toBe(refundJournalMinor)
        } finally {
          db.close()
        }
      }

      // Second boot is idempotent and creates no duplicate pre-migration copy.
      const keepAgain = trackKeep(sqliteKeep(dir))
      expect((await keepAgain.checkLog()).ok).toBe(true)
      await keepAgain.close()
      openKeeps.pop()
      expect(readdirSync(copiesDir).filter((name) => name.startsWith(`before-step-${STEPS.length}-`))).toHaveLength(1)
    })
  }

  it('upgrades via explicit raiseFile() in managed mode and refuses unknown future versions without touching bytes', async () => {
    const dir = makeScratch('bos-upgrade-managed-')
    const { census: before } = seedHistoricalBusinessDb(dir, 0)
    const dbPath = join(dir, 'business.db')

    vi.stubEnv('MANAGED', '1')
    expect(() => sqliteKeep(dir)).toThrow(/npm start raise/)
    expect(raiseFile(dbPath)).toEqual({ from: 0, to: STEPS.length })
    expect(raiseFile(dbPath)).toEqual({ from: STEPS.length, to: STEPS.length })
    vi.unstubAllEnvs()

    const keep = trackKeep(sqliteKeep(dir))
    const after = computeHeldCensus((await keep.all()).held, 'GBP')
    expect(after.canonicalDigest).toBe(before.canonicalDigest)
    expect(after.paymentNetMinor).toBe(before.paymentNetMinor)
    await keep.close()
    openKeeps.pop()

    // Plant future schema version > STEPS.length and prove fail-closed byte preservation.
    const db = new DatabaseSync(dbPath)
    db.prepare("UPDATE about SET value = ? WHERE key = 'version'").run(String(STEPS.length + 1))
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
    db.close()
    const bytesBefore = readFileSync(dbPath)
    expect(() => sqliteKeep(dir)).toThrow(/newer version/)
    expect(() => checkCopy(dbPath)).toThrow(/newer version/)
    expect(readFileSync(dbPath).equals(bytesBefore)).toBe(true)
  })
})

describe('SIGKILL mid-transaction durability in WAL mode', () => {
  it('preserves 100% of ACKed transactions and rolls back an active uncommitted BEGIN IMMEDIATE transaction on SIGKILL', async () => {
    const dir = makeScratch('bos-sigkill-uncommitted-')
    const { census: baseCensus, nextN } = await seedLiveStoreWithKeep(dir)

    const workerScript = `
      import { writeSync } from 'node:fs'
      import { join } from 'node:path'
      import { DatabaseSync } from 'node:sqlite'
      const [dir, commonUrl, startNStr] = process.argv.slice(1)
      const { hashOf, newSalt, sealOf } = await import(commonUrl)
      const db = new DatabaseSync(join(dir, 'business.db'))
      db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA secure_delete = ON;')
      const insItem = db.prepare('INSERT INTO items (kind, id, value) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value')
      const insLog = db.prepare('INSERT INTO log (n, id, kind, item, who, at, was, now, salt, seal, hash) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)')
      const setHead = db.prepare("INSERT OR REPLACE INTO about (key, value) VALUES ('head', ?)")
      let beforeHash = String(db.prepare('SELECT hash FROM log ORDER BY n DESC LIMIT 1').get()?.hash ?? '')
      let n = Number(startNStr)
      const TOTAL = 16
      for (let seq = 1; seq <= TOTAL; seq += 1) {
        const amount = 2_500 + seq * 137
        const orderId = 'ord-acked-' + String(seq).padStart(3, '0')
        const payId = 'pay-acked-' + String(seq).padStart(3, '0')
        const order = {
          id: orderId, number: 'ACK-' + seq, who: 'Harbor Bistro', row: 'cust-1', currency: 'GBP',
          state: 'confirmed', steps: [{ id: 's-' + seq, to: 'confirmed', by: 'ann', at: 1000 + seq }],
          lines: [{ id: 'l-' + seq, words: 'Crash Proof Unit', count: 1, price: amount, tax: '0' }],
          by: 'ann', at: 1000 + seq,
        }
        const payment = {
          id: payId, dir: 'in', way: 'card', for: 'rest', amount, currency: 'GBP',
          order: orderId, by: 'ann', at: 1000 + seq,
        }
        db.exec('BEGIN IMMEDIATE')
        for (const [kind, item, id] of [['order', order, 'chg-o-' + seq], ['payment', payment, 'chg-p-' + seq]]) {
          const nowJson = JSON.stringify(item)
          const entry = { n, id, kind, item: item.id, who: 'ann', at: 1000 + seq, was: null, now: nowJson }
          const salt = newSalt()
          const seal = sealOf(salt, entry)
          const hash = hashOf(beforeHash, entry, seal)
          insLog.run(entry.n, entry.id, entry.kind, entry.item, entry.who, entry.at, entry.now, salt, seal, hash)
          insItem.run(kind, item.id, nowJson)
          beforeHash = hash
          setHead.run(entry.n + ' ' + hash)
          n += 1
        }
        db.exec('COMMIT')
        writeSync(1, 'ACK ' + seq + ' ' + orderId + ' ' + payId + ' ' + amount + '\\n')
      }

      // Open a WAL transaction and write uncommitted order + payment rows WITHOUT committing, then wait to be SIGKILLed.
      db.exec('BEGIN IMMEDIATE;')
      const ghostOrder = {
        id: 'ord-uncommitted-999', number: 'GHOST-999', who: 'Ghost Buyer', currency: 'GBP',
        state: 'draft', steps: [], lines: [{ id: 'gl-1', words: 'Ghost', count: 1, price: 999_999, tax: '0' }],
        by: 'ann', at: 9999,
      }
      const ghostPay = {
        id: 'pay-uncommitted-999', dir: 'in', way: 'cash', for: 'rest', amount: 999_999, currency: 'GBP',
        order: 'ord-uncommitted-999', by: 'ann', at: 9999,
      }
      insItem.run('order', ghostOrder.id, JSON.stringify(ghostOrder))
      insItem.run('payment', ghostPay.id, JSON.stringify(ghostPay))
      writeSync(1, 'UNCOMMITTED_READY\\n')
      setInterval(() => {}, 1000)
    `

    const acked: { seq: number; orderId: string; payId: string; amount: bigint }[] = []
    let killSignal: NodeJS.Signals | null = null

    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ['--no-warnings', '--input-type=module', '-e', workerScript, dir, COMMON_RESTORE_URL, String(nextN)],
        { stdio: ['ignore', 'pipe', 'pipe'] },
      )
      let stderr = ''
      let buffer = ''
      child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8') })
      child.stdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8')
        let idx = buffer.indexOf('\n')
        while (idx !== -1) {
          const line = buffer.slice(0, idx).trim()
          buffer = buffer.slice(idx + 1)
          if (line.startsWith('ACK ')) {
            const [, seq, orderId, payId, amount] = line.split(' ')
            acked.push({ seq: Number(seq), orderId: orderId!, payId: payId!, amount: BigInt(amount!) })
          } else if (line === 'UNCOMMITTED_READY') {
            child.kill('SIGKILL')
          }
          idx = buffer.indexOf('\n')
        }
      })
      child.on('error', reject)
      child.on('close', (_code, signal) => {
        killSignal = signal
        if (signal !== 'SIGKILL') {
          reject(new Error(`Expected SIGKILL termination, got signal=${String(signal)} stderr=${stderr}`))
          return
        }
        resolve()
      })
    })

    expect(killSignal).toBe('SIGKILL')
    expect(acked).toHaveLength(16)

    // Reopen through real Agency OS store after crash.
    const recovered = trackKeep(sqliteKeep(dir))
    const { held } = await recovered.all()
    const logCheck = await recovered.checkLog()
    await recovered.close()
    openKeeps.pop()

    expect(readPragmaIntegrity(join(dir, 'business.db'))).toEqual(['ok'])
    expect(logCheck.ok).toBe(true)

    const ordersById = new Map(((held.order ?? []) as Order[]).map((o) => [o.id, o]))
    const paymentsById = new Map(((held.payment ?? []) as Payment[]).map((p) => [p.id, p]))

    // 100% of ACKed transactions survived.
    let ackedMoney = 0n
    for (const tx of acked) {
      expect(ordersById.has(tx.orderId), `missing ACKed order ${tx.orderId}`).toBe(true)
      expect(paymentsById.has(tx.payId), `missing ACKed payment ${tx.payId}`).toBe(true)
      expect(BigInt(paymentsById.get(tx.payId)!.amount)).toBe(tx.amount)
      ackedMoney += tx.amount
    }

    // 0 uncommitted / ghost transactions survived.
    expect(ordersById.has('ord-uncommitted-999')).toBe(false)
    expect(paymentsById.has('pay-uncommitted-999')).toBe(false)

    // Exact BigInt monetary conservation and balanced double-entry ledger.
    const afterCensus = computeHeldCensus(held, 'GBP')
    expect(afterCensus.orderGrossMinor).toBe(baseCensus.orderGrossMinor + ackedMoney)
    expect(afterCensus.paymentNetMinor).toBe(baseCensus.paymentNetMinor + ackedMoney)
    expect(afterCensus.trialBalance).toBe(0)
  })

  it('survives SIGKILL mid-flight during rapid WAL keep.write() commits with 0 lost ACKs and 0 torn pairs', async () => {
    const dir = makeScratch('bos-sigkill-midflight-')
    const { census: baseCensus, nextN } = await seedLiveStoreWithKeep(dir)

    const workerScript = `
      import { writeSync } from 'node:fs'
      import { join } from 'node:path'
      import { DatabaseSync } from 'node:sqlite'
      const [dir, commonUrl, startNStr] = process.argv.slice(1)
      const { hashOf, newSalt, sealOf } = await import(commonUrl)
      const db = new DatabaseSync(join(dir, 'business.db'))
      db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA secure_delete = ON;')
      const insItem = db.prepare('INSERT INTO items (kind, id, value) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value')
      const insLog = db.prepare('INSERT INTO log (n, id, kind, item, who, at, was, now, salt, seal, hash) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)')
      const setHead = db.prepare("INSERT OR REPLACE INTO about (key, value) VALUES ('head', ?)")
      let beforeHash = String(db.prepare('SELECT hash FROM log ORDER BY n DESC LIMIT 1').get()?.hash ?? '')
      let n = Number(startNStr)
      for (let seq = 1; seq <= 250; seq += 1) {
        const amount = 1_100 + seq * 53
        const orderId = 'ord-flight-' + String(seq).padStart(3, '0')
        const payId = 'pay-flight-' + String(seq).padStart(3, '0')
        const order = {
          id: orderId, number: 'FLT-' + seq, who: 'Cedar Roasters', row: 'cust-2', currency: 'GBP',
          state: 'confirmed', steps: [{ id: 'fs-' + seq, to: 'confirmed', by: 'bob', at: 2000 + seq }],
          lines: [{ id: 'fl-' + seq, words: 'Mid-flight Item', count: 1, price: amount, tax: '0' }],
          by: 'bob', at: 2000 + seq,
        }
        const payment = {
          id: payId, dir: 'in', way: 'transfer', for: 'rest', amount, currency: 'GBP',
          order: orderId, by: 'bob', at: 2000 + seq,
        }
        db.exec('BEGIN IMMEDIATE')
        for (const [kind, item, id] of [['order', order, 'fchg-o-' + seq], ['payment', payment, 'fchg-p-' + seq]]) {
          const nowJson = JSON.stringify(item)
          const entry = { n, id, kind, item: item.id, who: 'bob', at: 2000 + seq, was: null, now: nowJson }
          const salt = newSalt()
          const seal = sealOf(salt, entry)
          const hash = hashOf(beforeHash, entry, seal)
          insLog.run(entry.n, entry.id, entry.kind, entry.item, entry.who, entry.at, entry.now, salt, seal, hash)
          insItem.run(kind, item.id, nowJson)
          beforeHash = hash
          setHead.run(entry.n + ' ' + hash)
          n += 1
        }
        db.exec('COMMIT')
        writeSync(1, 'ACK ' + seq + ' ' + orderId + ' ' + payId + ' ' + amount + '\\n')
      }
      // Keep process alive briefly if all commits finish before parent kills it so SIGKILL always fires deterministically.
      setInterval(() => {}, 1000)
    `

    const acked: { seq: number; orderId: string; payId: string; amount: bigint }[] = []
    let killed = false
    let killSignal: NodeJS.Signals | null = null

    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ['--no-warnings', '--input-type=module', '-e', workerScript, dir, COMMON_RESTORE_URL, String(nextN)],
        { stdio: ['ignore', 'pipe', 'pipe'] },
      )
      let stderr = ''
      let buffer = ''
      child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8') })
      child.stdout.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8')
        let idx = buffer.indexOf('\n')
        while (idx !== -1) {
          const line = buffer.slice(0, idx).trim()
          buffer = buffer.slice(idx + 1)
          if (line.startsWith('ACK ')) {
            const [, seq, orderId, payId, amount] = line.split(' ')
            acked.push({ seq: Number(seq), orderId: orderId!, payId: payId!, amount: BigInt(amount!) })
            // Kill immediately mid-flight once 12 transactions have been ACKed while seq 13+ is being written.
            if (!killed && acked.length >= 12) {
              killed = true
              child.kill('SIGKILL')
            }
          }
          idx = buffer.indexOf('\n')
        }
      })
      child.on('error', reject)
      child.on('close', (_code, signal) => {
        killSignal = signal
        if (killed && signal !== 'SIGKILL') {
          reject(new Error(`Expected SIGKILL termination, got signal=${String(signal)} stderr=${stderr}`))
          return
        }
        resolve()
      })
    })

    expect(killed).toBe(true)
    expect(killSignal).toBe('SIGKILL')
    expect(acked.length).toBeGreaterThanOrEqual(12)

    const recovered = trackKeep(sqliteKeep(dir))
    const { held } = await recovered.all()
    const logCheck = await recovered.checkLog()
    await recovered.close()
    openKeeps.pop()

    expect(readPragmaIntegrity(join(dir, 'business.db'))).toEqual(['ok'])
    expect(logCheck.ok).toBe(true)

    const flightOrders = ((held.order ?? []) as Order[]).filter((o) => o.id.startsWith('ord-flight-'))
    const flightPayments = ((held.payment ?? []) as Payment[]).filter((p) => p.id.startsWith('pay-flight-'))
    const flightOrderIds = new Set(flightOrders.map((o) => o.id))
    const flightPayIds = new Set(flightPayments.map((p) => p.id))

    // Every ACKed transaction MUST be present.
    let ackedSum = 0n
    for (const tx of acked) {
      expect(flightOrderIds.has(tx.orderId), `lost ACKed order ${tx.orderId}`).toBe(true)
      expect(flightPayIds.has(tx.payId), `lost ACKed payment ${tx.payId}`).toBe(true)
      ackedSum += tx.amount
    }

    // Zero torn/half-written transactions: every surviving flight order has its exact paired payment and vice versa.
    expect(flightOrders.length).toBe(flightPayments.length)
    let survivingFlightOrderSum = 0n
    let survivingFlightPaySum = 0n
    for (const order of flightOrders) {
      const suffix = order.id.slice('ord-flight-'.length)
      expect(flightPayIds.has(`pay-flight-${suffix}`), `torn order without payment: ${order.id}`).toBe(true)
      survivingFlightOrderSum += BigInt(order.lines[0]!.price)
    }
    for (const payment of flightPayments) {
      const suffix = payment.id.slice('pay-flight-'.length)
      expect(flightOrderIds.has(`ord-flight-${suffix}`), `torn payment without order: ${payment.id}`).toBe(true)
      survivingFlightPaySum += BigInt(payment.amount)
    }

    expect(survivingFlightOrderSum).toBe(survivingFlightPaySum)
    expect(survivingFlightPaySum).toBeGreaterThanOrEqual(ackedSum)

    const afterCensus = computeHeldCensus(held, 'GBP')
    expect(afterCensus.orderGrossMinor).toBe(baseCensus.orderGrossMinor + survivingFlightOrderSum)
    expect(afterCensus.paymentNetMinor).toBe(baseCensus.paymentNetMinor + survivingFlightPaySum)
    expect(afterCensus.trialBalance).toBe(0)
  })
})

describe('corrupt-WAL, corrupt-page, and truncated-backup fail-closed refusal', () => {
  it('refuses byte-corrupted backup, forged-checksum corrupted backup, truncated DB header, and corrupt WAL while leaving live DB untouched', async () => {
    const root = makeScratch('bos-corrupt-refusal-')
    const dataDir = join(root, 'live')
    const archiveDir = join(root, 'archive')
    const backupCopy = join(root, 'clean-backup.db')

    const { census: liveBefore } = await seedLiveStoreWithKeep(dataDir)
    const liveDbPath = join(dataDir, 'business.db')

    // Take both a FileKeep backup and a restore-tooling archive snapshot.
    const keep = trackKeep(sqliteKeep(dataDir))
    await keep.backup(backupCopy)
    await keep.close()
    openKeeps.pop()

    const meta = snapshotOnce({ dataDir, archiveDir, fullCheck: true }) as { snapshot: string; sha256: string }
    const snapshotPath = join(archiveDir, meta.snapshot)

    // Snapshot live DB canonical state before fault injection.
    const liveCheckBefore = checkCopy(liveDbPath)

    // 1. Single corrupted byte inside SQLite B-tree page of backup file.
    const corruptPageBackup = join(root, 'corrupt-page.db')
    copyFileSync(backupCopy, corruptPageBackup)
    flipSqlitePageByte(corruptPageBackup)
    expect(() => checkCopy(corruptPageBackup)).toThrow(/no whole copy/)
    expect(() => goBack(dataDir, corruptPageBackup)).toThrow(/no whole copy/)
    expect(() => raiseFile(corruptPageBackup)).toThrow(/no whole copy/)

    // 2. Truncated DB header (only 48 bytes) and random garbage bytes.
    const truncatedBackup = join(root, 'truncated-header.db')
    writeFileSync(truncatedBackup, readFileSync(backupCopy).subarray(0, 48))
    expect(() => checkCopy(truncatedBackup)).toThrow(/no whole copy/)
    expect(() => goBack(dataDir, truncatedBackup)).toThrow(/no whole copy/)

    const garbageBackup = join(root, 'garbage.db')
    writeFileSync(garbageBackup, Buffer.from('not-a-valid-sqlite-database-header-00000000'))
    expect(() => checkCopy(garbageBackup)).toThrow(/no whole copy/)
    expect(() => goBack(dataDir, garbageBackup)).toThrow(/no whole copy/)

    // 3. Archive snapshot bit-flip: rejected by checksum gate, AND still rejected by integrity_check even if sidecar SHA is forged.
    const tamperedArchiveDir = join(root, 'archive-tampered')
    const restoreTarget = join(root, 'restore-should-fail')
    copyFileSync(snapshotPath, join(root, 'snap-copy.db'))
    const forgedDir = makeScratch('bos-forged-archive-')
    const forgedSnap = join(forgedDir, 'bos-forged.db')
    copyFileSync(snapshotPath, forgedSnap)
    flipSqlitePageByte(forgedSnap)
    // First test genuine checksum mismatch against original LATEST.json.
    const badChecksumDir = makeScratch('bos-badsha-archive-')
    copyFileSync(snapshotPath, join(badChecksumDir, meta.snapshot))
    copyFileSync(join(archiveDir, 'LATEST.json'), join(badChecksumDir, 'LATEST.json'))
    flipSqlitePageByte(join(badChecksumDir, meta.snapshot))
    expect(() => restoreSqlite({ archiveDir: badChecksumDir, dataDir: restoreTarget })).toThrow(/Checksum mismatch/)
    expect(existsSync(join(restoreTarget, 'business.db'))).toBe(false)

    // Now forge the sidecar SHA-256 to match the corrupted bytes: censusSqlite + PRAGMA integrity_check MUST still refuse it!
    writeFileSync(`${forgedSnap}.sha256`, `${sha256File(forgedSnap)}  bos-forged.db\n`)
    expect(() => restoreSqlite({ archiveDir: forgedDir, dataDir: tamperedArchiveDir, snapshot: forgedSnap })).toThrow()
    expect(existsSync(join(tamperedArchiveDir, 'business.db'))).toBe(false)

    // 4. Corrupt WAL / tampered log hash chain planted on an isolated copy fails closed.
    const walCorruptDir = makeScratch('bos-wal-corrupt-')
    const walDbPath = join(walCorruptDir, 'business.db')
    copyFileSync(backupCopy, walDbPath)
    // Force a corrupt WAL payload alongside a WAL-header DB copy and verify checkCopy / checkLog catches corruption.
    const rawWalDb = new DatabaseSync(walDbPath)
    rawWalDb.exec('PRAGMA journal_mode = WAL;')
    // Tamper log entry directly (bypassing triggers) so hash chain breaks in WAL mode.
    for (const { name } of rawWalDb.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'log'").all()) {
      rawWalDb.exec(`DROP TRIGGER ${String(name)}`)
    }
    rawWalDb.exec("UPDATE log SET now = '{\"tampered\":true}' WHERE n = 1")
    rawWalDb.close()
    const tamperedKeep = trackKeep(sqliteKeep(walCorruptDir))
    const tamperedCheck = await tamperedKeep.checkLog()
    expect(tamperedCheck.ok).toBe(false)
    expect(tamperedCheck.wrong).toMatchObject({ n: 1, why: 'changed' })
    const rehearsal = await tamperedKeep.rehearse!()
    expect(rehearsal.ok).toBe(false)
    await tamperedKeep.close()
    openKeeps.pop()

    // Also plant a truncated/corrupt WAL header + frame on a DB with WAL header byte (version 2) and prove DB check fails or rejects.
    const badWalCopy = join(root, 'corrupt-wal-copy.db')
    copyFileSync(backupCopy, badWalCopy)
    // Corrupt the main DB header format version bytes (18..19) to an invalid value (99) + attach garbage WAL.
    const badHeaderBytes = Buffer.from(readFileSync(badWalCopy))
    badHeaderBytes[18] = 99
    badHeaderBytes[19] = 99
    writeFileSync(badWalCopy, badHeaderBytes)
    writeFileSync(`${badWalCopy}-wal`, Buffer.alloc(64, 0xde))
    expect(() => checkCopy(badWalCopy)).toThrow(/no whole copy/)
    expect(() => goBack(dataDir, badWalCopy)).toThrow(/no whole copy/)

    // Prove the live database is 100% UNTOUCHED after every single refused restore attempt.
    expect(readPragmaIntegrity(liveDbPath)).toEqual(['ok'])
    expect(checkCopy(liveDbPath)).toEqual(liveCheckBefore)
    expect(existsSync(join(dataDir, HOLD))).toBe(false)

    const verifiedLive = trackKeep(sqliteKeep(dataDir))
    const liveAfter = computeHeldCensus((await verifiedLive.all()).held, 'GBP')
    expect((await verifiedLive.checkLog()).ok).toBe(true)
    await verifiedLive.close()
    openKeeps.pop()

    expect(liveAfter.canonicalDigest).toBe(liveBefore.canonicalDigest)
    expect(liveAfter.orderGrossMinor).toBe(liveBefore.orderGrossMinor)
    expect(liveAfter.paymentNetMinor).toBe(liveBefore.paymentNetMinor)
    expect(liveAfter.stockNetUnits).toBe(liveBefore.stockNetUnits)
  })
})

describe('clean backup -> restore roundtrip and outbound hold safety', () => {
  it('restores a wiped live DB from snapshotOnce -> restoreSqlite with 100% data/money equality and enforces outbound hold', async () => {
    const root = makeScratch('bos-dr-roundtrip-')
    const dataDir = join(root, 'data')
    const archiveDir = join(root, 'archive')
    const sentMessages: string[] = []

    const { census: beforeCensus } = await seedLiveStoreWithKeep(dataDir)

    // Queue an outbound email before taking the backup, so we prove restored copies NEVER auto-send it.
    const keepBefore = trackKeep(sqliteKeep(dataDir))
    const boxBefore = new Box(memorySource(), (await keepBefore.all()).held)
    const senderBefore = await openSend({
      keep: keepBefore,
      box: boxBefore,
      holds: holdOf(dataDir, dataDir),
      vault: { list: async () => [], get: async () => ({ key: 're_test', from: 'ops@northwind.test' }) },
      fetch: (async (_url: unknown, init?: RequestInit) => {
        sentMessages.push(String(init?.body))
        return Response.json({ id: 'msg-1' })
      }) as typeof fetch,
    })
    await senderBefore.setRules({ ...USUAL, on: { email: true } }, NOON)
    await senderBefore.add(
      {
        once: 'ord-1001-confirm',
        way: 'email',
        to: 'billing@harbor.test',
        head: 'Order confirmed',
        words: 'Your order is confirmed.',
        kind: 'order',
        by: 'ann',
        alone: true,
        until: NOON + 86_400_000,
      },
      NOON,
    )
    const logHeadBefore = (await keepBefore.checkLog()).head
    await keepBefore.close()
    openKeeps.pop()

    // Take real verified SQLite snapshot.
    const meta = snapshotOnce({ dataDir, archiveDir, fullCheck: true }) as { snapshot: string; sha256: string }
    expect(meta.sha256).toMatch(/^[0-9a-f]{64}$/)

    // Completely wipe the live data directory (simulating total disk loss).
    rmSync(dataDir, { recursive: true, force: true })
    expect(existsSync(dataDir)).toBe(false)

    // Restore from backup archive.
    const restored = restoreSqlite({ archiveDir, dataDir }) as { event: string; sha256: string }
    expect(restored.event).toBe('bos.restore.sqlite')
    expect(restored.sha256).toBe(meta.sha256)

    // Verify outbound safety hold is engaged immediately on the restored copy.
    const holds = holdOf(dataDir, dataDir)
    expect(existsSync(join(dataDir, HOLD))).toBe(true)
    expect(holds()).toBe(join(dataDir, HOLD))
    const reviewId = holds.review?.()
    expect(reviewId).toMatch(/^[a-f0-9-]{36}$/)

    // Reopen restored DB via real Agency OS store and verify 100% data/money/log/file conservation.
    const keepAfter = trackKeep(sqliteKeep(dataDir))
    const afterAll = await keepAfter.all()
    const logAfter = await keepAfter.checkLog()
    const fileAfter = await keepAfter.file('file-receipt-1')
    const secretAfter = await keepAfter.secrets.get('vault/test-marker')

    expect(readPragmaIntegrity(join(dataDir, 'business.db'))).toEqual(['ok'])
    expect(logAfter).toMatchObject({ ok: true, head: logHeadBefore })
    expect(fileAfter?.bytes).toEqual(SAMPLE_PNG)
    expect(secretAfter).toBe('{"ok":true}')

    const afterCensus = computeHeldCensus(afterAll.held, 'GBP')
    expect(afterCensus.counts).toEqual(beforeCensus.counts)
    expect(afterCensus.orderGrossMinor).toBe(beforeCensus.orderGrossMinor)
    expect(afterCensus.billGrossMinor).toBe(beforeCensus.billGrossMinor)
    expect(afterCensus.paymentNetMinor).toBe(beforeCensus.paymentNetMinor)
    expect(afterCensus.stockNetUnits).toBe(beforeCensus.stockNetUnits)
    expect(afterCensus.stockNetValueMinor).toBe(beforeCensus.stockNetValueMinor)
    expect(afterCensus.journalDebitMinor).toBe(beforeCensus.journalDebitMinor)
    expect(afterCensus.journalCreditMinor).toBe(beforeCensus.journalCreditMinor)
    expect(afterCensus.trialBalance).toBe(0)
    expect(afterCensus.canonicalDigest).toBe(beforeCensus.canonicalDigest)

    // Prove outbound safety hold actively blocks sending queued messages until explicitly released.
    const boxAfter = new Box(memorySource(), afterAll.held)
    const senderAfter = await openSend({
      keep: keepAfter,
      box: boxAfter,
      holds,
      vault: { list: async () => [], get: async () => ({ key: 're_test', from: 'ops@northwind.test' }) },
      fetch: (async (_url: unknown, init?: RequestInit) => {
        sentMessages.push(String(init?.body))
        return Response.json({ id: 'msg-after' })
      }) as typeof fetch,
    })
    await expect(senderAfter.look(() => NOON)).rejects.toThrow(HOLD)
    expect(sentMessages).toEqual([])
    expect((await senderAfter.list(true, NOON)).waits).toBe(1)

    // Explicit human release lifts the hold and permits delivery.
    expect(holds.release?.(reviewId!)).toBe(true)
    expect(holds()).toBeNull()
    expect(await senderAfter.look(() => NOON)).toBe(1)
    expect(sentMessages).toHaveLength(1)

    await keepAfter.close()
    openKeeps.pop()
  })

  it('restores via FileKeep.backup() + goBack(), rolls back post-backup mutations, preserves aside copy, and engages outbound hold', async () => {
    const root = makeScratch('bos-goback-roundtrip-')
    const dataDir = join(root, 'data')
    const backupFile = join(root, 'point-in-time.db')

    const { census: beforeCensus, nextN } = await seedLiveStoreWithKeep(dataDir)

    const keep = trackKeep(sqliteKeep(dataDir))
    const rehearsal = await keep.rehearse!()
    expect(rehearsal.ok).toBe(true)
    await keep.backup(backupFile)

    // Write post-backup mutations that should vanish after goBack().
    const extraOrder: Order = {
      id: 'ord-post-backup',
      number: 'ORD-POST',
      who: 'Post Backup Buyer',
      currency: 'GBP',
      state: 'confirmed',
      steps: [{ id: 'pb-1', to: 'confirmed', by: 'ann', at: NOON + 500 }],
      lines: [{ id: 'pbl-1', words: 'Extra', count: 1, price: 77_700, tax: '0' }],
      by: 'ann',
      at: NOON + 500,
    }
    const extraPayment: Payment = {
      id: 'pay-post-backup',
      dir: 'in',
      way: 'card',
      for: 'rest',
      amount: 77_700,
      currency: 'GBP',
      order: 'ord-post-backup',
      by: 'ann',
      at: NOON + 500,
    }
    await keep.write([
      { n: nextN, id: 'pb-chg-1', of: 'order', item: extraOrder.id, by: 'ann', at: NOON + 500, was: null, now: extraOrder, whole: extraOrder },
      { n: nextN + 1, id: 'pb-chg-2', of: 'payment', item: extraPayment.id, by: 'ann', at: NOON + 500, was: null, now: extraPayment, whole: extraPayment },
    ])
    await keep.close()
    openKeeps.pop()

    const { aside, checked } = goBack(dataDir, backupFile)
    expect(existsSync(aside)).toBe(true)
    expect(checked.things).toBeGreaterThan(0)

    // Outbound safety hold MUST engage automatically on goBack().
    const holds = holdOf(dataDir, dataDir)
    expect(holds()).toBe(join(dataDir, HOLD))
    expect(holds.review?.()).toMatch(/^[a-f0-9-]{36}$/)

    // Restored DB matches pre-backup state 100% and has rolled back post-backup mutations.
    const reopened = trackKeep(sqliteKeep(dataDir))
    const { held } = await reopened.all()
    const afterCensus = computeHeldCensus(held, 'GBP')
    expect((await reopened.checkLog()).ok).toBe(true)
    await reopened.close()
    openKeeps.pop()

    expect(afterCensus.canonicalDigest).toBe(beforeCensus.canonicalDigest)
    expect(afterCensus.orderGrossMinor).toBe(beforeCensus.orderGrossMinor)
    expect(afterCensus.paymentNetMinor).toBe(beforeCensus.paymentNetMinor)
    expect(((held.order ?? []) as Order[]).some((o) => o.id === 'ord-post-backup')).toBe(false)

    // Aside backup preserves the pre-restore state (including post-backup mutation) for forensics.
    const asideDb = new DatabaseSync(aside, { readOnly: true })
    try {
      expect(asideDb.prepare("SELECT 1 FROM items WHERE kind = 'order' AND id = 'ord-post-backup'").get()).toBeTruthy()
    } finally {
      asideDb.close()
    }
  })
})
