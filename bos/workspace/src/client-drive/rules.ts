// Pure state transitions, SHA-256 deduplication, and first-class "new" inbox queries for client-drive.
import {
  ClientDriveError,
  DEFAULT_CLIENT_DRIVE_POLICY,
  type AdvanceReviewerWatermarkInput,
  type ArchiveDriveItemInput,
  type ClientDrivePolicy,
  type ClientDriveState,
  type DriveAuditEntry,
  type DriveItem,
  type DriveItemStatus,
  type GetDriveItemInput,
  type ListDriveItemsInput,
  type ListNewDriveItemsInput,
  type MarkDriveItemSeenInput,
  type RestoreDriveItemInput,
  type ReviewerWatermark,
  type SeenReceipt,
  type UploadDriveItemInput,
  type UploadDriveItemResult,
} from './model.ts'
import {
  assertAllowedMime,
  assertByteLength,
  assertClockMs,
  assertIdentifier,
  assertOptionalText,
  assertSha256,
  assertStorageRef,
  compareCodepoint,
  makeWatermarkKey,
  normalizeDrivePath,
  normalizeDrivePathPrefix,
  validateTags,
} from './paths.ts'

export function emptyClientDriveState(): ClientDriveState {
  return Object.freeze({
    items: Object.freeze({}),
    watermarks: Object.freeze({}),
    audit: Object.freeze([]),
  })
}

function appendAudit(
  state: ClientDriveState,
  entry: Omit<DriveAuditEntry, 'seq'>,
): readonly DriveAuditEntry[] {
  const next: DriveAuditEntry = Object.freeze({
    seq: state.audit.length + 1,
    ...entry,
  })
  return Object.freeze([...state.audit, next])
}

function requireClientItem(state: ClientDriveState, clientId: string, itemId: string): DriveItem {
  const item = state.items[itemId]
  if (!item) {
    throw new ClientDriveError('ITEM_NOT_FOUND', `drive item "${itemId}" does not exist`)
  }
  if (item.clientId !== clientId) {
    throw new ClientDriveError(
      'CROSS_CLIENT_DRIVE_FORBIDDEN',
      `drive item "${itemId}" belongs to another client and cannot be accessed by "${clientId}"`,
    )
  }
  return item
}

function sortNewestFirst(items: DriveItem[]): readonly DriveItem[] {
  items.sort((a, b) => {
    if (b.uploadedAtMs !== a.uploadedAtMs) return b.uploadedAtMs - a.uploadedAtMs
    return compareCodepoint(a.id, b.id)
  })
  return Object.freeze(items)
}

/**
 * Upload a media asset into a client's isolated drive.
 * - Enforces safe relative paths, MIME allowlist, byte limits, and valid SHA-256.
 * - Deduplicates active files strictly within the SAME clientId by SHA-256 checksum
 *   (never across clients).
 */
