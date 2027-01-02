// Public domain entry for client-scoped media drive with safe paths, SHA-256 deduplication, and "new" inbox.
export {
  ClientDriveError,
  DEFAULT_ALLOWED_DRIVE_MIMES,
  DEFAULT_CLIENT_DRIVE_POLICY,
  DEFAULT_MAX_DRIVE_FILE_BYTES,
  type AdvanceReviewerWatermarkInput,
  type ArchiveDriveItemInput,
  type ClientDriveErrorCode,
  type ClientDrivePolicy,
  type ClientDriveState,
  type DriveAuditAction,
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
export {
  assertAllowedMime,
  assertByteLength,
  assertClockMs,
  assertIdentifier,
  assertSha256,
  assertStorageRef,
  makeWatermarkKey,
  normalizeDrivePath,
  normalizeDrivePathPrefix,
  validateTags,
} from './paths.ts'
export {
  advanceReviewerWatermark,
  archiveDriveItem,
  emptyClientDriveState,
  getDriveAudit,
  getDriveItem,
  getReviewerWatermark,
  listDriveItems,
  listNewDriveItems,
  markDriveItemSeen,
  restoreDriveItem,
  uploadDriveItem,
} from './rules.ts'
export { ClientDriveError as DriveError, stateOf as driveStateOf } from './kept.ts'
export type { DriveFile, DriveMark } from './kinds.ts'
export { unopened, UNOPENED_HOURS } from './look.ts'
export { mediaTaxonomy, validateMediaLabels, inferLabelsFromDrivePath, type MediaLabels } from './media-taxonomy.ts'
export { importDriveManifest, filterMediaAssets, type MediaAsset, type MediaStore } from './drive-import.ts'
export { importMedia, mediaLibrary } from './media-store.ts'
