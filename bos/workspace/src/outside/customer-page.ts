// origin: siso build. Pure HTML renderer for the customer's own self-service page (/k).
// Strict allowlist: renders ONLY this customer's orders, open balance, warranties/claims, and loyalty points/tier/coupons. Zero script.
import { isWord, logoTag } from '@siso-blocks/bos'
import type { House, Lang, OrderState, ClaimState, PayWay } from '../base/model.ts'
import type { ReturnExchangeChoice, ReturnInspectCondition, ReturnMoneyPreview, ReturnReason, ReturnRequestState } from '../after/returns.ts'
import { safe } from '../docs/html.ts'
import { cashOn, paperDay } from '../print/papers.ts'

export interface CustomerPortalOrderItem {
  id?: string
  name: string
  count: number
  price: number
  returnable?: number
}

export interface CustomerPortalOrder {
  id?: string
  number: string
  on: string
  state: OrderState
  total: number
  paid: number
  owes: number
  currency: string
  returnable?: boolean
  returnUntil?: string
  items: CustomerPortalOrderItem[]
}

export interface CustomerPortalDebtItem {
  number: string
  of: 'bill' | 'order' | 'opening'
  on: string
  /** Absent: no day was agreed. */ due?: string
  owes: number
  late: number
}

export interface CustomerPortalDebt {
  currency: string
  total: number
  overdue: number
  coming: number
  items: CustomerPortalDebtItem[]
}

export interface CustomerPortalWarranty {
  item: string
  code?: string
  boughtOn: string
  until: string
  inWarranty: boolean
}

export interface CustomerPortalClaim {
  number: string
  item: string
  state: ClaimState
  underWarranty: boolean
  until?: string
}

export interface CustomerPortalPointLine {
  on: string
  why: 'order' | 'back' | 'gift' | 'kept' | 'end'
  points: number
  ref: string
}

export interface CustomerPortalPoints {
  balance: number
  ends?: { points: number; on: string }
  history: CustomerPortalPointLine[]
}

export interface CustomerPortalTier {
  name: string
  spend: number
  currency: string
  next?: { name: string; remaining: number }
}

export interface CustomerPortalCoupon {
  code: string
  name: string
  until?: string
  state: 'new' | 'used' | 'cancelled'
}

export interface CustomerPortalExchangeOption {
  row: string
  name: string
  variant?: string
  available: number
  price: number
  currency: string
}

export interface CustomerPortalReturnStep {
  to: ReturnRequestState | 'changed' | 'inspected'
  on: string
  why?: string
}

export interface CustomerPortalReturn {
  id: string
  number: string
  orderNumber: string
  kind: 'return' | 'exchange'
  state: ReturnRequestState
  reason: ReturnReason
  words: string
  photoCount: number
  lines: { line: string; words: string; count: number; price: number }[]
  exchange?: ReturnExchangeChoice
  holdUntil?: string
  holdActive?: boolean
  shippingPayer: 'shop' | 'customer'
  shippingFee: number
  refuseWhy?: string
  inspection?: { line: string; count: number; condition: ReturnInspectCondition }[]
  settled?: { refundCents: number; debtReduced: number; exchangeOrderNumber?: string }
  money?: ReturnMoneyPreview
  steps: CustomerPortalReturnStep[]
}

export interface CustomerPortalView {
  shopName: string
  customerName: string
  currency: string
  orders: CustomerPortalOrder[]
  debt: CustomerPortalDebt
  warranties: CustomerPortalWarranty[]
  claims: CustomerPortalClaim[]
  points: CustomerPortalPoints | null
  tier: CustomerPortalTier | null
  coupons: CustomerPortalCoupon[]
  returnsEnabled?: boolean
  returnWindowDays?: number
  exchangeOptions?: CustomerPortalExchangeOption[]
  returns?: CustomerPortalReturn[]
}

const tr = (lang: Lang) => (en: string, vi: string) => (lang === 'vi' ? vi : en)

