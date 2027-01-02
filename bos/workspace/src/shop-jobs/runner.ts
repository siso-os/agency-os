// origin: siso build. Single runner executing declarative daily shop jobs on the existing Box.
// Called by `openJobs` in `server/server.ts` (one job entry) and directly by tests with a fake clock.
// Enforces rights, silence ledger, card caps, and AI key/purse gating centrally.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { newId, type Deed, type Notice } from '../base/model.ts'
import { DAY, dayIn, MINUTE, wall, zoneOf } from '../calendar/door.ts'
import { isShopWorkspace } from '../agents/api.ts'
import { checkShopAiGate, type ShopAiContext } from './ai.ts'
import { shopAgentSender } from './audience.ts'
import { nextLedger, shouldAlert, type AlertCandidate } from './silence.ts'
import { jobSpecOf, resolveShopJobs, type ShopJobId, type ShopJobRunState, type ShopJobsConfig, type ShopJobSpec } from './spec.ts'

/** Window after scheduled minute during which a due job still runs. */
export const SHOP_JOB_WINDOW_MIN = 180
/** Tool prefix stamped on deeds produced by shop jobs so owner morning & undo identify them cleanly. */
export const SHOP_JOB_TOOL_PREFIX = 'shop-job:'

export interface ShopJobNoticeDraft extends AlertCandidate {
  words: string
  /** Optional hash link opened by tapping the card (e.g. `#/goods?miss=picture`). */
  href?: string
  on?: Notice['on']
}

export interface ShopJobDeedDraft {
  job: ShopJobId
  key: string
  deed: Omit<Deed, 'id' | 'by' | 'at' | 'tool'>
}

export interface ShopJobOutput {
  found: number
  notices: ShopJobNoticeDraft[]
  deeds?: ShopJobDeedDraft[]
  note?: string
  status?: ShopJobRunState['status']
}

export type ShopJobHandler = (ctx: {
  box: Box
  spec: ShopJobSpec
  now: number
  day: string
  lang: Lang
  sender: string
  ai: ShopAiContext
}) => Promise<ShopJobOutput> | ShopJobOutput

export interface RunShopJobsResult {
  day: string
  ran: ShopJobId[]
  cardsSent: number
  proposals: number
  autoDeeds: number
  errors: number
}

function isDue(spec: ShopJobSpec, prev: ShopJobRunState | undefined, now: number, zone: string, day: string): boolean {
  if (!spec.enabled) return false
  if (prev?.day === day && prev.status !== 'error') return false
  const minutes = Math.floor((wall(now, zone) % DAY) / MINUTE)
  return minutes >= spec.at && minutes < spec.at + SHOP_JOB_WINDOW_MIN
}

/** Is it time for this one? Asked before something slow is fetched for it. */
export function dueNow(box: Box, id: ShopJobId, now = Date.now()): boolean {
  const house = box.one('house', 'house'), zone = zoneOf(box)
  return !!house && !house.still && isShopWorkspace(box) && isDue(jobSpecOf(house.shopJobs, id), house.shopJobs?.runs?.[id], now, zone, dayIn(now, zone))
}

