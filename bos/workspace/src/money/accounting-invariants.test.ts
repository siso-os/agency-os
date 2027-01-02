import { describe, expect, it } from 'vitest'
import {
  checkDoubleEntryInvariant,
  checkPartnerDebtInvariant,
  checkPendingCodInvariant,
  checkStockMovementsInvariant,
  runAccountingInvariants,
  type CodOrderRecord,
  type DebtInvoiceRecord,
  type DebtPaymentRecord,
  type JournalEntry,
  type PartnerDebtBalance,
  type PendingCodReport,
  type StockBalanceRecord,
  type StockMovementRecord,
} from './accounting-invariants.ts'

function balancedSnapshot() {
  const balances: StockBalanceRecord[] = [
    { sku: 'SKU-A', warehouse: 'wh-1', openingQty: 10, reportedOnHand: 17 },
    { sku: 'SKU-B', warehouse: 'wh-1', openingQty: 5, reportedOnHand: 3 },
  ]
  const movements: StockMovementRecord[] = [
    { id: 'm1', sku: 'SKU-A', warehouse: 'wh-1', direction: 'in', qty: 12 },
    { id: 'm2', sku: 'SKU-A', warehouse: 'wh-1', direction: 'out', qty: 5 },
    { id: 'm3', sku: 'SKU-A', warehouse: 'wh-1', direction: 'out', qty: 99, voided: true },
    { id: 'm4', sku: 'SKU-B', warehouse: 'wh-1', direction: 'out', qty: 2 },
  ]
  const partners: PartnerDebtBalance[] = [
    { partnerId: 'cust-1', role: 'customer', currency: 'VND', openingDebtMinor: 100_000, reportedDebtMinor: 350_000 },
    { partnerId: 'sup-1', role: 'supplier', currency: 'USD', openingDebtMinor: 0, reportedDebtMinor: 45_000 },
  ]
  const invoices: DebtInvoiceRecord[] = [
    { id: 'inv-1', partnerId: 'cust-1', role: 'customer', currency: 'VND', totalMinor: 500_000, state: 'posted' },
    { id: 'cn-1', partnerId: 'cust-1', role: 'customer', currency: 'VND', totalMinor: 50_000, kind: 'credit_note', state: 'posted' },
    { id: 'inv-draft', partnerId: 'cust-1', role: 'customer', currency: 'VND', totalMinor: 999_000, state: 'draft' },
    { id: 'bill-1', partnerId: 'sup-1', role: 'supplier', currency: 'USD', totalMinor: 60_000, state: 'posted' },
  ]
  const payments: DebtPaymentRecord[] = [
    { id: 'pay-1', partnerId: 'cust-1', role: 'customer', currency: 'VND', amountMinor: 200_000, state: 'posted' },
    { id: 'pay-void', partnerId: 'cust-1', role: 'customer', currency: 'VND', amountMinor: 100_000, state: 'void' },
    { id: 'pay-2', partnerId: 'sup-1', role: 'supplier', currency: 'USD', amountMinor: 15_000, kind: 'offset', state: 'posted' },
  ]
  const orders: CodOrderRecord[] = [
    { id: 'ord-1', carrierId: 'carrier-a', currency: 'VND', paymentMethod: 'cod', codAmountMinor: 320_000, status: 'in_transit' },
    { id: 'ord-2', carrierId: 'carrier-a', currency: 'VND', paymentMethod: 'cod', codAmountMinor: 180_000, collectedMinor: 80_000, status: 'delivered_unremitted' },
    { id: 'ord-3', carrierId: 'carrier-a', currency: 'VND', paymentMethod: 'cod', codAmountMinor: 400_000, status: 'delivered_remitted' },
    { id: 'ord-4', carrierId: 'carrier-a', currency: 'VND', paymentMethod: 'cod', codAmountMinor: 150_000, status: 'cancelled' },
    { id: 'ord-5', carrierId: 'carrier-a', currency: 'VND', paymentMethod: 'prepaid', codAmountMinor: 250_000, status: 'in_transit' },
  ]
  const reported: PendingCodReport[] = [
    { carrierId: 'carrier-a', currency: 'VND', reportedPendingMinor: 420_000 },
  ]
  const entries: JournalEntry[] = [
    {
      id: 'je-1',
      currency: 'VND',
      lines: [
        { account: '1110-Cash', debitMinor: 200_000 },
        { account: '1310-AR', creditMinor: 200_000 },
      ],
    },
    {
      id: 'je-2',
      currency: 'USD',
      lines: [
        { account: '1560-Inventory', debitMinor: 60_000 },
        { account: '3310-AP', creditMinor: 60_000 },
      ],
    },
  ]
  return {
    stock: { balances, movements },
    debt: { partners, invoices, payments },
    cod: { orders, reported },
    ledger: { entries },
  }
}

