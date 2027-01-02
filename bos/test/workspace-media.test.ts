import { describe, expect, it } from 'vitest'
import {
  filterMediaAssets, importDriveManifest, inferLabelsFromDrivePath, mediaTaxonomy, validateMediaLabels, type MediaAsset,
} from '../workspace/src/client-drive/index.ts'

const row = {
  fileId: 'file-1', name: 'hero.jpg', folderPath: 'Sản phẩm/Cửa nhựa/Màu trắng',
  sizeBytes: 400, mimeType: 'image/jpeg', sha256: 'a'.repeat(64), modifiedTime: '2026-12-30T01:00:00Z',
}
function library() {
  const assets = new Map<string, MediaAsset>()
  return { assets, has: (hash: string) => assets.has(hash), insert: (asset: MediaAsset) => { assets.set(asset.sha256, asset) } }
}

describe('media library', () => {
  it('provides both names for every accepted key', () => {
    expect(Object.values(mediaTaxonomy).map(group => Object.keys(group).length)).toEqual([10, 9, 5])
    for (const [facet, group] of Object.entries(mediaTaxonomy)) {
      for (const [key, names] of Object.entries(group)) {
        expect(names.vi && names.en).toBeTruthy()
        expect(validateMediaLabels({ [facet]: key })).toEqual({ [facet]: key })
      }
    }
  })
  it.each(['contentType', 'channel', 'rightsStatus', 'unlisted'])('rejects invalid %s', facet => {
    for (const value of ['constructor', 'unknown', '', null, 42]) expect(() => validateMediaLabels({ [facet]: value })).toThrow()
  })
  it.each([row.folderPath, 'San pham/Cua nhua/Mau trang'])('infers %s without conferring rights', folder => {
    expect(inferLabelsFromDrivePath('Facebook/' + folder + '/hero.jpg')).toEqual({
      channel: 'facebook', contentType: 'product_hero', productCode: 'CUA-NHUA', colourSlug: 'trang', rightsStatus: 'needs_review',
    })
  })
  it.each([
    { mimeType: 'image/svg+xml' }, { mimeType: 'audio/mpeg' }, { mimeType: 'text/html' }, { sha256: undefined },
    { sha256: 'f'.repeat(63) }, { sha256: 'z'.repeat(64) }, { sha256: 12 }, { sizeBytes: 0 }, { sizeBytes: 401 },
    { sizeBytes: 1.2 }, { folderPath: '../other' }, { name: 'a/b' }, { fileId: '' }, { modifiedTime: '2025-02-29T00:00:00Z' },
    { webViewLink: 'https://drive.google.com.example.org/a' }, { labels: { rightsStatus: 'ok' } },
  ])('refuses invalid metadata %j', bad => {
    const store = library()
    expect(importDriveManifest(store, [{ ...row, ...bad }], { dryRun: false, maxFileBytes: 400 })).toMatchObject({ rejected: 1, imported: 0 })
    expect(store.assets.size).toBe(0)
  })
  it('previews exactly, validates before dedupe and replays by canonical checksum', () => {
    const store = library()
    const batch = [null, row, { ...row, fileId: 'second', sha256: row.sha256.toUpperCase() }, { ...row, mimeType: 'bad' }]
    const plan = importDriveManifest(store, batch, { dryRun: true })
    expect(plan).toMatchObject({ imported: 1, rejected: 2, skippedDuplicates: 1 })
    expect(store.assets.size).toBe(0)
    expect(importDriveManifest(store, batch, { dryRun: false })).toEqual(plan)
    expect(importDriveManifest(store, batch, { dryRun: false })).toMatchObject({ imported: 0, rejected: 2, skippedDuplicates: 2 })
    expect(store.assets.size).toBe(1)
  })
  it('combines facets, normalizes links and searches Vietnamese text', () => {
    const store = library()
    const labels = { channel: 'web', campaignTag: ' Tết Mới ', rightsStatus: 'licensed' }
    importDriveManifest(store, [{ ...row, labels }, { ...row, sha256: 'b'.repeat(64), mimeType: 'video/mp4' }], { dryRun: false })
    const assets = [...store.assets.values()]
    const query = { channel: 'web', rightsStatus: 'licensed', productCode: 'cửa nhựa', colourSlug: 'Trắng', contentType: 'product_hero', q: 'cua nhua' } as const
    expect(filterMediaAssets(assets, query)).toMatchObject([{ labels: { campaignTag: 'tet-moi' } }])
    expect(filterMediaAssets(assets, { ...query, channel: 'print' })).toEqual([])
    expect(filterMediaAssets(assets, { ...query, q: 'other' })).toEqual([])
  })
})
