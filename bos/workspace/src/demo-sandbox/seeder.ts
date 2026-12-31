// Deterministic, sub-100ms synthetic sandbox seeder using a seeded PRNG
// (zero unseeded Math.random()), balanced BigInt double-entry journal lines,
// ephemeral expiry token, and hard outbound-disabled sandbox safety policy.

import { fold } from '../base/fold.ts'
import {
  BPS_DENOMINATOR,
  CURRENCY_SPECS,
  DEFAULT_SANDBOX_EPOCH_MS,
  DEFAULT_SANDBOX_TTL_SECONDS,
  DemoSandboxError,
  LEDGER_ACCOUNT_NAMES,
  MAX_SANDBOX_TTL_SECONDS,
  MIN_SANDBOX_TTL_SECONDS,
  SANDBOX_SCHEMA_VERSION,
  type BrandProfile,
  type BusinessIndustry,
  type CustomerSegment,
  type JournalEntry,
  type JournalLine,
  type LedgerAccountCode,
  type LedgerSummary,
  type SandboxCurrency,
  type SandboxCustomer,
  type SandboxDataset,
  type SandboxExpiryToken,
  type SandboxLocale,
  type SandboxOrder,
  type SandboxOrderLine,
  type SandboxOrderStatus,
  type SandboxProduct,
  type SandboxSafetyPolicy,
  type SandboxSeedOptions,
  type SandboxStaffMember,
} from './model.ts'

// --- Pure Deterministic Hash & Seeded PRNG (FNV-1a 32-bit + Mulberry32) ---

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

function createMulberry32(seed: number) {
  let state = seed >>> 0
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const nextInt = (min: number, max: number): number => {
    const span = max - min + 1
    return min + Math.floor(next() * span)
  }
  const pick = <T>(items: readonly T[]): T => items[nextInt(0, items.length - 1)]!
  return { next, nextInt, pick }
}