const ORDER_LABEL: Record<OrderState, [en: string, vi: string]> = {
  draft: ['Draft', 'Nháp'],
  confirmed: ['Confirmed', 'Đã xác nhận'],
  ready: ['Ready', 'Sẵn sàng giao'],
  over: ['Delivered', 'Đã giao'],
  cancelled: ['Cancelled', 'Đã huỷ'],
}

const CLAIM_LABEL: Record<ClaimState, [en: string, vi: string]> = {
  asked: ['Received', 'Đã tiếp nhận'],
  in: ['In review', 'Đang kiểm tra'],
  seen: ['Inspected', 'Đã xem'],
  parts: ['Waiting for parts', 'Chờ linh kiện'],
  ready: ['Ready', 'Đã xong'],
  back: ['Returned', 'Đã trả khách'],
  off: ['Closed', 'Đã đóng'],
}

const RETURN_STEP_LABEL: Record<ReturnRequestState | 'changed' | 'inspected', [en: string, vi: string]> = {
  asked: ['Request received', 'Đã nhận yêu cầu'],
  changed: ['Updated by shop', 'Cửa hàng đã điều chỉnh'],
  approved: ['Approved — send items back', 'Đã duyệt — vui lòng gửi hàng về'],
  refused: ['Declined', 'Đã từ chối'],
  inspected: ['Returned goods checked', 'Đã kiểm tra hàng gửi về'],
  settled: ['Completed', 'Đã hoàn tất'],
  cancelled: ['Cancelled', 'Đã huỷ'],
}

const REASON_LABEL: Record<ReturnReason, [en: string, vi: string]> = {
  defect: ['Defective item', 'Sản phẩm lỗi'],
  damaged: ['Damaged on arrival', 'Hàng bị hư hỏng khi giao'],
  wrong_item: ['Wrong item received', 'Giao sai sản phẩm'],
  size: ['Different size', 'Đổi kích cỡ'],
  colour: ['Different colour', 'Đổi màu sắc'],
  changed_mind: ['Changed mind', 'Đổi ý'],
  other: ['Other', 'Lý do khác'],
}

const COND_LABEL: Record<ReturnInspectCondition, [en: string, vi: string]> = {
  good: ['Good — restocked', 'Tốt — nhập lại kho'],
  damaged: ['Damaged', 'Hư hỏng'],
  not_ours: ['Not our item', 'Không phải hàng của shop'],
}

const PAY_WAY_LABEL: Record<PayWay, [en: string, vi: string]> = {
  cash: ['Cash', 'Tiền mặt'],
  card: ['Card', 'Thẻ'],
  transfer: ['Bank transfer', 'Chuyển khoản'],
  other: ['Other', 'Khác'],
}

