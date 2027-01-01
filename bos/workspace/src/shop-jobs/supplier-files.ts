// origin: siso build. Job 2 — supplier files review (05:45 / daily, ON as proposals).
// Checks: price jumps, new products, gone/stopped items, unmatched supplier codes.
// Sends ONE collapsed card to deputies (owner fallback) with a bulk-approvable `Deed` proposal
// for proven-exact code matches. NEVER changes any supplier price or retail price.
import { mayManageMatches, planExactApprove, withPrices, workOf } from '../supply/door.ts'
import { canSeeCostFindings, deputiesOf, ownersOf } from './audience.ts'
import type { ShopJobDeedDraft, ShopJobHandler, ShopJobNoticeDraft } from './runner.ts'
import { pickSingleOwner } from './silence.ts'
import type { ShopSeverity } from './spec.ts'

/** Roles held by active deputies that alone allow deciding supplier code matches by hand. */
function matchApproverRoles(box: Parameters<ShopJobHandler>[0]['box']): string[] {
  const house = box.one('house', 'house') as { ownAi?: { deputyRoles?: string[] } } | undefined
  const configured = Array.isArray(house?.ownAi?.deputyRoles) && house.ownAi.deputyRoles.length > 0
    ? new Set(house.ownAi.deputyRoles)
    : undefined
  const roles = new Set<string>()
  for (const person of deputiesOf(box)) {
    for (const roleId of person.roles ?? []) {
      if (!box.one('role', roleId)) continue
      if (configured && !configured.has(roleId)) continue
      if (mayManageMatches(box, { ...person, access: 'member', roles: [roleId] })) roles.add(roleId)
    }
  }
  return [...roles]
}

export interface SupplierScanCounts {
  priceJumps: number
  newItems: number
  goneItems: number
  unmatchedExact: number
  unmatchedLook: number
}

export const supplierFilesJob: ShopJobHandler = ({ box, spec, now, day, lang, sender }) => {
  const vi = lang === 'vi'
  const thresholdPct = spec.thresholds?.priceJumpPct ?? 10
  const supplies = box.all('supply').filter((one) => !one.off)
  if (!supplies.length) return { found: 0, notices: [], status: 'quiet' }
  const baseWork = workOf(box, now)
  const pricedWork = withPrices(baseWork)

  let priceJumps = 0
  let goneItems = 0
  for (const s of supplies) {
    const heldPending = (s.heldPrices ?? []).filter((h) => h.status === 'pending' && (h.deltaPct === undefined || Math.abs(h.deltaPct) >= thresholdPct))
    priceJumps += heldPending.length
    goneItems += (s.stopped ?? []).length
  }
  // Also count active supplier matches whose buying price moved significantly since matching.
  const priceDoubts = pricedWork.theirs.filter((one) => one.doubts?.some((d) => d.of === 'price' && Math.abs(d.by) >= thresholdPct * 100)).length
  priceJumps += priceDoubts

  const newItems = baseWork.theirs.filter((one) => one.heap === 'none' && one.here !== false).length
  const unmatchedLook = baseWork.theirs.filter((one) => one.heap === 'look').length

  // Build pure exact-match changes (zero writes until a deputy approves in bulk).
  const exact = planExactApprove(box, sender, { dryRun: false }, now)
  const unmatchedExact = exact.changes.length

  const deputies = deputiesOf(box)
  const owners = ownersOf(box)
  const recipient = pickSingleOwner([...deputies.map((p) => p.id), ...owners.map((p) => p.id)])

  const notices: ShopJobNoticeDraft[] = []
  const deeds: ShopJobDeedDraft[] = []

  const maySeePrices = recipient ? canSeeCostFindings(box, recipient) : false
  const visiblePriceJumps = maySeePrices ? priceJumps : 0
  const total = visiblePriceJumps + newItems + goneItems + unmatchedExact + unmatchedLook

  if (recipient && total > 0) {
    const parts: string[] = []
    if (visiblePriceJumps > 0) parts.push(vi ? `${visiblePriceJumps} giá nhập biến động ≥${thresholdPct}%` : `${visiblePriceJumps} price jumps ≥${thresholdPct}%`)
    if (unmatchedExact > 0) parts.push(vi ? `${unmatchedExact} mã sẵn sàng khớp hàng loạt` : `${unmatchedExact} exact matches ready`)
    if (unmatchedLook > 0) parts.push(vi ? `${unmatchedLook} mã cần xem lại` : `${unmatchedLook} matches to review`)
    if (newItems > 0) parts.push(vi ? `${newItems} hàng mới` : `${newItems} new items`)
    if (goneItems > 0) parts.push(vi ? `${goneItems} hàng hết bên NCC` : `${goneItems} gone from stock`)

    const severity: ShopSeverity = visiblePriceJumps > 0 ? 3 : unmatchedExact > 0 || goneItems > 0 ? 2 : 1
    notices.push({
      job: spec.id,
      to: recipient,
      key: maySeePrices ? 'supplier_all' : 'supplier_nocost',
      count: total,
      severity,
      words: vi
        ? `Bảng giá nhà cung cấp: ${parts.join(', ')}. Chưa tự đổi giá — chạm để duyệt.`
        : `Supplier files: ${parts.join(', ')}. No prices changed — tap to review.`,
      href: '#/supply',
    })
  }

  // If a deputy cannot see prices, route price jumps separately to the owner.
  if (priceJumps > 0 && (!recipient || !maySeePrices)) {
    const owner = owners[0]?.id
    if (owner) {
      notices.push({
        job: spec.id,
        to: owner,
        key: 'supplier_price_jumps',
        count: priceJumps,
        severity: 3,
        words: vi
          ? `Bảng giá nhà cung cấp: ${priceJumps} mã biến động giá ≥${thresholdPct}%. Chưa tự đổi giá.`
          : `Supplier files: ${priceJumps} price jumps ≥${thresholdPct}%. No prices changed.`,
        href: '#/supply',
      })
    }
  }

  // Stage bulk exact-match proposal as a `Deed` waiting for approval (undoable via `takeBack`).
  if (spec.mode === 'propose' && exact.changes.length > 0 && recipient) {
    const matchKey = exact.result.items.map((i) => `${i.key}:${i.row ?? ''}`).sort().join('|')
    const approveBy = matchApproverRoles(box)
    deeds.push({
      job: spec.id,
      key: 'exact_matches',
      deed: {
        state: 'asks',
        changes: exact.changes,
        ...(approveBy.length > 0 ? { approveBy } : {}),
        told: vi
          ? `Khớp hàng loạt ${unmatchedExact} mã nhà cung cấp trùng khớp chính xác`
          : `Bulk match ${unmatchedExact} exact supplier codes`,
        why: vi
          ? 'Chỉ khớp mã trùng mã vạch/model/mã hàng. Không thay đổi giá bán hay giá nhập.'
          : 'Matches barcode, model, or exact code only. Does not change any prices.',
        once: `sj.supplier.exact.${day}.${matchKey.slice(0, 120)}`,
      },
    })
  }

  return {
    found: priceJumps + newItems + goneItems + unmatchedExact + unmatchedLook,
    notices,
    deeds,
  }
}
