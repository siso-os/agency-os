// origin: siso build. Public no-login site-readiness photo upload page (/s/<token>).
// Strict allowlist: never renders customer name, phone, address, order number, prices, staff names, or other orders' data. Pure HTML, zero script.
import { isWord, logoTag } from '@siso-blocks/bos'
import type { House, Lang } from '../base/model.ts'
import { safe } from '../docs/html.ts'
import { paperDay } from '../print/papers.ts'

export interface PublicSiteSlot {
  id: string
  label: string
  hint?: string
  uploaded: boolean
}

export interface PublicSiteItem {
  id: string
  label: string
  spec?: string
  slots: PublicSiteSlot[]
}

/** Strictly allowlisted public view of a pre-delivery site-readiness check. */
export interface PublicSiteCheck {
  shopName: string
  until: string
  items: PublicSiteItem[]
  allUploaded: boolean
  approved: boolean
  rejectedWhy?: string
}

const tr = (lang: Lang) => (en: string, vi: string) => (lang === 'vi' ? vi : en)

export function siteCheckSheet(
  house: House,
  view: PublicSiteCheck | null,
  actionPath = '',
  notice?: { tone: 'ok' | 'warn'; text: string },
): { title: string; html: string; status: number } {
  const t = tr(house.lang)
  const mark = logoTag(house.logo, house.name, isWord(house.logo) ? 28 : 32, house.mode === 'system' ? undefined : house.mode) || `<b>${safe(house.name)}</b>`

  if (!view) {
    const title = t('Site check not found', 'Không tìm thấy liên kết kiểm tra')
    return {
      title,
      status: 404,
      html: `<div class="ws-sc"><header class="ws-sc-top">${mark}</header><main><section class="ws-sc-card" data-tone="warn"><h1>${title}</h1><p>${t('This link is invalid, expired, or no longer needed.', 'Liên kết này không hợp lệ, đã hết hạn hoặc không còn cần nữa.')}</p></section></main></div>`,
    }
  }

  const title = `${t('Site readiness photos', 'Ảnh kiểm tra trước khi lắp đặt')} · ${view.shopName}`
  const statusLine = view.approved
    ? t('Approved — ready for delivery.', 'Đã duyệt — sẵn sàng giao hàng.')
    : view.allUploaded
      ? t('Photos received — waiting for team review.', 'Đã nhận ảnh — đang chờ kỹ thuật kiểm tra.')
      : t('Upload clear photos of the installation site so we can check everything before delivery.', 'Tải lên ảnh rõ vị trí lắp đặt để bên mình kiểm tra trước khi giao hàng.')

  const banner = notice
    ? `<p class="ws-sc-msg" data-tone="${notice.tone}" role="status">${safe(notice.text)}</p>`
    : view.rejectedWhy
      ? `<p class="ws-sc-msg" data-tone="warn" role="status">${t('Please retake photos:', 'Vui lòng chụp lại ảnh:')} ${safe(view.rejectedWhy)}</p>`
      : ''

  const itemsHtml = view.items.map((item, idx) => {
    const slotsHtml = item.slots.map((slot) => {
      const field = `slot:${item.id}:${slot.id}`
      const badge = slot.uploaded
        ? `<span class="ws-sc-tag" data-ok="true">${t('Uploaded', 'Đã gửi')}</span>`
        : `<span class="ws-sc-tag">${t('Required', 'Cần gửi')}</span>`
      return `<div class="ws-sc-slot"><div><label for="${safe(field)}"><b>${safe(slot.label)}</b>${badge}</label>${slot.hint ? `<small>${safe(slot.hint)}</small>` : ''}</div><input id="${safe(field)}" name="${safe(field)}" type="file" accept="image/jpeg,image/png,image/webp"></div>`
    }).join('')
    return `<section class="ws-sc-card"><h2>${idx + 1}. ${safe(item.label)}</h2>${item.spec ? `<p class="ws-sc-soft">${safe(item.spec)}</p>` : ''}${slotsHtml}</section>`
  }).join('')

  const dayStr = safe(paperDay(view.until, house.lang, true))
  const privacy = t(
    'Photos are used only by the shop team to verify installation readiness before delivery (JPEG, PNG, or WebP, up to 500 KB each).',
    'Ảnh chỉ dùng để đội ngũ cửa hàng kiểm tra điều kiện lắp đặt trước khi giao hàng (JPEG, PNG hoặc WebP, tối đa 500 KB mỗi ảnh).',
  )

  return {
    title,
    status: 200,
    html: `<div class="ws-sc"><header class="ws-sc-top">${mark}</header><main><section class="ws-sc-card" data-tone="${view.approved ? 'ok' : view.allUploaded ? 'info' : 'neutral'}"><small>${safe(view.shopName)}</small><h1>${t('Site readiness check', 'Kiểm tra mặt bằng lắp đặt')}</h1><p>${statusLine}</p><p class="ws-sc-soft">${t('Link open until', 'Liên kết có hiệu lực đến')} ${dayStr}</p></section>${banner}<form class="ws-sc-form" method="post" action="${safe(actionPath)}" enctype="multipart/form-data">${itemsHtml}<button class="ws-sc-btn" type="submit">${t('Send photos', 'Gửi ảnh')}</button></form><p class="ws-sc-soft">${privacy}</p></main></div>`,
  }
}

