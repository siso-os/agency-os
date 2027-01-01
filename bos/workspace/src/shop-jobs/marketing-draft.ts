// origin: siso build. Job 5 — daily marketing article draft (09:00, ON as proposal, never publishes).
// Finds in-stock products missing copy, picks the channel lacking most, and prepares AT MOST ONE
// draft proposal (`Copy` + `Deed` with `state: 'asks'`) per day.
// Uses optional AI polish strictly via the shop's configured key under `agents/purse.ts`;
// NEVER passes cost/margin/supplier data. No key = deterministic draft from public facts + note.
import { newId, type ChannelKind, type Copy } from '../base/model.ts'
import { thingsOf } from '../goods/door.ts'
import { buildChannelText, CHANNELS, publicRecordOf } from '../marketing/door.ts'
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
  const targetId = top.missingIds[0]!
  const rec = publicRecordOf(box, targetId)
  if (!rec) return { found: top.missingIds.length, notices: [], status: 'quiet' }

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

  const marketing = marketingStaffOf(box)
  const owners = ownersOf(box)
  const recipient = pickSingleOwner([...marketing.map((p) => p.id), ...owners.map((p) => p.id)])

  const deeds: ShopJobDeedDraft[] = [
    {
      job: spec.id,
      key: `${top.channel}:${targetId}`,
      deed: {
        state: 'asks',
        changes: [{ id: newId(), of: 'copy', item: copyId, was: null, now: draft, by: sender, at: now }],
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
            ? `Nội dung: đã soạn 1 bản nháp ${CHANNEL_LABEL.vi[top.channel]} cho "${rec.name}" (còn ${top.missingIds.length} SP thiếu bài). Chưa tự đăng.`
            : `Marketing: 1 ${CHANNEL_LABEL.en[top.channel]} draft ready for "${rec.name}" (${top.missingIds.length} missing). Not published.`,
          href: '#/words',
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
