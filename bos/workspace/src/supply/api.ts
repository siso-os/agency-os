// origin: siso build. Pure, cycle-free supplier stock availability front door (no goods/ or roles/ imports).
export { homeOf } from '../stock/door.ts'
export { sharesOf, type Shares } from './shares.ts'
export {
  ageLabel,
  supplierEntryOf,
  supplierStockIndex,
  supplierSummaryOf,
  type SupplierAvailability,
  type SupplierAvailabilityEntry,
  type SupplierOfferSummary,
  type SupplierSummaryText,
  whyNoDraft,
} from './theirs.ts'