export const SITE_CHECK_CSS = `
.ws-sc, .ws-sc * { box-sizing: border-box; }
.ws-sc { min-block-size: 100dvh; background: var(--sys-surface); color: var(--sys-ink); font: var(--sys-weight-body) var(--sys-text-md)/1.5 var(--sys-font-body); }
.ws-sc > * { inline-size: min(100%, 520px); margin-inline: auto; padding-inline: 18px; }
.ws-sc-top { display: flex; align-items: center; min-block-size: 60px; border-block-end: 1px solid var(--sys-line); }
.ws-sc main { display: grid; gap: 16px; padding-block: 20px 56px; }
.ws-sc h1 { margin: 0; font: var(--sys-weight-display) var(--sys-text-2xl)/1.2 var(--sys-font-display); }
.ws-sc h2 { margin: 0; font-size: var(--sys-text-md); font-weight: var(--sys-weight-display); }
.ws-sc p { margin: 0; }
.ws-sc-soft { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); }
.ws-sc-card { display: grid; gap: 10px; padding: 16px; border: 1px solid var(--sys-line); border-radius: var(--sys-radius-surface); background: var(--sys-surface-raised, var(--sys-surface)); }
.ws-sc-card[data-tone='ok'] { border-color: var(--sys-ok-mark, var(--sys-line-strong)); }
.ws-sc-card[data-tone='info'] { border-color: var(--sys-action, var(--sys-line-strong)); }
.ws-sc-card[data-tone='warn'] { border-color: var(--sys-warn-ink, var(--sys-line-strong)); background: var(--sys-warn-tint, var(--sys-surface-sunken)); }
.ws-sc-card small { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); }
.ws-sc-msg { padding: 12px 14px; border-radius: var(--sys-radius-surface); border: 1px solid var(--sys-line); font-size: var(--sys-text-sm); }
.ws-sc-msg[data-tone='ok'] { border-color: var(--sys-ok-mark, var(--sys-line-strong)); }
.ws-sc-msg[data-tone='warn'] { border-color: var(--sys-warn-ink, var(--sys-line-strong)); background: var(--sys-warn-tint, var(--sys-surface-sunken)); }
.ws-sc-form { display: grid; gap: 14px; }
.ws-sc-slot { display: grid; gap: 6px; padding-block-start: 10px; border-block-start: 1px solid var(--sys-line); }
.ws-sc-slot label { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ws-sc-slot input[type='file'] { inline-size: 100%; font-size: var(--sys-text-sm); }
.ws-sc-tag { font-size: var(--sys-text-xs, 12px); padding: 2px 8px; border-radius: 999px; border: 1px solid var(--sys-line); color: var(--sys-ink-muted); white-space: nowrap; }
.ws-sc-tag[data-ok='true'] { border-color: var(--sys-ok-mark, var(--sys-line-strong)); color: var(--sys-ok-ink, var(--sys-ink)); }
.ws-sc-btn { min-block-size: 44px; padding: 10px 18px; border: 0; border-radius: var(--sys-radius-control, 8px); background: var(--sys-action); color: var(--sys-on-action, #fff); font: var(--sys-weight-strong) var(--sys-text-md)/1.2 var(--sys-font-body); cursor: pointer; }
`