export function returnPreviewSheet(
  house: House,
  order: CustomerPortalOrder,
  money: ReturnMoneyPreview,
  draft: { kind: 'return' | 'exchange'; lines: { line: string; count: number; words: string }[]; reason: ReturnReason; words: string; exchange?: ReturnExchangeChoice },
): { title: string; html: string; status: number } {
  const t = tr(house.lang)
  const mark = logoTag(house.logo, house.name, isWord(house.logo) ? 28 : 32, house.mode === 'system' ? undefined : house.mode) || `<b>${safe(house.name)}</b>`
  const sum = (cents: number) => safe(cashOn(house, money.currency, [cents])(cents))
  const reasonText = REASON_LABEL[draft.reason][house.lang === 'vi' ? 1 : 0]
  const carriageText = money.shippingPayer === 'shop'
    ? t('Shop pays return shipping', 'Cửa hàng chịu phí vận chuyển')
    : `${t('Customer pays return shipping', 'Khách chịu phí vận chuyển')}${money.shippingFee > 0 ? ` (${sum(money.shippingFee)})` : ''}`

  const hiddenLines = draft.lines.map((l) => `<input type="hidden" name="line" value="${safe(l.line)}"><input type="hidden" name="qty-${safe(l.line)}" value="${l.count}">`).join('')
  const hiddenExch = draft.exchange ? `<input type="hidden" name="exchangeRow" value="${safe(draft.exchange.row)}"><input type="hidden" name="exchangeCount" value="${draft.exchange.count}">` : ''
  const title = `${t('Confirm return or exchange', 'Xác nhận đổi / trả hàng')} · ${house.name}`

  return {
    title,
    status: 200,
    html: `<div class="ws-cp"><header class="ws-cp-top"><div>${mark}</div><a class="ws-cp-out" href="/k">${t('Back', 'Quay lại')}</a></header><main><section class="ws-cp-card"><small>${safe(order.number)}</small><h1>${draft.kind === 'exchange' ? t('Exchange summary', 'Tóm tắt đổi hàng') : t('Return summary', 'Tóm tắt trả hàng')}</h1><p>${safe(reasonText)}: ${safe(draft.words)}</p><dl class="ws-cp-facts"><div><dt>${t('Returned value', 'Giá trị hàng trả')}</dt><dd>${sum(money.worth)}</dd></div>${money.debtReduced > 0 ? `<div><dt>${t('Deducted from balance owed', 'Trừ vào công nợ')}</dt><dd>${sum(money.debtReduced)}</dd></div>` : ''}${money.replacementTotal > 0 ? `<div><dt>${t('Replacement item', 'Hàng đổi mới')}</dt><dd>${sum(money.replacementTotal)}</dd></div>` : ''}<div><dt>${t('Carriage', 'Phí vận chuyển')}</dt><dd>${carriageText}</dd></div><div><dt>${t('Refund to you', 'Hoàn lại cho bạn')}</dt><dd><b>${sum(money.netRefund)}</b></dd></div><div><dt>${t('Still to pay', 'Còn phải trả')}</dt><dd><b>${sum(money.stillOwes)}</b></dd></div>${money.pointsReversed > 0 ? `<div><dt>${t('Points adjusted', 'Điểm thưởng trừ lại')}</dt><dd>-${money.pointsReversed}</dd></div>` : ''}${money.pointsRestored > 0 ? `<div><dt>${t('Points restored', 'Điểm thưởng hoàn lại')}</dt><dd>+${money.pointsRestored}</dd></div>` : ''}</dl>${money.giftWithPurchase?.requiresGiftReturn ? `<p class="ws-cp-soft">${t('Please include the free gift item(s) with your return.', 'Vui lòng gửi kèm quà tặng kèm theo đơn hàng.')}</p>` : ''}</section><form class="ws-cp-card" method="post" action="/k/returns" enctype="multipart/form-data"><input type="hidden" name="order" value="${safe(order.id ?? '')}"><input type="hidden" name="kind" value="${draft.kind}"><input type="hidden" name="reason" value="${draft.reason}"><input type="hidden" name="words" value="${safe(draft.words)}">${hiddenLines}${hiddenExch}<label class="ws-cp-field"><span>${t('Add photos (optional, JPEG/PNG/WebP)', 'Thêm ảnh (tuỳ chọn, JPEG/PNG/WebP)')}</span><input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple></label><button class="ws-cp-btn" type="submit">${t('Send request', 'Gửi yêu cầu')}</button></form></main></div>`,
  }
}

/** Before the one-time link is used: one button, so that a preview of the link does not use it up. */
export function customerPortalDoorSheet(house: House, token: string): { title: string; html: string; status: number } {
  const t = tr(house.lang), title = t('Your page with us', 'Trang của bạn')
  const mark = logoTag(house.logo, house.name, isWord(house.logo) ? 28 : 32, house.mode === 'system' ? undefined : house.mode) || `<b>${safe(house.name)}</b>`
  return {
    title: `${title} · ${house.name}`,
    status: 200,
    html: `<div class="ws-cp"><header class="ws-cp-top">${mark}</header><main><section class="ws-cp-card"><h1>${title}</h1><p>${t('Your orders, balance, warranties and points. This link works once, on this device.', 'Đơn hàng, công nợ, bảo hành và điểm thưởng của bạn. Liên kết này dùng được một lần, trên thiết bị này.')}</p><form class="ws-cp-form" method="post" action="/k/in/${safe(encodeURIComponent(token))}"><button type="submit">${t('Come in', 'Vào')}</button></form></section></main></div>`,
  }
}

