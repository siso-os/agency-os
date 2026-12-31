// origin: siso build (row 363: stale tab / chunk load error single-shot reload guard).
// Pure helpers so a host detects deploy chunk errors, notifies once, and reloads only when a person is not mid-typing.

export interface KeyValueStore {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem?: (key: string) => void
}

const CHUNK_ERR_RE = /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i

/** True when a thrown error looks like a stale hashed JS chunk missing after a deploy. */
export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err ?? '')
  return CHUNK_ERR_RE.test(msg)
}

/** Decide whether an automatic reload is safe right now. */
export function shouldAutoReload(opts: {
  hasNewVersion: boolean
  dirty?: boolean
  typing?: boolean
  offline?: boolean
}): boolean {
  if (!opts.hasNewVersion) return false
  if (opts.dirty || opts.typing || opts.offline) return false
  return true
}

const DEFAULT_GUARD_KEY = 'bos:chunk-reload-attempted'

/**
 * Single-shot reload guard on a failed dynamic chunk import:
 * returns `{ reloaded: true }` on the first failure for this version and calls `reload()`,
 * returns `{ reloaded: false }` on repeat failures so a broken deploy never causes an infinite reload loop.
 */
export function reloadOnceOnChunkError(
  err: unknown,
  opts: { store: KeyValueStore; reload: () => void; key?: string; version?: string },
): { reloaded: boolean; reason: 'notChunkError' | 'alreadyAttempted' | 'reloaded' } {
  if (!isChunkLoadError(err)) return { reloaded: false, reason: 'notChunkError' }
  const guardKey = opts.key ?? DEFAULT_GUARD_KEY
  const mark = opts.version ?? '1'
  try {
    if (opts.store.getItem(guardKey) === mark) return { reloaded: false, reason: 'alreadyAttempted' }
    opts.store.setItem(guardKey, mark)
  } catch {
    // Storage unavailable (private mode): refuse auto-reload loop risk.
    return { reloaded: false, reason: 'alreadyAttempted' }
  }
  opts.reload()
  return { reloaded: true, reason: 'reloaded' }
}
