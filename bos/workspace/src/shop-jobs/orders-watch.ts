// origin: siso build. Job 3 — daily orders watch (08:00, ON by default, look-only).
// Checks: unanswered web orders, late deliveries, sold-but-not-paid, sold-with-no-cost-on-file.
// Never messages customers. Cost-missing line goes ONLY to someone allowed to see costs.
import { lastCost } from '../buying/api.ts'
import { isLate, tillOf } from '../order-rules/door.ts'
import { costOf } from '../stock/door.ts'
import { canSeeCostFindings, deputiesOf, ownersOf, salesStaffOf } from './audience.ts'
import type { ShopJobHandler, ShopJobNoticeDraft } from './runner.ts'
import { pickSingleOwner } from './silence.ts'
import type { ShopSeverity } from './spec.ts'

export interface OrderIssueCounts {
  unansweredWeb: number
  lateDelivery: number
  soldUnpaid: number
  soldNoCost: number
}

export function scanOrders(box: Parameters<typeof tillOf>[0], now: number, today: string, unansweredHours = 4): OrderIssueCounts {
  const till = tillOf(box)
  const waitMs = Math.max(1, unansweredHours) * 3_600_000
  let unansweredWeb = 0
  let lateDelivery = 0
  let soldUnpaid = 0
  let soldNoCost = 0

  for (const order of box.all('order')) {
    if (order.state === 'cancelled') continue
    const isWeb = order.from === 'web' || order.channel === 'web' || Boolean(order.placed)
    if (isWeb && order.state === 'draft' && !order.drawer && !order.quote && now - order.at >= waitMs) {
      unansweredWeb += 1
    }
    if (isLate(order, today)) {
      lateDelivery += 1
    }
    if (order.state === 'over') {
      const pot = till.order(order)
      if (pot.owes > 0) soldUnpaid += 1
    }
    if (order.state === 'over' || order.state === 'confirmed' || order.state === 'ready') {
      const hasMissingCost = order.lines.some((line) => {
        if (!line.stock) return false
        const row = box.one('row', line.stock)
        const table = row && box.one('table', row.table)
        if (!row || !table || !costOf(table)) return false
        return lastCost(box as never, table, row) === undefined
      })
      if (hasMissingCost) soldNoCost += 1
    }
  }

  return { unansweredWeb, lateDelivery, soldUnpaid, soldNoCost }
}

export const ordersWatchJob: ShopJobHandler = ({ box, spec, now, day, lang }) => {
  const vi = lang === 'vi'
  const counts = scanOrders(box, now, day, spec.thresholds?.unansweredHours ?? 4)
  const notices: ShopJobNoticeDraft[] = []

  const sales = salesStaffOf(box)
  const deputies = deputiesOf(box)
  const owners = ownersOf(box)

  // Operational order follow-ups go to ONE sales/deputy/owner recipient.
  const opsTo = pickSingleOwner([...sales.map((p) => p.id), ...deputies.map((p) => p.id), ...owners.map((p) => p.id)])
  const opsTotal = counts.unansweredWeb + counts.lateDelivery + counts.soldUnpaid
  if (opsTo && opsTotal > 0) {
    const parts: string[] = []
    if (counts.unansweredWeb > 0) parts.push(vi ? `${counts.unansweredWeb} đơn web chưa trả lời` : `${counts.unansweredWeb} unanswered web orders`)
    if (counts.lateDelivery > 0) parts.push(vi ? `${counts.lateDelivery} đơn giao trễ` : `${counts.lateDelivery} late deliveries`)
    if (counts.soldUnpaid > 0) parts.push(vi ? `${counts.soldUnpaid} đơn đã giao chưa thu tiền` : `${counts.soldUnpaid} delivered not paid`)
    const severity: ShopSeverity = counts.lateDelivery > 0 || counts.unansweredWeb > 0 ? 3 : 2
    notices.push({
      job: spec.id,
      to: opsTo,
      key: 'orders_ops',
      count: opsTotal,
      severity,
      words: vi
        ? `Đơn hàng cần xử lý: ${parts.join(', ')}. Chạm để mở.`
        : `Orders needing attention: ${parts.join(', ')}. Tap to open.`,
      href: '#/orders',
    })
  }

  // Sold with no cost on file goes strictly to ONE person authorized to see costs.
  const costTo = pickSingleOwner([...owners.map((p) => p.id), ...deputies.map((p) => p.id)].filter((id) => canSeeCostFindings(box, id)))
  if (costTo && counts.soldNoCost > 0) {
    notices.push({
      job: spec.id,
      to: costTo,
      key: 'orders_no_cost',
      count: counts.soldNoCost,
      severity: 2,
      words: vi
        ? `Đơn hàng thiếu giá vốn: ${counts.soldNoCost} đơn có sản phẩm chưa ghi giá vốn.`
        : `Orders missing cost: ${counts.soldNoCost} orders include items with no cost on file.`,
      href: '#/orders',
    })
  }

  return {
    found: opsTotal + counts.soldNoCost,
    notices,
  }
}