export function uploadDriveItem(
  state: ClientDriveState,
  input: UploadDriveItemInput,
  policy: ClientDrivePolicy = DEFAULT_CLIENT_DRIVE_POLICY,
): UploadDriveItemResult {
  const id = assertIdentifier(input.id, 'id')
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const path = normalizeDrivePath(input.path, policy.maxPathLength)
  const mimeType = assertAllowedMime(input.mimeType, policy)
  const byteLength = assertByteLength(input.byteLength, policy)
  const sha256 = assertSha256(input.sha256, 'sha256')
  const storageRef = assertStorageRef(input.storageRef, 'storageRef')
  const uploadedBy = assertIdentifier(input.uploadedBy, 'uploadedBy')
  const uploadedAtMs = assertClockMs(input.uploadedAtMs, 'uploadedAtMs')
  const tags = validateTags(input.tags, policy.maxTagsPerItem)

  const existingById = state.items[id]
  if (existingById) {
    if (existingById.clientId !== clientId) {
      throw new ClientDriveError(
        'CROSS_CLIENT_DRIVE_FORBIDDEN',
        `drive item id "${id}" belongs to another client`,
      )
    }
    if (existingById.status !== 'archived' && existingById.sha256 === sha256) {
      const nextState: ClientDriveState = Object.freeze({
        ...state,
        audit: appendAudit(state, {
          action: 'deduplicated_upload',
          atMs: uploadedAtMs,
          clientId,
          actorId: uploadedBy,
          itemId: existingById.id,
          path: existingById.path,
          fromStatus: existingById.status,
          toStatus: existingById.status,
          note: `deduplicated against existing item "${existingById.id}" by sha256`,
        }),
      })
      return Object.freeze({ state: nextState, item: existingById, deduplicated: true })
    }
    throw new ClientDriveError('DUPLICATE_ITEM_ID', `drive item "${id}" already exists`)
  }

  // Client-scoped SHA-256 deduplication across active (non-archived) items.
  const duplicateByChecksum = Object.values(state.items).find(
    (item) =>
      item.clientId === clientId &&
      item.status !== 'archived' &&
      item.sha256 === sha256,
  )
  if (duplicateByChecksum) {
    const nextState: ClientDriveState = Object.freeze({
      ...state,
      audit: appendAudit(state, {
        action: 'deduplicated_upload',
        atMs: uploadedAtMs,
        clientId,
        actorId: uploadedBy,
        itemId: duplicateByChecksum.id,
        path: duplicateByChecksum.path,
        fromStatus: duplicateByChecksum.status,
        toStatus: duplicateByChecksum.status,
        note: `deduplicated upload "${path}" against existing item "${duplicateByChecksum.id}"`,
      }),
    })
    return Object.freeze({ state: nextState, item: duplicateByChecksum, deduplicated: true })
  }

  // Ensure path uniqueness among active items for the same client.
  const pathCollision = Object.values(state.items).find(
    (item) =>
      item.clientId === clientId &&
      item.status !== 'archived' &&
      item.path === path,
  )
  if (pathCollision) {
    throw new ClientDriveError(
      'PATH_ALREADY_EXISTS',
      `active drive item "${pathCollision.id}" already exists at path "${path}"`,
    )
  }

  const item: DriveItem = Object.freeze({
    id,
    clientId,
    path,
    mimeType,
    byteLength,
    sha256,
    storageRef,
    uploadedBy,
    uploadedAtMs,
    updatedAtMs: uploadedAtMs,
    status: 'new',
    seenReceipts: Object.freeze([]),
    tags,
  })

  const nextState: ClientDriveState = Object.freeze({
    ...state,
    items: Object.freeze({ ...state.items, [id]: item }),
    audit: appendAudit(state, {
      action: 'uploaded',
      atMs: uploadedAtMs,
      clientId,
      actorId: uploadedBy,
      itemId: id,
      path,
      fromStatus: null,
      toStatus: 'new',
    }),
  })

  return Object.freeze({ state: nextState, item, deduplicated: false })
}

export function getDriveItem(
  state: ClientDriveState,
  input: GetDriveItemInput,
): DriveItem {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const itemId = assertIdentifier(input.itemId, 'itemId')
  return requireClientItem(state, clientId, itemId)
}

/**
 * Record an explicit seen/reviewed receipt for an active item.
 * Transitions status from `new` -> `reviewed` (or records additional reviewer receipt on `reviewed`).
 */
export function markDriveItemSeen(
  state: ClientDriveState,
  input: MarkDriveItemSeenInput,
): ClientDriveState {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const itemId = assertIdentifier(input.itemId, 'itemId')
  const reviewerId = assertIdentifier(input.reviewerId, 'reviewerId')
  const seenAtMs = assertClockMs(input.seenAtMs, 'seenAtMs')
  const note = assertOptionalText(input.note, 'note')

  const existing = requireClientItem(state, clientId, itemId)
  if (existing.status === 'archived') {
    throw new ClientDriveError(
      'INVALID_STATE_TRANSITION',
      `cannot mark archived item "${itemId}" as seen; restore it first`,
    )
  }
  if (seenAtMs < existing.uploadedAtMs) {
    throw new ClientDriveError('INVALID_CLOCK', 'seenAtMs cannot precede item.uploadedAtMs')
  }

  const receipt: SeenReceipt = Object.freeze({
    reviewerId,
    seenAtMs,
    ...(note !== undefined ? { note } : {}),
  })

  const updated: DriveItem = Object.freeze({
    ...existing,
    status: 'reviewed',
    updatedAtMs: Math.max(existing.updatedAtMs, seenAtMs),
    firstSeenAtMs: existing.firstSeenAtMs ?? seenAtMs,
    lastSeenAtMs:
      existing.lastSeenAtMs === undefined
        ? seenAtMs
        : Math.max(existing.lastSeenAtMs, seenAtMs),
    lastSeenBy: reviewerId,
    seenReceipts: Object.freeze([...existing.seenReceipts, receipt]),
  })

  return Object.freeze({
    ...state,
    items: Object.freeze({ ...state.items, [itemId]: updated }),
    audit: appendAudit(state, {
      action: 'seen',
      atMs: seenAtMs,
      clientId,
      actorId: reviewerId,
      itemId,
      path: existing.path,
      fromStatus: existing.status,
      toStatus: 'reviewed',
      ...(note !== undefined ? { note } : {}),
    }),
  })
}

/**
 * Archive an active drive item (removes it from active drive listings and the "new" list).
 */