/** Run every due (or forced) shop job inside the existing Box, persisting silence + run state on `House.shopJobs`. */
export async function runShopJobs(
  box: Box,
  handlers: Partial<Record<ShopJobId, ShopJobHandler>>,
  opts: {
    now?: number
    ai?: ShopAiContext
    /** Bypass schedule window (manual Run Now or tests). */
    force?: ShopJobId[]
  } = {},
): Promise<RunShopJobsResult> {
  const house = box.one('house', 'house')
  if (!house) return { day: '', ran: [], cardsSent: 0, proposals: 0, autoDeeds: 0, errors: 0 }
  const now = opts.now ?? Date.now()
  const zone = zoneOf(box)
  const day = dayIn(now, zone)
  const lang: Lang = house.lang ?? 'en'
  const ai: ShopAiContext = opts.ai ?? { hasKey: false }
  const sender = shopAgentSender(box)
  const forceSet = opts.force ? new Set(opts.force) : undefined
  if (!forceSet && (house.still || !isShopWorkspace(box))) {
    return { day, ran: [], cardsSent: 0, proposals: 0, autoDeeds: 0, errors: 0 }
  }

  let config: ShopJobsConfig = house.shopJobs ?? {}
  let seen = { ...(config.seen ?? {}) }
  const runs: Partial<Record<ShopJobId, ShopJobRunState>> = { ...(config.runs ?? {}) }
  const dailyCards: Record<string, number> = { ...(config.dailyCards ?? {}) }

  const ran: ShopJobId[] = []
  let cardsSent = 0
  let proposals = 0
  let autoDeeds = 0
  let errors = 0

  for (const spec of resolveShopJobs(config)) {
    const handler = handlers[spec.id]
    if (!handler) continue
    const forced = forceSet?.has(spec.id) ?? false
    if (!forced && !isDue(spec, runs[spec.id], now, zone, day)) continue
    if (forced && !spec.enabled) continue

    const gate = checkShopAiGate(box, spec, ai.hasKey, now, lang)
    try {
      const out = await handler({ box, spec, now, day, lang, sender, ai })
      const firing = out.notices.filter((one) => shouldAlert(seen, one))

      // Collapse notices by recipient so ONE person receives at most ONE card per job run.
      const byRecipient = new Map<string, ShopJobNoticeDraft[]>()
      for (const item of firing) {
        const list = byRecipient.get(item.to)
        if (list) list.push(item)
        else byRecipient.set(item.to, [item])
      }

      const jobDeeds = out.deeds ?? []
      let jobCards = 0
      let jobProposals = 0
      let jobAutos = 0

      box.together(() => {
        for (const [to, items] of byRecipient) {
          const text = items.map((one) => one.words).join('\n')
          const rawHref = items.find((one) => one.href)?.href
          const firstHref = rawHref && rawHref.startsWith('#/') ? rawHref : undefined
          const firstOn = items.find((one) => one.on)?.on
          const noticeId = `sj.${spec.id}.${day}.${to}.${newId().slice(0, 6)}`
          box.put('notice', {
            id: noticeId,
            to,
            by: sender,
            at: now,
            words: text,
            via: `shop-job:${spec.id}`,
            ...(firstOn ? { on: firstOn } : {}),
            ...(firstHref ? { href: firstHref } : {}),
          } as Notice)
          jobCards += 1
        }
        for (const item of jobDeeds) {
          const exists = item.deed.once && box.all('deed').some((d) => d.once === item.deed.once)
          if (exists) continue
          const id = newId()
          box.put('deed', {
            ...item.deed,
            id,
            by: sender,
            at: now,
            tool: `${SHOP_JOB_TOOL_PREFIX}${spec.id}`,
          })
          if (item.deed.state === 'asks') jobProposals += 1
          else if (item.deed.state === 'done') jobAutos += 1
        }
      })

      seen = nextLedger(seen, spec.id, out.notices, now, day)
      const status: ShopJobRunState['status'] =
        out.status ??
        (spec.useAi && !spec.forbidOutsideAi && (gate.status === 'no_key' || gate.status === 'over_budget')
          ? gate.status
          : jobCards > 0 || jobProposals > 0 || jobAutos > 0
            ? 'ok'
            : 'quiet')
      const prev = runs[spec.id]
      const note = out.note ?? (spec.useAi && !spec.forbidOutsideAi ? gate.note : undefined)
      const prevWork = prev?.lastWorkAt ?? (prev && prev.status !== 'error' ? prev.at : undefined)
      runs[spec.id] = {
        at: now,
        ...(status !== 'error' ? { lastWorkAt: now } : prevWork !== undefined ? { lastWorkAt: prevWork } : {}),
        ...(status === 'error' ? { lastErrorAt: now } : {}),
        day,
        status,
        ...(note ? { note } : {}),
        cards: jobCards,
        proposals: jobProposals,
        autoDeeds: jobAutos,
        found: out.found,
      }
      if (status === 'error') errors += 1
      cardsSent += jobCards
      proposals += jobProposals
      autoDeeds += jobAutos
      ran.push(spec.id)
    } catch (error) {
      const prev = runs[spec.id]
      const prevWork = prev?.lastWorkAt ?? (prev && prev.status !== 'error' ? prev.at : undefined)
      runs[spec.id] = {
        at: now,
        ...(prevWork !== undefined ? { lastWorkAt: prevWork } : {}),
        lastErrorAt: now,
        day,
        status: 'error',
        note: error instanceof Error ? error.message.slice(0, 140) : String(error).slice(0, 140),
        cards: 0,
      }
      errors += 1
      ran.push(spec.id)
    }
  }

  if (ran.length > 0) {
    dailyCards[day] = (dailyCards[day] ?? 0) + cardsSent
    // Retain at most 30 days of card counters.
    const days = Object.keys(dailyCards).sort()
    while (days.length > 30) {
      delete dailyCards[days.shift()!]
    }
    config = { ...config, seen, runs, dailyCards }
    box.patch('house', 'house', { shopJobs: config })
  }

  return { day, ran, cardsSent, proposals, autoDeeds, errors }
}
