// origin: siso build. Between what is kept and the rules (`rules.ts`): a target as they make it, and which posts they count toward it. The page and the server both ask here.
import type { ViewAccount, ViewSnap } from '../post-views/index.ts'
import type { ClientPost, PostTarget } from './kinds.ts'
import { MAX_MONTHLY_TARGET_COUNT, TargetError, type ContentPostCandidate, type MonthlyContentTarget, type PostExclusionReason, type TargetErrorCode, type TargetProgressReport, type TargetsState } from './model.ts'
import { monthIn, resolveMonthWindow } from './calendar.ts'
import { defineMonthlyTarget, evaluateTargetProgress, updateMonthlyTarget } from './rules.ts'

export const FORMS = ['post', 'video', 'story', 'carousel'] as const
const targetOf = (one: PostTarget): MonthlyContentTarget => ({ id: one.id, clientId: one.client, channelId: one.account, month: one.month, timeZone: one.zone, window: resolveMonthWindow(one.month, one.zone), targetCount: one.many, ...(one.forms ? { allowedContentKinds: one.forms } : {}), ...(one.words ? { label: one.words } : {}), createdAtMs: one.at, updatedAtMs: one.changed, createdBy: one.by })
const stateOf = (all: readonly PostTarget[]): TargetsState => ({ targets: Object.fromEntries(all.map((one) => [one.id, targetOf(one)])) })

/** The target as the rules make or change it. Throws a `TargetError`: no whole number, or a second one for the same account and month. */
export function heldTarget(all: readonly PostTarget[], was: PostTarget | null, now: PostTarget, who: string): PostTarget {
  for (const n of [now.week, now.day]) if (n !== undefined && (!Number.isInteger(n) || n < 1 || n > MAX_MONTHLY_TARGET_COUNT)) throw new TargetError('INVALID_TARGET_COUNT', 'a goal or a limit is a whole number from one up')
  const state = stateOf(all.filter((one) => one.id === was?.id || (one.client === now.client && one.account === now.account))), more = { ...(now.words === undefined ? {} : { label: now.words }) }
  const next = was ? updateMonthlyTarget(state, { targetId: now.id, targetCount: now.many, allowedContentKinds: now.forms ?? null, ...more, nowMs: now.changed, updatedBy: who }) : defineMonthlyTarget(state, { id: now.id, clientId: now.client, channelId: now.account, month: now.month, timeZone: now.zone, targetCount: now.many, ...(now.forms ? { allowedContentKinds: now.forms } : {}), ...more, nowMs: now.changed, createdBy: who })
  const one = next.targets[now.id]!
  return { id: one.id, client: one.clientId, account: one.channelId, month: one.month, zone: one.timeZone, many: one.targetCount, ...(now.week === undefined ? {} : { week: now.week }), ...(now.day === undefined ? {} : { day: now.day }), ...(one.allowedContentKinds ? { forms: [...one.allowedContentKinds] } : {}), ...(one.label ? { words: one.label } : {}), changed: one.updatedAtMs, by: one.createdBy, at: one.createdAtMs }
}

/** Its views were read on that very account: the platform itself says it is there. */
export const wasRead = (snaps: readonly ViewSnap[], one: ClientPost) => !!one.post && snaps.some((snap) => snap.client === one.client && snap.account === one.account && snap.post === one.post)
const candidate = (one: ClientPost, platform: string, verified: boolean): ContentPostCandidate => ({ id: one.id, clientId: one.client, channelId: one.account, platform, contentKind: one.form, status: one.state, verified, externalPostId: one.post ?? '', externalUrl: one.link ?? '', publishedAtMs: one.on ?? null, retracted: one.state === 'retracted' })

const reallyOut = (snaps: readonly ViewSnap[], one: ClientPost) => (!!one.checked && one.checked.by !== one.by) || wasRead(snaps, one)
const dayIn = (at: number, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
/** The Monday of the week that day is in. */
const weekIn = (at: number, zone: string) => { const day = new Date(`${dayIn(at, zone)}T00:00:00Z`); day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7)); return day.getTime() }
/** How many posts count toward the weekly goal: what counts for the month, of this week, Monday to Sunday. */
export function outInWeek(one: PostTarget, posts: readonly ClientPost[], snaps: readonly ViewSnap[], now: number): number {
  const week = weekIn(now, one.zone)
  return posts.filter((each) => each.client === one.client && each.account === one.account && each.state === 'published' && (!one.forms || one.forms.includes(each.form)) && reallyOut(snaps, each) && weekIn(each.on ?? each.at, one.zone) === week).length
}
/** Nothing while a post going out keeps within the day's limit; else how many went out that day already, and the limit. It is asked about, not refused. */
export function overDay(targets: readonly PostTarget[], posts: readonly ClientPost[], post: { id?: string; account: string; on: number }): { had: number; limit: number } | undefined {
  const target = targets.find((each) => each.account === post.account && each.day && each.month === monthIn(post.on, each.zone))
  if (!target?.day) return undefined
  const day = dayIn(post.on, target.zone), had = posts.filter((each) => each.id !== post.id && each.account === post.account && each.state === 'published' && dayIn(each.on ?? each.at, target.zone) === day).length
  return had >= target.day ? { had, limit: target.day } : undefined
}

/** Nothing, or why the rules would never count this post even once it was looked at. Its own month is the measure. */
export function wrongPost(one: ClientPost, account: ViewAccount, now: number): PostExclusionReason | undefined {
  if (one.state !== 'published') return undefined
  const at = one.on ?? now, month = monthIn(at, 'UTC'), measure = targetOf({ id: 'measure', client: account.client, account: account.id, month, zone: 'UTC', many: 1, changed: now, by: one.by, at: now })
  return evaluateTargetProgress(measure, [candidate(one, account.platform, true)], now).excludedPosts[0]?.reason
}
/** How far one target is, with every post that counts and every one that does not, and why. */
export function progressOf(one: PostTarget, posts: readonly ClientPost[], accounts: readonly ViewAccount[], snaps: readonly ViewSnap[], now: number): TargetProgressReport {
  const platform = accounts.find((each) => each.id === one.account)?.platform ?? ''
  return evaluateTargetProgress(targetOf(one), posts.filter((each) => each.client === one.client && each.account === one.account).map((each) => candidate(each, platform, reallyOut(snaps, each))), now)
}

/** The app's one-word reasons (`base/kind.ts`) for what the rules refuse. */
export const WHY = { INVALID_INPUT: 'unfilled', INVALID_CLOCK: 'unfilled', INVALID_MONTH: 'unfilled', INVALID_TIMEZONE: 'unfilled', INVALID_TARGET_COUNT: 'unfilled', INVALID_FILTER: 'unfilled', DUPLICATE_TARGET_ID: 'said', DUPLICATE_TARGET_SCOPE: 'said', TARGET_NOT_FOUND: 'gone' } as const satisfies Record<TargetErrorCode, string>
export { TargetError }
