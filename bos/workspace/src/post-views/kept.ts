// origin: siso build. Between what is kept (one record a reading) and the rules (`rules.ts`). The page and the server both take a reading in here, so the count of a post only goes
// the way it can, and a reading never lands on an account of another client.
import type { ViewAccount, ViewSnap } from './kinds.ts'
import { PostViewsError, type ConnectedAccount, type PostViewsErrorCode, type PostViewsState, type PostViewSnapshot } from './model.ts'
import { emptyPostViewsState, ingestPostViewSnapshot, registerConnectedAccount, updateConnectedAccountStatus } from './rules.ts'
import { makeCanonicalPostKey } from './validation.ts'

const accountOf = (one: ViewAccount, last?: number): ConnectedAccount => ({ accountId: one.id, clientId: one.client, platform: one.platform, handle: one.handle, status: one.status, connectedAtMs: one.since, updatedAtMs: one.changed, ...(last === undefined ? {} : { lastSyncedAtMs: last }) })
const snapOf = (one: ViewSnap, platform: ViewAccount['platform']): PostViewSnapshot => ({ snapshotId: one.id, clientId: one.client, accountId: one.account, platform, externalPostId: one.post, capturedAtMs: one.taken, receivedAtMs: one.at, ...(one.published === undefined ? {} : { publishedAtMs: one.published }), metrics: { views: one.views, likes: one.likes, comments: one.comments, shares: one.shares }, correction: !!one.fixes, regressed: !!one.fixes })

/** All of it as the rules want it: the readings of each post in the order they were taken. */
export function stateOf(accounts: readonly ViewAccount[], snaps: readonly ViewSnap[]): PostViewsState {
  const by = new Map(accounts.map((one) => [one.id, one])), last = new Map<string, number>(), series = new Map<string, PostViewSnapshot[]>(), ids: Record<string, PostViewSnapshot> = {}
  for (const one of snaps) {
    const account = by.get(one.account); if (!account) continue
    const snap = snapOf(one, account.platform), key = makeCanonicalPostKey(snap), had = series.get(key)
    ids[one.id] = snap; last.set(one.account, Math.max(last.get(one.account) ?? 0, one.at)); if (had) had.push(snap); else series.set(key, [snap])
  }
  for (const some of series.values()) some.sort((a, z) => a.capturedAtMs - z.capturedAtMs)
  return { ...emptyPostViewsState(), accounts: Object.fromEntries(accounts.map((one) => [one.id, accountOf(one, last.get(one.id))])), snapshotsByPost: Object.fromEntries(series), snapshotsById: ids }
}

/** A new account as the rules make it, or the one that is there with another state. Throws a `PostViewsError`. */
export function heldAccount(all: readonly ViewAccount[], was: ViewAccount | null, now: ViewAccount): ViewAccount {
  const state = stateOf(all, []), next = was ? updateConnectedAccountStatus(state, { clientId: now.client, accountId: now.id, status: now.status, nowMs: now.changed }) : registerConnectedAccount(state, { accountId: now.id, clientId: now.client, platform: now.platform, handle: now.handle, connectedAtMs: now.since })
  const one = next.accounts[now.id]!
  return { id: one.accountId, client: one.clientId, platform: one.platform, handle: one.handle, status: one.status, since: one.connectedAtMs, changed: one.updatedAtMs, by: was?.by ?? now.by, at: was?.at ?? now.at }
}
/** The reading as the rules take it in. Throws a `PostViewsError` for another client's account, a count that went down, or a second one for the same moment. */
export function takenIn(accounts: readonly ViewAccount[], snaps: readonly ViewSnap[], now: ViewSnap): ViewSnap {
  const account = accounts.find((one) => one.id === now.account); if (!account) throw new PostViewsError('ACCOUNT_NOT_FOUND', `account "${now.account}" is not here`)
  const asked = snapOf(now, account.platform), { outcome, snapshot } = ingestPostViewSnapshot(stateOf([account], snaps.filter((one) => one.id === now.id || (one.account === now.account && one.post === now.post))), { ...asked, ...(now.fixes ? { allowCounterCorrection: true } : {}) })
  if (outcome !== 'ingested') throw new PostViewsError('CONFLICTING_SNAPSHOT', 'this reading is here already')
  const { fixes: _fixes, ...rest } = now, { metrics } = snapshot
  return { ...rest, post: snapshot.externalPostId, views: metrics.views, likes: metrics.likes, comments: metrics.comments, shares: metrics.shares, ...(snapshot.correction ? { fixes: true as const } : {}) }
}

/** The app's one-word reasons (`base/kind.ts`) for what the rules refuse. What belongs to another client is simply not there. */
export const WHY = {
  INVALID_INPUT: 'unfilled', INVALID_CLOCK: 'early', INVALID_PLATFORM: 'unfilled', INVALID_METRICS: 'unfilled', INVALID_PERIOD: 'unfilled', DUPLICATE_ACCOUNT_ID: 'said', ACCOUNT_NOT_FOUND: 'gone', ACCOUNT_DISCONNECTED: 'fixed', CROSS_CLIENT_ACCOUNT_FORBIDDEN: 'gone', PLATFORM_MISMATCH: 'fixed',
  CONFLICTING_SNAPSHOT: 'said', NON_MONOTONIC_VIEWS: 'recount', NON_MONOTONIC_METRICS: 'recount',
} as const satisfies Record<PostViewsErrorCode, string>
