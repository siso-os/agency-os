// origin: siso build. Stable keys for manifests and bilingual library facets.
import { foldVi } from '../base/fold.ts'

const label = (vi: string, en: string) => ({ vi, en })
export const mediaTaxonomy = {
  contentType: {
    product_hero: label('Ảnh chính sản phẩm', 'Product hero'),
    product_detail: label('Chi tiết sản phẩm', 'Product detail'),
    colour_variant: label('Biến thể màu', 'Colour variant'),
    lifestyle: label('Ảnh đời sống', 'Lifestyle'),
    spec_sheet: label('Thông số kỹ thuật', 'Spec sheet'),
    install_guide: label('Hướng dẫn lắp đặt', 'Installation guide'),
    social_reel: label('Video ngắn', 'Social reel'),
    customer_review: label('Đánh giá của khách hàng', 'Customer review'),
    ad_creative: label('Nội dung quảng cáo', 'Ad creative'),
    brand_kit: label('Bộ nhận diện thương hiệu', 'Brand kit'),
  },
  channel: {
    web: label('Trang web', 'Web'), facebook: label('Facebook', 'Facebook'),
    instagram: label('Instagram', 'Instagram'), tiktok: label('TikTok', 'TikTok'),
    shopee: label('Shopee', 'Shopee'), lazada: label('Lazada', 'Lazada'),
    zalo: label('Zalo', 'Zalo'), youtube: label('YouTube', 'YouTube'), print: label('In ấn', 'Print'),
  },
  rightsStatus: {
    own_original: label('Tự sản xuất', 'Own original'),
    supplier_cleared: label('Nhà cung cấp cho phép', 'Supplier cleared'),
    licensed: label('Đã cấp phép', 'Licensed'),
    needs_review: label('Cần xem xét', 'Needs review'),
    restricted: label('Hạn chế', 'Restricted'),
  },
}

type Vocabulary = typeof mediaTaxonomy
type Links = 'productCode' | 'colourSlug' | 'campaignTag'
export type MediaLabels = { [K in keyof Vocabulary]?: keyof Vocabulary[K] } & Partial<Record<Links, string>>
const slug = (text: string) => foldVi(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const links = new Set(['productCode', 'colourSlug', 'campaignTag'])

export function validateMediaLabels(value: unknown): MediaLabels {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('labels')
  const out: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw !== 'string' || raw.length > 128) throw new TypeError(key)
    if (links.has(key)) {
      const normalized = slug(raw)
      if (!normalized) throw new TypeError(key)
      out[key] = key === 'productCode' ? normalized.toUpperCase() : normalized
    } else {
      if (!Object.hasOwn(mediaTaxonomy, key) || !Object.hasOwn(mediaTaxonomy[key as keyof Vocabulary], raw)) throw new TypeError(key)
      out[key] = raw
    }
  }
  return out
}

function match<K extends 'channel' | 'contentType'>(facet: K, part: string) {
  const choices = mediaTaxonomy[facet]
  return (Object.keys(choices) as (keyof typeof choices & string)[]).find(key => {
    const words = choices[key] as { vi: string; en: string }
    return [key, words.vi, words.en].some(word => slug(word) === part)
  })
}

// More specific names nearer the file win. A folder can never grant usage rights.
export function inferLabelsFromDrivePath(path: string): MediaLabels {
  const labels: MediaLabels = { rightsStatus: 'needs_review' }
  const parts = path.replace(/\.[^./]+$/, '').split('/').map(slug)
  for (const [i, part] of parts.entries()) {
    const channel = match('channel', part)
    if (channel) labels.channel = channel
    const content = match('contentType', part)
    if (content) labels.contentType = content
    if (part === 'hero' || part === 'anh-chinh') labels.contentType = 'product_hero'
    if (part === 'detail' || part === 'chi-tiet') labels.contentType = 'product_detail'
    if (/^(mau|colou?r)-./.test(part) && !content) {
      labels.colourSlug = part.slice(part.indexOf('-') + 1)
      labels.contentType ??= 'colour_variant'
    }
    if (part && ['san-pham', 'products'].includes(parts[i - 1] ?? '')) labels.productCode = part.toUpperCase()
    if (part.startsWith('sku-') && part.length > 4) labels.productCode = part.slice(4).toUpperCase()
    if (part && ['chien-dich', 'campaigns'].includes(parts[i - 1] ?? '')) labels.campaignTag = part
  }
  return labels
}
