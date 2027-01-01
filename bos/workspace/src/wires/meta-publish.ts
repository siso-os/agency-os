// origin: siso build. Facebook Page and Instagram publishing + post insights through the SAME Meta door
// and sealed vault tokens (`wire/messenger`, `wire/instagram`) built for the inbox webhook connector.
// Never publishes without a human approval check in the caller (`marketing/publish.ts`).
// Ads figures are intentionally NOT built here; required permissions are listed in `META_POST_RIGHTS`.
import { GRAPH } from './whatsapp.ts'

export type MetaPublishChannel = 'messenger' | 'instagram'
/** Same shape as `MetaKeys` in `wires/meta.ts` (`wire/messenger` = Facebook Page, `wire/instagram` = IG Professional Account). */
export interface MetaPublishKeys { pageId: string; key: string; secret: string; check: string }
type Fetch = (input: string, init?: RequestInit) => Promise<Response>
type Json = Record<string, any>

/** Exact rights required on the shop's own Meta app / System User token (never creates an account). */
export const META_POST_RIGHTS = {
  facebookPage: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
  instagram: ['instagram_basic', 'instagram_content_publish'],
  postInsights: ['read_insights', 'instagram_manage_insights'],
  adsReadOnlyDocs: ['ads_read', 'Ad Account ID (act_...)', 'System User token (not built — docs only)'],
} as const

export type MetaPublishResult =
  | { ok: true; id: string; url: string }
  | { ok: false; why: string; code?: number }

export interface MetaInsightsResult {
  ok: boolean
  seen?: number
  pressed?: number
  why?: string
}

/** Validates that a media URL is a public HTTPS address Meta can fetch. */
export function isPublicHttpsImage(raw: string | undefined): boolean {
  if (!raw) return false
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password) return false
    const host = u.hostname.toLowerCase()
    if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local') || !host.includes('.')) return false
    return true
  } catch {
    return false
  }
}

/** Turns Meta Graph API errors into plain Vietnamese or English sentences for shop staff. */
export function plainMetaPublishError(status: number, code: number | undefined, subcode: number | undefined, rawMessage: string | undefined, lang: 'vi' | 'en'): string {
  const vi = lang === 'vi'
  if (code === 190 || status === 401) {
    return vi
      ? 'Chìa khóa Meta đã hết hạn hoặc bị thu hồi. Chủ shop cần kết nối lại Trang.'
      : 'The Meta access token expired or was revoked. The owner needs to reconnect the page.'
  }
  if (code === 10 || code === 200 || status === 403 || /permission/i.test(rawMessage ?? '')) {
    return vi
      ? 'Tài khoản Meta chưa cấp quyền đăng bài cho Trang này. Cần bật quyền đăng bài trong Meta Business.'
      : 'The Meta account is missing posting permission for this page. Enable posting rights in Meta Business.'
  }
  if (code === 4 || code === 17 || code === 32 || code === 613 || status === 429) {
    return vi
      ? 'Meta tạm giới hạn lượt đăng. Vui lòng chờ vài phút rồi thử lại.'
      : 'Meta temporarily rate-limited requests. Wait a few minutes and try again.'
  }
  if (code === 9004 || /image|media|aspect/i.test(rawMessage ?? '')) {
    return vi
      ? 'Meta không tải được ảnh của sản phẩm (cần ảnh HTTPS công khai đúng định dạng JPEG/PNG).'
      : 'Meta could not fetch the product photo (needs a public HTTPS JPEG/PNG URL).'
  }
  if (subcode === 2207026 || code === 36003) {
    return vi
      ? 'Instagram chưa chấp nhận ảnh này (kiểm tra kích thước và định dạng ảnh).'
      : 'Instagram rejected this image (check photo size and format).'
  }
  if (status >= 500) {
    return vi
      ? 'Meta đang gặp sự cố tạm thời. Vui lòng thử lại sau.'
      : 'Meta is temporarily unavailable. Please try again later.'
  }
  return vi
    ? 'Không đăng được lên Meta. Kiểm tra lại kết nối Trang hoặc đăng tay rồi dán link.'
    : 'Could not publish to Meta. Check the page connection or post manually and paste the link.'
}

function safeGraphError(body: Json): { code?: number; subcode?: number; message?: string } {
  const err = body?.error
  if (!err || typeof err !== 'object') return {}
  return {
    ...(typeof err.code === 'number' ? { code: err.code } : {}),
    ...(typeof err.error_subcode === 'number' ? { subcode: err.error_subcode } : {}),
    ...(typeof err.message === 'string' ? { message: err.message } : {}),
  }
}