function slugify(value: string): string {
  const ascii = fold(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return ascii.slice(0, 28) || 'demo-workspace'
}

// --- White-Label Synthetic Catalog Templates ---

interface CatalogTemplateItem {
  readonly skuPrefix: string
  readonly nameEn: string
  readonly nameVi: string
  readonly categoryEn: string
  readonly categoryVi: string
  readonly baseUsdCents: bigint
  readonly marginBps: bigint
}

const INDUSTRY_CATALOGS: Readonly<Record<BusinessIndustry, readonly CatalogTemplateItem[]>> = {
  retail_shop: [
    { skuPrefix: 'RT', nameEn: 'Heritage Canvas Tote', nameVi: 'Túi vải bố thủ công', categoryEn: 'Bags', categoryVi: 'Túi xách', baseUsdCents: 4800n, marginBps: 5200n },
    { skuPrefix: 'RT', nameEn: 'Selvedge Denim Overshirt', nameVi: 'Áo khoác denim dệt biên', categoryEn: 'Apparel', categoryVi: 'Trang phục', baseUsdCents: 9600n, marginBps: 5500n },
    { skuPrefix: 'RT', nameEn: 'Stoneware Pour-Over Mug', nameVi: 'Cốc gốm rót tay', categoryEn: 'Homeware', categoryVi: 'Gia dụng', baseUsdCents: 3200n, marginBps: 5800n },
    { skuPrefix: 'RT', nameEn: 'Merino Knit Beanie', nameVi: 'Mũ len dệt kim', categoryEn: 'Accessories', categoryVi: 'Phụ kiện', baseUsdCents: 3600n, marginBps: 6000n },
    { skuPrefix: 'RT', nameEn: 'Linen Everyday Shirt', nameVi: 'Áo sơ mi vải lanh', categoryEn: 'Apparel', categoryVi: 'Trang phục', baseUsdCents: 7400n, marginBps: 5400n },
    { skuPrefix: 'RT', nameEn: 'Brass Desk Tray', nameVi: 'Khay đồng để bàn', categoryEn: 'Homeware', categoryVi: 'Gia dụng', baseUsdCents: 4200n, marginBps: 5600n },
    { skuPrefix: 'RT', nameEn: 'Woven Leather Belt', nameVi: 'Thắt lưng da đan', categoryEn: 'Accessories', categoryVi: 'Phụ kiện', baseUsdCents: 5800n, marginBps: 5500n },
    { skuPrefix: 'RT', nameEn: 'Heavyweight Cotton Tee', nameVi: 'Áo thun cotton dày', categoryEn: 'Apparel', categoryVi: 'Trang phục', baseUsdCents: 3400n, marginBps: 6200n },
  ],
  agency: [
    { skuPrefix: 'AG', nameEn: 'Brand Identity Sprint', nameVi: 'Gói nhận diện thương hiệu', categoryEn: 'Strategy', categoryVi: 'Chiến lược', baseUsdCents: 240000n, marginBps: 6800n },
    { skuPrefix: 'AG', nameEn: 'Monthly Paid Media Retainer', nameVi: 'Gói vận hành quảng cáo tháng', categoryEn: 'Retainer', categoryVi: 'Gói định kỳ', baseUsdCents: 180000n, marginBps: 6400n },
    { skuPrefix: 'AG', nameEn: 'Landing Page Design & Build', nameVi: 'Thiết kế & dựng trang đích', categoryEn: 'Web', categoryVi: 'Website', baseUsdCents: 145000n, marginBps: 6600n },
    { skuPrefix: 'AG', nameEn: 'Quarterly Analytics Audit', nameVi: 'Kiểm toán đo lường quý', categoryEn: 'Analytics', categoryVi: 'Dữ liệu', baseUsdCents: 85000n, marginBps: 7200n },
    { skuPrefix: 'AG', nameEn: 'Product Launch Video Pack', nameVi: 'Gói video ra mắt sản phẩm', categoryEn: 'Production', categoryVi: 'Sản xuất', baseUsdCents: 210000n, marginBps: 5800n },
    { skuPrefix: 'AG', nameEn: 'SEO Technical Cleanup', nameVi: 'Tối ưu kỹ thuật SEO', categoryEn: 'Growth', categoryVi: 'Tăng trưởng', baseUsdCents: 95000n, marginBps: 7000n },
    { skuPrefix: 'AG', nameEn: 'Email Lifecycle Setup', nameVi: 'Thiết lập chuỗi email tự động', categoryEn: 'Retention', categoryVi: 'Giữ chân', baseUsdCents: 75000n, marginBps: 6900n },
    { skuPrefix: 'AG', nameEn: 'Creative Asset Refresh', nameVi: 'Làm mới bộ ấn phẩm chiến dịch', categoryEn: 'Creative', categoryVi: 'Sáng tạo', baseUsdCents: 62000n, marginBps: 6500n },
  ],
  clinic: [
    { skuPrefix: 'CL', nameEn: 'Comprehensive Consultation', nameVi: 'Khám tư vấn tổng quát', categoryEn: 'Diagnostics', categoryVi: 'Chẩn đoán', baseUsdCents: 8500n, marginBps: 7400n },
    { skuPrefix: 'CL', nameEn: 'Preventive Hygiene Session', nameVi: 'Chăm sóc phòng ngừa định kỳ', categoryEn: 'Preventive', categoryVi: 'Phòng ngừa', baseUsdCents: 12000n, marginBps: 7000n },
    { skuPrefix: 'CL', nameEn: 'Digital Imaging Scan', nameVi: 'Chụp chẩn đoán kỹ thuật số', categoryEn: 'Diagnostics', categoryVi: 'Chẩn đoán', baseUsdCents: 9500n, marginBps: 7600n },
    { skuPrefix: 'CL', nameEn: 'Restorative Care Plan', nameVi: 'Phác đồ phục hồi chuyên sâu', categoryEn: 'Treatment', categoryVi: 'Điều trị', baseUsdCents: 24000n, marginBps: 6400n },
    { skuPrefix: 'CL', nameEn: 'Follow-Up Review Visit', nameVi: 'Tái khám kiểm tra tiến độ', categoryEn: 'Follow-Up', categoryVi: 'Tái khám', baseUsdCents: 5500n, marginBps: 7800n },
    { skuPrefix: 'CL', nameEn: 'Wellness Lab Panel', nameVi: 'Gói xét nghiệm sức khỏe', categoryEn: 'Lab', categoryVi: 'Xét nghiệm', baseUsdCents: 14500n, marginBps: 6200n },
    { skuPrefix: 'CL', nameEn: 'Therapeutic Session (45m)', nameVi: 'Buổi trị liệu 45 phút', categoryEn: 'Therapy', categoryVi: 'Trị liệu', baseUsdCents: 11000n, marginBps: 7200n },
    { skuPrefix: 'CL', nameEn: 'Home Care Recovery Kit', nameVi: 'Bộ chăm sóc phục hồi tại nhà', categoryEn: 'Supplies', categoryVi: 'Vật tư', baseUsdCents: 4500n, marginBps: 5600n },
  ],
  hospitality: [
    { skuPrefix: 'HP', nameEn: 'Chef Tasting Menu', nameVi: 'Thực đơn chọn lọc bếp trưởng', categoryEn: 'Dining', categoryVi: 'Ẩm thực', baseUsdCents: 6800n, marginBps: 6200n },
    { skuPrefix: 'HP', nameEn: 'Single-Origin Filter Flight', nameVi: 'Bộ thưởng thức cà phê thủ công', categoryEn: 'Beverage', categoryVi: 'Đồ uống', baseUsdCents: 1800n, marginBps: 7200n },
    { skuPrefix: 'HP', nameEn: 'Private Group Table Package', nameVi: 'Gói tiệc bàn riêng nhóm khách', categoryEn: 'Events', categoryVi: 'Sự kiện', baseUsdCents: 32000n, marginBps: 6000n },
    { skuPrefix: 'HP', nameEn: 'Weekend Courtyard Stay', nameVi: 'Đêm nghỉ cuối tuần sân vườn', categoryEn: 'Rooms', categoryVi: 'Lưu trú', baseUsdCents: 16500n, marginBps: 6800n },
    { skuPrefix: 'HP', nameEn: 'Artisan Pastry Box (6pc)', nameVi: 'Hộp bánh nướng thủ công 6 chiếc', categoryEn: 'Bakery', categoryVi: 'Bánh ngọt', baseUsdCents: 2400n, marginBps: 6400n },
    { skuPrefix: 'HP', nameEn: 'House Botanical Pairing', nameVi: 'Gói đồ uống thảo mộc kết hợp', categoryEn: 'Beverage', categoryVi: 'Đồ uống', baseUsdCents: 2600n, marginBps: 7000n },
    { skuPrefix: 'HP', nameEn: 'Morning Brunch Set for Two', nameVi: 'Combo bữa sáng cuối tuần cho 2 người', categoryEn: 'Dining', categoryVi: 'Ẩm thực', baseUsdCents: 4400n, marginBps: 6300n },
    { skuPrefix: 'HP', nameEn: 'Roasted Whole Beans (500g)', nameVi: 'Cà phê hạt rang mộc 500g', categoryEn: 'Retail', categoryVi: 'Bán lẻ', baseUsdCents: 2200n, marginBps: 5800n },
  ],
  services: [
    { skuPrefix: 'SV', nameEn: 'On-Site Inspection & Quote', nameVi: 'Khảo sát hiện trường & báo giá', categoryEn: 'Assessment', categoryVi: 'Khảo sát', baseUsdCents: 7500n, marginBps: 7200n },
    { skuPrefix: 'SV', nameEn: 'Standard Maintenance Visit', nameVi: 'Gói bảo trì tiêu chuẩn', categoryEn: 'Maintenance', categoryVi: 'Bảo trì', baseUsdCents: 14500n, marginBps: 6600n },
    { skuPrefix: 'SV', nameEn: 'Priority Same-Day Repair', nameVi: 'Sửa chữa ưu tiên trong ngày', categoryEn: 'Repair', categoryVi: 'Sửa chữa', baseUsdCents: 22000n, marginBps: 6400n },
    { skuPrefix: 'SV', nameEn: 'Quarterly Preventive Contract', nameVi: 'Hợp đồng bảo dưỡng theo quý', categoryEn: 'Contract', categoryVi: 'Hợp đồng', baseUsdCents: 36000n, marginBps: 6800n },
    { skuPrefix: 'SV', nameEn: 'Equipment Calibration Service', nameVi: 'Hiệu chuẩn thiết bị định kỳ', categoryEn: 'Technical', categoryVi: 'Kỹ thuật', baseUsdCents: 18500n, marginBps: 6500n },
    { skuPrefix: 'SV', nameEn: 'Deep Clean & Restoration', nameVi: 'Vệ sinh chuyên sâu & phục hồi', categoryEn: 'Care', categoryVi: 'Chăm sóc', baseUsdCents: 16000n, marginBps: 6300n },
    { skuPrefix: 'SV', nameEn: 'Compliance Documentation Pack', nameVi: 'Hồ sơ kiểm tra tuân thủ', categoryEn: 'Advisory', categoryVi: 'Tư vấn', baseUsdCents: 12500n, marginBps: 7600n },
    { skuPrefix: 'SV', nameEn: 'Replacement Parts Bundle', nameVi: 'Bộ linh kiện thay thế chuẩn', categoryEn: 'Parts', categoryVi: 'Linh kiện', baseUsdCents: 9200n, marginBps: 5000n },
  ],
}

const CUSTOMER_NAMES: Readonly<Record<SandboxLocale, readonly string[]>> = {
  en: [
    'Hannah Bennett',
    'Marcus Holloway',
    'Priya Natarajan',
    'Owen Gallagher',
    'Sofia Lindholm',
    'Daniel Brooks',
    'Claire Morales',
    'Toby Mercer',
    'Nadia Kowalski',
    'Liam Patel',
    'Grace Thornton',
    'Evan Foster',
  ],
  vi: [
    'Nguyễn Minh Anh',
    'Trần Quốc Bảo',
    'Lê Thảo Vy',
    'Phạm Gia Huy',
    'Hoàng Ngọc Mai',
    'Vũ Đức Thịnh',
    'Đặng Khánh Linh',
    'Bùi Tuấn Kiệt',
    'Đỗ Phương Thảo',
    'Ngô Thanh Tùng',
    'Dương Hải Yến',
    'Phan Nhật Nam',
  ],
}

const CITIES_BY_CURRENCY: Readonly<Record<SandboxCurrency, readonly string[]>> = {
  VND: ['Ho Chi Minh City', 'Hanoi', 'Da Nang', 'Hai Phong'],
  USD: ['Austin', 'Seattle', 'Denver', 'Boston'],
  GBP: ['Bristol', 'Manchester', 'Edinburgh', 'Leeds'],
  EUR: ['Amsterdam', 'Lisbon', 'Munich', 'Dublin'],
}

const STAFF_ROSTER: Readonly<Record<SandboxLocale, readonly { readonly name: string; readonly role: SandboxStaffMember['role'] }[]>> = {
  en: [
    { name: 'Jordan Ellis', role: 'owner' },
    { name: 'Maya Chen', role: 'manager' },
    { name: 'Samir Rao', role: 'operator' },
    { name: 'Rachel Kim', role: 'finance' },
    { name: 'Noah Reid', role: 'support' },
  ],
  vi: [
    { name: 'Nguyễn Hoài Nam', role: 'owner' },
    { name: 'Trần Thu Hà', role: 'manager' },
    { name: 'Lê Quang Vinh', role: 'operator' },
    { name: 'Phạm Lan Chi', role: 'finance' },
    { name: 'Võ Minh Quân', role: 'support' },
  ],
}

const SANDBOX_ROLE_PERMISSIONS: Readonly<Record<SandboxStaffMember['role'], readonly string[]>> = {
  owner: ['sandbox:read', 'catalog:preview', 'orders:simulate', 'ledger:inspect', 'settings:preview'],
  manager: ['sandbox:read', 'catalog:preview', 'orders:simulate', 'ledger:inspect'],
  operator: ['sandbox:read', 'catalog:preview', 'orders:simulate'],
  finance: ['sandbox:read', 'ledger:inspect', 'reports:preview'],
  support: ['sandbox:read', 'customers:preview', 'orders:preview'],
}

/**
 * Scales a USD-cent template price into exact integer minor units of the target currency.
 * Used exclusively for synthetic demo catalog prices (never for ROI comparisons).
 */
function scaleSyntheticPrice(baseUsdCents: bigint, currency: SandboxCurrency): bigint {
  switch (currency) {
    case 'USD':
      return baseUsdCents
    case 'GBP':
      return (baseUsdCents * 80n) / 100n
    case 'EUR':
      return (baseUsdCents * 92n) / 100n
    case 'VND': {
      // Convert USD cents to rounded 1,000 VND increments for realistic demo labels (250 VND per cent).
      const rawVnd = baseUsdCents * 250n
      return ((rawVnd + 500n) / 1000n) * 1000n
    }
  }
}

function buildSandboxPolicy(): SandboxSafetyPolicy {
  return {
    mode: 'ephemeral_sandbox',
    readOnlyBanner: true,
    outboundDisabled: true,
    outboundMessagingAllowed: false,
    webhookDeliveryAllowed: false,
    realPaymentsAllowed: false,
    syntheticDataOnly: true,
  }
}

function buildExpirySession(
  brand: BrandProfile,
  seed: number,
  nowMs: number,
  ttlSeconds: number,
): SandboxExpiryToken {
  const sandboxId = `sbx-${seed.toString(16).padStart(8, '0')}`
  const expiresAtMs = nowMs + ttlSeconds * 1000
  const expiresAtUnix = Math.floor(expiresAtMs / 1000)
  const checksum = fnv1a32(`${sandboxId}|${expiresAtUnix}|${brand.hostname}|outboundDisabled`).toString(16).padStart(8, '0')
  const token = `sbx_${sandboxId}_${expiresAtUnix}_${checksum}`
  const minutes = Math.round(ttlSeconds / 60)
  const bannerLabel =
    brand.locale === 'vi'
      ? `Chế độ dùng thử (dữ liệu giả lập, tắt gửi tin ra ngoài) • Hết hạn sau ${minutes} phút`
      : `Ephemeral Demo Sandbox (synthetic data, outbound messaging disabled) • Expires in ${minutes}m`

  return {
    sandboxId,
    token,
    issuedAtMs: nowMs,
    expiresAtMs,
    expiresAt: new Date(expiresAtMs).toISOString(),
    ttlSeconds,
    bannerLabel,
  }
}

export function isSandboxSessionExpired(session: SandboxExpiryToken, nowMs: number): boolean {
  return nowMs >= session.expiresAtMs
}

function makeLine(
  lineId: string,
  accountCode: LedgerAccountCode,
  debitMinor: bigint,
  creditMinor: bigint,
  memo: string,
): JournalLine {
  return {
    lineId,
    accountCode,
    accountName: LEDGER_ACCOUNT_NAMES[accountCode],
    debitMinor,
    creditMinor,
    memo,
  }
}

function makeJournalEntry(
  entryId: string,
  referenceId: string,
  postedAtMs: number,
  description: string,
  lines: readonly JournalLine[],
): JournalEntry {
  let totalDebitMinor = 0n
  let totalCreditMinor = 0n
  for (const line of lines) {
    totalDebitMinor += line.debitMinor
    totalCreditMinor += line.creditMinor
  }
  const balanced = totalDebitMinor === totalCreditMinor
  if (!balanced) {
    throw new DemoSandboxError(
      'UNBALANCED_LEDGER',
      `Journal entry ${entryId} is unbalanced (debit=${totalDebitMinor}, credit=${totalCreditMinor}).`,
    )
  }
  return {
    entryId,
    referenceId,
    postedAtMs,
    description,
    lines,
    totalDebitMinor,
    totalCreditMinor,
    balanced,
  }
}

/**
 * Generates a complete, deterministic, 100% synthetic white-label business
 * sandbox dataset in sub-100ms time with balanced BigInt double-entry journal
 * lines, staff roles, and an ephemeral expiry token.
 */
export function seedDemoSandbox(
  brand: BrandProfile,
  options: SandboxSeedOptions = {},
): SandboxDataset {
  const nowMs = options.nowMs ?? DEFAULT_SANDBOX_EPOCH_MS
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_SANDBOX_TTL_SECONDS
  const productCount = options.productCount ?? 8
  const customerCount = options.customerCount ?? 10
  const orderCount = options.orderCount ?? 12

  if (!Number.isSafeInteger(nowMs) || nowMs < 0) {
    throw new DemoSandboxError('INVALID_SEED_OPTIONS', 'nowMs must be a non-negative safe integer.')
  }
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < MIN_SANDBOX_TTL_SECONDS || ttlSeconds > MAX_SANDBOX_TTL_SECONDS) {
    throw new DemoSandboxError(
      'INVALID_SEED_OPTIONS',
      `ttlSeconds must be an integer between ${MIN_SANDBOX_TTL_SECONDS} and ${MAX_SANDBOX_TTL_SECONDS}.`,
    )
  }
  if (!Number.isInteger(productCount) || productCount < 3 || productCount > 40) {
    throw new DemoSandboxError('INVALID_SEED_OPTIONS', 'productCount must be an integer between 3 and 40.')
  }
  if (!Number.isInteger(customerCount) || customerCount < 3 || customerCount > 50) {
    throw new DemoSandboxError('INVALID_SEED_OPTIONS', 'customerCount must be an integer between 3 and 50.')
  }
  if (!Number.isInteger(orderCount) || orderCount < 3 || orderCount > 60) {
    throw new DemoSandboxError('INVALID_SEED_OPTIONS', 'orderCount must be an integer between 3 and 60.')
  }

  const seedMaterial = [
    brand.hostname,
    brand.brandName,
    brand.industry,
    brand.currency,
    brand.locale,
    options.seedSalt ?? '',
  ].join('|')
  const seed = fnv1a32(seedMaterial)
  const rng = createMulberry32(seed)
  const currencySpec = CURRENCY_SPECS[brand.currency]
  const slug = slugify(brand.brandName)

  // 1. Deterministic Synthetic Products / SKUs
  const catalog = INDUSTRY_CATALOGS[brand.industry]
  const products: SandboxProduct[] = []
  for (let i = 0; i < productCount; i += 1) {
    const tpl = catalog[i % catalog.length]!
    const variantSuffix = i >= catalog.length ? ` #${Math.floor(i / catalog.length) + 1}` : ''
    const basePrice = scaleSyntheticPrice(tpl.baseUsdCents, brand.currency)
    const variancePct = BigInt(90 + rng.nextInt(0, 20)) // 90%..110%
    const rawPrice = (basePrice * variancePct) / 100n
    const unitPriceMinor =
      brand.currency === 'VND' ? ((rawPrice + 500n) / 1000n) * 1000n : rawPrice
    const unitCostMinor = (unitPriceMinor * (BPS_DENOMINATOR - tpl.marginBps)) / BPS_DENOMINATOR

    products.push({
      id: `prod-${String(i + 1).padStart(3, '0')}`,
      sku: `${tpl.skuPrefix}-${String(101 + i).padStart(3, '0')}`,
      name: `${brand.locale === 'vi' ? tpl.nameVi : tpl.nameEn}${variantSuffix}`,
      category: brand.locale === 'vi' ? tpl.categoryVi : tpl.categoryEn,
      unitPriceMinor: unitPriceMinor > 0n ? unitPriceMinor : currencySpec.minorUnitsPerMajor,
      unitCostMinor,
      stockQty: rng.nextInt(8, 120),
      active: true,
    })
  }

  // 2. Deterministic Synthetic Customers (strict RFC 2606 .invalid email domain)
  const namePool = CUSTOMER_NAMES[brand.locale]
  const cityPool = CITIES_BY_CURRENCY[brand.currency]
  const segments: readonly CustomerSegment[] = ['vip', 'repeat', 'new']
  const spendByCustomer = new Map<string, bigint>()
  const baseCustomers: Omit<SandboxCustomer, 'lifetimeSpendMinor'>[] = []

  for (let i = 0; i < customerCount; i += 1) {
    const id = `cust-${String(i + 1).padStart(3, '0')}`
    const baseName = namePool[i % namePool.length]!
    const name = i >= namePool.length ? `${baseName} ${Math.floor(i / namePool.length) + 1}` : baseName
    spendByCustomer.set(id, 0n)
    baseCustomers.push({
      id,
      code: `CUS-${String(1001 + i)}`,
      name,
      segment: segments[i % segments.length]!,
      city: rng.pick(cityPool),
      syntheticEmail: `customer-${String(i + 1).padStart(3, '0')}@${slug}.sandbox.invalid`,
    })
  }

  // 3. Deterministic Orders & Balanced BigInt Double-Entry Journal Lines
  const orders: SandboxOrder[] = []
  const journalEntries: JournalEntry[] = []
  const statuses: readonly SandboxOrderStatus[] = ['paid', 'fulfilled', 'pending']

  let paidRevenueMinor = 0n
  let pendingReceivableMinor = 0n
  let taxPayableMinor = 0n
  let totalRecognizedRevenueMinor = 0n
  let totalRecognizedCogsMinor = 0n
  let entrySeq = 0

  for (let i = 0; i < orderCount; i += 1) {
    const orderId = `ord-${String(i + 1).padStart(4, '0')}`
    const orderNumber = `SBX-${String(202601 + i)}`
    const customer = baseCustomers[rng.nextInt(0, baseCustomers.length - 1)]!
    const status = statuses[i % statuses.length]!
    const createdAtMs = nowMs - (orderCount - i) * 3_600_000

    const lineCount = rng.nextInt(1, Math.min(3, products.length))
    const chosenIndices = new Set<number>()
    while (chosenIndices.size < lineCount) {
      chosenIndices.add(rng.nextInt(0, products.length - 1))
    }

    const orderLines: SandboxOrderLine[] = []
    let subtotalMinor = 0n
    let orderCogsMinor = 0n

    for (const prodIdx of chosenIndices) {
      const prod = products[prodIdx]!
      const qty = rng.nextInt(1, 3)
      const lineTotalMinor = prod.unitPriceMinor * BigInt(qty)
      subtotalMinor += lineTotalMinor
      orderCogsMinor += prod.unitCostMinor * BigInt(qty)
      orderLines.push({
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        qty,
        unitPriceMinor: prod.unitPriceMinor,
        lineTotalMinor,
      })
    }

    const taxMinor = (subtotalMinor * currencySpec.defaultTaxBps) / BPS_DENOMINATOR
    const totalMinor = subtotalMinor + taxMinor

    spendByCustomer.set(customer.id, (spendByCustomer.get(customer.id) ?? 0n) + totalMinor)

    orders.push({
      id: orderId,
      orderNumber,
      customerId: customer.id,
      status,
      createdAtMs,
      lines: orderLines,
      subtotalMinor,
      taxMinor,
      totalMinor,
    })

    // Revenue & tax recognition double-entry posting
    entrySeq += 1
    const saleEntryId = `je-${String(entrySeq).padStart(4, '0')}`
    const debitAccount: LedgerAccountCode = status === 'pending' ? '1200_AR' : '1000_CASH'
    const saleLines: JournalLine[] = [
      makeLine(`${saleEntryId}-1`, debitAccount, totalMinor, 0n, `Order ${orderNumber} (${status})`),
      makeLine(`${saleEntryId}-2`, '4000_REVENUE', 0n, subtotalMinor, `Order ${orderNumber} net revenue`),
    ]
    if (taxMinor > 0n) {
      saleLines.push(
        makeLine(`${saleEntryId}-3`, '2100_TAX_PAYABLE', 0n, taxMinor, `Order ${orderNumber} sales tax`),
      )
    }
    journalEntries.push(
      makeJournalEntry(
        saleEntryId,
        orderId,
        createdAtMs,
        `Order ${orderNumber} revenue posting`,
        saleLines,
      ),
    )

    taxPayableMinor += taxMinor
    if (status === 'pending') {
      pendingReceivableMinor += totalMinor
    } else {
      paidRevenueMinor += subtotalMinor
    }
    totalRecognizedRevenueMinor += subtotalMinor

    // Cost of goods / fulfillment posting for paid & fulfilled orders
    if (status !== 'pending' && orderCogsMinor > 0n) {
      entrySeq += 1
      const cogsEntryId = `je-${String(entrySeq).padStart(4, '0')}`
      journalEntries.push(
        makeJournalEntry(
          cogsEntryId,
          orderId,
          createdAtMs + 1000,
          `Order ${orderNumber} cost recognition`,
          [
            makeLine(`${cogsEntryId}-1`, '5000_COGS', orderCogsMinor, 0n, `Order ${orderNumber} direct cost`),
            makeLine(`${cogsEntryId}-2`, '1300_INVENTORY', 0n, orderCogsMinor, `Order ${orderNumber} inventory relief`),
          ],
        ),
      )
      totalRecognizedCogsMinor += orderCogsMinor
    }
  }

  const customers: SandboxCustomer[] = baseCustomers.map((c) => ({
    ...c,
    lifetimeSpendMinor: spendByCustomer.get(c.id) ?? 0n,
  }))

  // 4. Ledger Trial Balance Summary
  const ledgerSummary = summarizeSandboxLedger(journalEntries)

  // 5. Staff Roles (sandbox-scoped, zero outbound permissions)
  const staff: SandboxStaffMember[] = STAFF_ROSTER[brand.locale].map((member, idx) => ({
    id: `staff-${String(idx + 1).padStart(2, '0')}`,
    name: member.name,
    role: member.role,
    permissions: SANDBOX_ROLE_PERMISSIONS[member.role],
    syntheticHandle: `${member.role}@${slug}.sandbox.invalid`,
  }))

  const grossMarginBps =
    totalRecognizedRevenueMinor > 0n
      ? Number(((totalRecognizedRevenueMinor - totalRecognizedCogsMinor) * BPS_DENOMINATOR) / totalRecognizedRevenueMinor)
      : 0

  return {
    schemaVersion: SANDBOX_SCHEMA_VERSION,
    seed,
    brand,
    policy: buildSandboxPolicy(),
    session: buildExpirySession(brand, seed, nowMs, ttlSeconds),
    products,
    customers,
    orders,
    journalEntries,
    ledgerSummary,
    staff,
    metrics: {
      productCount: products.length,
      customerCount: customers.length,
      orderCount: orders.length,
      paidRevenueMinor,
      pendingReceivableMinor,
      taxPayableMinor,
      grossMarginBps,
    },
  }
}

