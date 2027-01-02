// origin: siso build. The caller holds a workspace transaction for the entire batch.
import { filterMediaAssets, importDriveManifest, type MediaAsset } from './drive-import.ts'

type Query = (sql: string, ...values: string[]) => Iterable<Record<string, unknown>>
const exists = (run: Query) => [...run("SELECT name FROM sqlite_master WHERE type='table' AND name='media_assets'")].length > 0

export function mediaLibrary(run: Query, search: URLSearchParams) {
  const assets = exists(run) ? Array.from(run('SELECT metadata FROM media_assets ORDER BY sha256'), row => JSON.parse(String(row.metadata)) as MediaAsset) : []
  return filterMediaAssets(assets, Object.fromEntries(search))
}

export function importMedia(run: Query, body: Record<string, unknown>) {
  const { manifest, dryRun = true } = body
  if (!Array.isArray(manifest) || typeof dryRun !== 'boolean') throw new TypeError('manifest')
  let ready = exists(run)
  return importDriveManifest({
    has: hash => ready && [...run('SELECT sha256 FROM media_assets WHERE sha256=?', hash)].length > 0,
    insert(asset) {
      if (!ready) {
        run('CREATE TABLE media_assets (sha256 TEXT PRIMARY KEY, metadata TEXT NOT NULL)')
        ready = true
      }
      run('INSERT INTO media_assets (sha256, metadata) VALUES (?, ?)', asset.sha256, JSON.stringify(asset))
    },
  }, manifest, { dryRun })
}
