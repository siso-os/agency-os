// origin: siso build. Catalogue metadata only. No network requests or file downloads.
import { fold, foldVi } from '../base/fold.ts'
import { ClientDriveError, DEFAULT_CLIENT_DRIVE_POLICY } from './model.ts'
import { assertAllowedMime, assertByteLength, assertSha256, normalizeDrivePath } from './paths.ts'
import { inferLabelsFromDrivePath, validateMediaLabels, type MediaLabels } from './media-taxonomy.ts'

const policy = DEFAULT_CLIENT_DRIVE_POLICY
const allowedMimeTypes = policy.allowedMimeTypes.filter(m => /^(image\/|video\/|application\/pdf$)/.test(m))
export interface MediaAsset {
  fileId: string
  name: string
  folderPath: string
  mimeType: string
  sizeBytes: number
  sha256: string
  modifiedTime: string
  webViewLink?: string
  labels: MediaLabels
}

function readAsset(row: unknown, maxFileBytes: number): MediaAsset {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new TypeError('row')
  const { fileId, name, folderPath, modifiedTime, webViewLink, labels, ...rest } = row as Record<string, unknown>
  if (typeof fileId !== 'string' || !/^[\w-]{1,256}$/.test(fileId)) throw new TypeError('fileId')
  if (typeof name !== 'string' || !name.trim() || name.includes('/') || typeof folderPath !== 'string') throw new TypeError('path')
  const path = folderPath ? folderPath + '/' + name : name
  if (path.length > 512) throw new TypeError('path')
  normalizeDrivePath(fold(path))
  if (typeof modifiedTime !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(modifiedTime)
    || !Number.isFinite(Date.parse(modifiedTime)) || new Date(modifiedTime).toISOString().slice(0, 19) !== modifiedTime.slice(0, 19)) throw new TypeError('modifiedTime')
  if (webViewLink !== undefined && (typeof webViewLink !== 'string' || webViewLink.length > 2048
    || !/^https:\/\/drive\.google\.com\/[^\s\\]+$/.test(webViewLink))) throw new TypeError('webViewLink')
  const limits = { ...policy, allowedMimeTypes, maxFileBytes }
  return {
    fileId, name, folderPath, modifiedTime, ...(webViewLink ? { webViewLink } : {}),
    mimeType: assertAllowedMime(rest.mimeType, limits), sizeBytes: assertByteLength(rest.sizeBytes, limits),
    sha256: assertSha256(typeof rest.sha256 === 'string' ? rest.sha256.toLowerCase() : rest.sha256),
    labels: { ...inferLabelsFromDrivePath(path), ...validateMediaLabels(labels === undefined ? {} : labels) },
  }
}

export interface MediaStore {
  has(hash: string): boolean
  insert(asset: MediaAsset): void
}

export function importDriveManifest(store: MediaStore, rows: readonly unknown[], { dryRun = true, maxFileBytes = policy.maxFileBytes } = {}) {
  if (typeof dryRun !== 'boolean' || !Number.isSafeInteger(maxFileBytes) || maxFileBytes < 1) throw new TypeError('options')
  const seen = new Set<string>()
  let imported = 0, skippedDuplicates = 0, rejected = 0
  const items = rows.map((row, index) => {
    let asset: MediaAsset
    try { asset = readAsset(row, maxFileBytes) } catch (error) {
      if (!(error instanceof ClientDriveError || error instanceof TypeError)) throw error
      rejected++
      return { index, status: 'rejected', reason: error instanceof ClientDriveError ? error.code : 'INVALID_INPUT' }
    }
    if (seen.has(asset.sha256) || store.has(asset.sha256)) {
      skippedDuplicates++
      return { index, status: 'duplicate', sha256: asset.sha256 }
    }
    seen.add(asset.sha256)
    if (!dryRun) store.insert(asset)
    imported++
    return { index, status: 'imported', asset }
  })
  return { imported, skippedDuplicates, rejected, items }
}

export function filterMediaAssets(assets: readonly MediaAsset[], { q = '', ...filters }: MediaLabels & { q?: string }) {
  const facets = Object.entries(validateMediaLabels(filters))
  const query = foldVi(q)
  return assets.filter(asset => facets.every(([key, value]) => asset.labels[key as keyof MediaLabels] === value)
    && (!query || foldVi([asset.name, asset.folderPath, ...Object.values(asset.labels)].join(' ')).includes(query)))
}
