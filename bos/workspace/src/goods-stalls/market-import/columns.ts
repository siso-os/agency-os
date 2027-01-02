// Column mapping & profile detection for SEA marketplace Seller Centre CSV/TSV exports
// (Shopee, Lazada, TikTok Shop, and generic tabular exports).

import { foldVi } from '../../base/fold.ts'

export type SellerExportProfile = 'shopee' | 'lazada' | 'tiktok_shop' | 'generic'
export type SellerExportKind = 'orders' | 'products'

export type OrderCanonicalField =
  | 'orderId'
  | 'sku'
  | 'productName'
  | 'quantity'
  | 'unitPrice'
  | 'totalAmount'
  | 'status'
  | 'createdAt'
  | 'currency'
  | 'trackingCode'

export type ProductCanonicalField =
  | 'sku'
  | 'productName'
  | 'price'
  | 'stock'
  | 'status'
  | 'currency'
  | 'barcode'
  | 'listingId'

export interface ColumnMappingResult<Field extends string> {
  readonly detectedProfile: SellerExportProfile
  readonly columns: Readonly<Partial<Record<Field, number>>>
  readonly headerNames: Readonly<Partial<Record<Field, string>>>
  readonly missingRequired: readonly string[]
  readonly unmappedHeaders: readonly string[]
}

