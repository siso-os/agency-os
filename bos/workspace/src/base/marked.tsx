// origin: siso build. What a place goes by: the block's own drawn mark, one idea and one mark wherever it stands (the menu, the wall, the finder, a
// notice, the head of its page). The marks come after the first page; until then, and for a place nobody drew one for, its line icon stands there.
import { use, useSyncExternalStore, type ReactNode } from 'react'
import { ModulesContext } from '../modules.tsx'
import type { MarkName } from '@siso-blocks/bos/marks'
import type { CrewRole } from '@siso-blocks/bos/crew'
import { drawnMarks, onMarks } from './marks-late.ts'
import { usePath } from './words.ts'

const useMarks = () => useSyncExternalStore(onMarks, drawnMarks, () => undefined)

export function Marked({ id, icon, size = 20, still, quiet }: { id: string; /** Stands there until the mark has come, and where there is none. */ icon: ReactNode; size?: number; still?: boolean; quiet?: boolean }) {
  const drawn = useMarks()
  return drawn?.isMark(id) ? <drawn.BlockMark name={id} size={size} still={still} quiet={quiet} /> : icon
}
/** The mark of the place an address of ours leads to (`#/orders/12`), beside a line that goes there. */
export function MarkOf({ href, size = 18, quiet }: { href: string; size?: number; quiet?: boolean }) {
  const id = href.split('/')[1], here = use(ModulesContext).find((one) => one.id === id)
  return here ? <Marked id={here.mark ?? here.id} icon={null} size={size} quiet={quiet} /> : null
}
/** What somebody does, by the icon their role or their agent goes by: the drawn mark that says the same. */
const ROLE: Record<string, MarkName> = {
  Crown: 'roleOwner', Shield: 'roleOwner', ShieldCheck: 'roleOwner', Receipt: 'roleAccounts', Calculator: 'roleAccounts', Banknote: 'roleAccounts', Coins: 'roleAccounts', Landmark: 'roleAccounts',
  ShoppingBag: 'roleSales', Handshake: 'roleSales', TrendingUp: 'roleSales', BellRing: 'roleDesk', MessageCircle: 'roleDesk', Inbox: 'roleDesk', Headset: 'roleDesk', Phone: 'roleDesk',
  Boxes: 'roleWarehouse', Warehouse: 'roleWarehouse', Package: 'roleWarehouse', Truck: 'roleWarehouse', Compass: 'firstTour', BookOpen: 'ways',
}
export const roleMark = (icon: string): MarkName | undefined => ROLE[icon]
/** Which drawn character stands for a role or agent icon, with a steady fallback by kind of work. */
const ROLE_CREW: Record<string, CrewRole> = {
  Crown: 'deputy', Shield: 'deputy', ShieldCheck: 'deputy',
  Receipt: 'bookkeeper', Calculator: 'bookkeeper', Banknote: 'bookkeeper', Coins: 'bookkeeper', Landmark: 'bookkeeper',
  ShoppingBag: 'seller', Handshake: 'seller', TrendingUp: 'seller', Tag: 'seller',
  ShoppingCart: 'buyer', Boxes: 'stock', Warehouse: 'stock', Package: 'stock', Truck: 'dispatcher',
  BellRing: 'support', MessageCircle: 'support', Inbox: 'support', Headset: 'support', Phone: 'support',
  Compass: 'scout', Search: 'researcher', Globe: 'researcher',
  BookOpen: 'writer', PenLine: 'writer', Feather: 'writer', FileText: 'writer',
  Megaphone: 'marketer', Sparkles: 'marketer', Share2: 'marketer',
  Calendar: 'planner', CalendarDays: 'planner', Clock: 'planner',
  Target: 'coach', Award: 'coach', Trophy: 'coach',
  Video: 'producer', Radio: 'producer', Mic: 'producer', Clapperboard: 'producer',
  CheckCircle: 'checker', ClipboardCheck: 'checker', BadgeCheck: 'checker',
  Wallet: 'cashier', CreditCard: 'cashier', Store: 'cashier',
}
const WORK_CREW: [RegExp, CrewRole][] = [
  [/bill|invoice|bank|book|ledger|tax|debt|pay|hoá đơn|kế toán|ngân hàng|nợ/, 'bookkeeper'],
  [/stock|shel|warehouse|invent|kho|hàng tồn/, 'stock'],
  [/buy|purchas|supplier|procure|thu mua|nhập hàng/, 'buyer'],
  [/order|sale|deal|shop|đơn|bán hàng/, 'seller'],
  [/deliver|ship|van|route|dispatch|giao hàng|vận chuyển/, 'dispatcher'],
  [/market|ad\b|advert|campaign|post|quảng cáo|tiếp thị/, 'marketer'],
  [/plan|calendar|shift|schedule|rota|lịch|ca làm/, 'planner'],
  [/writ|translat|draft|copy|doc|note|viết|dịch|mô tả/, 'writer'],
  [/answer|support|customer|call|reply|inbox|khách|trả lời|hỗ trợ/, 'support'],
  [/check|quality|audit|inspect|kiểm tra|chất lượng/, 'checker'],
  [/research|find|read|sum|search|tìm|nghiên cứu|tổng hợp/, 'researcher'],
  [/live|video|stream|studio|show|film|phát trực tiếp|quay/, 'producer'],
  [/cash|till|counter|thu ngân|quầy/, 'cashier'],
  [/coach|goal|win|train|mục tiêu|huấn luyện/, 'coach'],
  [/owner|deputy|boss|right hand|chủ tiệm|trợ lý riêng/, 'deputy'],
]
export const crewRoleOf = (icon?: string, work?: string): CrewRole => {
  if (icon && ROLE_CREW[icon]) return ROLE_CREW[icon]
  if (work) { const hit = WORK_CREW.find(([re]) => re.test(work.toLowerCase())); if (hit) return hit[1] }
  return 'scout'
}
/** The same place, wearing its mark. `mark`: the name of the one it goes by, where that is not its own. */
export const wearing = <M extends { id: string; mark?: string; icon: ReactNode }>(one: M): M => ({ ...one, icon: <Marked id={one.mark ?? one.id} icon={one.icon} /> })