export function summarizeSandboxLedger(entries: readonly JournalEntry[]): LedgerSummary {
  const trialBalance: Record<LedgerAccountCode, bigint> = {
    '1000_CASH': 0n,
    '1200_AR': 0n,
    '1300_INVENTORY': 0n,
    '2100_TAX_PAYABLE': 0n,
    '4000_REVENUE': 0n,
    '5000_COGS': 0n,
  }
  let lineCount = 0
  let totalDebitsMinor = 0n
  let totalCreditsMinor = 0n
  let allEntriesBalanced = true

  for (const entry of entries) {
    let entryDebit = 0n
    let entryCredit = 0n
    for (const line of entry.lines) {
      lineCount += 1
      entryDebit += line.debitMinor
      entryCredit += line.creditMinor
      trialBalance[line.accountCode] += line.debitMinor - line.creditMinor
    }
    if (entryDebit !== entryCredit) {
      allEntriesBalanced = false
    }
    totalDebitsMinor += entryDebit
    totalCreditsMinor += entryCredit
  }

  let trialBalanceSum = 0n
  for (const balance of Object.values(trialBalance)) {
    trialBalanceSum += balance
  }

  return {
    entryCount: entries.length,
    lineCount,
    totalDebitsMinor,
    totalCreditsMinor,
    isBalanced: allEntriesBalanced && totalDebitsMinor === totalCreditsMinor && trialBalanceSum === 0n,
    trialBalanceMinor: trialBalance,
  }
}

