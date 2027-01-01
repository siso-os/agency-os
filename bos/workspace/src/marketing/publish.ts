// origin: siso build. Server-side publishing & insights orchestration for approved posts.
// Enforces human approval (`pitch.state === 'yes'`, `!approver.agent`), price-drift hold (`heldBy`),
// and idempotency per `(pitch.id, outlet.id)` so retries never double-post to Facebook or Instagram.
import type { Box } from '../base/box.ts'
import type { Outlet, Person, Pitch, PitchTo } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { minor } from '../money/sums.ts'
import { limitsOf } from '../roles/rights.ts'
import { goodAt } from '../till/goods.ts'
import {
  fetchMetaPostInsights,
  isPublicHttpsImage,
  publishMetaPost,
  type MetaPublishChannel,
  type MetaPublishKeys,
} from '../wires/meta-publish.ts'
import { maySayPitch } from './may.ts'
import { priceTag, withPrice } from './post.ts'
import { heldBy } from './price.ts'

export type MetaKeyReader = (channel: MetaPublishChannel) => Promise<MetaPublishKeys | null>

export interface PublishOutcome {
  ok: boolean
  already?: true
  url?: string
  extId?: string
  why?: string
  status: number
}

const inFlight = new Set<string>()

const channelFor = (net: Outlet['net']): MetaPublishChannel | null =>
  net === 'facebook' ? 'messenger' : net === 'instagram' ? 'instagram' : null

const mayRunPublish = (box: Box, me: Person | undefined, pitch: Pitch): boolean => {
  if (!me || me.left || me.agent || me.access === 'guest' || box.still) return false
  if (isOwner(me) || maySayPitch(box, me, pitch.by)) return true
  return limitsOf(box, me).every(({ roles }) => roles.some((role) => role.parts.marketing?.change))
}

function patchEntry(box: Box, pitchId: string, outletId: string, next: Partial<PitchTo>) {
  const cur = box.one('pitch', pitchId)
  if (!cur) return
  box.patch('pitch', pitchId, {
    to: cur.to.map((each) => (each.outlet === outletId ? { ...each, ...next } : each)),
  })
}

