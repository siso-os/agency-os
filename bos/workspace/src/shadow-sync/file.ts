// origin: siso build. One day's ledger as a file: đồng and pieces as whole numbers in text, so nothing is rounded on the way.
import { ShadowSyncError, type DailyLedgerSnapshot, type DailyMoneyTotals, type SnapshotOrderEntry, type SnapshotSource } from './model.ts'
import { buildDailyLedgerSnapshot, compareDailySnapshots } from './parity.ts'

const ORDER = ['grossSalesVnd', 'discountVnd', 'returnsVnd', 'netRevenueVnd', 'cashCollectedVnd', 'bankCollectedVnd', 'codCollectedVnd'] as const
const TOTAL = ['grossSalesVnd', 'discountsVnd', 'returnsVnd', 'netRevenueVnd', 'cashCollectedVnd', 'bankCollectedVnd', 'codCollectedVnd'] as const

export const writeLedger = (one: DailyLedgerSnapshot): string => JSON.stringify(one, (_, value: unknown) => (typeof value === 'bigint' ? String(value) : value), 2)

const bag = (value: unknown, label: string): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ShadowSyncError('INVALID_INPUT', `${label} must be an object.`)
  return value as Record<string, unknown>
}
const rows = (value: unknown, label: string): Record<string, unknown>[] => {
  if (!Array.isArray(value)) throw new ShadowSyncError('INVALID_INPUT', `${label} must be a list.`)
  return value.map((one, n) => bag(one, `${label}[${n}]`))
}
const text = (value: unknown, label: string): string => {
  if (typeof value !== 'string' || !value.trim()) throw new ShadowSyncError('INVALID_INPUT', `${label} is missing.`)
  return value.trim()
}
/** "450000" or 450000. A figure left out is refused, not taken for 0. */
const whole = (value: unknown, label: string): bigint => {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value)
  if (typeof value === 'string' && /^-?\d{1,24}$/.test(value)) return BigInt(value)
  throw new ShadowSyncError('INVALID_MONEY', `${label} must be a whole number.`)
}

/** `totals` may be left out. When the old system prints its own, they are compared as printed and not added up again. */
export function readLedger(file: string, source: SnapshotSource): DailyLedgerSnapshot {
  let parsed: unknown
  try { parsed = JSON.parse(file) } catch { throw new ShadowSyncError('INVALID_INPUT', 'This is not JSON.') }
  const said = bag(parsed, 'The ledger')
  if (said.source !== source) throw new ShadowSyncError('SNAPSHOT_MISMATCH', `source must be "${source}".`)
  const day = buildDailyLedgerSnapshot({
    source, businessId: text(said.businessId, 'businessId'), localDay: text(said.localDay, 'localDay'),
    orders: rows(said.orders, 'orders').map((one, n) => {
      const orderId = text(one.orderId, `orders[${n}].orderId`)
      return { orderId, ...Object.fromEntries(ORDER.map((field) => [field, whole(one[field], `${orderId} ${field}`)])) } as unknown as SnapshotOrderEntry
    }),
    stockBySku: rows(said.stockBySku, 'stockBySku').map((one, n) => { const sku = text(one.sku, `stockBySku[${n}].sku`); return { sku, onHandQty: whole(one.onHandQty, `${sku} onHandQty`) } }),
  })
  if (said.totals === undefined) return checked(day)
  const totals = bag(said.totals, 'totals')
  return checked({ ...day, totals: { orderCount: Number(whole(totals.orderCount, 'totals.orderCount')), ...Object.fromEntries(TOTAL.map((field) => [field, whole(totals[field], `totals.${field}`)])) } as unknown as DailyMoneyTotals })
}
/** Held against itself: a day that does not exist and a number that stands there twice come out while its file is read. */
const checked = (one: DailyLedgerSnapshot): DailyLedgerSnapshot => { compareDailySnapshots({ ...one, source: 'legacy' }, { ...one, source: 'agency_os' }); return one }
