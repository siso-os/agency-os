// origin: siso build. Single declarative specification for daily shop agent jobs.
// One data schema (`ShopJobSpec`) drives scheduling, rights, silence, AI limits,
// and the plain-Vietnamese owner controls in `agents/agents.tsx` — no second engine.
import type { Lang } from '../base/kind.ts'

export const SHOP_JOB_IDS = [
  'product_facts',
  'product_data',
  'supplier_files',
  'orders_watch',
  'money_watch',
  'marketing_draft',
  'owner_morning',
] as const

export type ShopJobId = (typeof SHOP_JOB_IDS)[number]
export type ShopJobMode = 'look' | 'propose' | 'auto'
export type ShopAudience = 'owner' | 'deputy' | 'accountant' | 'sales' | 'marketing' | 'cost_viewers'
export type ShopSeverity = 1 | 2 | 3

export interface ShopJobThresholds {
  /** Unanswered web order wait time before flagging, in hours. */
  unansweredHours?: number
  /** Supplier price jump threshold in percent. */
  priceJumpPct?: number
  /** Days ahead for supplier bills due this week. */
  billsDueDays?: number
  /** Maximum lines shown on the owner's morning card on phone. */
  morningMaxLines?: number
  /** Maximum autonomous drafts per day (e.g. marketing). */
  dailyDraftCap?: number
}

export interface ShopJobSpec {
  id: ShopJobId
  title: Record<Lang, string>
  /** Plain description of what the job checks and writes. */
  description: Record<Lang, string>
  /** Minutes after midnight in the house's timezone (`zoneOf`). */
  at: number
  /** Read-only source kinds inspected by this job. */
  reads: string[]
  /** What the job is allowed to do without asking (reversible only, never price/send/publish). */
  autoDoes: Record<Lang, string>
  /** What requires a person's yes (`Deed` with `state: 'asks'`). */
  asks: Record<Lang, string>
  /** Target roles; each recipient still sees only what their own permissions allow. */
  audience: ShopAudience[]
  /** How duplicate alerts stay quiet until conditions worsen. */
  quietRule: Record<Lang, string>
  enabled: boolean
  mode: ShopJobMode
  /** May invoke the shop's configured AI key (always under `agents/purse.ts`). */
  useAi: boolean
  /** Hard privacy fence: financial facts must never leave the server to outside AI. */
  forbidOutsideAi: boolean
  thresholds?: ShopJobThresholds
}

export interface ShopAlertState {
  key: string
  job: ShopJobId
  to: string
  count: number
  severity: ShopSeverity
  seenAt: number
  day: string
}

export interface ShopJobRunState {
  at: number
  /** Last time this job finished without error (`status !== 'error'`). Never overwritten on failure. */
  lastWorkAt?: number
  /** Timestamp of the latest error, cleared once a subsequent run finishes cleanly. */
  lastErrorAt?: number
  day: string
  status: 'ok' | 'quiet' | 'no_key' | 'over_budget' | 'error'
  note?: string
  cards?: number
  proposals?: number
  autoDeeds?: number
  found?: number
}

export interface ShopJobsConfig {
  /** Per-job overrides merged onto `DEFAULT_SHOP_JOBS`. */
  overrides?: Partial<Record<ShopJobId, Partial<Pick<ShopJobSpec, 'enabled' | 'mode' | 'at' | 'useAi' | 'thresholds'>>>>
  /** Silence ledger keyed by `<job>|<to>|<fingerprint>` (Alertmanager-style). */
  seen?: Record<string, ShopAlertState>
  /** Last run status per job for the owner UI. */
  runs?: Partial<Record<ShopJobId, ShopJobRunState>>
  /** Daily card counter by YYYY-MM-DD for noise measurement. */
  dailyCards?: Record<string, number>
}

