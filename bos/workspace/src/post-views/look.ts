// origin: siso build. What the page shows of one client and one month, worked out by the rules (`rules.ts`) from the readings.
import type { ViewAccount, ViewSnap } from './kinds.ts'
import { stateOf } from './kept.ts'
import { computeClientPeriodRollup, detectStaleAccounts } from './rules.ts'
import type { ClientPeriodRollup } from './model.ts'

const WEEK = 7 * 86_400_000
export interface PostLine { id: string; post: string; link?: string; account: string; views: number; likes: number; readings: number }
export function monthOfClient(accounts: readonly ViewAccount[], snaps: readonly ViewSnap[], client: string, from: number, until: number): { totals: ClientPeriodRollup['totals']; posts: PostLine[] } {
  const theirs = snaps.filter((one) => one.client === client), links = new Map<string, string>(theirs.flatMap((one) => (one.link ? [[`${one.account} ${one.post}`, one.link] as const] : []))), names = new Map(accounts.map((one) => [one.id, one.handle]))
  const { totals, posts } = computeClientPeriodRollup(stateOf(accounts, theirs), { clientId: client, startMs: from, endMs: until })
  return { totals, posts: posts.filter((one) => one.observationCount > 0).map((one) => { const key = `${one.accountId} ${one.externalPostId}`, link = links.get(key); return { id: key, post: one.externalPostId, ...(link ? { link } : {}), account: names.get(one.accountId) ?? '', views: one.delta.views, likes: one.delta.likes, readings: one.observationCount } }).sort((a, z) => z.views - a.views) }
}
/** The accounts nobody has read for a week, and when each was read last. */
export function healthOf(accounts: readonly ViewAccount[], snaps: readonly ViewSnap[], now: number): Map<string, { last: number | null; stale: boolean }> {
  return new Map(detectStaleAccounts(stateOf(accounts, snaps), { nowMs: Math.max(now, ...accounts.map((one) => one.since)), maxStaleMs: WEEK, includePaused: true }).map((one) => [one.accountId, { last: one.lastSyncedAtMs, stale: one.isStale }]))
}
/** Which client to open with: the one read last. */
export const lastClient = (accounts: readonly ViewAccount[], snaps: readonly ViewSnap[]): string => snaps.reduce<ViewSnap | undefined>((a, z) => (!a || z.at > a.at ? z : a), undefined)?.client ?? accounts[0]?.client ?? ''
export const countable = (accounts: readonly ViewAccount[], client?: string) => accounts.filter((one) => one.status === 'connected' && (!client || one.client === client))
