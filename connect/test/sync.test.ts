// origin: siso build. Tests for cursor sync: cursor persistence, Retry-After handling, and stopping after repeated failures.
import { describe, expect, it } from 'vitest'
import { ConnectError, createSyncRunner, memoryStore, parseRetryAfter } from '../src/index.ts'

describe('cursor sync runner', () => {
  it('parses Retry-After as seconds and as HTTP-date', () => {
    const now = Date.UTC(2026, 11, 25, 10, 0, 0)
    expect(parseRetryAfter('45', now)).toBe(45_000)
    expect(parseRetryAfter('Fri, 25 Dec 2026 10:02:00 GMT', now)).toBe(120_000)
    expect(parseRetryAfter('', now)).toBeUndefined()
  })

  it('persists cursor across pages, respects Retry-After wait window, and stops after repeated failures in plain words', async () => {
    let now = 1_700_000_000_000
    const sync = createSyncRunner({
      providerId: 'google-calendar',
      store: memoryStore(),
      maxFailures: 3,
      baseBackoffMs: 2_000,
      now: () => now,
    })

    // Multi-page sync saves final cursor
    const seenCursors: (string | null)[] = []
    const ok = await sync.run('u1', async (cursor) => {
      seenCursors.push(cursor)
      if (cursor === null) return { items: ['a', 'b'], nextCursor: 'c1', hasMore: true }
      return { items: ['c'], nextCursor: 'c2', hasMore: false }
    })
    expect(ok.status).toBe('ok')
    if (ok.status === 'ok') {
      expect(ok.items).toEqual(['a', 'b', 'c'])
      expect(ok.state.cursor).toBe('c2')
    }
    expect(seenCursors).toEqual([null, 'c1'])

    // Failure 1 with Retry-After: 30s
    const r1 = await sync.run('u1', async () => {
      throw new ConnectError('rate', ['Too many requests.', 'Quá nhiều yêu cầu.'], { status: 429, retryAfterMs: 30_000 })
    })
    expect(r1.status).toBe('retry')
    if (r1.status === 'retry') expect(r1.waitMs).toBe(30_000)

    // Calling before Retry-After elapses returns waiting without calling pull
    let pulledWhileWaiting = false
    const wait = await sync.run('u1', async () => { pulledWhileWaiting = true; return { items: [], nextCursor: 'c2' } })
    expect(wait.status).toBe('waiting')
    expect(pulledWhileWaiting).toBe(false)

    // An outage, however long: it waits longer each time and never gives up.
    for (let n = 0; n < 8; n += 1) {
      now += 3_700_000
      const down = await sync.run('u1', async () => { throw new ConnectError('down', ['Service unavailable.', 'Dịch vụ tạm ngưng.'], { status: 503 }) })
      expect(down.status).toBe('retry')
    }
    now += 3_700_000
    expect((await sync.run('u1', async (cursor) => ({ items: [], nextCursor: cursor ?? '' }))).status).toBe('ok')

    // A connection that was closed there does not come back by itself: after three times it waits for a person, and says so in plain words.
    const closed = () => sync.run('u1', async () => { throw new ConnectError('gcal_auth', ['Sign in again.', 'Hãy đăng nhập lại.'], { status: 401 }) })
    expect((await closed()).status).toBe('retry')
    now += 10_000
    expect((await closed()).status).toBe('retry')
    now += 20_000
    const last = await closed()
    expect(last.status).toBe('paused')
    if (last.status === 'paused') {
      expect(last.reason[0]).toContain('Sync stopped after 3 failures')
      expect(last.reason[1]).toContain('Đồng bộ đã dừng sau 3 lần lỗi')
    }

    // While paused, pull is never called
    let pulledWhilePaused = false
    const stillPaused = await sync.run('u1', async () => { pulledWhilePaused = true; return { items: [], nextCursor: 'c3' } })
    expect(stillPaused.status).toBe('paused')
    expect(pulledWhilePaused).toBe(false)

    // Resume keeps cursor and allows syncing again
    await sync.resume('u1')
    const afterResume = await sync.run('u1', async (cursor) => {
      expect(cursor).toBe('c2')
      return { items: ['d'], nextCursor: 'c3' }
    })
    expect(afterResume.status).toBe('ok')
  })
})
