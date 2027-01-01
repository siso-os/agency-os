// origin: siso build. Per-position "Tuần đầu của bạn" (3 to 5 real tasks, ticked by real use, hidden when finished) and owner's one-line stuck note.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import type { Person } from '../base/model.ts'

export interface WeekTask {
  id: string
  moduleId: string
  label: string
  href: string
  done: boolean
}

export interface StuckEntry {
  person: Person
  task: WeekTask
}

/** 24 hours with no further progress on unfinished first-week tasks marks a person as stuck for the owner's one-line note. */
export const STUCK_AFTER_MS = 24 * 60 * 60 * 1000

function visited(person: Person, pageId: string): boolean {
  return Boolean(person.learn?.[`page:${pageId}`])
}

function positionKey(person: Person): 'owner' | 'seller' | 'warehouse' | 'marketing' | 'accountant' | 'deputy' {
  if (person.access === 'owner' && !person.agent) return 'owner'
  const roles = new Set((person.roles ?? []).map((r) => r.toLowerCase()))
  const label = `${person.role ?? ''}`.toLowerCase()
  if (roles.has('r-seller') || roles.has('r-wholesale') || /bán|sale/.test(label)) return 'seller'
  if (roles.has('r-warehouse') || roles.has('r-product') || /kho|sản phẩm/.test(label)) return 'warehouse'
  if (roles.has('r-marketing') || /marketing|nội dung/.test(label)) return 'marketing'
  if (roles.has('r-accountant') || /kế toán|account/.test(label)) return 'accountant'
  return 'deputy'
}

function rawTasks(box: Pick<Box, 'all' | 'one'>, person: Person, lang: Lang): (Omit<WeekTask, 'done'> & { isDone: () => boolean })[] {
  const vi = lang === 'vi'
  const house = box.one('house', 'house')
  const key = positionKey(person)
  const task = (id: string, moduleId: string, viLabel: string, enLabel: string, href: string, isDone: () => boolean) => ({
    id,
    moduleId,
    label: vi ? viLabel : enLabel,
    href,
    isDone,
  })

  if (key === 'owner') {
    return [
      task('paper', 'paper', 'Mở Báo sáng', 'Open Morning paper', '#/paper', () => visited(person, 'paper')),
      task('yes', 'yes', 'Xem mục Duyệt', 'Check Approvals', '#/yes', () => visited(person, 'yes')),
      task('budget', 'agents', 'Đặt mức chi cho trợ lý', 'Set agent spending limit', '#/agents', () =>
        (typeof house?.ai?.most === 'number' && house.ai.most >= 0) || box.all('person').some((p) => p.agent && typeof p.budget === 'number' && p.budget >= 0)),
      task('docs', 'docs', 'Mở Kiến thức', 'Open Knowledge', '#/docs', () =>
        visited(person, 'docs') || box.all('doc').some((d) => d.by === person.id && !d.bin)),
    ]
  }
  if (key === 'seller') {
    return [
      task('goods', 'goods', 'Xem danh sách sản phẩm', 'Browse products', '#/goods', () => visited(person, 'goods')),
      task('orders', 'orders', 'Lên hoặc mở một đơn hàng', 'Open or create an order', '#/orders', () =>
        visited(person, 'orders') || box.all('order').some((o) => o.by === person.id)),
      task('customers', 'customers', 'Xem sổ khách hàng', 'Open customers', '#/customers', () => visited(person, 'customers')),
      task('docs', 'docs', 'Đọc một trang Kiến thức', 'Read a Knowledge page', '#/docs', () => visited(person, 'docs')),
    ]
  }
  if (key === 'warehouse') {
    return [
      task('stock', 'stock', 'Xem tồn kho', 'Check stock', '#/stock', () => visited(person, 'stock')),
      task('goods', 'goods', 'Mở sản phẩm', 'Open products', '#/goods', () => visited(person, 'goods')),
      task('buying', 'buying', 'Xem phiếu nhập hàng', 'Open purchase orders', '#/buying', () => visited(person, 'buying')),
    ]
  }
  if (key === 'marketing') {
    return [
      task('goods', 'goods', 'Xem sản phẩm', 'Browse products', '#/goods', () => visited(person, 'goods')),
      task('posts', 'posts', 'Mở mục Đăng bài', 'Open Posts', '#/posts', () => visited(person, 'posts')),
      task('docs', 'docs', 'Mở Kiến thức', 'Open Knowledge', '#/docs', () => visited(person, 'docs')),
    ]
  }
  if (key === 'accountant') {
    return [
      task('cash', 'cash', 'Xem sổ quỹ', 'Open Cash book', '#/cash', () => visited(person, 'cash')),
      task('debts', 'debts', 'Xem công nợ', 'Open Debts', '#/debts', () => visited(person, 'debts')),
      task('money', 'money', 'Xem tiền và hoá đơn', 'Open Money & invoices', '#/money', () => visited(person, 'money')),
      task('yes', 'yes', 'Xem mục Duyệt', 'Check Approvals', '#/yes', () => visited(person, 'yes')),
    ]
  }
  return [
    task('paper', 'paper', 'Mở Báo sáng', 'Open Morning paper', '#/paper', () => visited(person, 'paper')),
    task('yes', 'yes', 'Xem mục Duyệt', 'Check Approvals', '#/yes', () => visited(person, 'yes')),
    task('orders', 'orders', 'Xem đơn hàng', 'Open Orders', '#/orders', () => visited(person, 'orders')),
    task('stock', 'stock', 'Xem tồn kho', 'Check Stock', '#/stock', () => visited(person, 'stock')),
  ]
}