/** Normalize a CSV/TSV header string for case-, accent-, and punctuation-insensitive matching. */
export function normalizeHeader(raw: string): string {
  return foldVi(raw.replace(/^\uFEFF/, ''))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const ORDER_ALIASES: Readonly<Record<OrderCanonicalField, readonly string[]>> = {
  orderId: [
    'order id',
    'order sn',
    'ordersn',
    'order number',
    'order no',
    'ma don hang',
    'so don hang',
    'id don hang',
  ],
  sku: [
    'sku reference no',
    'seller sku',
    'parent sku reference no',
    'sku id',
    'sku',
    'product sku',
    'item sku',
    'ma sku',
    'ma san pham sku',
    'sku phan loai',
  ],
  productName: [
    'product name',
    'item name',
    'variation name',
    'ten san pham',
    'san pham',
    'title',
  ],
  quantity: ['quantity', 'qty', 'item quantity', 'so luong', 'sl'],
  unitPrice: [
    'deal price',
    'unit price',
    'sku unit original price',
    'paid price',
    'original price',
    'item price',
    'gia ban',
    'don gia',
    'gia uu dai',
  ],
  totalAmount: [
    'total amount',
    'order total',
    'order amount',
    'order subtotal',
    'grand total',
    'sku subtotal after discount',
    'tong tien',
    'tong gia tri don hang',
    'thanh tien',
  ],
  status: [
    'order status',
    'status',
    'order substatus',
    'trang thai don hang',
    'trang thai',
  ],
  createdAt: [
    'order creation date',
    'created time',
    'create time',
    'created at',
    'order date',
    'ngay dat hang',
    'thoi gian dat hang',
  ],
  currency: ['currency', 'currency code', 'tien te', 'loai tien'],
  trackingCode: [
    'tracking number',
    'tracking code',
    'tracking id',
    'ma van don',
  ],
}

const PRODUCT_ALIASES: Readonly<Record<ProductCanonicalField, readonly string[]>> = {
  sku: [
    'seller sku',
    'sku reference no',
    'parent sku',
    'sku',
    'ma sku',
    'product sku',
  ],
  productName: ['product name', 'item name', 'title', 'ten san pham', 'name'],
  price: ['price', 'sale price', 'retail price', 'special price', 'gia', 'gia ban'],
  stock: ['stock', 'quantity', 'available stock', 'inventory', 'ton kho', 'so luong ton'],
  status: ['status', 'product status', 'listing status', 'trang thai'],
  currency: ['currency', 'currency code', 'tien te'],
  barcode: ['barcode', 'gtin', 'ean', 'upc', 'ma vach'],
  listingId: ['product id', 'item id', 'listing id', 'ma san pham'],
}

/** Detect the likely Seller Centre export profile from normalized header fingerprints. */
export function detectExportProfile(headers: readonly string[]): SellerExportProfile {
  const normSet = new Set(headers.map(normalizeHeader))
  if (normSet.has('sku reference no') || normSet.has('parent sku reference no') || normSet.has('deal price')) {
    return 'shopee'
  }
  if (normSet.has('order substatus') || normSet.has('sku unit original price') || normSet.has('sku subtotal after discount')) {
    return 'tiktok_shop'
  }
  if (normSet.has('order number') && normSet.has('seller sku') && normSet.has('paid price')) {
    return 'lazada'
  }
  return 'generic'
}

function resolveMapping<Field extends string>(
  headers: readonly string[],
  aliases: Readonly<Record<Field, readonly string[]>>,
  overrides?: Readonly<Partial<Record<Field, string>>>,
): {
  columns: Partial<Record<Field, number>>
  headerNames: Partial<Record<Field, string>>
  unmappedHeaders: string[]
} {
  const normalizedHeaders = headers.map((h) => normalizeHeader(h))
  const columns: Partial<Record<Field, number>> = {}
  const headerNames: Partial<Record<Field, string>> = {}
  const usedIndexes = new Set<number>()

  // 1. Apply explicit user overrides first
  if (overrides) {
    for (const [field, rawTarget] of Object.entries(overrides) as Array<[Field, string | undefined]>) {
      if (!rawTarget) continue
      const target = normalizeHeader(rawTarget)
      const idx = normalizedHeaders.findIndex((h, i) => !usedIndexes.has(i) && h === target)
      if (idx >= 0) {
        columns[field] = idx
        headerNames[field] = headers[idx]!
        usedIndexes.add(idx)
      }
    }
  }

  // 2. Match remaining fields against ordered alias priority lists
  for (const field of Object.keys(aliases) as Field[]) {
    if (columns[field] !== undefined) continue
    const candidates = aliases[field]
    for (const alias of candidates) {
      const idx = normalizedHeaders.findIndex((h, i) => !usedIndexes.has(i) && h === alias)
      if (idx >= 0) {
        columns[field] = idx
        headerNames[field] = headers[idx]!
        usedIndexes.add(idx)
        break
      }
    }
  }

  const unmappedHeaders = headers.filter((_, idx) => !usedIndexes.has(idx))
  return { columns, headerNames, unmappedHeaders }
}

export function mapOrderColumns(
  headers: readonly string[],
  overrides?: Readonly<Partial<Record<OrderCanonicalField, string>>>,
): ColumnMappingResult<OrderCanonicalField> {
  const detectedProfile = detectExportProfile(headers)
  const { columns, headerNames, unmappedHeaders } = resolveMapping(headers, ORDER_ALIASES, overrides)

  const missingRequired: string[] = []
  if (columns.orderId === undefined) missingRequired.push('orderId')
  if (columns.sku === undefined) missingRequired.push('sku')
  if (columns.quantity === undefined) missingRequired.push('quantity')
  if (columns.unitPrice === undefined && columns.totalAmount === undefined) {
    missingRequired.push('unitPrice|totalAmount')
  }

  return {
    detectedProfile,
    columns,
    headerNames,
    missingRequired,
    unmappedHeaders,
  }
}

export function mapProductColumns(
  headers: readonly string[],
  overrides?: Readonly<Partial<Record<ProductCanonicalField, string>>>,
): ColumnMappingResult<ProductCanonicalField> {
  const detectedProfile = detectExportProfile(headers)
  const { columns, headerNames, unmappedHeaders } = resolveMapping(headers, PRODUCT_ALIASES, overrides)

  const missingRequired: string[] = []
  if (columns.sku === undefined) missingRequired.push('sku')
  if (columns.productName === undefined) missingRequired.push('productName')
  if (columns.price === undefined) missingRequired.push('price')

  return {
    detectedProfile,
    columns,
    headerNames,
    missingRequired,
    unmappedHeaders,
  }
}