export function archiveDriveItem(
  state: ClientDriveState,
  input: ArchiveDriveItemInput,
): ClientDriveState {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const itemId = assertIdentifier(input.itemId, 'itemId')
  const actorId = assertIdentifier(input.actorId, 'actorId')
  const archivedAtMs = assertClockMs(input.archivedAtMs, 'archivedAtMs')
  const reason = assertOptionalText(input.reason, 'reason')

  const existing = requireClientItem(state, clientId, itemId)
  if (existing.status === 'archived') {
    throw new ClientDriveError(
      'INVALID_STATE_TRANSITION',
      `drive item "${itemId}" is already archived`,
    )
  }
  if (archivedAtMs < existing.uploadedAtMs) {
    throw new ClientDriveError('INVALID_CLOCK', 'archivedAtMs cannot precede item.uploadedAtMs')
  }

  const updated: DriveItem = Object.freeze({
    ...existing,
    status: 'archived',
    updatedAtMs: Math.max(existing.updatedAtMs, archivedAtMs),
    archivedAtMs,
    archivedBy: actorId,
    ...(reason !== undefined ? { archiveReason: reason } : {}),
  })

  return Object.freeze({
    ...state,
    items: Object.freeze({ ...state.items, [itemId]: updated }),
    audit: appendAudit(state, {
      action: 'archived',
      atMs: archivedAtMs,
      clientId,
      actorId,
      itemId,
      path: existing.path,
      fromStatus: existing.status,
      toStatus: 'archived',
      ...(reason !== undefined ? { note: reason } : {}),
    }),
  })
}

/**
 * Restore an archived drive item back to active status (`reviewed` if previously seen, else `new`).
 * Fails closed if another active item currently occupies the same client path.
 */
export function restoreDriveItem(
  state: ClientDriveState,
  input: RestoreDriveItemInput,
): ClientDriveState {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const itemId = assertIdentifier(input.itemId, 'itemId')
  const actorId = assertIdentifier(input.actorId, 'actorId')
  const restoredAtMs = assertClockMs(input.restoredAtMs, 'restoredAtMs')
  const note = assertOptionalText(input.note, 'note')

  const existing = requireClientItem(state, clientId, itemId)
  if (existing.status !== 'archived') {
    throw new ClientDriveError(
      'INVALID_STATE_TRANSITION',
      `cannot restore drive item "${itemId}" from status "${existing.status}"`,
    )
  }
  if (existing.archivedAtMs !== undefined && restoredAtMs < existing.archivedAtMs) {
    throw new ClientDriveError('INVALID_CLOCK', 'restoredAtMs cannot precede item.archivedAtMs')
  }

  const pathCollision = Object.values(state.items).find(
    (other) =>
      other.id !== itemId &&
      other.clientId === clientId &&
      other.status !== 'archived' &&
      other.path === existing.path,
  )
  if (pathCollision) {
    throw new ClientDriveError(
      'PATH_ALREADY_EXISTS',
      `cannot restore "${itemId}" because active item "${pathCollision.id}" occupies "${existing.path}"`,
    )
  }

  const restoredStatus: DriveItemStatus =
    existing.seenReceipts.length > 0 ? 'reviewed' : 'new'

  const {
    archivedAtMs: _archivedAtMs,
    archivedBy: _archivedBy,
    archiveReason: _archiveReason,
    ...rest
  } = existing

  const updated: DriveItem = Object.freeze({
    ...rest,
    status: restoredStatus,
    updatedAtMs: Math.max(existing.updatedAtMs, restoredAtMs),
  })

  return Object.freeze({
    ...state,
    items: Object.freeze({ ...state.items, [itemId]: updated }),
    audit: appendAudit(state, {
      action: 'restored',
      atMs: restoredAtMs,
      clientId,
      actorId,
      itemId,
      path: existing.path,
      fromStatus: 'archived',
      toStatus: restoredStatus,
      ...(note !== undefined ? { note } : {}),
    }),
  })
}

/**
 * Advance a reviewer's watermark for a client drive (monotonically non-decreasing).
 */
