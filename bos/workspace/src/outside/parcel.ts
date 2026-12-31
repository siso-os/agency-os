// origin: siso build. Public no-login parcel tracking page (/d/<token>).
// Strict allowlist: never renders recipient name, phone, street address, driver, order/invoice/parcel/carrier codes, notes, fees, prices, or other customers' data. Pure HTML, zero script.
import { isWord, logoTag } from '@siso-blocks/bos'
import type { House, Lang, ParcelState } from '../base/model.ts'
import { safe } from '../docs/html.ts'
import { cashOn, paperDay } from '../print/papers.ts'

export interface PublicParcelStep {
  state: ParcelState
  on: string
}

/** Strictly allowlisted public parcel tracking view — zero PII or internal identifiers. */
export interface PublicParcel {
  shopName: string
  carrier: string
  state: ParcelState
  codToPay: number | null
  currency: string | null
  steps: PublicParcelStep[]
}

const tr = (lang: Lang) => (en: string, vi: string) => (lang === 'vi' ? vi : en)

const STATE_LABEL: Record<ParcelState, [en: string, vi: string, tone: string]> = {
  made: ['Preparing parcel', 'Đang chuẩn bị hàng', 'neutral'],
  taken: ['With the carrier', 'Đã giao đơn vị vận chuyển', 'info'],
  out: ['Out for delivery', 'Đang giao đến bạn', 'info'],
  over: ['Delivered', 'Đã giao hàng', 'ok'],
  back: ['Returning to shop', 'Đang hoàn về cửa hàng', 'warn'],
  off: ['Cancelled', 'Đã huỷ', 'neutral'],
}

export function parcelSheet(house: House, view: PublicParcel | null): { title: string; html: string; status: number } {
  const t = tr(house.lang)
  const mark = logoTag(house.logo, house.name, isWord(house.logo) ? 28 : 32, house.mode === 'system' ? undefined : house.mode) || `<b>${safe(house.name)}</b>`
  const day = (d: string) => safe(paperDay(d, house.lang, true))

  if (!view) {
    const title = t('Delivery not found', 'Không tìm thấy đơn giao hàng')
    return {
      title,
      status: 404,
      html: `<div class="ws-pt"><header class="ws-pt-top">${mark}</header><main><section class="ws-pt-card" data-tone="warn"><h1>${title}</h1><p>${t('This delivery link is invalid or no longer available.', 'Liên kết theo dõi không hợp lệ hoặc không còn tồn tại.')}</p></section></main></div>`,
    }
  }

  const [enLabel, viLabel, tone] = STATE_LABEL[view.state]
  const currentLabel = house.lang === 'vi' ? viLabel : enLabel
  const codText = view.codToPay !== null && view.codToPay > 0 && view.currency
    ? cashOn(house, view.currency, [view.codToPay])(view.codToPay)
    : null

  const title = `${currentLabel} · ${view.shopName}`
  const facts: [string, string][] = [
    [t('Shop', 'Cửa hàng'), `<b>${safe(view.shopName)}</b>`],
    [t('Carrier', 'Đơn vị giao hàng'), safe(view.carrier)],
    ...(codText ? [[t('Cash on delivery', 'Thu khi giao'), `<b>${safe(codText)}</b>`] as [string, string]] : []),
  ]
  const timeline = view.steps.map((step, idx) => {
    const [sEn, sVi] = STATE_LABEL[step.state]
    const label = house.lang === 'vi' ? sVi : sEn
    const isCurrent = idx === view.steps.length - 1
    return `<li${isCurrent ? ' data-now="true"' : ''}><b>${safe(label)}</b><span>${day(step.on)}</span></li>`
  }).join('')

  return {
    title,
    status: 200,
    html: `<div class="ws-pt"><header class="ws-pt-top">${mark}</header><main><section class="ws-pt-card" data-tone="${tone}"><small>${safe(view.shopName)}</small><h1>${safe(currentLabel)}</h1><dl class="ws-pt-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section><section class="ws-pt-card"><h2>${t('Delivery progress', 'Hành trình giao hàng')}</h2><ol class="ws-pt-way">${timeline}</ol></section></main></div>`,
  }
}

export const PARCEL_CSS = `
.ws-pt, .ws-pt * { box-sizing: border-box; }
.ws-pt { min-block-size: 100dvh; background: var(--sys-surface); color: var(--sys-ink); font: var(--sys-weight-body) var(--sys-text-md)/1.5 var(--sys-font-body); }
.ws-pt > * { inline-size: min(100%, 480px); margin-inline: auto; padding-inline: 18px; }
.ws-pt-top { display: flex; align-items: center; min-block-size: 60px; border-block-end: 1px solid var(--sys-line); }
.ws-pt main { display: grid; gap: 16px; padding-block: 20px 56px; }
.ws-pt h1 { margin: 0; font: var(--sys-weight-display) var(--sys-text-2xl)/1.2 var(--sys-font-display); }
.ws-pt h2 { margin: 0; font-size: var(--sys-text-md); font-weight: var(--sys-weight-display); }
.ws-pt p { margin: 0; }
.ws-pt-card { display: grid; gap: 10px; padding: 16px; border: 1px solid var(--sys-line); border-radius: var(--sys-radius-surface); background: var(--sys-surface-raised, var(--sys-surface)); }
.ws-pt-card[data-tone='ok'] { border-color: var(--sys-ok-mark, var(--sys-line-strong)); }
.ws-pt-card[data-tone='info'] { border-color: var(--sys-action, var(--sys-line-strong)); }
.ws-pt-card[data-tone='warn'] { border-color: var(--sys-warn-ink, var(--sys-line-strong)); background: var(--sys-warn-tint, var(--sys-surface-sunken)); }
.ws-pt-card small { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); }
.ws-pt-facts { display: grid; gap: 6px; margin: 0; }
.ws-pt-facts > div { display: flex; justify-content: space-between; gap: 12px; padding-block: 4px; border-block-start: 1px solid var(--sys-line); }
.ws-pt-facts dt { color: var(--sys-ink-muted); } .ws-pt-facts dd { margin: 0; text-align: end; }
.ws-pt-way { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.ws-pt-way li { display: flex; justify-content: space-between; gap: 12px; padding-inline-start: 14px; border-inline-start: 2px solid var(--sys-line); }
.ws-pt-way li[data-now='true'] { border-inline-start-color: var(--sys-action); }
.ws-pt-way span { color: var(--sys-ink-muted); font-size: var(--sys-text-sm); white-space: nowrap; }
`
