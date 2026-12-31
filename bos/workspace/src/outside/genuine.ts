// origin: siso build. Public no-login product authenticity & owner registration page (/v/<token>).
// Strict allowlist: never renders buyer name, owner phone, price, invoice number, cost, or supplier. Pure HTML, zero script.
import { isWord, logoTag } from '@siso-blocks/bos'
import type { House, Lang } from '../base/model.ts'
import { safe } from '../docs/html.ts'
import { count, paperDay } from '../print/papers.ts'

export type GenuineState = 'valid' | 'old_gen' | 'bad_sig' | 'not_found' | 'offline'
export type RegOutcome = 'accepted' | 'already_owner' | 'pending_review' | 'rate_limited' | 'bad_phone'

/** Strictly allowlisted public authenticity view — contains zero customer PII, price, invoice, cost or supplier fields. */
export interface PublicGenuine {
  state: GenuineState
  pieceCode?: string
  productName?: string
  lotCode?: string
  soldDate?: string
  warrantyMonths?: number
  endDate?: string
  inWarranty?: boolean
  daysLeft?: number
  status?: 'active' | 'returned' | 'in_stock'
  hasOwner?: boolean
  scanCount?: number
  distinctPlaces?: number
  cloneWarning?: boolean
}

export interface GenuineOn { house: House; token: string }
const tr = (lang: Lang) => (en: string, vi: string) => (lang === 'vi' ? vi : en)

