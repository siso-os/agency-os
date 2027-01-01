// origin: siso build. Job 1 — daily product data check (05:30, ON by default, look-only).
// Checks: missing photo, missing category, missing cost, price under cost, look-alike duplicates.
// Cost issues go strictly to people who may see costs (`seesCosts`). Never changes prices.
// Opens the exact filtered bulk-fix list (`#/goods?miss=...` or `#/goods?check=...` or `#/goods/same`).
import { lastCost } from '../buying/api.ts'
import { thingsOf } from '../goods/door.ts'
import { twinsIn } from '../goods-way/door.ts'
import { costOf } from '../stock/door.ts'
import { canSeeCostFindings, deputiesOf, ownersOf, salesStaffOf } from './audience.ts'
import type { ShopJobHandler, ShopJobNoticeDraft } from './runner.ts'
import { pickSingleOwner } from './silence.ts'
import type { ShopSeverity } from './spec.ts'

export interface ProductIssueCounts {
  noPhoto: number
  noCategory: number
  noCost: number
  underCost: number
  duplicates: number
}

export function scanProductData(box: Parameters<typeof thingsOf>[0], today: string): ProductIssueCounts {
  const things = thingsOf(box, today)
  let noPhoto = 0
  let noCategory = 0
  let noCost = 0
  let underCost = 0
  for (const one of things) {
    if (one.table.sell?.picture && one.missing.includes('picture')) noPhoto += 1
    if (one.table.sell?.group && one.missing.includes('group')) noCategory += 1
    if (costOf(one.table)) {
      const cost = lastCost(box, one.table, one.row)
      if (cost === undefined) noCost += 1
      else if (one.price !== undefined && cost > 0 && one.price < cost) underCost += 1
    }
  }
  const duplicates = things.length > 0 ? twinsIn(box).length : 0
  return { noPhoto, noCategory, noCost, underCost, duplicates }
}

export const productDataJob: ShopJobHandler = ({ box, spec, day, lang }) => {
  const vi = lang === 'vi'
  const counts = scanProductData(box, day)
  const notices: ShopJobNoticeDraft[] = []

  const owners = ownersOf(box)
  const sales = salesStaffOf(box)
  const deputies = deputiesOf(box)

  // Non-cost catalog issues go to ONE sales/warehouse owner (fallback deputy -> owner).
  const catalogTo = pickSingleOwner([...sales.map((p) => p.id), ...deputies.map((p) => p.id), ...owners.map((p) => p.id)])
  const catalogTotal = counts.noPhoto + counts.noCategory + counts.duplicates
  if (catalogTo && catalogTotal > 0) {
    const parts: string[] = []
    if (counts.noPhoto > 0) parts.push(vi ? `${counts.noPhoto} thiếu ảnh` : `${counts.noPhoto} missing photo`)
    if (counts.noCategory > 0) parts.push(vi ? `${counts.noCategory} thiếu danh mục` : `${counts.noCategory} missing category`)
    if (counts.duplicates > 0) parts.push(vi ? `${counts.duplicates} cặp có thể trùng` : `${counts.duplicates} possible duplicate pairs`)
    const href =
      counts.noPhoto > 0
        ? '#/goods?miss=picture'
        : counts.noCategory > 0
          ? '#/goods?miss=group'
          : '#/goods/same'
    const severity: ShopSeverity = counts.duplicates > 0 ? 2 : 1
    notices.push({
      job: spec.id,
      to: catalogTo,
      key: 'catalog',
      count: catalogTotal,
      severity,
      words: vi
        ? `Dữ liệu sản phẩm: ${parts.join(', ')}. Chạm để mở danh sách sửa hàng loạt.`
        : `Product data: ${parts.join(', ')}. Tap to open the bulk list.`,
      href,
    })
  }

  // Cost & margin issues go strictly to ONE person authorized to see costs (never sales).
  const costCandidates = [...owners.map((p) => p.id), ...deputies.map((p) => p.id)].filter((id) => canSeeCostFindings(box, id))
  const costTo = pickSingleOwner(costCandidates)
  const costTotal = counts.noCost + counts.underCost
  if (costTo && costTotal > 0) {
    const parts: string[] = []
    if (counts.underCost > 0) parts.push(vi ? `${counts.underCost} giá bán thấp hơn giá vốn` : `${counts.underCost} priced below cost`)
    if (counts.noCost > 0) parts.push(vi ? `${counts.noCost} thiếu giá vốn` : `${counts.noCost} missing cost`)
    const href = counts.underCost > 0 ? '#/goods?check=under_cost' : '#/goods?check=no_cost'
    const severity: ShopSeverity = counts.underCost > 0 ? 3 : 2
    notices.push({
      job: spec.id,
      to: costTo,
      key: 'cost',
      count: costTotal,
      severity,
      words: vi
        ? `Giá vốn sản phẩm: ${parts.join(', ')}. Không tự đổi giá — chạm để xem.`
        : `Product costs: ${parts.join(', ')}. Prices unchanged — tap to review.`,
      href,
    })
  }

  return {
    found: catalogTotal + costTotal,
    notices,
  }
}