describe('accounting invariants (4 independent deterministic checks)', () => {
  it('passes all 4 invariants on a balanced snapshot', () => {
    const report = runAccountingInvariants(balancedSnapshot())
    expect(report.ok).toBe(true)
    expect(report.failedChecks).toEqual([])
    expect(report.totalViolations).toBe(0)
  })

  it('PLANTED IMBALANCE 1: catches 1-unit stock movement vs on-hand drift and orphan movements', () => {
    const snap = balancedSnapshot()
    snap.stock.balances[0]!.reportedOnHand = 18 // expected 17 (+1 drift)
    snap.stock.movements.push({ id: 'm-orphan', sku: 'SKU-GHOST', warehouse: 'wh-1', direction: 'in', qty: 4 })

    const res = checkStockMovementsInvariant(snap.stock.balances, snap.stock.movements)
    expect(res.ok).toBe(false)
    expect(res.drifts).toHaveLength(2)
    expect(res.drifts[0]).toMatchObject({ sku: 'SKU-A', expectedOnHand: 17n, reportedOnHand: 18n, deltaQty: 1n, reason: 'balance_mismatch' })
    expect(res.drifts[1]).toMatchObject({ sku: 'SKU-GHOST', expectedOnHand: 4n, reportedOnHand: 0n, reason: 'orphan_movements' })
  })

  it('PLANTED IMBALANCE 2: catches 1-minor-unit customer/supplier debt drift against invoice-minus-payment ledger', () => {
    const snap = balancedSnapshot()
    snap.debt.partners[0]!.reportedDebtMinor = 349_999 // expected 350_000 (-1 minor unit drift)
    snap.debt.invoices.push({
      id: 'inv-orphan',
      partnerId: 'cust-untracked',
      role: 'customer',
      currency: 'VND',
      totalMinor: 75_000,
      state: 'posted',
    })

    const res = checkPartnerDebtInvariant(snap.debt.partners, snap.debt.invoices, snap.debt.payments)
    expect(res.ok).toBe(false)
    expect(res.drifts).toHaveLength(2)
    expect(res.drifts[0]).toMatchObject({
      partnerId: 'cust-1',
      expectedDebtMinor: 350_000n,
      reportedDebtMinor: 349_999n,
      deltaMinor: -1n,
      reason: 'debt_mismatch',
    })
    expect(res.drifts[1]).toMatchObject({
      partnerId: 'cust-untracked',
      expectedDebtMinor: 75_000n,
      reason: 'orphan_partner_ledger',
    })
  })

  it('PLANTED IMBALANCE 3: catches pending COD drift when delivered/remitted order is double-counted or carrier omitted', () => {
    const snap = balancedSnapshot()
    // Carrier balance mistakenly still includes the remitted order (420_000 + 400_000 = 820_000).
    snap.cod.reported[0]!.reportedPendingMinor = 820_000
    // Plus a second carrier with an in-transit COD order omitted from the report.
    snap.cod.orders.push({
      id: 'ord-missing-carrier',
      carrierId: 'carrier-b',
      currency: 'VND',
      paymentMethod: 'cod',
      codAmountMinor: 90_000,
      status: 'shipped',
    })

    const res = checkPendingCodInvariant(snap.cod.orders, snap.cod.reported)
    expect(res.ok).toBe(false)
    expect(res.drifts).toHaveLength(2)
    expect(res.drifts[0]).toMatchObject({
      carrierId: 'carrier-a',
      expectedPendingMinor: 420_000n,
      reportedPendingMinor: 820_000n,
      deltaMinor: 400_000n,
      reason: 'cod_mismatch',
    })
    expect(res.drifts[1]).toMatchObject({
      carrierId: 'carrier-b',
      expectedPendingMinor: 90_000n,
      reportedPendingMinor: 0n,
      reason: 'unreported_cod_bucket',
    })
  })

  it('PLANTED IMBALANCE 4: catches 1-cent unbalanced journal entry and trial balance drift', () => {
    const snap = balancedSnapshot()
    snap.ledger.entries.push({
      id: 'je-broken',
      currency: 'USD',
      lines: [
        { account: '1110-Cash', debitMinor: 10_001 },
        { account: '4110-Revenue', creditMinor: 10_000 },
      ],
    })

    const res = checkDoubleEntryInvariant(snap.ledger.entries)
    expect(res.ok).toBe(false)
    expect(res.drifts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          scope: 'journal_entry',
          entryId: 'je-broken',
          currency: 'USD',
          imbalanceMinor: 1n,
          reason: 'unbalanced_entry',
        }),
        expect.objectContaining({
          scope: 'trial_balance',
          currency: 'USD',
          imbalanceMinor: 1n,
          reason: 'trial_balance_drift',
        }),
      ]),
    )
  })

  it('unified runner isolates exactly which invariant(s) failed', () => {
    const snap = balancedSnapshot()
    snap.ledger.entries[0]!.lines[0]!.debitMinor = 200_005
    const report = runAccountingInvariants(snap)
    expect(report.ok).toBe(false)
    expect(report.failedChecks).toEqual(['double_entry_sums_to_zero'])
    expect(report.checks.stock.ok).toBe(true)
    expect(report.checks.debt.ok).toBe(true)
    expect(report.checks.cod.ok).toBe(true)
    expect(report.checks.doubleEntry.ok).toBe(false)
  })
})
