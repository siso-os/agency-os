// origin: a partner's triage classifier, made to hold for any shop or agency.
// Splits staff ideas & complaints into Waiting for owner (money/price/cost, permissions/auth, external sync, data deletion,
// or unclear/empty reports) vs Team handles (safe UI/wording/filter/layout issues) vs Done/Declined.
// Preserves Vietnamese diacritics where folding causes false positives ("số lượng" quantity ≠ "lương" salary).
import { fold } from '../base/fold.ts'
import type { Snag } from '../base/model.ts'

export type RiskCode = 'money_price' | 'permissions' | 'sync' | 'delete' | 'unclear' | 'ui_copy'
export interface RiskResult { cls: 'needs_approval' | 'safe_auto'; code: RiskCode }
export type TriageQueue = 'waiting_owner' | 'team' | 'settled'

const W = (body: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`, 'u')

export function foldText(s: string): string {
  return fold(String(s))
}

const RISK_RULES: readonly [RiskCode, RegExp, RegExp][] = [
  [
    'money_price',
    W('giá\\s*(?:vốn|nhập|bán|sàn|niêm\\s*yết|sỉ|lẻ|gốc)|(?:sửa|đổi|chỉnh|cập\\s*nhật|tính|xem|hiện|lộ|thấy)\\s+(?:lại\\s+)?(?:giá|bảng\\s+giá|giá\\s+vốn|giá\\s+nhập|giá\\s+bán)|bảng\\s+giá|chính\\s+sách\\s+giá|giảm\\s+giá|chiết\\s+khấu|chi\\s+phí|phí\\s+(?:giao|ship|vận\\s+chuyển|sàn)|bảng\\s+lương|tính\\s+lương|xem\\s+lương|tiền\\s+lương|trả\\s+lương|duyệt\\s+lương|phiếu\\s+lương|lương\\s+(?:thưởng|nhân\\s+viên|tháng)|lương|tiền\\s+(?:mặt|thưởng|công|cọc)|(?:thu|chi|hoàn|chuyển|tính|số)\\s+tiền|hoa\\s+hồng|công\\s+nợ|thanh\\s+toán|doanh\\s+thu|lợi\\s+nhuận|thu\\s+chi|h[oó]a\\s+đơn|thuế|vat|ngân\\s+sách|vnd|price|pricing|discount|cost|payment|refund|invoice|margin|salary|payroll|commission|tax|budget|\\d+\\s?(?:k|tr|triệu|tỷ)|\\d{1,3}(?:[.,]\\d{3})+'),
    W('gia\\s+(?:von|nhap|ban|san|niem\\s+yet|si|le|goc)|(?:sua|doi|chinh|cap\\s+nhat|hien|lo)\\s+(?:lai\\s+)?(?:gia|bang\\s+gia|gia\\s+von|gia\\s+nhap|gia\\s+ban)|bang\\s+gia|chinh\\s+sach\\s+gia|giam\\s+gia|chiet\\s+khau|chi\\s+phi|bang\\s+luong|tinh\\s+luong|xem\\s+luong|tien\\s+luong|tra\\s+luong|duyet\\s+luong|phieu\\s+luong|luong\\s+(?:thuong|nhan\\s+vien|thang)|tien\\s+(?:mat|thuong|cong|coc)|(?:thu|chi|hoan|chuyen|tinh|so)\\s+tien|hoa\\s+hong|cong\\s+no|thanh\\s+toan|doanh\\s+thu|loi\\s+nhuan|thu\\s+chi|hoa\\s+don|thue\\s+vat|ngan\\s+sach|\\d+\\s?(?:k|tr|trieu|ty)'),
  ],
  [
    'permissions',
    W('phân\\s+quyền|mở\\s+quyền|cấp\\s+quyền|đổi\\s+quyền|full\\s+quyền|quyền\\s+(?:duyệt|xem|sửa|x[oó]a|quản\\s+trị|admin|nhân\\s+viên)|quyền|vai\\s+trò|role|roles|permission|permissions|đăng\\s+nhập|login|log\\s+in|sign\\s+in|mật\\s+khẩu|password|otp|2fa|token|auth|sso|tài\\s+khoản|xác\\s+thực|admin|owner|ceo'),
    W('phan\\s+quyen|mo\\s+quyen|cap\\s+quyen|doi\\s+quyen|full\\s+quyen|quyen\\s+(?:duyet|xem|sua|xoa|quan\\s+tri|admin|nhan\\s+vien)|vai\\s+tro|dang\\s+nhap|mat\\s+khau|tai\\s+khoan|xac\\s+thuc'),
  ],
  [
    'sync',
    W('erp|odoo|webhook|synchronize|sync\\s+(?:data|orders?|stock|prices?|inventory)|kết\\s+nối\\s+(?:erp|odoo)|đồng\\s+bộ\\s+(?:erp|odoo|dữ\\s+liệu|tồn|đơn|giá)|đồng\\s+bộ'),
    W('ket\\s+noi\\s+(?:erp|odoo)|dong\\s+bo\\s+(?:erp|odoo|du\\s+lieu|ton|don|gia)'),
  ],
  [
    'delete',
    W('x[oó]a\\s+(?:nhầm\\s+)?(?:toàn\\s+bộ\\s+)?(?:hết\\s+)?(?:đơn|dữ\\s+liệu|khách|sản\\s+phẩm|sku|tài\\s+khoản|phiếu|h[oó]a\\s+đơn|công\\s+nợ|lịch\\s+sử|bản\\s+ghi|bảng|kho|nhân\\s+viên|tất\\s+cả)|x[oó]a\\s+(?:toàn\\s+bộ|hết|sạch|vĩnh\\s+viễn|hàng\\s+loạt)|h[uủ]y\\s+(?:toàn\\s+bộ\\s+)?(?:đơn|phiếu|h[oó]a\\s+đơn|giao\\s+dịch|thanh\\s+toán)|mất\\s+dữ\\s+liệu|dữ\\s+liệu\\s+bị\\s+mất|reset\\s+dữ\\s+liệu|delete\\s+(?:all|data|orders?|customers?|records?|rows?|table|db)|drop\\s+table|truncate|wipe\\s+data'),
    W('xoa\\s+(?:nham\\s+)?(?:toan\\s+bo\\s+)?(?:het\\s+)?(?:don|du\\s+lieu|khach|san\\s+pham|sku|tai\\s+khoan|phieu|hoa\\s+don|cong\\s+no|lich\\s+su|ban\\s+ghi|bang|kho|nhan\\s+vien|tat\\s+ca)|xoa\\s+(?:toan\\s+bo|het|sach|vinh\\s+vien|hang\\s+loat)|huy\\s+(?:toan\\s+bo\\s+)?(?:don|phieu|hoa\\s+don|giao\\s+dich|thanh\\s+toan)|mat\\s+du\\s+lieu|du\\s+lieu\\s+bi\\s+mat|reset\\s+du\\s+lieu'),
  ],
]

const SAFE_DIACRITIC = W('trống|giỏ\\s+trống|giỏ\\s+hàng|bị\\s+lệch|bị\\s+cắt|bị\\s+che|bị\\s+tràn|bị\\s+vỡ|bị\\s+đơ|bị\\s+treo')
const SAFE_CUE = /\b(?:nut|button|man hinh|trang|giao dien|ui|chu|font|co chu|mau|icon|bieu tuong|loc|bo loc|filter|tim kiem|search|sap xep|sort|bo cuc|layout|canh|lech|tran|cat|che|cuon|scroll|hien thi|hien|tieu de|nhan|label|placeholder|cot|bang|tab|menu|popup|hop thoai|dich|chinh ta|typo|wording|noi dung|mobile|dien thoai|di dong|loi|bug|chua dung duoc|khong bam duoc|bam khong duoc|khong an duoc|khong chay|khong hoat dong|khong hien|khong thay|khong tai duoc|kho lam|gio trong|gio hang|empty cart)\b/u

/** Classifies a staff report: risky or unclear/empty reports wait for owner; clear UI/copy reports go straight to the team. */
export function classifyReport(text: string | null | undefined): RiskResult {
  const raw = String(text ?? '').normalize('NFC').toLowerCase().trim()
  if (!raw) return { cls: 'needs_approval', code: 'unclear' }
  const folded = foldText(raw)
  for (const [code, re, reFold] of RISK_RULES) {
    if (re.test(raw) || reFold.test(folded)) return { cls: 'needs_approval', code }
  }
  if (SAFE_DIACRITIC.test(raw) || SAFE_CUE.test(folded)) return { cls: 'safe_auto', code: 'ui_copy' }
  return { cls: 'needs_approval', code: 'unclear' }
}

/** Routes any snag/report to one of the 3 desk queues. */
export function queueOf(snag: Pick<Snag, 'how' | 'words' | 'state' | 'decision'>): TriageQueue {
  if (snag.state === 'done' || snag.state === 'no' || snag.decision?.choice === 'decline') return 'settled'
  if (snag.decision?.choice === 'approve') return 'team'
  if (snag.how !== 'said') return 'team'
  return classifyReport(snag.words).cls === 'safe_auto' ? 'team' : 'waiting_owner'
}

export function queueCounts(snags: readonly Snag[]): Record<TriageQueue, number> {
  const out: Record<TriageQueue, number> = { waiting_owner: 0, team: 0, settled: 0 }
  for (const s of snags) out[queueOf(s)] += 1
  return out
}

const DAY_MS = 24 * 3_600_000
const WEEK_MS = 7 * DAY_MS

/** PII-free weekly summary: counts + top 3 reported screens only (zero sender names or report words). */
export interface WeeklySummary {
  received: number
  fixed: number
  inTeam: number
  waitingOwner: number
  oldestWaitingDays: number | null
  topScreens: { screen: string; count: number }[]
}

export function weeklySummary(snags: readonly Snag[], now = Date.now()): WeeklySummary {
  const since = now - WEEK_MS
  const counts = queueCounts(snags)
  const fresh = snags.filter((s) => s.at >= since)
  const screens = new Map<string, number>()
  for (const s of fresh) {
    const key = (s.title || s.page || '#/').trim()
    screens.set(key, (screens.get(key) ?? 0) + 1)
  }
  let oldest: number | null = null
  for (const s of snags) {
    if (queueOf(s) === 'waiting_owner') oldest = oldest === null ? s.at : Math.min(oldest, s.at)
  }
  return {
    received: fresh.length,
    fixed: snags.filter((s) => s.state === 'done' && (s.settled ?? 0) >= since).length,
    inTeam: counts.team,
    waitingOwner: counts.waiting_owner,
    oldestWaitingDays: oldest === null ? null : Math.max(0, Math.floor((now - oldest) / DAY_MS)),
    topScreens: [...screens.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 3)
      .map(([screen, count]) => ({ screen, count })),
  }
}

/** Stale-triage watchdog: reports aged 24h..7d with zero activity, ONLY when nothing at all was triaged in the last 24h. */
export function staleTriageCount(snags: readonly Snag[], now = Date.now()): number {
  const dayAgo = now - DAY_MS
  const weekAgo = now - WEEK_MS
  const anyRecentTriage = snags.some((s) => (s.decision && s.decision.at > dayAgo) || (s.settled && s.settled > dayAgo))
  if (anyRecentTriage) return 0
  return snags.filter((s) => s.how === 'said' && s.state === 'new' && !s.decision && !s.job && s.at < dayAgo && s.at > weekAgo).length
}