export function tasksFor(
  box: Pick<Box, 'all' | 'one'>,
  person: Person,
  lang: Lang = 'vi',
  hasModule: (id: string) => boolean = () => true,
): WeekTask[] {
  const candidates = rawTasks(box, person, lang)
  const visible = candidates.filter((one) => hasModule(one.moduleId))
  return visible.slice(0, 5).map(({ isDone, ...rest }) => ({ ...rest, done: isDone() }))
}

export function isWeekDone(tasks: readonly WeekTask[]): boolean {
  return tasks.length === 0 || tasks.every((t) => t.done)
}

function lastLearnAt(person: Person): number | undefined {
  const vals = Object.values(person.learn ?? {}).filter((n) => typeof n === 'number' && Number.isFinite(n))
  return vals.length ? Math.max(...vals) : undefined
}

export function stuckPeople(
  box: Pick<Box, 'all' | 'one'>,
  lang: Lang = 'vi',
  now = Date.now(),
  hasModuleFor: (person: Person, moduleId: string) => boolean = () => true,
): StuckEntry[] {
  const out: StuckEntry[] = []
  for (const person of box.all('person')) {
    if (person.agent || person.left || person.access !== 'member') continue
    const tasks = tasksFor(box, person, lang, (id) => hasModuleFor(person, id))
    const next = tasks.find((t) => !t.done)
    if (!next) continue
    const last = lastLearnAt(person)
    const sinceMs = person.since ? Date.parse(person.since) : NaN
    const stale = last !== undefined ? now - last >= STUCK_AFTER_MS : Number.isFinite(sinceMs) && now - sinceMs >= STUCK_AFTER_MS
    if (stale) out.push({ person, task: next })
  }
  return out
}

/** Formats stuck staff as literally one plain sentence (never a staff control table). */
export function stuckLine(entries: readonly StuckEntry[], lang: Lang = 'vi'): string | null {
  if (!entries.length) return null
  const shortName = (p: Person) => p.called?.trim() || p.name.trim().split(/\s+/).at(-1) || p.name
  if (lang === 'vi') {
    if (entries.length === 1) {
      const only = entries[0]!
      return `Đang vướng: ${shortName(only.person)} ở bước “${only.task.label}”.`
    }
    const preview = entries.slice(0, 3).map((e) => `${shortName(e.person)} ở “${e.task.label}”`).join(', ')
    const extra = entries.length > 3 ? ` và ${entries.length - 3} người khác` : ''
    return `Đang vướng: ${entries.length} người — ${preview}${extra}.`
  }
  if (entries.length === 1) {
    const only = entries[0]!
    return `Stuck: ${shortName(only.person)} on “${only.task.label}”.`
  }
  const preview = entries.slice(0, 3).map((e) => `${shortName(e.person)} on “${e.task.label}”`).join(', ')
  const extra = entries.length > 3 ? ` and ${entries.length - 3} more` : ''
  return `Stuck: ${entries.length} — ${preview}${extra}.`
}