export async function publishPitchToOutlet(input: {
  box: Box
  me: Person | undefined
  pitchId: string
  outletId: string
  getKeys: MetaKeyReader
  publicBase?: string
  fetch?: typeof fetch
  now?: number
}): Promise<PublishOutcome> {
  const { box, me, pitchId, outletId, getKeys, publicBase, now = Date.now() } = input
  const house = box.one('house', 'house')
  const lang = house?.lang ?? 'vi'
  const vi = lang === 'vi'

  const pitch = box.one('pitch', pitchId)
  if (!pitch) return { ok: false, status: 404, why: vi ? 'Không tìm thấy bài đăng.' : 'Post not found.' }
  if (!mayRunPublish(box, me, pitch)) {
    return { ok: false, status: 403, why: vi ? 'Chỉ người có quyền (chủ shop hoặc phó) mới được đăng bài.' : 'Only an authorized human (owner or deputy) can publish posts.' }
  }
  if (pitch.state !== 'yes' || !pitch.said || pitch.said.no) {
    return { ok: false, status: 409, why: vi ? 'Bài chưa được duyệt nên không được tự đăng.' : 'Post is not approved yet and cannot be published.' }
  }
  const approver = box.one('person', pitch.said.by)
  if (!approver || approver.agent) {
    return { ok: false, status: 409, why: vi ? 'Bài phải do người thật duyệt trước khi đăng.' : 'Post must be approved by a human before publishing.' }
  }
  if (heldBy(box, pitch)) {
    return { ok: false, status: 409, why: vi ? 'Giá sản phẩm đã đổi sau khi duyệt. Cần duyệt lại giá mới trước khi đăng.' : 'Product price changed after approval. Re-approve before publishing.' }
  }

  const outlet = box.one('outlet', outletId)
  if (!outlet || outlet.off) {
    return { ok: false, status: 404, why: vi ? 'Kênh đăng không tồn tại hoặc đang tắt.' : 'Page not found or turned off.' }
  }
  const entry = pitch.to.find((one) => one.outlet === outletId)
  if (!entry) {
    return { ok: false, status: 404, why: vi ? 'Bài chưa chọn kênh này.' : 'Post is not targeted to this page.' }
  }

  // Idempotency guard: if already published (or already holds a remote post ID), never post twice.
  if (entry.state === 'out' || entry.extId) {
    return { ok: true, already: true, status: 200, ...(entry.url ? { url: entry.url } : {}), ...(entry.extId ? { extId: entry.extId } : {}) }
  }

  const channel = channelFor(outlet.net)
  if (!channel) {
    return { ok: false, status: 400, why: vi ? 'Kênh này chưa nối tự đăng. Hãy chép bài, tải ảnh và dán link.' : 'This network has no auto-publish connection. Copy, post manually, and paste the link.' }
  }

  const keys = await getKeys(channel)
  if (!keys) {
    return { ok: false, status: 412, why: vi ? 'Chưa kết nối tài khoản Meta cho kênh này. Bạn hãy đăng tay rồi dán link.' : 'Meta account is not connected for this channel. Post manually and paste the link.' }
  }

  const lockKey = `${pitch.id}:${outlet.id}`
  if (inFlight.has(lockKey)) {
    return { ok: false, status: 409, why: vi ? 'Bài đang được gửi lên Meta, không gửi trùng.' : 'Publish is already in progress.' }
  }
  inFlight.add(lockKey)

  const idem = entry.idem ?? `${pitch.id}:${outlet.id}:${pitch.said.at}`
  const tries = (entry.tries ?? 0) + 1
  patchEntry(box, pitch.id, outlet.id, { idem, tries })

  try {
    const good = pitch.good ? goodAt(box, pitch.good) : undefined
    const priceStr = pitch.price
      ? minor(pitch.price.cents, pitch.price.currency, pitch.price.currency === (house?.currency ?? 'VND'))
      : good?.price !== undefined
        ? minor(good.price, house?.currency ?? 'VND', true)
        : undefined
    const message = withPrice(pitch.words, priceStr ?? priceTag(lang)).trim()
    let imageUrl: string | undefined
    const rawPic = good?.picture
    if (rawPic) {
      if (isPublicHttpsImage(rawPic)) imageUrl = rawPic
      else if (publicBase && rawPic.startsWith('/')) {
        const candidate = `${publicBase.replace(/\/+$/, '')}${rawPic}`
        if (isPublicHttpsImage(candidate)) imageUrl = candidate
      }
    }

    const res = await publishMetaPost({
      channel,
      keys,
      message,
      ...(imageUrl ? { imageUrl } : {}),
      ...(pitch.link ? { link: pitch.link } : {}),
      lang,
      fetch: input.fetch,
    })

    if (!res.ok) {
      patchEntry(box, pitch.id, outlet.id, { state: 'failed', why: res.why, tries, idem })
      return { ok: false, status: 502, why: res.why }
    }

    patchEntry(box, pitch.id, outlet.id, {
      state: 'out',
      at: now,
      by: me!.id,
      url: res.url,
      extId: res.id,
      idem,
      tries,
      why: undefined,
    })
    return { ok: true, status: 200, url: res.url, extId: res.id }
  } finally {
    inFlight.delete(lockKey)
  }
}

export async function refreshPitchInsights(input: {
  box: Box
  me: Person | undefined
  pitchId: string
  outletId: string
  getKeys: MetaKeyReader
  fetch?: typeof fetch
  now?: number
}): Promise<{ ok: boolean; seen?: number; pressed?: number; why?: string; status: number }> {
  const { box, me, pitchId, outletId, getKeys, now = Date.now() } = input
  const vi = (box.one('house', 'house')?.lang ?? 'vi') === 'vi'
  const pitch = box.one('pitch', pitchId)
  if (!pitch) return { ok: false, status: 404, why: vi ? 'Không tìm thấy bài đăng.' : 'Post not found.' }
  if (!me || me.left || me.access === 'guest') {
    return { ok: false, status: 403, why: vi ? 'Bạn không có quyền xem số liệu này.' : 'Not allowed.' }
  }
  const outlet = box.one('outlet', outletId)
  const entry = pitch.to.find((one) => one.outlet === outletId)
  if (!outlet || !entry || entry.state !== 'out' || !entry.extId) {
    return { ok: false, status: 200, why: vi ? 'chưa có số' : 'no numbers yet' }
  }
  const channel = channelFor(outlet.net)
  const keys = channel ? await getKeys(channel) : null
  if (!channel || !keys) {
    return { ok: false, status: 200, why: vi ? 'chưa có số' : 'no numbers yet' }
  }
  const res = await fetchMetaPostInsights({ channel, keys, postId: entry.extId, lang: vi ? 'vi' : 'en', fetch: input.fetch })
  if (!res.ok) return { ok: false, status: 200, why: res.why ?? (vi ? 'chưa có số' : 'no numbers yet') }
  patchEntry(box, pitch.id, outlet.id, {
    ...(res.seen !== undefined ? { seen: res.seen } : {}),
    ...(res.pressed !== undefined ? { pressed: res.pressed } : {}),
    metricsAt: now,
  })
  return { ok: true, status: 200, ...(res.seen !== undefined ? { seen: res.seen } : {}), ...(res.pressed !== undefined ? { pressed: res.pressed } : {}) }
}
