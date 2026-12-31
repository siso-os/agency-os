// origin: siso build (x50-bank). The customer components.
export {
  CustomerCard,
  PLACEHOLDER_BUYER_NAMES,
  canDeleteCustomer,
  checkTaxInvoiceBuyer,
  foldCustomerName,
  formatCivilDate,
  mergeAttribution,
  normalizePhone,
  sanitizeAdTouch,
  type AttributionTouch,
  type CustomerCardProps,
  type TaxBuyerCheckInput,
  type TaxBuyerCheckResult,
} from './customer-card.tsx'
export { MergePreview, isDuplicateCustomer, mergeWinner, type ExistingMergeProposal, type MergePreviewProps, type MergeField, type MergeSide } from './merge-preview.tsx'
export { AgeingBar, customerReceivableTotal, isPromiseFulfilled, twoWayNet, type AgeingBarProps } from './ageing-bar.tsx'
