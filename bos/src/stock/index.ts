// origin: siso build (x50-bank). The stock components.
export { StockQty, splitUnits, type StockQtyProps, type StockUnit } from './stock-qty.tsx'
export {
  LotChip,
  lotExpiryState,
  sortLotsFefo,
  lotAgeDays,
  ageingBucketFromLots,
  mergeLotsPreserveCost,
  type LotChipProps,
  type FefoLot,
  type LotExpiryState,
} from './lot-chip.tsx'
export {
  LowStockBadge,
  stockLevel,
  rankLowStock,
  type LowStockBadgeProps,
  type StockLevel,
  type StockLevelOptions,
  type LowStockItem,
  type RankedLowStockItem,
} from './low-stock-badge.tsx'
export {
  WarehousePicker,
  activeHeldQty,
  type Warehouse,
  type StockHold,
  type WarehousePickerProps,
} from './warehouse-picker.tsx'
export {
  BrandMark,
  publicCatalogueItem,
  type BrandMarkProps,
  type InternalCatalogueItem,
  type PublicCatalogueShare,
} from './brand-mark.tsx'
export {
  branchOnHand,
  totalStock,
  recordTransfer,
  transferEffect,
  stockValuation,
  canMergeSku,
  applyReceiptToShortfall,
  reconcileStockCount,
  findDuplicateBarcodes,
  type StockMove,
  type TransferInput,
  type TransferState,
  type VariantBarcode,
} from './stock-ledger.ts'