export const DEFAULT_SHOP_JOBS: readonly ShopJobSpec[] = [
  {
    id: 'product_facts',
    title: { en: 'Fill in empty product facts at night', vi: 'Tự điền thông tin sản phẩm còn trống' },
    description: {
      en: 'Unit, colour, material, size, origin, barcode: from matched supplier lists and your own web shop.',
      vi: 'Đơn vị, màu, chất liệu, kích thước, xuất xứ, mã vạch: lấy từ bảng của nhà cung cấp đã khớp và cửa hàng web của bạn.',
    },
    at: 4 * 60,
    reads: ['supply', 'pair', 'row'],
    autoDoes: {
      en: 'Fills empty cells only, where every source says the same. Never a price, never over what is there.',
      vi: 'Chỉ điền ô còn trống, khi mọi nguồn nói giống nhau. Không đụng đến giá, không ghi đè.',
    },
    asks: {
      en: 'One press under Bulk changes takes a night back, and switches this off.',
      vi: 'Một chạm trong Thay đổi hàng loạt để hoàn tác cả đêm, và công việc này tự tắt.',
    },
    audience: ['owner'],
    quietRule: {
      en: 'One card after a night that filled something.',
      vi: 'Một thẻ sau mỗi đêm có điền thông tin.',
    },
    // An owner switches it on: it writes into products, which the other jobs never do.
    enabled: false,
    mode: 'auto',
    useAi: false,
    forbidOutsideAi: true,
  },
  {
    id: 'product_data',
    title: { en: 'Product data check', vi: 'Kiểm tra dữ liệu sản phẩm' },
    description: {
      en: 'Missing photo, category, cost, price under cost, and look-alike products.',
      vi: 'Thiếu ảnh, thiếu danh mục, thiếu giá vốn, giá bán thấp hơn giá vốn, sản phẩm giống nhau.',
    },
    at: 5 * 60 + 30,
    reads: ['table', 'row', 'batch'],
    autoDoes: {
      en: 'Only reads and groups issues into one card per person.',
      vi: 'Chỉ đọc và gom lỗi thành một thẻ cho mỗi người.',
    },
    asks: {
      en: 'Opens the filtered bulk list so staff fix items themselves. Never changes prices.',
      vi: 'Mở đúng danh sách lọc để sửa hàng loạt. Không bao giờ tự đổi giá.',
    },
    audience: ['sales', 'cost_viewers', 'owner'],
    quietRule: {
      en: 'Told once per issue group; repeats only if count or severity worsens.',
      vi: 'Chỉ báo một lần cho mỗi nhóm lỗi; chỉ nhắc lại khi số lượng hoặc mức độ tăng.',
    },
    enabled: true,
    mode: 'look',
    useAi: false,
    forbidOutsideAi: false,
  },
  {
    id: 'supplier_files',
    title: { en: 'Supplier files review', vi: 'Rà soát bảng giá nhà cung cấp' },
    description: {
      en: 'Price jumps, new items, items gone from stock, and unmatched supplier codes.',
      vi: 'Giá nhập tăng mạnh, hàng mới, hàng hết bên cung cấp, mã chưa khớp.',
    },
    at: 5 * 60 + 45,
    reads: ['supply', 'pair', 'night', 'row'],
    autoDoes: {
      en: 'Groups findings and stages exact match proposals without touching prices.',
      vi: 'Gom thay đổi và soạn đề xuất khớp mã chắc chắn; không tự sửa giá.',
    },
    asks: {
      en: 'Asks deputies to approve exact code matches in bulk.',
      vi: 'Gửi phó quản lý duyệt hàng loạt các đề xuất khớp mã.',
    },
    audience: ['deputy', 'owner'],
    quietRule: {
      en: 'One card per deputy; silent until a new change or higher count appears.',
      vi: 'Mỗi phó quản lý một thẻ; im lặng cho đến khi có thay đổi mới hoặc tăng thêm.',
    },
    enabled: true,
    mode: 'look',
    useAi: false,
    forbidOutsideAi: false,
    thresholds: { priceJumpPct: 10 },
  },
  {
    id: 'orders_watch',
    title: { en: 'Orders watch', vi: 'Theo dõi đơn hàng' },
    description: {
      en: 'Unanswered web orders, late deliveries, sold not paid, and sold without cost.',
      vi: 'Đơn web chưa phản hồi, giao trễ, đã giao chưa thu tiền, đã bán chưa có giá vốn.',
    },
    at: 8 * 60,
    reads: ['order', 'payment', 'bill', 'row'],
    autoDoes: {
      en: 'Only reads orders and flags stuck ones; never messages customers.',
      vi: 'Chỉ kiểm tra đơn và báo đơn kẹt; không bao giờ tự nhắn khách.',
    },
    asks: {
      en: 'Person follows up or enters missing cost.',
      vi: 'Người phụ trách xử lý đơn hoặc bổ sung giá vốn.',
    },
    audience: ['sales', 'deputy', 'owner'],
    quietRule: {
      en: 'One card per person; repeats only if stuck order count rises.',
      vi: 'Mỗi người một thẻ; chỉ nhắc lại khi số đơn tồn tăng thêm.',
    },
    enabled: true,
    mode: 'look',
    useAi: false,
    forbidOutsideAi: false,
    thresholds: { unansweredHours: 4 },
  },
  {
    id: 'money_watch',
    title: { en: 'Money & debts watch', vi: 'Theo dõi công nợ và tiền' },
    description: {
      en: 'Overdue customer debts, unmatched payments, and supplier bills due this week.',
      vi: 'Khách nợ quá hạn, khoản thu chưa khớp, hoá đơn phải trả trong tuần.',
    },
    at: 7 * 60,
    reads: ['bill', 'payment', 'order', 'openingDebt', 'entry', 'odd'],
    autoDoes: {
      en: 'Read-only local rules. Financial facts never leave the server.',
      vi: 'Chỉ chạy luật nội bộ. Số liệu tiền không bao giờ gửi ra AI bên ngoài.',
    },
    asks: {
      en: 'Owner and accountant review and reconcile manually.',
      vi: 'Chủ và kế toán kiểm tra, đối soát thủ công.',
    },
    audience: ['owner', 'accountant'],
    quietRule: {
      en: 'Owner and accountant only; silent until overdue or unmatched count grows.',
      vi: 'Chỉ gửi chủ và kế toán; im lặng cho đến khi số khoản tăng thêm.',
    },
    enabled: true,
    mode: 'look',
    useAi: false,
    forbidOutsideAi: true,
    thresholds: { billsDueDays: 7 },
  },
  {
    id: 'marketing_draft',
    title: { en: 'Daily product article draft', vi: 'Soạn bài sản phẩm mỗi ngày' },
    description: {
      en: 'In-stock products missing articles: drafts one post per day for the channel lacking most.',
      vi: 'Hàng còn kho chưa có bài: soạn mỗi ngày một bản nháp cho kênh thiếu nhiều nhất.',
    },
    at: 9 * 60,
    reads: ['table', 'row', 'copy', 'file'],
    autoDoes: {
      en: 'Prepares one draft from public product facts only; never publishes.',
      vi: 'Soạn một bản nháp từ thông tin công khai; không bao giờ tự đăng.',
    },
    asks: {
      en: 'Marketing or owner reviews and publishes.',
      vi: 'Nhân viên nội dung hoặc chủ duyệt trước khi đăng.',
    },
    audience: ['marketing', 'owner'],
    quietRule: {
      en: 'At most one draft proposal per day; quiet when every in-stock item has copy.',
      vi: 'Tối đa một bản nháp mỗi ngày; im lặng khi mọi hàng còn kho đã có bài.',
    },
    enabled: true,
    mode: 'look',
    useAi: false,
    forbidOutsideAi: false,
    thresholds: { dailyDraftCap: 1 },
  },
  {
    id: 'owner_morning',
    title: { en: "Owner's morning phone brief", vi: 'Bản tin sáng cho chủ' },
    description: {
      en: 'At most five lines on phone: only what needs the owner, plus yesterday auto actions with undo.',
      vi: 'Tối đa 5 dòng trên điện thoại: chỉ việc cần chủ và việc trợ lý đã tự làm hôm qua kèm nút hoàn tác.',
    },
    at: 7 * 60 + 30,
    reads: ['notice', 'deed', 'order', 'bill'],
    autoDoes: {
      en: 'Shows nothing when nothing needs the owner.',
      vi: 'Không có việc cần thì hoàn toàn im lặng.',
    },
    asks: {
      en: 'One tap to open an item or undo yesterday actions.',
      vi: 'Một chạm để mở việc cần xử lý hoặc hoàn tác việc hôm qua.',
    },
    audience: ['owner'],
    quietRule: {
      en: 'Nothing to say = renders nothing.',
      vi: 'Không có gì cần nói = không hiện.',
    },
    enabled: true,
    mode: 'look',
    useAi: false,
    forbidOutsideAi: true,
    thresholds: { morningMaxLines: 5 },
  },
]

