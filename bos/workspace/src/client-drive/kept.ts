// origin: siso build. Between what is kept (one record a file) and the rules (`rules.ts`). The page and the server both take a step here, so a file goes from new to looked at
// to put away only the way the rules let it, and never to another client.
import type { DriveFile, DriveMark } from './kinds.ts'
import { ClientDriveError, type ClientDriveErrorCode, type ClientDriveState, type DriveItem } from './model.ts'
import { makeWatermarkKey } from './paths.ts'
import { advanceReviewerWatermark, archiveDriveItem, emptyClientDriveState, listNewDriveItems, markDriveItemSeen, restoreDriveItem, uploadDriveItem } from './rules.ts'

export const markId = (client: string, who: string) => `${client}~${who}`
const itemOf = (one: DriveFile): DriveItem => ({
  id: one.id, clientId: one.client, path: one.path, mimeType: one.type, byteLength: one.size, sha256: one.sha, storageRef: one.id, uploadedBy: one.by, uploadedAtMs: one.at, updatedAtMs: one.changed, status: one.state, tags: [],
  seenReceipts: one.seen.map((each) => ({ reviewerId: each.by, seenAtMs: each.at, ...(each.note ? { note: each.note } : {}) })), ...(one.seen.length ? { firstSeenAtMs: one.seen[0]!.at, lastSeenAtMs: Math.max(...one.seen.map((each) => each.at)), lastSeenBy: one.seen.at(-1)!.by } : {}),
  ...(one.away ? { archivedAtMs: one.away.at, archivedBy: one.away.by, ...(one.away.why ? { archiveReason: one.away.why } : {}) } : {}),
})
const recordOf = (one: DriveItem): DriveFile => ({
  id: one.id, client: one.clientId, path: one.path, type: one.mimeType, size: one.byteLength, sha: one.sha256, state: one.status, changed: one.updatedAtMs, by: one.uploadedBy, at: one.uploadedAtMs, seen: one.seenReceipts.map((each) => ({ by: each.reviewerId, at: each.seenAtMs, ...(each.note ? { note: each.note } : {}) })),
  ...(one.archivedBy !== undefined && one.archivedAtMs !== undefined ? { away: { by: one.archivedBy, at: one.archivedAtMs, ...(one.archiveReason ? { why: one.archiveReason } : {}) } } : {}),
})
export const stateOf = (items: readonly DriveFile[], marks: readonly DriveMark[] = []): ClientDriveState => ({ ...emptyClientDriveState(), items: Object.fromEntries(items.map((one) => [one.id, itemOf(one)])), watermarks: Object.fromEntries(marks.map((one) => [makeWatermarkKey(one.client, one.who), { clientId: one.client, reviewerId: one.who, watermarkMs: one.upTo, updatedAtMs: one.at }])) })

/** What the rules make of `was` when `who` asks for `now`. Throws a `ClientDriveError`. The caller holds the answer against `now`. */
export function moved(items: readonly DriveFile[], was: DriveFile | null, now: DriveFile, who: string): DriveFile {
  const state = stateOf(items), clientId = now.client, itemId = now.id, seen = now.seen.at(-1)
  if (!was) {
    const { item, deduplicated } = uploadDriveItem(state, { id: now.id, clientId, path: now.path, mimeType: now.type, byteLength: now.size, sha256: now.sha, storageRef: now.id, uploadedBy: who, uploadedAtMs: now.at })
    if (deduplicated) throw new ClientDriveError('DUPLICATE_ITEM_ID', `the same file is here already as "${item.id}"`)
    return recordOf(item)
  }
  const next = now.state === 'archived' ? archiveDriveItem(state, { clientId, itemId, actorId: who, archivedAtMs: now.away?.at ?? now.changed, ...(now.away?.why ? { reason: now.away.why } : {}) })
    : was.state === 'archived' ? restoreDriveItem(state, { clientId, itemId, actorId: who, restoredAtMs: now.changed })
      : markDriveItemSeen(state, { clientId, itemId, reviewerId: who, seenAtMs: seen?.at ?? now.changed, ...(seen?.note ? { note: seen.note } : {}) })
  return recordOf(next.items[itemId]!)
}
export function movedMark(marks: readonly DriveMark[], now: DriveMark, who: string): DriveMark {
  const one = advanceReviewerWatermark(stateOf([], marks), { clientId: now.client, reviewerId: who, watermarkMs: now.upTo, updatedAtMs: now.at }).watermarks[makeWatermarkKey(now.client, who)]!
  return { id: markId(one.clientId, one.reviewerId), client: one.clientId, who: one.reviewerId, upTo: one.watermarkMs, at: one.updatedAtMs }
}
/** What `who` has not looked at yet, the newest first. */
export const newFor = (items: readonly DriveFile[], marks: readonly DriveMark[], client: string, who: string): string[] => listNewDriveItems(stateOf(items, marks), { clientId: client, reviewerId: who }).map((one) => one.id)

/** The app's one-word reasons (`base/kind.ts`) for what the rules refuse. What belongs to another client is simply not there. */
export const WHY = {
  INVALID_INPUT: 'unfilled', INVALID_CLOCK: 'fixed', UNSAFE_PATH: 'unfilled', INVALID_MIME: 'unfilled', INVALID_FILE_SIZE: 'unfilled', FILE_TOO_LARGE: 'unfilled', INVALID_CHECKSUM: 'unfilled', INVALID_STORAGE_REF: 'unfilled', DUPLICATE_ITEM_ID: 'said', PATH_ALREADY_EXISTS: 'said', ITEM_NOT_FOUND: 'gone',
  CROSS_CLIENT_DRIVE_FORBIDDEN: 'gone', INVALID_STATE_TRANSITION: 'stepped', WATERMARK_REGRESSION: 'fixed',
} as const satisfies Record<ClientDriveErrorCode, string>
export { ClientDriveError }
