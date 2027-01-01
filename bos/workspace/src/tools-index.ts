// origin: siso build. Bilingual, accent-folded, permission-gated tools index for unified ⌘K search.
// Maps plain-language English & Vietnamese tasks/synonyms straight to nested settings tabs, panels, and operational tools.
import { isOwner } from './base/line.ts'
import type { Person } from './base/model.ts'
import { fold } from './base/fold.ts'

export interface ToolEntry {
  id: string
  /** Owning module id — tool is shown ONLY when this module is open to the signed-in person. */
  module: string
  /** Hash address to open (e.g. '#/settings/roles' or '#/goods/prices'). */
  href: string
  /** Optional target panel/tab marker so deeper tools break ties above parent screens. */
  panel?: string
  label: readonly [en: string, vi: string]
  description: readonly [en: string, vi: string]
  synonyms: readonly string[]
  ownerOnly?: boolean
}

export const TOOLS: readonly ToolEntry[] = [
  { id: 'tool-roles', module: 'settings', href: '#/settings/roles', panel: 'roles', ownerOnly: true, label: ['Roles & permissions', 'Vai trò và phân quyền'], description: ['Who sees what and daily menus per job', 'Ai thấy gì và menu hàng ngày theo công việc'], synonyms: ['roles', 'permissions', 'access', 'rights', 'daily menu', 'vai tro', 'phan quyen', 'quyen han', 'menu hang ngay'] },
  { id: 'tool-look', module: 'settings', href: '#/settings/look', panel: 'look', label: ['Look, theme & brand', 'Màu sắc, nền và thương hiệu'], description: ['Logo, colours, light/dark mode and spacing', 'Logo, màu sắc, chế độ sáng/tối và độ thoáng'], synonyms: ['theme', 'dark mode', 'light mode', 'brand', 'logo', 'colours', 'colors', 'appearance', 'mau sac', 'giao dien', 'man hinh toi', 'thuong hieu'] },
  { id: 'tool-phone', module: 'settings', href: '#/settings/phone', panel: 'phone', label: ['Phone app & notifications', 'Ứng dụng điện thoại và thông báo'], description: ['Sign in on a phone and push alerts', 'Đăng nhập điện thoại và bật thông báo'], synonyms: ['mobile', 'phone', 'pwa', 'push', 'notifications', 'dien thoai', 'thong bao'] },
  { id: 'tool-signin', module: 'settings', href: '#/settings/here', panel: 'here', label: ['Password & two-step sign-in', 'Mật khẩu và xác thực 2 bước'], description: ['Change password, 2FA codes and active sessions', 'Đổi mật khẩu, mã 2FA và phiên đăng nhập'], synonyms: ['password', '2fa', 'two step', 'security', 'sessions', 'login', 'mat khau', 'bao mat', 'buoc hai', 'dang nhap'] },
  { id: 'tool-blocks', module: 'settings', href: '#/settings/places', panel: 'places', ownerOnly: true, label: ['Switch modules on or off', 'Bật hoặc tắt phân hệ'], description: ['Enable or hide workspace modules without losing data', 'Bật tắt các phân hệ mà không mất dữ liệu'], synonyms: ['modules', 'blocks', 'features', 'turn on', 'switch off', 'phan he', 'tinh nang', 'bat tat'] },
  { id: 'tool-goods-prices', module: 'goods', href: '#/goods/prices', panel: 'prices', label: ['Product prices & rules', 'Giá bán và quy tắc giá'], description: ['Price lists, margins and channel pricing', 'Bảng giá, biên lợi nhuận và giá theo kênh'], synonyms: ['prices', 'pricing', 'price list', 'margin', 'cost', 'bang gia', 'gia ban', 'loi nhuan', 'chinh gia'] },
  { id: 'tool-goods-many', module: 'goods', href: '#/goods/many', panel: 'many', label: ['Bulk edit products', 'Điền nhanh nhiều sản phẩm'], description: ['Fill missing fields or paste from a spreadsheet', 'Điền hàng loạt thông tin thiếu hoặc dán từ Excel'], synonyms: ['bulk edit', 'spreadsheet', 'excel', 'paste', 'missing fields', 'dien nhanh', 'hang loat', 'nhap excel'] },
  { id: 'tool-goods-tags', module: 'goods', href: '#/goods/tags', panel: 'tags', label: ['Shelf tags & price labels', 'Tem giá và nhãn kệ'], description: ['Print barcode labels and shelf price tags', 'In tem mã vạch và bảng giá kệ'], synonyms: ['labels', 'tags', 'barcode', 'print labels', 'shelf tags', 'in tem', 'ma vach', 'nhan ke', 'tem gia'] },
  { id: 'tool-goods-left', module: 'goods', href: '#/goods/left', panel: 'left', label: ['Stock levels & low stock', 'Tồn kho và hàng sắp hết'], description: ['Check what is running low or out of stock', 'Kiểm tra hàng sắp hết hoặc hết hàng'], synonyms: ['stock', 'inventory', 'low stock', 'out of stock', 'warehouse', 'ton kho', 'kiem kho', 'het hang', 'sap het'] },
  { id: 'tool-goods-scan', module: 'goods', href: '#/goods/scan', panel: 'scan', label: ['Stock count by scan', 'Kiểm kho bằng quét mã'], description: ['Count stock with a barcode scanner or phone camera', 'Kiểm đếm hàng bằng máy quét hoặc camera'], synonyms: ['stock count', 'cycle count', 'audit', 'barcode scan', 'kiem ke', 'quet ma', 'kiem kho'] },
  { id: 'tool-orders-bills', module: 'orders', href: '#/orders/bills', panel: 'bills', label: ['Sales bills & unpaid orders', 'Hoá đơn bán và đơn còn nợ'], description: ['Every order bill and what customers still owe', 'Tất cả hoá đơn bán và công nợ khách'], synonyms: ['invoices', 'bills', 'unpaid', 'owing', 'receivables', 'hoa don', 'cong no', 'chua tra'] },
  { id: 'tool-orders-quotes', module: 'orders', href: '#/orders/quotes', panel: 'quotes', label: ['Customer quotes', 'Báo giá khách hàng'], description: ['Draft and sent quotes waiting for agreement', 'Báo giá nháp và đã gửi chờ khách chốt'], synonyms: ['quotes', 'estimates', 'proposals', 'bao gia', 'du toan'] },
  { id: 'tool-customers-asks', module: 'customers', href: '#/customers/asks', panel: 'asks', label: ['Customer requests & quotes', 'Yêu cầu và báo giá khách'], description: ['Follow up on open customer inquiries', 'Theo dõi yêu cầu báo giá đang chờ'], synonyms: ['inquiries', 'leads', 'customer quotes', 'yeu cau', 'khach hoi'] },
  { id: 'tool-buying', module: 'buying', href: '#/buying', label: ['Purchasing & supplier receipts', 'Nhập hàng và phiếu mua'], description: ['Purchase orders, supplier bills and incoming stock', 'Đơn mua hàng, hoá đơn nhà cung cấp và nhập kho'], synonyms: ['purchase', 'purchasing', 'po', 'supplier', 'receiving', 'nhap hang', 'mua hang', 'nha cung cap', 'phieu nhap'] },
  { id: 'tool-money-bank', module: 'bank', href: '#/bank', label: ['Bank reconciliation', 'Đối soát ngân hàng'], description: ['Match bank statements with bills and payments', 'Khớp sao kê ngân hàng với hoá đơn và thanh toán'], synonyms: ['bank', 'statement', 'reconcile', 'reconciliation', 'ngan hang', 'sao ke', 'doi soat'] },
  { id: 'tool-people-chart', module: 'people', href: '#/people/chart', panel: 'chart', label: ['Team org chart', 'Sơ đồ tổ chức'], description: ['See who reports to whom across teams', 'Xem cơ cấu báo cáo giữa các nhóm'], synonyms: ['org chart', 'hierarchy', 'managers', 'team', 'so do', 'to chuc', 'nhan su'] },
]

