// origin: siso build. Cursor-based polling sync with Retry-After respect and automatic stop after repeated failure.
import { MAX_RETRY_AFTER_MS, parseBoundedRetryAfter } from './http.ts'
import { ConnectError, isCutOff, type Bilingual, type ConnectStore } from './provider.ts'

export interface SyncState {
  readonly cursor: string | null
  readonly failures: number
  readonly paused: boolean
  readonly nextAt: number
  readonly lastOkAt?: number
  readonly lastError?: Bilingual
}

export interface SyncPage<T> {
  readonly items: readonly T[]
  readonly nextCursor: string | null
  readonly hasMore?: boolean
  readonly retryAfterMs?: number
}

export interface SyncConfig {
  readonly providerId: string
  readonly store: ConnectStore
  /** Stop automatically after this many consecutive failures (default 5). */
  readonly maxFailures?: number
  /** Base backoff in ms when no Retry-After header is given (default 5s). */
  readonly baseBackoffMs?: number
  /** Maximum backoff in ms (default 1 hour). */
  readonly maxBackoffMs?: number
  readonly now?: () => number
}

export type SyncOutcome<T> =
  | { readonly status: 'ok'; readonly items: readonly T[]; readonly state: SyncState }
  | { readonly status: 'waiting'; readonly waitMs: number; readonly state: SyncState }
  | { readonly status: 'paused'; readonly reason: Bilingual; readonly state: SyncState }
  | { readonly status: 'retry'; readonly waitMs: number; readonly reason: Bilingual; readonly state: SyncState }

const DEFAULT_MAX_FAILURES = 5
const DEFAULT_BASE_BACKOFF = 5_000
const DEFAULT_MAX_BACKOFF = 3_600_000

const EMPTY_STATE: SyncState = { cursor: null, failures: 0, paused: false, nextAt: 0 }

/** Parses an HTTP `Retry-After` header (either integer seconds or an HTTP-date) into bounded milliseconds to wait. */
export function parseRetryAfter(header: string | null | undefined, nowMs = Date.now(), maxMs = MAX_RETRY_AFTER_MS): number | undefined {
  return parseBoundedRetryAfter(header, nowMs, maxMs)
}

export function createSyncRunner(config: SyncConfig) {
  const clock = config.now ?? Date.now
  const maxFailures = config.maxFailures ?? DEFAULT_MAX_FAILURES
  const baseBackoffMs = config.baseBackoffMs ?? DEFAULT_BASE_BACKOFF
  const maxBackoffMs = config.maxBackoffMs ?? DEFAULT_MAX_BACKOFF

  const stateKey = (accountId: string) => `sync/${config.providerId}/${accountId}`

  async function readState(accountId: string): Promise<SyncState> {
    const raw = await config.store.get(stateKey(accountId))
    if (!raw) return EMPTY_STATE
    try { return { ...EMPTY_STATE, ...(JSON.parse(raw) as Partial<SyncState>) } } catch { return EMPTY_STATE }
  }

  async function writeState(accountId: string, state: SyncState): Promise<void> {
    await config.store.put(stateKey(accountId), JSON.stringify(state))
  }

  return {
    state: readState,

    /** Reset pause and failure counter (e.g. after reconnecting the account). Optionally reset cursor too. */
    async resume(accountId: string, options?: { resetCursor?: boolean }): Promise<SyncState> {
      const current = await readState(accountId)
      const next: SyncState = {
        cursor: options?.resetCursor ? null : current.cursor,
        failures: 0,
        paused: false,
        nextAt: 0,
        ...(current.lastOkAt ? { lastOkAt: current.lastOkAt } : {}),
      }
      await writeState(accountId, next)
      return next
    },

    /** Clear all saved sync state for an account. */
    async clear(accountId: string): Promise<void> {
      await config.store.delete(stateKey(accountId))
    },

    /** Run one sync step (or drain pages up to `maxPages`). Respects `Retry-After` and stops after repeated failures. */
    async run<T>(
      accountId: string,
      pull: (cursor: string | null) => Promise<SyncPage<T>>,
      options?: { maxPages?: number; force?: boolean },
    ): Promise<SyncOutcome<T>> {
      const now = clock()
      const current = await readState(accountId)

      if (current.paused) {
        const reason: Bilingual = current.lastError ?? [
          'Sync stopped after repeated failures. Check the connection and resume.',
          'Đồng bộ đã dừng sau nhiều lần lỗi liên tiếp. Hãy kiểm tra kết nối và bật lại.',
        ]
        return { status: 'paused', reason, state: current }
      }

      if (!options?.force && current.nextAt > now) {
        return { status: 'waiting', waitMs: current.nextAt - now, state: current }
      }

      const maxPages = Math.max(1, options?.maxPages ?? 10)
      const allItems: T[] = []
      let cursor = current.cursor
      let retryAfterMs: number | undefined

      try {
        for (let page = 0; page < maxPages; page += 1) {
          const got = await pull(cursor)
          allItems.push(...got.items)
          cursor = got.nextCursor
          if (got.retryAfterMs !== undefined) retryAfterMs = got.retryAfterMs
          if (!got.hasMore) break
        }
        const okState: SyncState = {
          cursor,
          failures: 0,
          paused: false,
          nextAt: retryAfterMs ? clock() + retryAfterMs : 0,
          lastOkAt: clock(),
        }
        await writeState(accountId, okState)
        return { status: 'ok', items: allItems, state: okState }
      } catch (error) {
        const failures = current.failures + 1
        const plainError: Bilingual = error instanceof ConnectError
          ? error.plain
          : ['Could not sync right now. We will try again shortly.', 'Chưa đồng bộ được lúc này. Hệ thống sẽ thử lại sau ít phút.']
        // An outage ends by itself, and a sync that gave up during one would stay off for good. Only a connection that was closed waits for a person.
        const paused = isCutOff(error) && failures >= maxFailures
        const waitMs = error instanceof ConnectError && error.retryAfterMs !== undefined
          ? Math.min(maxBackoffMs, Math.max(0, error.retryAfterMs))
          : Math.min(maxBackoffMs, baseBackoffMs * 2 ** (failures - 1))
        const pausedReason: Bilingual = paused
          ? [
            `Sync stopped after ${failures} failures in a row: ${plainError[0]}`,
            `Đồng bộ đã dừng sau ${failures} lần lỗi liên tiếp: ${plainError[1]}`,
          ]
          : plainError
        const failState: SyncState = {
          cursor: current.cursor,
          failures,
          paused,
          nextAt: paused ? 0 : clock() + waitMs,
          ...(current.lastOkAt ? { lastOkAt: current.lastOkAt } : {}),
          lastError: pausedReason,
        }
        await writeState(accountId, failState)
        if (paused) return { status: 'paused', reason: pausedReason, state: failState }
        return { status: 'retry', waitMs, reason: plainError, state: failState }
      }
    },
  }
}

export type SyncRunner = ReturnType<typeof createSyncRunner>
