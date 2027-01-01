// origin: siso build. Job 6 — Owner's morning brief on his phone (07:30, 390px first).
// Pure builder: at most 5 lines, ONLY what needs the owner right now, plus what agents
// did by themselves yesterday with one-tap undo (`takeBack`). Nothing to say = returns null.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { isOwner } from '../base/line.ts'
import { noticeUnread, type Deed } from '../base/model.ts'
import { dayAfter, dayIn, fromWall, wallOf, zoneOf } from '../calendar/door.ts'
import { isSent, mayAnswer } from '../hands/door.ts'
import { SHOP_JOB_TOOL_PREFIX, type ShopJobHandler } from './runner.ts'
import { ownersOf } from './audience.ts'
import { jobSpecOf, type ShopJobId } from './spec.ts'

export interface MorningLineItem {
  id: string
  words: string
  href: string
  tone?: 'crit' | 'warn' | 'neutral'
}

export interface MorningAutoDeed {
  deed: Deed
  label: string
}

export interface OwnerMorningBrief {
  lines: MorningLineItem[]
  yesterdayAuto: MorningAutoDeed[]
}

const JOB_ORDER: ShopJobId[] = ['money_watch', 'orders_watch', 'supplier_files', 'product_data', 'marketing_draft']

/**
 * Compute the owner's phone morning brief directly from existing `Notice` and `Deed` records.
 * Returns `null` when there is nothing needing the owner AND no autonomous actions to undo yesterday.
 */
export function buildOwnerMorning(
  box: Pick<Box, 'all' | 'one' | 'me'>,
  now: number,
  maxLines = jobSpecOf(box.one('house', 'house')?.shopJobs, 'owner_morning').thresholds?.morningMaxLines ?? 5,
): OwnerMorningBrief | null {
  const house = box.one('house', 'house')
  const me = box.one('person', box.me)
  if (!house || !me || !isOwner(me)) return null

  const lang: Lang = house.lang ?? 'en'
  const vi = lang === 'vi'
  const zone = zoneOf(box)
  const today = dayIn(now, zone)
  const yesterday = dayAfter(today, -1)
  const startYesterday = fromWall(wallOf(yesterday), zone)
  const startToday = fromWall(wallOf(today), zone)
  const cap = Math.max(1, Math.min(5, maxLines))

  const lines: MorningLineItem[] = []

  // 1. Proposals waiting for a yes that this owner may answer (collapsed to 1 concise line).
  const waitingDeeds = box.all('deed').filter((one) => one.state === 'asks' && mayAnswer(box, me.id, one))
  if (waitingDeeds.length === 1) {
    const only = waitingDeeds[0]!
    lines.push({
      id: `deed:${only.id}`,
      words: only.told.split('\n')[0] || (vi ? '1 đề xuất chờ duyệt' : '1 proposal waiting'),
      href: `#/agents/${only.id}`,
      tone: 'warn',
    })
  } else if (waitingDeeds.length > 1) {
    lines.push({
      id: 'deeds:all',
      words: vi ? `${waitingDeeds.length} đề xuất chờ bạn duyệt` : `${waitingDeeds.length} proposals waiting for your yes`,
      href: '#/yes',
      tone: 'warn',
    })
  }

  // 2. Unread shop-job cards addressed to this owner, ordered by urgency, max 1 per job.
  const unreadByJob = new Map<string, { id: string; words: string; href: string; at: number }>()
  for (const notice of box.all('notice')) {
    if (notice.to !== me.id || !noticeUnread(notice, now)) continue
    if (!notice.via?.startsWith(SHOP_JOB_TOOL_PREFIX)) continue
    const jobId = notice.via.slice(SHOP_JOB_TOOL_PREFIX.length)
    const prev = unreadByJob.get(jobId)
    if (!prev || notice.at > prev.at) {
      unreadByJob.set(jobId, {
        id: notice.id,
        words: notice.words
          .split('\n')[0]!
          .replace(/(?:\s*[—–-]\s*|\s+)(?:Chạm để|Tap to)[^.]*\.?\s*$/i, (match) => (/^\s*[—–-]/.test(match) ? '.' : ''))
          .trim(),
        href: notice.href || '#/agents',
        at: notice.at,
      })
    }
  }
  for (const jobId of JOB_ORDER) {
    if (lines.length >= cap) break
    const item = unreadByJob.get(jobId)
    if (!item) continue
    lines.push({
      id: `notice:${item.id}`,
      words: item.words,
      href: item.href,
      tone: jobId === 'money_watch' ? 'crit' : jobId === 'orders_watch' || jobId === 'supplier_files' ? 'warn' : 'neutral',
    })
  }

  // 3. What agents did by themselves yesterday (undoable only; never sent-to-customer messages).
  const yesterdayAuto: MorningAutoDeed[] = box
    .all('deed')
    .filter((one) => {
      if (one.state !== 'done' || isSent(one) || one.undoes) return false
      if (one.at < startYesterday || one.at >= startToday) return false
      if (one.tool.startsWith(SHOP_JOB_TOOL_PREFIX)) return true
      const actor = box.one('person', one.by)
      return Boolean(actor?.agent && !one.said)
    })
    .sort((a, z) => z.at - a.at)
    .slice(0, 5)
    .map((deed) => ({
      deed,
      label: deed.told.split('\n')[0] || (vi ? 'Việc tự động' : 'Auto action'),
    }))

  if (!lines.length && !yesterdayAuto.length) return null
  return { lines: lines.slice(0, cap), yesterdayAuto }
}

/** Scheduler hook: computes the owner's phone morning brief without emitting duplicate notices. */
export const ownerMorningJob: ShopJobHandler = ({ box, spec, now }) => {
  const owner = ownersOf(box)[0]
  if (!owner) return { found: 0, notices: [], status: 'quiet' }
  const brief = buildOwnerMorning({ all: box.all.bind(box), one: box.one.bind(box), me: owner.id }, now, spec.thresholds?.morningMaxLines)
  const found = brief ? brief.lines.length + brief.yesterdayAuto.length : 0
  return { found, notices: [], status: found > 0 ? 'ok' : 'quiet' }
}
