// origin: siso build. Four independent deterministic accounting invariants for Agency OS.
// Uses exact BigInt minor-unit arithmetic (zero floating-point rounding drift):
//   1. Stock movements match on-hand balance
//   2. Customer/supplier debt matches invoice-minus-payment ledger
//   3. Pending COD matches undelivered/unremitted COD orders
//   4. Double-entry ledger sums to zero (per journal entry and trial balance per currency)

export type Minor = number | bigint

function toBigInt(value: Minor | undefined, label: string): bigint {
  if (value === undefined) return 0n
  if (typeof value === 'bigint') return value
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer or bigint, received ${String(value)}`)
  }
  return BigInt(value)
}

// ============================================================================
// 1. Stock movements match on-hand balance
// ============================================================================

export interface StockBalanceRecord {
  sku: string
  warehouse?: string
  openingQty?: Minor
  reportedOnHand: Minor
}

export interface StockMovementRecord {
  id: string
  sku: string
  warehouse?: string
  direction: 'in' | 'out'
  qty: Minor
  voided?: boolean
}

export interface StockInvariantDrift {
  sku: string
  warehouse: string
  openingQty: bigint
  movementsNetQty: bigint
  expectedOnHand: bigint
  reportedOnHand: bigint
  deltaQty: bigint
  reason: 'balance_mismatch' | 'orphan_movements' | 'invalid_movement_qty'
  movementId?: string
}

export interface StockInvariantResult {
  id: 'stock_movements_match_on_hand'
  ok: boolean
  checkedCount: number
  drifts: StockInvariantDrift[]
}

export function checkStockMovementsInvariant(
  balances: readonly StockBalanceRecord[],
  movements: readonly StockMovementRecord[],
): StockInvariantResult {
  const drifts: StockInvariantDrift[] = []
  const keyOf = (sku: string, warehouse?: string) => `${sku}\0${warehouse ?? 'default'}`

  const netByKey = new Map<string, { sku: string; warehouse: string; net: bigint }>()
  for (const m of movements) {
    if (m.voided) continue
    const qty = toBigInt(m.qty, `movement(${m.id}).qty`)
    const wh = m.warehouse ?? 'default'
    if (qty < 0n) {
      drifts.push({
        sku: m.sku,
        warehouse: wh,
        openingQty: 0n,
        movementsNetQty: 0n,
        expectedOnHand: 0n,
        reportedOnHand: 0n,
        deltaQty: qty,
        reason: 'invalid_movement_qty',
        movementId: m.id,
      })
      continue
    }
    const k = keyOf(m.sku, wh)
    const entry = netByKey.get(k) ?? { sku: m.sku, warehouse: wh, net: 0n }
    entry.net += m.direction === 'in' ? qty : -qty
    netByKey.set(k, entry)
  }

  const seenKeys = new Set<string>()
  for (const b of balances) {
    const wh = b.warehouse ?? 'default'
    const k = keyOf(b.sku, wh)
    seenKeys.add(k)
    const opening = toBigInt(b.openingQty, `balance(${b.sku}).openingQty`)
    const reported = toBigInt(b.reportedOnHand, `balance(${b.sku}).reportedOnHand`)
    const net = netByKey.get(k)?.net ?? 0n
    const expected = opening + net
    const delta = reported - expected
    if (delta !== 0n) {
      drifts.push({
        sku: b.sku,
        warehouse: wh,
        openingQty: opening,
        movementsNetQty: net,
        expectedOnHand: expected,
        reportedOnHand: reported,
        deltaQty: delta,
        reason: 'balance_mismatch',
      })
    }
  }

  for (const [k, entry] of netByKey) {
    if (seenKeys.has(k) || entry.net === 0n) continue
    drifts.push({
      sku: entry.sku,
      warehouse: entry.warehouse,
      openingQty: 0n,
      movementsNetQty: entry.net,
      expectedOnHand: entry.net,
      reportedOnHand: 0n,
      deltaQty: -entry.net,
      reason: 'orphan_movements',
    })
  }

  return {
    id: 'stock_movements_match_on_hand',
    ok: drifts.length === 0,
    checkedCount: balances.length,
    drifts,
  }
}

// ============================================================================
// 2. Customer/supplier debt matches invoice-minus-payment ledger
// ============================================================================

export type PartnerRole = 'customer' | 'supplier'

export interface PartnerDebtBalance {
  partnerId: string
  role: PartnerRole
  currency: string
  openingDebtMinor?: Minor
  reportedDebtMinor: Minor
}

export interface DebtInvoiceRecord {
  id: string
  partnerId: string
  role: PartnerRole
  currency: string
  totalMinor: Minor
  kind?: 'invoice' | 'credit_note'
  state: 'draft' | 'posted' | 'paid' | 'void' | 'cancelled'
}

export interface DebtPaymentRecord {
  id: string
  partnerId: string
  role: PartnerRole
  currency: string
  amountMinor: Minor
  kind?: 'payment' | 'refund' | 'offset'
  state?: 'posted' | 'void' | 'reversed'
}

export interface PartnerDebtDrift {
  partnerId: string
  role: PartnerRole
  currency: string
  openingDebtMinor: bigint
  invoicedNetMinor: bigint
  settledNetMinor: bigint
  expectedDebtMinor: bigint
  reportedDebtMinor: bigint
  deltaMinor: bigint
  reason: 'debt_mismatch' | 'orphan_partner_ledger' | 'invalid_amount'
  recordId?: string
}

export interface PartnerDebtInvariantResult {
  id: 'partner_debt_matches_ledger'
  ok: boolean
  checkedCount: number
  drifts: PartnerDebtDrift[]
}

export function checkPartnerDebtInvariant(
  partners: readonly PartnerDebtBalance[],
  invoices: readonly DebtInvoiceRecord[],
  payments: readonly DebtPaymentRecord[],
): PartnerDebtInvariantResult {
  const drifts: PartnerDebtDrift[] = []
  const keyOf = (partnerId: string, role: PartnerRole, currency: string) =>
    `${role}\0${partnerId}\0${currency.toUpperCase()}`

  const ledger = new Map<
    string,
    { partnerId: string; role: PartnerRole; currency: string; invoiced: bigint; settled: bigint }
  >()

  const bucket = (partnerId: string, role: PartnerRole, currency: string) => {
    const cur = currency.toUpperCase()
    const k = keyOf(partnerId, role, cur)
    let row = ledger.get(k)
    if (!row) {
      row = { partnerId, role, currency: cur, invoiced: 0n, settled: 0n }
      ledger.set(k, row)
    }
    return row
  }

  for (const inv of invoices) {
    if (inv.state === 'draft' || inv.state === 'void' || inv.state === 'cancelled') continue
    const amount = toBigInt(inv.totalMinor, `invoice(${inv.id}).totalMinor`)
    if (amount < 0n) {
      drifts.push({
        partnerId: inv.partnerId,
        role: inv.role,
        currency: inv.currency.toUpperCase(),
        openingDebtMinor: 0n,
        invoicedNetMinor: 0n,
        settledNetMinor: 0n,
        expectedDebtMinor: 0n,
        reportedDebtMinor: 0n,
        deltaMinor: amount,
        reason: 'invalid_amount',
        recordId: inv.id,
      })
      continue
    }
    const row = bucket(inv.partnerId, inv.role, inv.currency)
    row.invoiced += inv.kind === 'credit_note' ? -amount : amount
  }

  for (const pay of payments) {
    if (pay.state === 'void' || pay.state === 'reversed') continue
    const amount = toBigInt(pay.amountMinor, `payment(${pay.id}).amountMinor`)
    if (amount < 0n) {
      drifts.push({
        partnerId: pay.partnerId,
        role: pay.role,
        currency: pay.currency.toUpperCase(),
        openingDebtMinor: 0n,
        invoicedNetMinor: 0n,
        settledNetMinor: 0n,
        expectedDebtMinor: 0n,
        reportedDebtMinor: 0n,
        deltaMinor: amount,
        reason: 'invalid_amount',
        recordId: pay.id,
      })
      continue
    }
    const row = bucket(pay.partnerId, pay.role, pay.currency)
    // Refunds reverse a prior settlement (raising debt back up unless offset by a credit note).
    row.settled += pay.kind === 'refund' ? -amount : amount
  }

  const seen = new Set<string>()
  for (const p of partners) {
    const cur = p.currency.toUpperCase()
    const k = keyOf(p.partnerId, p.role, cur)
    seen.add(k)
    const opening = toBigInt(p.openingDebtMinor, `partner(${p.partnerId}).openingDebtMinor`)
    const reported = toBigInt(p.reportedDebtMinor, `partner(${p.partnerId}).reportedDebtMinor`)
    const row = ledger.get(k)
    const invoiced = row?.invoiced ?? 0n
    const settled = row?.settled ?? 0n
    const expected = opening + invoiced - settled
    const delta = reported - expected
    if (delta !== 0n) {
      drifts.push({
        partnerId: p.partnerId,
        role: p.role,
        currency: cur,
        openingDebtMinor: opening,
        invoicedNetMinor: invoiced,
        settledNetMinor: settled,
        expectedDebtMinor: expected,
        reportedDebtMinor: reported,
        deltaMinor: delta,
        reason: 'debt_mismatch',
      })
    }
  }

  for (const [k, row] of ledger) {
    if (seen.has(k)) continue
    const expected = row.invoiced - row.settled
    if (expected === 0n) continue
    drifts.push({
      partnerId: row.partnerId,
      role: row.role,
      currency: row.currency,
      openingDebtMinor: 0n,
      invoicedNetMinor: row.invoiced,
      settledNetMinor: row.settled,
      expectedDebtMinor: expected,
      reportedDebtMinor: 0n,
      deltaMinor: -expected,
      reason: 'orphan_partner_ledger',
    })
  }

  return {
    id: 'partner_debt_matches_ledger',
    ok: drifts.length === 0,
    checkedCount: partners.length,
    drifts,
  }
}

// ============================================================================
// 3. Pending COD matches undelivered / unremitted COD orders
// ============================================================================

export type CodOrderStatus =
  | 'draft'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered_unremitted'
  | 'delivered_remitted'
  | 'returned'
  | 'cancelled'

export interface CodOrderRecord {
  id: string
  carrierId?: string
  currency: string
  paymentMethod: 'cod' | 'prepaid' | 'credit' | 'bank_transfer'
  codAmountMinor: Minor
  collectedMinor?: Minor
  status: CodOrderStatus
}

export interface PendingCodReport {
  carrierId?: string
  currency: string
  reportedPendingMinor: Minor
}

export interface PendingCodDrift {
  carrierId: string
  currency: string
  expectedPendingMinor: bigint
  reportedPendingMinor: bigint
  deltaMinor: bigint
  orderCount: number
  reason: 'cod_mismatch' | 'unreported_cod_bucket' | 'invalid_cod_amount'
  orderId?: string
}

export interface PendingCodInvariantResult {
  id: 'pending_cod_matches_orders'
  ok: boolean
  checkedCount: number
  drifts: PendingCodDrift[]
}

const ACTIVE_COD_STATUSES = new Set<CodOrderStatus>([
  'confirmed',
  'packed',
  'shipped',
  'in_transit',
  'out_for_delivery',
  'delivered_unremitted',
])

export function checkPendingCodInvariant(
  orders: readonly CodOrderRecord[],
  reported: readonly PendingCodReport[],
): PendingCodInvariantResult {
  const drifts: PendingCodDrift[] = []
  const keyOf = (carrierId: string, currency: string) => `${carrierId}\0${currency.toUpperCase()}`

  const expectedByBucket = new Map<string, { carrierId: string; currency: string; pending: bigint; count: number }>()
  const totalsByCurrency = new Map<string, { pending: bigint; count: number }>()

  for (const order of orders) {
    if (order.paymentMethod !== 'cod' || !ACTIVE_COD_STATUSES.has(order.status)) continue
    const cod = toBigInt(order.codAmountMinor, `order(${order.id}).codAmountMinor`)
    const collected = toBigInt(order.collectedMinor, `order(${order.id}).collectedMinor`)
    const carrier = order.carrierId ?? 'default'
    const cur = order.currency.toUpperCase()

    if (cod < 0n || collected < 0n || collected > cod) {
      drifts.push({
        carrierId: carrier,
        currency: cur,
        expectedPendingMinor: 0n,
        reportedPendingMinor: 0n,
        deltaMinor: cod - collected,
        orderCount: 1,
        reason: 'invalid_cod_amount',
        orderId: order.id,
      })
      continue
    }

    const remaining = cod - collected
    if (remaining === 0n) continue

    const k = keyOf(carrier, cur)
    const bucket = expectedByBucket.get(k) ?? { carrierId: carrier, currency: cur, pending: 0n, count: 0 }
    bucket.pending += remaining
    bucket.count += 1
    expectedByBucket.set(k, bucket)

    const curTotal = totalsByCurrency.get(cur) ?? { pending: 0n, count: 0 }
    curTotal.pending += remaining
    curTotal.count += 1
    totalsByCurrency.set(cur, curTotal)
  }

  const seenBuckets = new Set<string>()
  const aggregateCurrencies = new Set<string>()

  for (const rep of reported) {
    const cur = rep.currency.toUpperCase()
    const reportedMinor = toBigInt(rep.reportedPendingMinor, `cod(${rep.carrierId ?? '*'}).reportedPendingMinor`)

    if (!rep.carrierId || rep.carrierId === '*') {
      aggregateCurrencies.add(cur)
      const expected = totalsByCurrency.get(cur) ?? { pending: 0n, count: 0 }
      const delta = reportedMinor - expected.pending
      if (delta !== 0n) {
        drifts.push({
          carrierId: '*',
          currency: cur,
          expectedPendingMinor: expected.pending,
          reportedPendingMinor: reportedMinor,
          deltaMinor: delta,
          orderCount: expected.count,
          reason: 'cod_mismatch',
        })
      }
      continue
    }

    const k = keyOf(rep.carrierId, cur)
    seenBuckets.add(k)
    const expected = expectedByBucket.get(k) ?? { carrierId: rep.carrierId, currency: cur, pending: 0n, count: 0 }
    const delta = reportedMinor - expected.pending
    if (delta !== 0n) {
      drifts.push({
        carrierId: rep.carrierId,
        currency: cur,
        expectedPendingMinor: expected.pending,
        reportedPendingMinor: reportedMinor,
        deltaMinor: delta,
        orderCount: expected.count,
        reason: 'cod_mismatch',
      })
    }
  }

  for (const [k, bucket] of expectedByBucket) {
    if (seenBuckets.has(k) || aggregateCurrencies.has(bucket.currency) || bucket.pending === 0n) continue
    drifts.push({
      carrierId: bucket.carrierId,
      currency: bucket.currency,
      expectedPendingMinor: bucket.pending,
      reportedPendingMinor: 0n,
      deltaMinor: -bucket.pending,
      orderCount: bucket.count,
      reason: 'unreported_cod_bucket',
    })
  }

  return {
    id: 'pending_cod_matches_orders',
    ok: drifts.length === 0,
    checkedCount: reported.length,
    drifts,
  }
}

// ============================================================================
// 4. Double-entry ledger sums to zero
// ============================================================================

export interface JournalLine {
  account: string
  debitMinor?: Minor
  creditMinor?: Minor
}

export interface JournalEntry {
  id: string
  currency: string
  /** Unposted/draft entries are ignored unless `posted` is true or omitted. */
  posted?: boolean
  lines: readonly JournalLine[]
}

export interface DoubleEntryDrift {
  scope: 'journal_entry' | 'trial_balance'
  entryId?: string
  currency: string
  debitsMinor: bigint
  creditsMinor: bigint
  imbalanceMinor: bigint
  reason: 'unbalanced_entry' | 'trial_balance_drift' | 'negative_line_amount' | 'empty_entry'
}

export interface DoubleEntryInvariantResult {
  id: 'double_entry_sums_to_zero'
  ok: boolean
  checkedEntries: number
  currenciesChecked: string[]
  drifts: DoubleEntryDrift[]
}

export function checkDoubleEntryInvariant(entries: readonly JournalEntry[]): DoubleEntryInvariantResult {
  const drifts: DoubleEntryDrift[] = []
  const trialByCurrency = new Map<string, { debits: bigint; credits: bigint }>()
  let checkedEntries = 0

  for (const entry of entries) {
    if (entry.posted === false) continue
    checkedEntries += 1
    const cur = entry.currency.toUpperCase()
    if (!entry.lines.length) {
      drifts.push({
        scope: 'journal_entry',
        entryId: entry.id,
        currency: cur,
        debitsMinor: 0n,
        creditsMinor: 0n,
        imbalanceMinor: 0n,
        reason: 'empty_entry',
      })
      continue
    }

    let entryDebits = 0n
    let entryCredits = 0n
    let invalid = false

    for (const line of entry.lines) {
      const debit = toBigInt(line.debitMinor, `journal(${entry.id}).debitMinor`)
      const credit = toBigInt(line.creditMinor, `journal(${entry.id}).creditMinor`)
      if (debit < 0n || credit < 0n) {
        invalid = true
        drifts.push({
          scope: 'journal_entry',
          entryId: entry.id,
          currency: cur,
          debitsMinor: debit,
          creditsMinor: credit,
          imbalanceMinor: debit - credit,
          reason: 'negative_line_amount',
        })
        continue
      }
      entryDebits += debit
      entryCredits += credit
    }

    const trial = trialByCurrency.get(cur) ?? { debits: 0n, credits: 0n }
    trial.debits += entryDebits
    trial.credits += entryCredits
    trialByCurrency.set(cur, trial)

    if (!invalid && entryDebits !== entryCredits) {
      drifts.push({
        scope: 'journal_entry',
        entryId: entry.id,
        currency: cur,
        debitsMinor: entryDebits,
        creditsMinor: entryCredits,
        imbalanceMinor: entryDebits - entryCredits,
        reason: 'unbalanced_entry',
      })
    }
  }

  for (const [cur, trial] of trialByCurrency) {
    if (trial.debits !== trial.credits) {
      drifts.push({
        scope: 'trial_balance',
        currency: cur,
        debitsMinor: trial.debits,
        creditsMinor: trial.credits,
        imbalanceMinor: trial.debits - trial.credits,
        reason: 'trial_balance_drift',
      })
    }
  }

  return {
    id: 'double_entry_sums_to_zero',
    ok: drifts.length === 0,
    checkedEntries,
    currenciesChecked: [...trialByCurrency.keys()].sort(),
    drifts,
  }
}

// ============================================================================
// Unified runner across all 4 invariants
// ============================================================================

export interface AccountingSnapshot {
  stock: {
    balances: readonly StockBalanceRecord[]
    movements: readonly StockMovementRecord[]
  }
  debt: {
    partners: readonly PartnerDebtBalance[]
    invoices: readonly DebtInvoiceRecord[]
    payments: readonly DebtPaymentRecord[]
  }
  cod: {
    orders: readonly CodOrderRecord[]
    reported: readonly PendingCodReport[]
  }
  ledger: {
    entries: readonly JournalEntry[]
  }
}

export interface AccountingInvariantsReport {
  ok: boolean
  checks: {
    stock: StockInvariantResult
    debt: PartnerDebtInvariantResult
    cod: PendingCodInvariantResult
    doubleEntry: DoubleEntryInvariantResult
  }
  failedChecks: string[]
  totalViolations: number
}

export function runAccountingInvariants(snapshot: AccountingSnapshot): AccountingInvariantsReport {
  const stock = checkStockMovementsInvariant(snapshot.stock.balances, snapshot.stock.movements)
  const debt = checkPartnerDebtInvariant(snapshot.debt.partners, snapshot.debt.invoices, snapshot.debt.payments)
  const cod = checkPendingCodInvariant(snapshot.cod.orders, snapshot.cod.reported)
  const doubleEntry = checkDoubleEntryInvariant(snapshot.ledger.entries)

  const all = [stock, debt, cod, doubleEntry] as const
  const failedChecks = all.filter((c) => !c.ok).map((c) => c.id)
  const totalViolations =
    stock.drifts.length + debt.drifts.length + cod.drifts.length + doubleEntry.drifts.length

  return {
    ok: failedChecks.length === 0,
    checks: { stock, debt, cod, doubleEntry },
    failedChecks,
    totalViolations,
  }
}