const VALID_MODES = new Set<ShopJobMode>(['look', 'propose', 'auto'])

/** Resolve effective job specs by merging owner overrides onto defaults safely. */
export function resolveShopJobs(config?: ShopJobsConfig): ShopJobSpec[] {
  const overrides = config?.overrides ?? {}
  return DEFAULT_SHOP_JOBS.map((base) => {
    const patch = overrides[base.id]
    if (!patch) return base
    const mode = patch.mode && VALID_MODES.has(patch.mode) ? patch.mode : base.mode
    // Never allow `forbidOutsideAi` jobs to turn on AI, and never auto-switch look-only jobs to auto writes.
    const useAi = base.forbidOutsideAi ? false : typeof patch.useAi === 'boolean' ? patch.useAi : base.useAi
    const at = typeof patch.at === 'number' && Number.isFinite(patch.at) && patch.at >= 0 && patch.at < 24 * 60 ? Math.floor(patch.at) : base.at
    const enabled = typeof patch.enabled === 'boolean' ? patch.enabled : base.enabled
    const thresholds = patch.thresholds ? { ...base.thresholds, ...patch.thresholds } : base.thresholds
    return { ...base, enabled, mode, at, useAi, thresholds }
  })
}

export function jobSpecOf(config: ShopJobsConfig | undefined, id: ShopJobId): ShopJobSpec {
  return resolveShopJobs(config).find((one) => one.id === id)!
}

