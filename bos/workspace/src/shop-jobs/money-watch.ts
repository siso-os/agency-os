// origin: siso build. Job 4 — money & debts watch (07:00, ON by default, look-only).
// Audience: owner and accountant ONLY. Hard privacy fence (`forbidOutsideAi: true`):
// financial facts NEVER leave the server to any outside AI.
// Checks: overdue customer debts, unmatched payments, supplier bills due this week.
import { looseOf, papers } from '../bank/door.ts'
import { debtors, weekEnds } from '../debts/door.ts'
import { inDays } from '../money/index.ts'
import { accountantsOf, canSeeMoneyJob, ownersOf } from './audience.ts'
import type { ShopJobHandler, ShopJobNoticeDraft } from './runner.ts'
import { pickSingleOwner } from './silence.ts'
import type { ShopSeverity } from './spec.ts'

export interface MoneyIssueCounts {
  overdueDebtors: number
  unmatchedPayments: number
  billsDueThisWeek: number
}

export function scanMoney(box: Parameters<typeof debtors>[0], today: string, billsDueDays?: number): MoneyIssueCounts {
  const overdueDebtors = debtors(box, today).filter((d) => d.over > 0).length
  const unmatchedPayments = papers(box, [], today).filter((p) => looseOf(p).length > 0).length +
    box.all('odd').filter((o) => !o.off && o.on.of === 'entry' && !o.seen).length
  const horizon = billsDueDays !== undefined ? inDays(billsDueDays, new Date(`${today}T12:00:00Z`).getTime()) : weekEnds(today)
  const billsDueThisWeek = box
    .all('bill')
    .filter((b) => b.way === 'out' && b.state === 'sent' && b.due <= horizon)
    .length
  return { overdueDebtors, unmatchedPayments, billsDueThisWeek }
}

export const moneyWatchJob: ShopJobHandler = ({ box, spec, day, lang }) => {
  const vi = lang === 'vi'
  // Hard guard: never invoke AI regardless of overrides.
  const counts = scanMoney(box, day, spec.thresholds?.billsDueDays)
  const total = counts.overdueDebtors + counts.unmatchedPayments + counts.billsDueThisWeek

  const owners = ownersOf(box)
  const accountants = accountantsOf(box)
  // One card to the primary financial steward: accountant first, else owner.
  const recipient = pickSingleOwner([...accountants.map((p) => p.id), ...owners.map((p) => p.id)])
  const notices: ShopJobNoticeDraft[] = []

  if (recipient && total > 0 && canSeeMoneyJob(box, box.one('person', recipient))) {
    const parts: string[] = []
    if (counts.overdueDebtors > 0) parts.push(vi ? `${counts.overdueDebtors} khách nợ quá hạn` : `${counts.overdueDebtors} overdue debtors`)
    if (counts.unmatchedPayments > 0) parts.push(vi ? `${counts.unmatchedPayments} khoản thu chưa khớp` : `${counts.unmatchedPayments} unmatched payments`)
    if (counts.billsDueThisWeek > 0) parts.push(vi ? `${counts.billsDueThisWeek} khoản phải trả tuần này` : `${counts.billsDueThisWeek} bills due this week`)
    const severity: ShopSeverity = counts.overdueDebtors > 0 || counts.unmatchedPayments > 0 ? 3 : 2
    notices.push({
      job: spec.id,
      to: recipient,
      key: 'money_summary',
      count: total,
      severity,
      words: vi
        ? `Tiền & công nợ: ${parts.join(', ')}. Chỉ chủ và kế toán xem.`
        : `Money & debts: ${parts.join(', ')}. Owner and accountant only.`,
      href: counts.overdueDebtors > 0 ? '#/debts' : '#/money',
    })
  }

  return {
    found: total,
    notices,
  }
}