/** Filter the tool catalog strictly to modules the person can open (and owner-only gates). */
export function toolsFor(allowedModules: ReadonlySet<string>, me: Person | undefined): ToolEntry[] {
  const owner = isOwner(me)
  return TOOLS.filter((tool) => allowedModules.has(tool.module) && (!tool.ownerOnly || owner))
}

/** Score and rank tools using accent-folded AND token semantics:
 *  exact word in label +13, prefix in label +10, prefix in synonym +6, substring +2,
 *  full phrase in synonym +15, full phrase in label +8. Ties break in favour of deeper tool panels. */
export function scoreTools(tools: readonly ToolEntry[], query: string, lang: 'en' | 'vi'): (ToolEntry & { score: number })[] {
  const phrase = fold(query).trim()
  const tokens = phrase.split(/\s+/).filter(Boolean)
  const idx = lang === 'vi' ? 1 : 0, other = lang === 'vi' ? 0 : 1
  if (!tokens.length) return tools.map((tool) => ({ ...tool, score: 0 }))

  const scored: (ToolEntry & { score: number })[] = []
  for (const tool of tools) {
    const labelText = fold(tool.label[idx])
    const otherLabel = fold(tool.label[other])
    const descText = fold(`${tool.description[idx]} ${tool.description[other]}`)
    const synTexts = tool.synonyms.map(fold)
    const labelWords = `${labelText} ${otherLabel}`.split(/\s+/).filter(Boolean)
    const synWords = synTexts.flatMap((s) => s.split(/\s+/).filter(Boolean))
    const allText = `${labelText} ${otherLabel} ${descText} ${synTexts.join(' ')}`

    // AND semantics: every token must match somewhere.
    if (!tokens.every((tok) => allText.includes(tok))) continue

    let score = 0
    if (synTexts.some((s) => s.includes(phrase))) score += 15
    if (labelText.includes(phrase) || otherLabel.includes(phrase)) score += 8
    for (const tok of tokens) {
      if (labelWords.some((w) => w === tok)) score += 13
      else if (labelWords.some((w) => w.startsWith(tok))) score += 10
      else if (synWords.some((w) => w.startsWith(tok))) score += 6
      else score += 2
    }
    scored.push({ ...tool, score })
  }

  return scored.sort((a, z) => z.score - a.score || Number(!!z.panel) - Number(!!a.panel) || a.label[idx].localeCompare(z.label[idx]))
}