export function customerPortalLockedSheet(house: House, status: 401 | 404): { title: string; html: string; status: number } {
  const t = tr(house.lang)
  const mark = logoTag(house.logo, house.name, isWord(house.logo) ? 28 : 32, house.mode === 'system' ? undefined : house.mode) || `<b>${safe(house.name)}</b>`
  const title = status === 404
    ? t('Link not valid', 'Liên kết không còn hiệu lực')
    : t('Sign-in link required', 'Cần liên kết đăng nhập')
  const line = status === 404
    ? t('This one-time link has already been used, expired, or does not exist. Ask the shop for a new link.', 'Liên kết dùng một lần này đã được sử dụng, hết hạn hoặc không tồn tại. Hãy liên hệ cửa hàng để nhận liên kết mới.')
    : t('Open the one-time link sent by the shop to view your orders, balance, warranties, and points.', 'Hãy mở liên kết dùng một lần do cửa hàng gửi để xem đơn hàng, công nợ, bảo hành và điểm thưởng của bạn.')
  return {
    title: `${title} · ${house.name}`,
    status,
    html: `<div class="ws-cp"><header class="ws-cp-top">${mark}</header><main><section class="ws-cp-card" data-tone="warn"><h1>${title}</h1><p>${line}</p></section></main></div>`,
  }
}