export function genuineSheet({ house, token }: GenuineOn, view: PublicGenuine, reg?: RegOutcome): { title: string; html: string; status: number } {
  const t = tr(house.lang), mark = logoTag(house.logo, house.name, isWord(house.logo) ? 28 : 32, house.mode === 'system' ? undefined : house.mode) || `<b>${safe(house.name)}</b>`
  const day = (d: string) => safe(paperDay(d, house.lang, true))
  const many = (n: number) => safe(count(n, house.lang))

  let status = 200, title = t('Product check', 'Kiểm tra hàng chính hãng'), body = ''
  if (view.state === 'offline') {
    status = 503
    body = `<section class="ws-gv-card" data-tone="warn"><h1>${t('Check unavailable right now', 'Tạm thời chưa kiểm tra được')}</h1><p>${t('Please try again later or contact the seller directly.', 'Vui lòng thử lại sau hoặc liên hệ trực tiếp với cửa hàng.')}</p></section>`
  } else if (view.state === 'bad_sig') {
    status = 400
    body = `<section class="ws-gv-card" data-tone="danger"><h1>${t('Code could not be verified', 'Mã không hợp lệ')}</h1><p>${t('This sticker’s signature does not match. It may have been altered or copied. Please contact us before using this product.', 'Chữ ký trên tem không khớp. Tem có thể đã bị sửa hoặc làm giả. Hãy liên hệ với chúng tôi trước khi dùng.')}</p></section>`
  } else if (view.state === 'old_gen') {
    status = 200
    body = `<section class="ws-gv-card" data-tone="warn"><h1>${t('This sticker was replaced', 'Tem này đã được cấp lại')}</h1><p>${t('A newer sticker has been issued for this product, so this older code is no longer valid. Contact us if you need help.', 'Sản phẩm này đã được cấp tem mới nên mã cũ không còn hiệu lực. Hãy liên hệ nếu bạn cần hỗ trợ.')}</p></section>`
  } else if (view.state === 'not_found') {
    status = 404
    body = `<section class="ws-gv-card" data-tone="warn"><h1>${t('Product not found', 'Không tìm thấy sản phẩm')}</h1><p>${t('We do not have a record matching this code. Check the label or contact us.', 'Chúng tôi không tìm thấy sản phẩm khớp với mã này. Hãy kiểm tra lại tem hoặc liên hệ cửa hàng.')}</p></section>`
  } else {
    title = `${view.productName ?? t('Genuine product', 'Hàng chính hãng')} · ${house.name}`
    const facts: [string, string][] = [
      ...(view.productName ? [[t('Product', 'Sản phẩm'), `<b>${safe(view.productName)}</b>`] as [string, string]] : []),
      ...(view.pieceCode ? [[t('Code', 'Mã sản phẩm'), `<code class="ws-gv-code">${safe(view.pieceCode)}</code>`] as [string, string]] : []),
      ...(view.lotCode ? [[t('Batch / lot', 'Số lô'), `<code class="ws-gv-code">${safe(view.lotCode)}</code>`] as [string, string]] : []),
      ...(view.soldDate ? [[t('Sold on', 'Ngày bán'), day(view.soldDate)] as [string, string]] : []),
    ]
    const warrantyCard = view.endDate
      ? `<section class="ws-gv-card" data-tone="${view.inWarranty ? 'ok' : 'muted'}"><h2>${view.inWarranty ? t('Under warranty', 'Còn bảo hành') : t('Warranty ended', 'Hết bảo hành')}</h2><p>${t('Runs until', 'Thời hạn đến')} <b>${day(view.endDate)}</b>${view.inWarranty && view.daysLeft !== undefined ? ` (${many(view.daysLeft)} ${t(view.daysLeft === 1 ? 'day left' : 'days left', 'ngày còn lại')})` : ''}.</p></section>`
      : view.warrantyMonths === 0 ? `<section class="ws-gv-card"><h2>${t('Tracked item', 'Sản phẩm có theo dõi')}</h2><p>${t('Genuine item without a separate warranty period.', 'Hàng chính hãng, không áp dụng thời hạn bảo hành riêng.')}</p></section>` : ''
    const cloneBanner = view.cloneWarning
      ? `<section class="ws-gv-card" data-tone="warn" role="alert"><h2>${t('Scanned in many places', 'Mã được quét ở nhiều nơi')}</h2><p>${t(`This sticker has been scanned from ${many(view.distinctPlaces ?? 0)} different places. If you just opened a new box, please contact us to verify it.`, `Tem này đã được quét từ ${many(view.distinctPlaces ?? 0)} nơi khác nhau. Nếu bạn mới mở hộp, hãy liên hệ chúng tôi để kiểm tra.`)}</p></section>`
      : ''
    const regBanner = reg ? ({
      accepted: `<p class="ws-gv-msg" data-tone="ok" role="status">${t('Registered. You are now recorded as the owner of this product.', 'Đã đăng ký thành công. Bạn đã được ghi nhận là chủ sở hữu sản phẩm này.')}</p>`,
      already_owner: `<p class="ws-gv-msg" data-tone="ok" role="status">${t('This phone number is already registered as the owner.', 'Số điện thoại này đã được đăng ký là chủ sở hữu.')}</p>`,
      pending_review: `<p class="ws-gv-msg" data-tone="warn" role="status">${t('This product already has a registered owner. Your transfer request has been sent to our team to verify.', 'Sản phẩm này đã có người đăng ký trước đó. Yêu cầu chuyển quyền của bạn đã được gửi để nhân viên xác minh.')}</p>`,
      rate_limited: `<p class="ws-gv-msg" data-tone="danger" role="alert">${t('Too many registration attempts. Please try again later.', 'Quá nhiều lần đăng ký. Vui lòng thử lại sau.')}</p>`,
      bad_phone: `<p class="ws-gv-msg" data-tone="danger" role="alert">${t('Please enter a valid phone number.', 'Vui lòng nhập số điện thoại hợp lệ.')}</p>`,
    })[reg] : ''
    if (reg === 'rate_limited') status = 429
    else if (reg === 'bad_phone') status = 400
    const regForm = `<section class="ws-gv-card"><h2>${view.hasOwner ? t('Ownership transfer', 'Chuyển quyền sở hữu') : t('Register as owner', 'Đăng ký chủ sở hữu')}</h2>${regBanner}<p class="ws-gv-hint">${view.hasOwner ? t('Already registered. If you bought or received this item second-hand, enter your phone number to request a transfer.', 'Sản phẩm đã có chủ đăng ký. Nếu bạn là chủ mới, nhập số điện thoại để gửi yêu cầu xác minh.') : t('Register your phone number so we can look up your warranty quickly.', 'Đăng ký số điện thoại để tra cứu bảo hành nhanh hơn.')}</p><form method="post" action="/v/${encodeURIComponent(token)}/register" class="ws-gv-form"><label>${t('Phone number', 'Số điện thoại')}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="32" required></label><label>${t('Your name (optional)', 'Họ tên (không bắt buộc)')}<input name="name" autocomplete="name" maxlength="100"></label><button class="ws-gv-btn">${view.hasOwner ? t('Request transfer', 'Gửi yêu cầu') : t('Register', 'Đăng ký')}</button></form></section>`
    body = `<section class="ws-gv-card" data-tone="ok"><small>${safe(house.name)}</small><h1>${t('Genuine product', 'Hàng chính hãng')}</h1><dl class="ws-gv-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>${cloneBanner}${warrantyCard}${regForm}<p class="ws-gv-foot">${t('Total verified scans:', 'Số lượt quét hợp lệ:')} ${many(view.scanCount ?? 0)}</p>`
  }

  return {
    title, status,
    html: `<div class="ws-gv"><header class="ws-gv-top">${mark}</header><main>${body}</main></div>`,
  }
}