/** Update one job override without clobbering sibling overrides or ledger state. */
export function patchShopJob(
  config: ShopJobsConfig | undefined,
  id: ShopJobId,
  patch: Partial<Pick<ShopJobSpec, 'enabled' | 'mode' | 'at' | 'useAi' | 'thresholds'>>,
): ShopJobsConfig {
  const base = DEFAULT_SHOP_JOBS.find((one) => one.id === id)!
  const cur = config?.overrides?.[id] ?? {}
  const next: Partial<Pick<ShopJobSpec, 'enabled' | 'mode' | 'at' | 'useAi' | 'thresholds'>> = { ...cur, ...patch }
  if (base.forbidOutsideAi) next.useAi = false
  if (patch.thresholds) next.thresholds = { ...cur.thresholds, ...patch.thresholds }
  return {
    ...config,
    overrides: {
      ...(config?.overrides ?? {}),
      [id]: next,
    },
  }
}

export const formatClock = (minutes: number): string => {
  const safe = Math.max(0, Math.min(24 * 60 - 1, Math.floor(minutes)))
  const hh = String(Math.floor(safe / 60)).padStart(2, '0')
  const mm = String(safe % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

export const parseClock = (hhmm: string): number | undefined => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!m) return undefined
  const h = Number(m[1]), min = Number(m[2])
  if (h < 0 || h > 23 || min < 0 || min > 59) return undefined
  return h * 60 + min
}
