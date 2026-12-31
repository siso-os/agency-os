// Pure domain types, policy defaults, and errors for the client-scoped media drive.

export type DriveItemStatus = 'new' | 'reviewed' | 'archived'

export type ClientDriveErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'UNSAFE_PATH'
  | 'INVALID_MIME'
  | 'INVALID_FILE_SIZE'
  | 'FILE_TOO_LARGE'
  | 'INVALID_CHECKSUM'
  | 'INVALID_STORAGE_REF'
  | 'DUPLICATE_ITEM_ID'
  | 'PATH_ALREADY_EXISTS'
  | 'ITEM_NOT_FOUND'
  | 'CROSS_CLIENT_DRIVE_FORBIDDEN'
  | 'INVALID_STATE_TRANSITION'
  | 'WATERMARK_REGRESSION'

export class ClientDriveError extends Error {
  readonly code: ClientDriveErrorCode

  constructor(code: ClientDriveErrorCode, message: string) {
    super(message)
    this.name = 'ClientDriveError'
    this.code = code
  }
}

export interface SeenReceipt {
  readonly reviewerId: string
  readonly seenAtMs: number
  readonly note?: string
}

export interface DriveItem {
  readonly id: string
  readonly clientId: string
  readonly path: string
  readonly mimeType: string
  readonly byteLength: number
  readonly sha256: string
  readonly storageRef: string
  readonly uploadedBy: string
  readonly uploadedAtMs: number
  readonly updatedAtMs: number
  readonly status: DriveItemStatus
  readonly firstSeenAtMs?: number
  readonly lastSeenAtMs?: number
  readonly lastSeenBy?: string
  readonly seenReceipts: readonly SeenReceipt[]
  readonly archivedAtMs?: number
  readonly archivedBy?: string
  readonly archiveReason?: string
  readonly tags: readonly string[]
}

export interface ReviewerWatermark {
  readonly clientId: string
  readonly reviewerId: string
  readonly watermarkMs: number
  readonly updatedAtMs: number
}

export type DriveAuditAction =
  | 'uploaded'
  | 'deduplicated_upload'
  | 'seen'
  | 'archived'
  | 'restored'
  | 'watermark_updated'

export interface DriveAuditEntry {
  readonly seq: number
  readonly action: DriveAuditAction
  readonly atMs: number
  readonly clientId: string
  readonly actorId: string
  readonly itemId?: string
  readonly path?: string
  readonly fromStatus?: DriveItemStatus | null
  readonly toStatus?: DriveItemStatus | null
  readonly note?: string
}

export interface ClientDriveState {
  readonly items: Readonly<Record<string, DriveItem>>
  readonly watermarks: Readonly<Record<string, ReviewerWatermark>>
  readonly audit: readonly DriveAuditEntry[]
}

export interface ClientDrivePolicy {
  readonly allowedMimeTypes: readonly string[]
  readonly maxFileBytes: number
  readonly maxPathLength: number
  readonly maxTagsPerItem: number
}

export interface UploadDriveItemInput {
  readonly id: string
  readonly clientId: string
  readonly path: string
  readonly mimeType: string
  readonly byteLength: number
  readonly sha256: string
  readonly storageRef: string
  readonly uploadedBy: string
  readonly uploadedAtMs: number
  readonly tags?: readonly string[]
}

export interface UploadDriveItemResult {
  readonly state: ClientDriveState
  readonly item: DriveItem
  readonly deduplicated: boolean
}

export interface GetDriveItemInput {
  readonly clientId: string
  readonly itemId: string
}

export interface MarkDriveItemSeenInput {
  readonly clientId: string
  readonly itemId: string
  readonly reviewerId: string
  readonly seenAtMs: number
  readonly note?: string
}

export interface ArchiveDriveItemInput {
  readonly clientId: string
  readonly itemId: string
  readonly actorId: string
  readonly archivedAtMs: number
  readonly reason?: string
}

export interface RestoreDriveItemInput {
  readonly clientId: string
  readonly itemId: string
  readonly actorId: string
  readonly restoredAtMs: number
  readonly note?: string
}

export interface AdvanceReviewerWatermarkInput {
  readonly clientId: string
  readonly reviewerId: string
  readonly watermarkMs: number
  readonly updatedAtMs: number
}

export interface ListNewDriveItemsInput {
  readonly clientId: string
  readonly reviewerId?: string
  readonly sinceWatermarkMs?: number
  readonly pathPrefix?: string
  readonly mimePrefix?: string
}

export interface ListDriveItemsInput {
  readonly clientId: string
  readonly includeArchived?: boolean
  readonly pathPrefix?: string
}

export const DEFAULT_ALLOWED_DRIVE_MIMES: readonly string[] = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'audio/mpeg',
  'audio/wav',
  'audio/aac',
  'audio/mp4',
  'application/pdf',
])

export const DEFAULT_MAX_DRIVE_FILE_BYTES = 500 * 1024 * 1024 // 500 MiB

export const DEFAULT_CLIENT_DRIVE_POLICY: ClientDrivePolicy = Object.freeze({
  allowedMimeTypes: DEFAULT_ALLOWED_DRIVE_MIMES,
  maxFileBytes: DEFAULT_MAX_DRIVE_FILE_BYTES,
  maxPathLength: 512,
  maxTagsPerItem: 16,
})