export const GENUINE_CSS = `
.ws-gv, .ws-gv * { box-sizing: border-box; }
.ws-gv { min-block-size: 100dvh; background: var(--sys-surface); color: var(--sys-ink); font: var(--sys-weight-body) var(--sys-text-md)/1.5 var(--sys-font-body); }
.ws-gv > * { inline-size: min(100%, 480px); margin-inline: auto; padding-inline: 18px; }
.ws-gv-top { display: flex; align-items: center; min-block-size: 60px; border-block-end: 1px solid var(--sys-line); }
.ws-gv main { display: grid; gap: 16px; padding-block: 20px 56px; }
.ws-gv h1 { margin: 0; font: var(--sys-weight-display) var(--sys-text-2xl)/1.2 var(--sys-font-display); }
.ws-gv h2 { margin: 0; font-size: var(--sys-text-md); font-weight: var(--sys-weight-display); }
.ws-gv p { margin: 0; }
.ws-gv-card { display: grid; gap: 10px; padding: 16px; border: 1px solid var(--sys-line); border-radius: var(--sys-radius-surface); background: var(--sys-surface-raised, var(--sys-surface)); }
.ws-gv-card[data-tone='ok'] { border-color: var(--sys-ok-mark, var(--sys-line-strong)); }
.ws-gv-card[data-tone='warn'] { border-color: var(--sys-warn-ink, var(--sys-line-strong)); background: var(--sys-warn-tint, var(--sys-surface-sunken)); }
.ws-gv-card[data-tone='danger'] { border-color: var(--sys-crit-ink); background: var(--sys-crit-tint, var(--sys-surface-sunken)); }
.ws-gv-card small { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); }
.ws-gv-facts { display: grid; gap: 6px; margin: 0; }
.ws-gv-facts > div { display: flex; justify-content: space-between; gap: 12px; padding-block: 4px; border-block-start: 1px solid var(--sys-line); }
.ws-gv-facts dt { color: var(--sys-ink-muted); } .ws-gv-facts dd { margin: 0; text-align: end; }
.ws-gv-code { font-family: ui-monospace, monospace; }
.ws-gv-hint, .ws-gv-foot { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); }
.ws-gv-foot { text-align: center; }
.ws-gv-msg { padding: 10px 12px; border-radius: var(--sys-radius-field); font-weight: var(--sys-weight-display); }
.ws-gv-msg[data-tone='ok'] { background: var(--sys-action-tint); }
.ws-gv-msg[data-tone='warn'] { background: var(--sys-warn-tint, var(--sys-surface-sunken)); color: var(--sys-warn-ink); }
.ws-gv-msg[data-tone='danger'] { background: var(--sys-crit-tint, var(--sys-surface-sunken)); color: var(--sys-crit-ink); }
.ws-gv-form { display: grid; gap: 12px; }
.ws-gv-form label { display: grid; gap: 6px; }
.ws-gv-form input { min-block-size: 46px; inline-size: 100%; padding: 0 12px; border: 1px solid var(--sys-line-strong); border-radius: var(--sys-radius-field); background: var(--sys-surface); color: inherit; font: inherit; font-size: 16px; }
.ws-gv-btn { display: inline-flex; align-items: center; justify-content: center; min-block-size: 48px; padding: 0 22px; border: 0; border-radius: var(--sys-radius-surface); background: var(--sys-action); color: var(--sys-ink-on-action); font: inherit; font-weight: var(--sys-weight-display); cursor: pointer; }
`