export function advanceReviewerWatermark(
  state: ClientDriveState,
  input: AdvanceReviewerWatermarkInput,
): ClientDriveState {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const reviewerId = assertIdentifier(input.reviewerId, 'reviewerId')
  const watermarkMs = assertClockMs(input.watermarkMs, 'watermarkMs')
  const updatedAtMs = assertClockMs(input.updatedAtMs, 'updatedAtMs')

  const key = makeWatermarkKey(clientId, reviewerId)
  const existing = state.watermarks[key]
  if (existing && watermarkMs < existing.watermarkMs) {
    throw new ClientDriveError(
      'WATERMARK_REGRESSION',
      `watermarkMs (${watermarkMs}) cannot move backward below existing watermark (${existing.watermarkMs})`,
    )
  }

  const next: ReviewerWatermark = Object.freeze({
    clientId,
    reviewerId,
    watermarkMs,
    updatedAtMs,
  })

  return Object.freeze({
    ...state,
    watermarks: Object.freeze({ ...state.watermarks, [key]: next }),
    audit: appendAudit(state, {
      action: 'watermark_updated',
      atMs: updatedAtMs,
      clientId,
      actorId: reviewerId,
      note: `watermark=${watermarkMs}`,
    }),
  })
}

export function getReviewerWatermark(
  state: ClientDriveState,
  clientId: string,
  reviewerId: string,
): ReviewerWatermark | null {
  const cId = assertIdentifier(clientId, 'clientId')
  const rId = assertIdentifier(reviewerId, 'reviewerId')
  return state.watermarks[makeWatermarkKey(cId, rId)] ?? null
}

/**
 * First-class "new" inbox list for a client drive:
 * - Strictly isolated to `clientId` and excludes `archived` items.
 * - Includes items not yet marked reviewed (`status === 'new'`) OR uploaded strictly after
 *   the effective reviewer watermark (`sinceWatermarkMs` or stored watermark for `reviewerId`).
 * - When `reviewerId` is specified, items already explicitly marked seen by that reviewer
 *   are excluded from that reviewer's "new" list.
 * - Sorted newest-first (`uploadedAtMs` descending) with deterministic codepoint `id` tie-breaker.
 */
export function listNewDriveItems(
  state: ClientDriveState,
  input: ListNewDriveItemsInput,
): readonly DriveItem[] {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const reviewerId =
    input.reviewerId !== undefined ? assertIdentifier(input.reviewerId, 'reviewerId') : undefined
  const explicitWatermarkMs =
    input.sinceWatermarkMs !== undefined
      ? assertClockMs(input.sinceWatermarkMs, 'sinceWatermarkMs')
      : undefined
  const pathPrefix =
    input.pathPrefix !== undefined ? normalizeDrivePathPrefix(input.pathPrefix) : undefined
  const mimePrefix =
    input.mimePrefix !== undefined ? input.mimePrefix.trim().toLowerCase() : undefined

  const storedWatermark =
    reviewerId !== undefined
      ? state.watermarks[makeWatermarkKey(clientId, reviewerId)]?.watermarkMs
      : undefined
  const effectiveWatermarkMs = explicitWatermarkMs ?? storedWatermark

  const matched: DriveItem[] = []
  for (const item of Object.values(state.items)) {
    if (item.clientId !== clientId) continue
    if (item.status === 'archived') continue
    if (
      pathPrefix !== undefined &&
      item.path !== pathPrefix &&
      !item.path.startsWith(`${pathPrefix}/`)
    ) {
      continue
    }
    if (mimePrefix !== undefined && !item.mimeType.startsWith(mimePrefix)) {
      continue
    }

    if (
      reviewerId !== undefined &&
      item.seenReceipts.some((r) => r.reviewerId === reviewerId)
    ) {
      continue
    }

    const isUnreviewed = item.status === 'new'
    const isAfterWatermark =
      effectiveWatermarkMs !== undefined && item.uploadedAtMs > effectiveWatermarkMs

    if (isUnreviewed || isAfterWatermark) {
      matched.push(item)
    }
  }

  return sortNewestFirst(matched)
}

export function listDriveItems(
  state: ClientDriveState,
  input: ListDriveItemsInput,
): readonly DriveItem[] {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const includeArchived = input.includeArchived === true
  const pathPrefix =
    input.pathPrefix !== undefined ? normalizeDrivePathPrefix(input.pathPrefix) : undefined

  const matched = Object.values(state.items).filter((item) => {
    if (item.clientId !== clientId) return false
    if (!includeArchived && item.status === 'archived') return false
    if (
      pathPrefix !== undefined &&
      item.path !== pathPrefix &&
      !item.path.startsWith(`${pathPrefix}/`)
    ) {
      return false
    }
    return true
  })

  return sortNewestFirst(matched)
}

export function getDriveAudit(
  state: ClientDriveState,
  clientId: string,
  itemId?: string,
): readonly DriveAuditEntry[] {
  const cId = assertIdentifier(clientId, 'clientId')
  if (itemId !== undefined) {
    const id = assertIdentifier(itemId, 'itemId')
    requireClientItem(state, cId, id)
    return Object.freeze(state.audit.filter((e) => e.clientId === cId && e.itemId === id))
  }
  return Object.freeze(state.audit.filter((e) => e.clientId === cId))
}