export function customerPortalSheet(house: House, view: CustomerPortalView): { title: string; html: string; status: number } {
  const t = tr(house.lang)
  const mark = logoTag(house.logo, house.name, isWord(house.logo) ? 28 : 32, house.mode === 'system' ? undefined : house.mode) || `<b>${safe(house.name)}</b>`
  const day = (d: string) => safe(paperDay(d, house.lang, true))
  const money = (cents: number, cur = view.currency) => safe(cashOn(house, cur, [cents])(cents))

  const stats: [string, string][] = [
    [t('Still owed', 'Còn phải trả'), money(view.debt.total, view.debt.currency)],
    [t('Orders', 'Đơn hàng'), String(view.orders.length)],
    ...(view.points ? [[t('Points', 'Điểm thưởng'), String(view.points.balance)] as [string, string]] : []),
    ...(view.tier ? [[t('Tier', 'Hạng thành viên'), safe(view.tier.name)] as [string, string]] : []),
  ]

  const debtHtml = view.debt.total > 0 || view.debt.coming > 0
    ? `<section class="ws-cp-card" data-tone="${view.debt.overdue > 0 ? 'warn' : 'info'}"><h2>${t('What is still owed', 'Công nợ hiện tại')}</h2><p class="ws-cp-big">${money(view.debt.total, view.debt.currency)}</p>${view.debt.overdue > 0 ? `<p class="ws-cp-soft">${t('Overdue:', 'Quá hạn:')} ${money(view.debt.overdue, view.debt.currency)}</p>` : ''}${view.debt.coming > 0 ? `<p class="ws-cp-soft">${t('Transfer on the way:', 'Đang chuyển khoản:')} ${money(view.debt.coming, view.debt.currency)}</p>` : ''}<ul class="ws-cp-list">${view.debt.items.map((item) => `<li><div><b>${safe(item.number)}</b><small>${item.due ? `${t('Due', 'Hạn')} ${day(item.due)}` : t('No day agreed', 'Chưa có hạn trả')}${item.late > 0 ? ` · ${item.late} ${t('days late', 'ngày trễ')}` : ''}</small></div><strong>${money(item.owes, view.debt.currency)}</strong></li>`).join('')}</ul></section>`
    : `<section class="ws-cp-card" data-tone="ok"><h2>${t('What is still owed', 'Công nợ hiện tại')}</h2><p>${t('Nothing is owed right now.', 'Hiện tại bạn không còn công nợ.')}</p></section>`

  const ordersHtml = `<section class="ws-cp-card"><h2>${t('Your orders', 'Đơn hàng của bạn')}</h2>${
    view.orders.length
      ? `<ul class="ws-cp-list">${view.orders.map((ord) => {
          const [en, vi] = ORDER_LABEL[ord.state]
          const summary = ord.items.map((i) => `${i.name}${i.count > 1 ? ` × ${i.count}` : ''}`).join(', ')
          return `<li><div><b>${safe(ord.number)}</b><small>${day(ord.on)} · ${house.lang === 'vi' ? vi : en}</small>${summary ? `<small>${safe(summary)}</small>` : ''}</div><div class="ws-cp-end"><strong>${money(ord.total, ord.currency)}</strong>${ord.owes > 0 ? `<small>${t('Left:', 'Còn:')} ${money(ord.owes, ord.currency)}</small>` : `<small>${t('Paid', 'Đã trả')}</small>`}</div></li>`
        }).join('')}</ul>`
      : `<p class="ws-cp-soft">${t('No orders yet.', 'Chưa có đơn hàng nào.')}</p>`
  }</section>`

  const warrantiesHtml = `<section class="ws-cp-card"><h2>${t('Warranties & claims', 'Bảo hành & sửa chữa')}</h2>${
    view.warranties.length
      ? `<ul class="ws-cp-list">${view.warranties.map((w) => `<li><div><b>${safe(w.item)}</b><small>${w.code ? `${safe(w.code)} · ` : ''}${t('Until', 'Đến')} ${day(w.until)}</small></div><span class="ws-cp-tag" data-ok="${w.inWarranty}">${w.inWarranty ? t('Active', 'Còn hạn') : t('Ended', 'Hết hạn')}</span></li>`).join('')}</ul>`
      : `<p class="ws-cp-soft">${t('No warranties on file.', 'Chưa có sản phẩm bảo hành.')}</p>`
  }${
    view.claims.length
      ? `<ul class="ws-cp-list">${view.claims.map((c) => {
          const [en, vi] = CLAIM_LABEL[c.state]
          return `<li><div><b>${safe(c.item)} (${safe(c.number)})</b><small>${house.lang === 'vi' ? vi : en}</small></div><span class="ws-cp-tag" data-ok="${c.underWarranty}">${c.underWarranty ? t('Covered', 'Bảo hành') : t('Paid repair', 'Sửa dịch vụ')}</span></li>`
        }).join('')}</ul>`
      : ''
  }</section>`

  const pointsHtml = view.points || view.tier || view.coupons.length
    ? `<section class="ws-cp-card"><h2>${t('Points & rewards', 'Điểm thưởng & ưu đãi')}</h2>${
        view.tier ? `<p><b>${safe(view.tier.name)}</b>${view.tier.next ? ` · <span class="ws-cp-soft">${money(view.tier.next.remaining, view.tier.currency)} ${t('to', 'để lên')} ${safe(view.tier.next.name)}</span>` : ''}</p>` : ''
      }${
        view.points ? `<p class="ws-cp-big">${view.points.balance} ${t('points', 'điểm')}</p>${view.points.ends ? `<p class="ws-cp-soft">${view.points.ends.points} ${t('points expire on', 'điểm hết hạn ngày')} ${day(view.points.ends.on)}</p>` : ''}` : ''
      }${
        view.coupons.length
          ? `<ul class="ws-cp-list">${view.coupons.map((cp) => `<li><div><b>${safe(cp.code)}</b><small>${safe(cp.name)}${cp.until ? ` · ${t('until', 'đến')} ${day(cp.until)}` : ''}</small></div><span class="ws-cp-tag" data-ok="${cp.state === 'new'}">${cp.state === 'new' ? t('Ready', 'Chưa dùng') : cp.state === 'used' ? t('Used', 'Đã dùng') : t('Cancelled', 'Đã huỷ')}</span></li>`).join('')}</ul>`
          : ''
      }</section>`
    : ''

  const returnsSection = view.returnsEnabled || view.returns?.length
    ? (() => {
        const eligibleOrders = view.returnsEnabled ? view.orders.filter((o) => o.returnable && o.id) : []
        const listHtml = view.returns?.length
          ? `<ul class="ws-cp-list">${view.returns.map((ret) => {
              const curLabel = RETURN_STEP_LABEL[ret.state][house.lang === 'vi' ? 1 : 0]
              const reasonLabel = REASON_LABEL[ret.reason][house.lang === 'vi' ? 1 : 0]
              const kindLabel = ret.kind === 'exchange' ? t('Exchange', 'Đổi hàng') : t('Return', 'Trả hàng')
              const shipLabel = ret.shippingPayer === 'shop'
                ? t('Shop pays shipping', 'Shop chịu phí ship')
                : `${t('Customer pays shipping', 'Khách chịu phí ship')}${ret.shippingFee > 0 ? ` (${money(ret.shippingFee)})` : ''}`
              const stepsHtml = `<ol class="ws-cp-steps">${ret.steps.map((s) => `<li><b>${safe(RETURN_STEP_LABEL[s.to][house.lang === 'vi' ? 1 : 0])}</b><span>${day(s.on)}</span>${s.why ? `<small>${safe(s.why)}</small>` : ''}</li>`).join('')}</ol>`
              const inspectHtml = ret.inspection?.length
                ? `<p class="ws-cp-soft">${ret.inspection.map((i) => `${i.count} × ${COND_LABEL[i.condition][house.lang === 'vi' ? 1 : 0]}`).join(' · ')}</p>`
                : ''
              const moneyHtml = ret.money
                ? `<p class="ws-cp-soft">${t('Refund:', 'Hoàn lại:')} ${money(ret.money.netRefund, ret.money.currency)} · ${t('Still owed:', 'Còn nợ:')} ${money(ret.money.stillOwes, ret.money.currency)} · ${shipLabel}${ret.money.parts.length ? ` (${ret.money.parts.map((p) => PAY_WAY_LABEL[p.way][house.lang === 'vi' ? 1 : 0]).join(', ')})` : ''}</p>`
                : ''
              return `<li class="ws-cp-ret"><div><b>${safe(ret.number)} · ${kindLabel} (${safe(ret.orderNumber)})</b><small>${safe(reasonLabel)} · ${safe(curLabel)}</small>${ret.exchange ? `<small>${t('Exchange for:', 'Đổi sang:')} ${safe(ret.exchange.name)} × ${ret.exchange.count}${ret.holdActive && ret.holdUntil ? ` (${t('held until', 'giữ hàng đến')} ${day(ret.holdUntil)})` : ''}</small>` : ''}${moneyHtml}${inspectHtml}${ret.refuseWhy ? `<small>${t('Reason:', 'Lý do:')} ${safe(ret.refuseWhy)}</small>` : ''}${stepsHtml}</div></li>`
            }).join('')}</ul>`
          : `<p class="ws-cp-soft">${t('No return or exchange requests yet.', 'Chưa có yêu cầu đổi hoặc trả hàng nào.')}</p>`

        const formsHtml = eligibleOrders.map((ord) => {
          const linesHtml = ord.items.filter((i) => (i.returnable ?? 0) > 0 && i.id).map((item) =>
            `<div class="ws-cp-pick"><label><input type="checkbox" name="line" value="${safe(item.id!)}"> ${safe(item.name)} (${item.returnable})</label><input type="number" name="qty-${safe(item.id!)}" min="1" max="${item.returnable}" value="1"></div>`,
          ).join('')
          const exchHtml = view.exchangeOptions?.length
            ? `<label class="ws-cp-field"><span>${t('Replacement item (for exchange)', 'Sản phẩm muốn đổi (nếu đổi hàng)')}</span><select name="exchangeRow"><option value="">${t('— Select in-stock item —', '— Chọn sản phẩm còn hàng —')}</option>${view.exchangeOptions.map((o) => `<option value="${safe(o.row)}">${safe(o.name)}${o.variant ? ` (${safe(o.variant)})` : ''} · ${money(o.price, o.currency)} (${o.available} ${t('in stock', 'còn hàng')})</option>`).join('')}</select></label>`
            : ''
          return `<form class="ws-cp-form" method="post" action="/k/returns/preview"><input type="hidden" name="order" value="${safe(ord.id!)}"><h3>${t('Request return or exchange for', 'Yêu cầu đổi / trả cho đơn')} ${safe(ord.number)}</h3>${ord.returnUntil ? `<small>${t('Open until', 'Hạn đổi trả đến')} ${day(ord.returnUntil)}</small>` : ''}${linesHtml}<label class="ws-cp-field"><span>${t('Request type', 'Hình thức')}</span><select name="kind"><option value="return">${t('Return for refund', 'Trả hàng hoàn tiền')}</option><option value="exchange">${t('Exchange for another item', 'Đổi sang sản phẩm khác')}</option></select></label>${exchHtml}<label class="ws-cp-field"><span>${t('Reason', 'Lý do')}</span><select name="reason">${Object.entries(REASON_LABEL).map(([k, [en, vi]]) => `<option value="${k}">${house.lang === 'vi' ? vi : en}</option>`).join('')}</select></label><label class="ws-cp-field"><span>${t('Details', 'Mô tả chi tiết')}</span><textarea name="words" rows="2" minlength="3" required></textarea></label><button class="ws-cp-btn" type="submit">${t('Preview refund & send', 'Xem số tiền & tiếp tục')}</button></form>`
        }).join('')

        return `<section class="ws-cp-card"><h2>${t('Returns & exchanges', 'Đổi trả hàng')}</h2>${listHtml}${formsHtml}</section>`
      })()
    : ''

  return {
    title: `${view.customerName} · ${view.shopName}`,
    status: 200,
    html: `<div class="ws-cp"><header class="ws-cp-top"><div>${mark}</div><form method="post" action="/k/out"><button class="ws-cp-out" type="submit">${t('Sign out', 'Đăng xuất')}</button></form></header><main><section class="ws-cp-card"><small>${safe(view.shopName)}</small><h1>${safe(view.customerName)}</h1><dl class="ws-cp-stats">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>${debtHtml}${ordersHtml}${returnsSection}${warrantiesHtml}${pointsHtml}</main></div>`,
  }
}

