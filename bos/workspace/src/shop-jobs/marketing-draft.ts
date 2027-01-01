// origin: siso build. Job 5 — daily marketing article draft (09:00, ON as proposal, never publishes).
// Finds in-stock products missing copy, picks the channel lacking most, and prepares AT MOST ONE
// draft proposal (`Copy` + `Deed` with `state: 'asks'`) per day.
// Uses optional AI polish strictly via the shop's configured key under `agents/purse.ts`;
// NEVER passes cost/margin/supplier data. No key = deterministic draft from public facts + note.
import { newId, type ChannelKind, type Copy, type Pitch } from '../base/model.ts'
import { thingsOf } from '../goods/door.ts'
import { buildChannelText, CHANNELS, publicRecordOf } from '../marketing/door.ts'
import { priceTag } from '../marketing/post.ts'
import { goodAt } from '../till/goods.ts'
import { maybePolishText } from './ai.ts'
import { marketingStaffOf, ownersOf } from './audience.ts'
import type { ShopJobDeedDraft, ShopJobHandler, ShopJobNoticeDraft } from './runner.ts'
import { pickSingleOwner } from './silence.ts'

export interface MarketingGap {
  channel: ChannelKind
  missingIds: string[]
}

/** Rank channels by how many in-stock products lack a draft or published copy on that channel. */
export function marketingGaps(box: Parameters<typeof thingsOf>[0], today: string): MarketingGap[] {
  const inStock = thingsOf(box, today).filter((one) => (one.level ?? 0) > 0 || one.state === 'fine' || one.state === 'low')
  const copies = box.all('copy')
  const covered = new Set<string>()
  for (const c of copies) {
    if (c.state === 'no' || !c.channel) continue
    covered.add(`${c.channel}|${c.good}`)
  }
  return CHANNELS.map((channel) => ({
    channel,
    missingIds: inStock.filter((one) => !covered.has(`${channel}|${one.id}`)).map((one) => one.id),
  }))
    .filter((gap) => gap.missingIds.length > 0)
    .sort((a, z) => z.missingIds.length - a.missingIds.length)
}

const CHANNEL_LABEL: Record<'en' | 'vi', Record<ChannelKind, string>> = {
  en: { web_article: 'web article', short_desc: 'short description', marketplace: 'marketplace', social: 'social post' },
  vi: { web_article: 'bài web', short_desc: 'mô tả ngắn', marketplace: 'sàn TMĐT', social: 'mạng xã hội' },
}