export async function publishMetaPost(input: {
  channel: MetaPublishChannel
  keys: MetaPublishKeys
  message: string
  imageUrl?: string
  link?: string
  lang?: 'vi' | 'en'
  fetch?: Fetch
}): Promise<MetaPublishResult> {
  const { channel, keys, message, imageUrl, link, lang = 'vi' } = input
  const ask = input.fetch ?? fetch
  const vi = lang === 'vi'
  const pageId = keys.pageId?.trim()
  if (!/^\d{5,32}$/.test(pageId) || !keys.key?.trim()) {
    return {
      ok: false,
      why: vi ? 'Chưa đủ thông tin kết nối Meta (mã Trang hoặc chìa khóa).' : 'Meta connection is missing page ID or token.',
    }
  }
  const auth = { authorization: `Bearer ${keys.key}`, 'content-type': 'application/json' }

  if (channel === 'messenger') {
    const hasPhoto = isPublicHttpsImage(imageUrl)
    const endpoint = hasPhoto ? `${GRAPH}/${pageId}/photos` : `${GRAPH}/${pageId}/feed`
    const payload = hasPhoto
      ? { url: imageUrl, caption: message }
      : { message, ...(link && /^https:\/\//.test(link) ? { link } : {}) }
    let res: Response
    try {
      res = await ask(endpoint, { method: 'POST', headers: auth, body: JSON.stringify(payload), signal: AbortSignal.timeout(30_000) })
    } catch {
      return { ok: false, why: vi ? 'Mất kết nối tới Meta. Thử lại sau.' : 'Could not reach Meta. Try again later.' }
    }
    const body = (await res.json().catch(() => ({}))) as Json
    if (!res.ok || body?.error) {
      const err = safeGraphError(body)
      return { ok: false, why: plainMetaPublishError(res.status, err.code, err.subcode, err.message, lang), ...(err.code ? { code: err.code } : {}) }
    }
    const id = String(body.post_id ?? body.id ?? '').trim()
    if (!id) {
      return { ok: false, why: vi ? 'Meta không trả về mã bài đã đăng.' : 'Meta did not return a published post id.' }
    }
    const url = `https://www.facebook.com/${encodeURIComponent(id)}`
    return { ok: true, id, url }
  }

  // Instagram Professional Account: 2-step official Content Publishing API (`media` -> `media_publish`).
  if (!isPublicHttpsImage(imageUrl)) {
    return {
      ok: false,
      why: vi
        ? 'Instagram cần ảnh sản phẩm có đường dẫn HTTPS công khai. Hiện tại bạn hãy chép bài, tải ảnh và đăng tay rồi dán link.'
        : 'Instagram requires a public HTTPS product image URL. For now copy the caption, download the photo, post manually, and paste the link.',
    }
  }
  let createRes: Response
  try {
    createRes = await ask(`${GRAPH}/${pageId}/media`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ image_url: imageUrl, caption: message }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    return { ok: false, why: vi ? 'Mất kết nối tới Instagram. Thử lại sau.' : 'Could not reach Instagram. Try again later.' }
  }
  const createBody = (await createRes.json().catch(() => ({}))) as Json
  if (!createRes.ok || createBody?.error || !createBody?.id) {
    const err = safeGraphError(createBody)
    return { ok: false, why: plainMetaPublishError(createRes.status, err.code, err.subcode, err.message, lang), ...(err.code ? { code: err.code } : {}) }
  }

  let pubRes: Response
  try {
    pubRes = await ask(`${GRAPH}/${pageId}/media_publish`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ creation_id: String(createBody.id) }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    return { ok: false, why: vi ? 'Đã tạo bản nháp trên Instagram nhưng mất kết nối khi xuất bản. Kiểm tra Trang trước khi thử lại.' : 'Created media on Instagram but lost connection during publish. Check the page before retrying.' }
  }
  const pubBody = (await pubRes.json().catch(() => ({}))) as Json
  if (!pubRes.ok || pubBody?.error || !pubBody?.id) {
    const err = safeGraphError(pubBody)
    return { ok: false, why: plainMetaPublishError(pubRes.status, err.code, err.subcode, err.message, lang), ...(err.code ? { code: err.code } : {}) }
  }
  const id = String(pubBody.id)
  let url = `https://www.instagram.com/p/${encodeURIComponent(id)}/`
  try {
    const permRes = await ask(`${GRAPH}/${encodeURIComponent(id)}?fields=permalink`, {
      headers: { authorization: `Bearer ${keys.key}` },
      signal: AbortSignal.timeout(10_000),
    })
    const permBody = (await permRes.json().catch(() => ({}))) as Json
    if (permRes.ok && typeof permBody?.permalink === 'string' && permBody.permalink.startsWith('https://')) {
      url = permBody.permalink
    }
  } catch { /* Permalink lookup is best-effort. */ }
  return { ok: true, id, url }
}

/** Reads post insights from Meta when the token holds insights rights. Returns `ok: false` instead of inventing zeros. */
export async function fetchMetaPostInsights(input: {
  channel: MetaPublishChannel
  keys: MetaPublishKeys
  postId: string
  lang?: 'vi' | 'en'
  fetch?: Fetch
}): Promise<MetaInsightsResult> {
  const { channel, keys, postId, lang = 'vi' } = input
  const ask = input.fetch ?? fetch
  const vi = lang === 'vi'
  if (!postId.trim() || !keys.key?.trim()) {
    return { ok: false, why: vi ? 'chưa có số' : 'no numbers yet' }
  }
  const metrics = channel === 'messenger' ? 'post_impressions,post_clicks' : 'reach,total_interactions'
  try {
    const res = await ask(`${GRAPH}/${encodeURIComponent(postId)}/insights?metric=${metrics}`, {
      headers: { authorization: `Bearer ${keys.key}` },
      signal: AbortSignal.timeout(15_000),
    })
    const body = (await res.json().catch(() => ({}))) as Json
    if (!res.ok || body?.error || !Array.isArray(body?.data) || !body.data.length) {
      return { ok: false, why: vi ? 'chưa có số' : 'no numbers yet' }
    }
    let seen: number | undefined
    let pressed: number | undefined
    for (const item of body.data as Json[]) {
      const name = String(item?.name ?? '')
      const raw = item?.values?.[0]?.value
      const val = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : undefined
      if (val === undefined) continue
      if (name === 'post_impressions' || name === 'reach') seen = val
      if (name === 'post_clicks' || name === 'total_interactions') pressed = val
    }
    if (seen === undefined && pressed === undefined) {
      return { ok: false, why: vi ? 'chưa có số' : 'no numbers yet' }
    }
    return { ok: true, ...(seen !== undefined ? { seen } : {}), ...(pressed !== undefined ? { pressed } : {}) }
  } catch {
    return { ok: false, why: vi ? 'chưa có số' : 'no numbers yet' }
  }
}