export const CUSTOMER_PORTAL_CSS = `
.ws-cp, .ws-cp * { box-sizing: border-box; }
.ws-cp { min-block-size: 100dvh; background: var(--sys-surface); color: var(--sys-ink); font: var(--sys-weight-body) var(--sys-text-md)/1.5 var(--sys-font-body); }
.ws-cp > * { inline-size: min(100%, 720px); margin-inline: auto; padding-inline: 18px; }
.ws-cp-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-block-size: 60px; border-block-end: 1px solid var(--sys-line); }
.ws-cp-out { min-block-size: 36px; padding: 6px 12px; border: 1px solid var(--sys-line); border-radius: var(--sys-radius-control, 8px); background: transparent; color: var(--sys-ink); font: var(--sys-weight-body) var(--sys-text-sm)/1.2 var(--sys-font-body); cursor: pointer; }
.ws-cp main { display: grid; gap: 16px; padding-block: 20px 56px; }
.ws-cp h1 { margin: 0; font: var(--sys-weight-display) var(--sys-text-2xl)/1.2 var(--sys-font-display); }
.ws-cp h2 { margin: 0; font-size: var(--sys-text-md); font-weight: var(--sys-weight-display); }
.ws-cp p { margin: 0; }
.ws-cp-big { font: var(--sys-weight-display) var(--sys-text-xl, 1.35rem)/1.2 var(--sys-font-display); font-variant-numeric: tabular-nums; }
.ws-cp-soft { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); }
.ws-cp-card { display: grid; gap: 10px; padding: 16px; min-inline-size: 0; border: 1px solid var(--sys-line); border-radius: var(--sys-radius-surface); background: var(--sys-surface-raised, var(--sys-surface)); }
.ws-cp-card[data-tone='ok'] { border-color: var(--sys-ok-mark, var(--sys-line-strong)); }
.ws-cp-card[data-tone='info'] { border-color: var(--sys-action, var(--sys-line-strong)); }
.ws-cp-card[data-tone='warn'] { border-color: var(--sys-warn-ink, var(--sys-line-strong)); background: var(--sys-warn-tint, var(--sys-surface-sunken)); }
.ws-cp-card small { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); display: block; }
.ws-cp-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin: 4px 0 0; }
.ws-cp-stats > div { padding: 10px; border: 1px solid var(--sys-line); border-radius: var(--sys-radius-control, 8px); min-inline-size: 0; }
.ws-cp-stats dt { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); }
.ws-cp-stats dd { margin: 2px 0 0; font-weight: var(--sys-weight-display); font-variant-numeric: tabular-nums; }
.ws-cp-list { list-style: none; margin: 0; padding: 0; display: grid; min-inline-size: 0; }
.ws-cp-list li { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding-block: 10px; border-block-start: 1px solid var(--sys-line); min-inline-size: 0; }
.ws-cp-list li > div { min-inline-size: 0; overflow-wrap: anywhere; }
.ws-cp-list li:first-child { border-block-start: 0; padding-block-start: 2px; }
.ws-cp-end { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ws-cp-tag { font-size: var(--sys-text-xs, 12px); padding: 2px 8px; border-radius: 999px; border: 1px solid var(--sys-line); color: var(--sys-ink-muted); white-space: nowrap; }
.ws-cp-tag[data-ok='true'] { border-color: var(--sys-ok-mark, var(--sys-line-strong)); color: var(--sys-ok-ink, var(--sys-ink)); }
.ws-cp-ret { display: grid !important; }
.ws-cp-steps { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 6px; }
.ws-cp-steps li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; padding-inline-start: 10px; border-inline-start: 2px solid var(--sys-line); font-size: var(--sys-text-sm); }
.ws-cp-facts { display: grid; gap: 6px; margin: 0; }
.ws-cp-facts > div { display: flex; justify-content: space-between; gap: 12px; padding-block: 4px; border-block-start: 1px solid var(--sys-line); }
.ws-cp-facts dt { color: var(--sys-ink-muted); } .ws-cp-facts dd { margin: 0; text-align: end; font-variant-numeric: tabular-nums; }
.ws-cp-form { display: grid; gap: 10px; min-inline-size: 0; padding-block-start: 12px; border-block-start: 1px solid var(--sys-line); }
.ws-cp-form h3 { margin: 0; font-size: var(--sys-text-md); }
.ws-cp-pick { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-inline-size: 0; }
.ws-cp-pick input[type='number'] { inline-size: 72px; padding: 6px; border: 1px solid var(--sys-line); border-radius: 6px; background: var(--sys-surface); color: var(--sys-ink); }
.ws-cp-field { display: grid; gap: 4px; min-inline-size: 0; font-size: var(--sys-text-sm); }
.ws-cp-field :is(select, textarea, input) { inline-size: 100%; max-inline-size: 100%; min-inline-size: 0; padding: 8px; border: 1px solid var(--sys-line); border-radius: 6px; background: var(--sys-surface); color: var(--sys-ink); font: inherit; }
.ws-cp-btn { min-block-size: 42px; padding: 8px 16px; border: 0; border-radius: var(--sys-radius-control, 8px); background: var(--sys-action); color: var(--sys-on-action, #fff); font: var(--sys-weight-strong) var(--sys-text-md)/1.2 var(--sys-font-body); cursor: pointer; justify-self: start; }
`
