// origin: siso build. Data kinds for Warehouse bin locations (`warehouseBin`, `binPlacement`) and pre-delivery site-readiness photo gate (`siteReadiness`). Pure TypeScript, zero React/server code.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** Normalized warehouse bin/shelf location (`ZONE-AISLE-SHELF-BIN`, e.g. `A-02-03-01`). */
export interface WarehouseBin {
  id: string
  /** Normalized unique location code: `ZONE-AISLE-SHELF-BIN`. */
  code: string
  warehouse: string
  zone: string
  aisle: string
  shelf: string
  /** 4th location segment (stored as `binSlot` so it never collides with the workspace recycle-bin `bin?: number` field). */
  binSlot: string
  /** Maximum total unit capacity across all SKUs in this bin (positive integer). */
  capacity: number
  active: boolean
  by: string
  at: number
}

/** Non-negative SKU stock quantity bound to a specific warehouse bin location. */
export interface BinPlacement {
  id: string
  sku: string
  warehouse: string
  binCode: string
  /** Non-negative integer quantity currently placed in `binCode`. */
  qty: number
  by: string
  at: number
}

/** Validated photographic evidence attached to a pre-delivery/pre-install site-readiness inspection. */
export interface SiteReadinessPhoto {
  url: string
  /** Lowercase 64-character hex SHA-256 digest of the photo bytes. */
  sha256: string
  caption: string
  /** ISO-8601 timestamp or positive epoch milliseconds when the photo was captured. */
  takenAt: string
}

/** Explicit owner-approved override permitting dispatch when checklist or photo requirements are unmet. */
export interface SiteReadinessOverride {
  overrideReason: string
  approvedBy: string
  approvedAt: number
}

/** Pre-delivery/pre-install site-readiness inspection linked to an order/job. */
export interface SiteReadiness {
  id: string
  orderId: string
  inspector: string
  siteAddress: string
  dimensionsVerified: boolean
  accessClear: boolean
  utilitiesReady: boolean
  customerConfirmed: boolean
  photos: SiteReadinessPhoto[]
  ownerOverride?: SiteReadinessOverride
  by: string
  at: number
}

export const binsField = defineModuleKinds({
  id: 'bins-field',
  kinds: {
    warehouseBin: kind<WarehouseBin>(null, { href: () => to('stock'), name: (one) => one.code }),
    binPlacement: kind<BinPlacement>(null, { href: () => to('stock'), name: (one) => `${one.sku} @ ${one.binCode}` }),
    siteReadiness: kind<SiteReadiness>('orders', { href: (id) => to('orders', id), name: (one) => one.orderId }),
  },
})