export function verifySandboxLedgerConservation(dataset: SandboxDataset): {
  readonly ok: boolean
  readonly totalDebitsMinor: bigint
  readonly totalCreditsMinor: bigint
  readonly trialBalanceNetMinor: bigint
  readonly unbalancedEntryIds: readonly string[]
} {
  const summary = summarizeSandboxLedger(dataset.journalEntries)
  const unbalancedEntryIds: string[] = []
  for (const entry of dataset.journalEntries) {
    let d = 0n
    let c = 0n
    for (const line of entry.lines) {
      d += line.debitMinor
      c += line.creditMinor
    }
    if (d !== c || !entry.balanced) {
      unbalancedEntryIds.push(entry.entryId)
    }
  }
  let trialBalanceNetMinor = 0n
  for (const balance of Object.values(summary.trialBalanceMinor)) {
    trialBalanceNetMinor += balance
  }
  return {
    ok:
      unbalancedEntryIds.length === 0 &&
      summary.isBalanced &&
      summary.totalDebitsMinor === summary.totalCreditsMinor &&
      trialBalanceNetMinor === 0n,
    totalDebitsMinor: summary.totalDebitsMinor,
    totalCreditsMinor: summary.totalCreditsMinor,
    trialBalanceNetMinor,
    unbalancedEntryIds,
  }
}
