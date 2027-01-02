// origin: siso build. Lazy, writer-safe HMAC signing key loader backed by `keep.secrets`.
// Reads an existing key at startup without writing. If missing/invalid while `writersOpen()` is false
// (`PROBE_ONLY=1` or `WRITERS_PAUSED_FILE`), stays fail-closed (`null`) with zero ephemeral keys and
// atomically persists a single key via compare-and-swap on the first operation after writers open.
import { randomBytes } from 'node:crypto'
import type { Keep } from './sql.ts'

export type SigningKeyKeep = Pick<Keep, 'secrets'> & { beside?: Keep['beside']; writersOpen?: Keep['writersOpen'] }

export interface SigningKey {
  /** Cached valid key, or null if not yet loaded/persisted (never an unpersisted ephemeral key). */
  current(): string | null
  /** Returns the persisted key, loading or lazily persisting it once writers are open. Null while paused and missing. */
  get(): Promise<string | null>
}

export async function openSigningKey(keep: SigningKeyKeep, keyName: string, { bytes = 32, minLength = 32 }: { bytes?: number; minLength?: number } = {}): Promise<SigningKey> {
  const isValid = (value: unknown): value is string => typeof value === 'string' && value.length >= minLength
  let cached: string | null = null
  let inFlight: Promise<string | null> | undefined

  const readOnly = async (): Promise<string | null> => {
    const stored = await keep.secrets.get(keyName)
    if (isValid(stored)) { cached = stored; return stored }
    return null
  }

  const ensure = async (): Promise<string | null> => {
    if (cached !== null) return cached
    if (keep.writersOpen?.() === false) return readOnly()
    let resolved: string | null = null
    if (keep.beside) {
      resolved = await keep.beside((run) => {
        const existing = [...run('SELECT value FROM secrets WHERE key = ?', keyName)][0]?.value
        if (isValid(existing)) return existing
        if (keep.writersOpen?.() === false) return null
        const fresh = randomBytes(bytes).toString('base64url')
        if (existing === undefined) {
          run('INSERT OR IGNORE INTO secrets (key, value) VALUES (?, ?)', keyName, fresh)
        } else {
          // Replace only the exact invalid/short value observed so we never clobber a concurrent valid writer.
          run('UPDATE secrets SET value = ? WHERE key = ? AND value = ?', fresh, keyName, String(existing))
        }
        const finalVal = [...run('SELECT value FROM secrets WHERE key = ?', keyName)][0]?.value
        return isValid(finalVal) ? finalVal : null
      })
    } else {
      const stored = await keep.secrets.get(keyName)
      if (isValid(stored)) {
        resolved = stored
      } else if (keep.writersOpen?.() !== false) {
        const fresh = randomBytes(bytes).toString('base64url')
        await keep.secrets.put(keyName, fresh)
        const after = await keep.secrets.get(keyName)
        resolved = isValid(after) ? after : fresh
      }
    }
    if (resolved !== null) cached = resolved
    return resolved
  }

  const get = (): Promise<string | null> => {
    if (cached !== null) return Promise.resolve(cached)
    if (inFlight) return inFlight
    const run = ensure().finally(() => { inFlight = undefined })
    inFlight = run
    return run
  }

  await get()
  return { current: () => cached, get }
}