export const marketingDraftJob: ShopJobHandler = async ({ box, spec, now, day, lang, sender, ai }) => {
  const vi = lang === 'vi'
  const gaps = marketingGaps(box, day)
  if (!gaps.length) return { found: 0, notices: [], status: 'quiet' }

  const top = gaps[0]!
  // Prefer an in-stock product that already has a real photo so social proposals are ready to post.
  const targetId = top.missingIds.find((id) => Boolean(goodAt(box as never, id)?.picture)) ?? top.missingIds[0]!
  const rec = publicRecordOf(box, targetId)
  if (!rec) return { found: top.missingIds.length, notices: [], status: 'quiet' }

  const marketing = marketingStaffOf(box)
  const owners = ownersOf(box)
  const recipient = pickSingleOwner([...marketing.map((p) => p.id), ...owners.map((p) => p.id)])

  // First-morning default (`mode: 'look'`): only report missing-article counts; never stage drafts or call AI.
  if (spec.mode === 'look') {
    const notices: ShopJobNoticeDraft[] = recipient
      ? [{
          job: spec.id,
          to: recipient,
          key: `gap_${top.channel}`,
          count: top.missingIds.length,
          severity: 1,
          words: vi
            ? `Nội dung: còn ${top.missingIds.length} sản phẩm còn kho chưa có bài ${CHANNEL_LABEL.vi[top.channel]}. Chưa tự soạn nháp.`
            : `Marketing: ${top.missingIds.length} in-stock products lack ${CHANNEL_LABEL.en[top.channel]} copy. Look-only mode.`,
          href: '#/words',
        }]
      : []
    return { found: top.missingIds.length, notices }
  }

  // Enforce daily cap: never create more than `dailyDraftCap` (default 1) draft proposals per day.
  const onceKey = `sj.marketing.${day}.${top.channel}`
  const alreadyDraftedToday = box.all('deed').some((d) => d.once?.startsWith(`sj.marketing.${day}.`))
  const cap = spec.thresholds?.dailyDraftCap ?? 1
  if (alreadyDraftedToday || cap < 1) {
    return { found: top.missingIds.length, notices: [], status: 'quiet' }
  }

  const house = box.one('house', 'house')
  const fallback = buildChannelText(top.channel, rec, { lang, hotline: house?.copyRules?.hotline })
  // Only public non-money product facts enter the prompt — never cost, margin, or supplier.
  const prompt = vi
    ? `Viết ngắn gọn ${CHANNEL_LABEL.vi[top.channel]} cho sản phẩm "${rec.name}" chỉ dùng thông tin sau:\n${fallback}`
    : `Write a concise ${CHANNEL_LABEL.en[top.channel]} for "${rec.name}" using ONLY these public facts:\n${fallback}`
  const { text, gate } = await maybePolishText(box, spec, ai, prompt, fallback, now)

  const copyId = newId()
  const draft: Copy = {
    id: copyId,
    good: targetId,
    channel: top.channel,
    state: 'asks',
    words: text,
    sources: rec.sources,
    fingerprint: rec.fingerprint,
    proposer: sender,
    by: sender,
    at: now,
  }

  // Also propose a linked social `Pitch` from real public facts & photo(s). Uses `{giá}`/`{price}` tag — never a hardcoded price or invented claim.
  const good = goodAt(box as never, targetId)
  const activeOutlets = box.all('outlet').filter((o) => !o.off && (o.net === 'facebook' || o.net === 'instagram'))
  const hasPhoto = Boolean(good?.picture)
  const priceLine = good?.price !== undefined ? (vi ? `Giá bán: ${priceTag('vi')}` : `Price: ${priceTag('en')}`) : ''
  const publicFacts = [
    rec.name,
    rec.brand ? (vi ? `Thương hiệu: ${rec.brand}` : `Brand: ${rec.brand}`) : '',
    rec.warranty ? (vi ? `Bảo hành: ${rec.warranty}` : `Warranty: ${rec.warranty}`) : '',
    priceLine,
    good?.left !== undefined && good.left > 0 ? (vi ? 'Đang còn hàng tại cửa hàng.' : 'Currently in stock.') : '',
  ].filter(Boolean)
  const pitchId = newId()
  const pitch: Pitch = {
    id: pitchId,
    title: rec.name,
    words: publicFacts.join('\n'),
    good: targetId,
    form: hasPhoto ? 'photos' : 'post',
    theme: 'product',
    state: 'asks',
    to: activeOutlets.map((o) => ({ outlet: o.id, state: 'waits' })),
    by: sender,
    at: now,
  }

  const deeds: ShopJobDeedDraft[] = [
    {
      job: spec.id,
      key: `${top.channel}:${targetId}`,
      deed: {
        state: 'asks',
        changes: [
          { id: newId(), of: 'copy', item: copyId, was: null, now: draft, by: sender, at: now },
          { id: newId(), of: 'pitch', item: pitchId, was: null, now: pitch, by: sender, at: now },
        ],
        told: vi
          ? `Bản nháp ${CHANNEL_LABEL.vi[top.channel]} cho "${rec.name}"`
          : `Draft ${CHANNEL_LABEL.en[top.channel]} for "${rec.name}"`,
        why: vi
          ? `Kênh này đang thiếu ${top.missingIds.length} sản phẩm còn kho. Chưa tự đăng.${gate.note ? ` (${gate.note})` : ''}`
          : `Channel lacks ${top.missingIds.length} in-stock products. Not published.${gate.note ? ` (${gate.note})` : ''}`,
        once: onceKey,
      },
    },
  ]

  const notices: ShopJobNoticeDraft[] = recipient
    ? [
        {
          job: spec.id,
          to: recipient,
          key: `draft_${top.channel}`,
          count: top.missingIds.length,
          severity: 1,
          words: vi
            ? `Nội dung: đã soạn 1 bài đề xuất (${CHANNEL_LABEL.vi[top.channel]}) cho "${rec.name}" (còn ${top.missingIds.length} SP thiếu bài). Chưa tự đăng.`
            : `Marketing: 1 ${CHANNEL_LABEL.en[top.channel]} post proposal ready for "${rec.name}" (${top.missingIds.length} missing). Not published.`,
          href: '#/posts',
        },
      ]
    : []

  return {
    found: top.missingIds.length,
    notices,
    deeds,
    ...(gate.status === 'no_key' || gate.status === 'over_budget' ? { status: gate.status, note: gate.note } : {}),
  }
}
