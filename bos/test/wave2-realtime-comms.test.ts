// @vitest-environment node
// Proof suite for Wave 2 W2-PR08:
// 1. Multi-tab SSE /follow multiplexing via Web Locks + BroadcastChannel with leader-close failover (8 tabs -> 1 EventSource).
// 2. Zero dead `event: invalidate` frames on normal /follow SSE and zero SQLite WAL writes for ephemeral inbox typing via air.ts.
// 3. Reactive outbound send updates over SSE (no 20s setInterval polling).
// 4. O(1) incremental unread counting in talk/room-read.ts (< 1 ms on 100k messages).
// 5. Per-user timezone quiet-hours evaluation (overriding house default) + digest queueing + urgent bypass.
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Held, Message, Notice, Person, Room, Spot, Thread } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { emitTyping, onSendUpdate, onTyping, type EphemeralTyping, type SendUpdate } from '../workspace/src/base/stream.ts'
import { evaluateQuietHours as evaluateBellQuiet, partitionForBell, summarizeDigest } from '../workspace/src/bell/quiet.ts'
import { openAir, type Listener, type TypingEvent } from '../workspace/src/server/air.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { evaluateQuietHours, openPhones, type Phones, type Told } from '../workspace/src/server/phone.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { serve } from '../workspace/src/server/server.ts'
import { WITH } from '../workspace/src/server/with.ts'
import { USUAL, type SendRules } from '../workspace/src/send/names.ts'
import { unreadIn } from '../workspace/src/talk/room-read.ts'

const flushMicrotasks = async (turns = 6) => {
  for (let i = 0; i < turns; i++) await Promise.resolve()
}

/** Spec-faithful in-memory Web Locks implementation supporting exclusive FIFO queueing and AbortSignal. */
function createMockLocks() {
  const queues = new Map<string, { cb: () => Promise<void>; resolve: () => void; reject: (err: unknown) => void; aborted: boolean }[]>()
  const held = new Set<string>()
  const pump = (name: string) => {
    if (held.has(name)) return
    const q = queues.get(name)
    while (q?.length) {
      const next = q.shift()!
      if (next.aborted) continue
      held.add(name)
      Promise.resolve().then(next.cb).then(
        () => { held.delete(name); next.resolve(); pump(name) },
        (err) => { held.delete(name); next.reject(err); pump(name) },
      )
      return
    }
  }
  return {
    request(name: string, options: { signal?: AbortSignal }, cb: () => Promise<void>): Promise<void> {
      if (options.signal?.aborted) return Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
      return new Promise<void>((resolve, reject) => {
        const entry = { cb, resolve, reject, aborted: false }
        if (options.signal) {
          options.signal.addEventListener('abort', () => {
            entry.aborted = true
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
          }, { once: true })
        }
        let q = queues.get(name)
        if (!q) queues.set(name, q = [])
        q.push(entry)
        pump(name)
      })
    },
  }
}

/** Spec-faithful in-memory BroadcastChannel delivering to all other open instances on the same channel name. */
function createMockBroadcastChannelClass() {
  const channels = new Map<string, Set<MockChannel>>()
  class MockChannel {
    readonly name: string
    onmessage: ((event: MessageEvent) => void) | null = null
    closed = false
    constructor(name: string) {
      this.name = name
      let set = channels.get(name)
      if (!set) channels.set(name, set = new Set())
      set.add(this)
    }
    postMessage(data: unknown) {
      if (this.closed) return
      const copy = structuredClone(data)
      for (const peer of channels.get(this.name) ?? []) {
        if (peer !== this && !peer.closed) peer.onmessage?.({ data: structuredClone(copy) } as MessageEvent)
      }
    }
    close() {
      this.closed = true
      channels.get(this.name)?.delete(this)
    }
  }
  return MockChannel
}

/** Mock EventSource recording every opened stream and supporting manual frame emission. */
function createMockEventSourceClass() {
  const opened: MockES[] = []
  const active = new Set<MockES>()
  class MockES {
    readonly url: string
    readyState = 0
    onopen: (() => void) | null = null
    onmessage: ((event: MessageEvent<string>) => void) | null = null
    onerror: (() => void) | null = null
    private listeners = new Map<string, Set<(event: MessageEvent<string>) => void>>()
    constructor(url: string) {
      this.url = url
      opened.push(this)
      active.add(this)
    }
    addEventListener(type: string, fn: (event: MessageEvent<string>) => void) {
      let set = this.listeners.get(type)
      if (!set) this.listeners.set(type, set = new Set())
      set.add(fn)
    }
    emitOpen() { this.readyState = 1; this.onopen?.() }
    emitMessage(data: unknown, lastEventId: string) {
      this.onmessage?.({ data: JSON.stringify(data), lastEventId } as MessageEvent<string>)
    }
    emitEvent(type: string, data: unknown, lastEventId = '') {
      const ev = { data: typeof data === 'string' ? data : JSON.stringify(data), lastEventId } as MessageEvent<string>
      for (const fn of this.listeners.get(type) ?? []) fn(ev)
    }
    close() {
      this.readyState = 2
      active.delete(this)
    }
  }
  return { MockES, opened, active }
}

const cleanup: Array<() => Promise<void> | void> = []
afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('W2-PR08: Multi-tab SSE /follow multiplexing (Web Locks + BroadcastChannel)', () => {
  it('opens exactly 1 /follow EventSource across 8 tabs, fans out all frames, and fails over cleanly on leader close', async () => {
    const { MockES, opened, active } = createMockEventSourceClass()
    const MockBC = createMockBroadcastChannelClass()
    const mockLocks = createMockLocks()
    vi.stubGlobal('EventSource', MockES)
    vi.stubGlobal('BroadcastChannel', MockBC)
    vi.stubGlobal('location', { protocol: 'http:', origin: 'http://app.test', pathname: '/', hash: '#/home' })
    vi.stubGlobal('navigator', { locks: mockLocks })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))

    const tabs = Array.from({ length: 8 }, () => {
      const source = serverSource('/api', { who: 'ann', doors: true, ask: false })
      const receivedChanges: Change[][] = []
      const receivedSpots: Spot[][] = []
      const receivedTyping: EphemeralTyping[] = []
      const receivedSend: SendUpdate[] = []
      const stopSpots = source.live!.hear((spots) => receivedSpots.push(spots))
      const stopTyping = onTyping(source, (ev) => receivedTyping.push(ev))
      const stopSend = onSendUpdate(source, (ev) => receivedSend.push(ev))
      const unfollow = source.follow!((changes) => receivedChanges.push(changes))
      return {
        source, receivedChanges, receivedSpots, receivedTyping, receivedSend,
        close: () => { unfollow(); stopSpots(); stopTyping(); stopSend() },
      }
    })
    cleanup.push(() => { for (const t of tabs) t.close() })

    await flushMicrotasks()

    // Core invariant: 8 logical tabs share strictly 1 /follow EventSource.
    expect(opened).toHaveLength(1)
    expect(active.size).toBe(1)

    const leaderStream = opened[0]!
    leaderStream.emitOpen()

    // Broadcast a persisted change frame -> all 8 tabs receive it.
    const change: Change = { id: 'c-1', of: 'room', item: 'r1', was: null, now: { id: 'r1', name: 'General', kind: 'room', people: ['ann'], order: 1, read: {} }, by: 'bob', at: 1000 }
    leaderStream.emitMessage([change], '10')
    for (const tab of tabs) {
      expect(tab.receivedChanges).toHaveLength(1)
      expect(tab.receivedChanges[0]![0]!.id).toBe('c-1')
    }

    // Broadcast presence, ephemeral typing, and reactive send updates -> all 8 tabs receive them.
    const spots: Spot[] = [{ who: 'bob', tab: 'tb', path: 'talk/r1', at: 1001 }]
    leaderStream.emitEvent('here', spots)
    leaderStream.emitEvent('typing', { thread: 't1', who: 'bob', writes: true, at: 1002 })
    leaderStream.emitEvent('send', { at: 1003, reason: 'add' })

    for (const tab of tabs) {
      expect(tab.receivedSpots.at(-1)).toEqual(spots)
      expect(tab.receivedTyping).toEqual([{ thread: 't1', who: 'bob', writes: true, at: 1002 }])
      expect(tab.receivedSend).toEqual([{ at: 1003, reason: 'add' }])
    }

    // Leader tab closes -> Web Locks automatically promotes a follower to open exactly 1 replacement stream.
    tabs[0]!.close()
    await flushMicrotasks()

    expect(active.size).toBe(1)
    expect(opened).toHaveLength(2)
    expect(leaderStream.readyState).toBe(2)

    const failoverStream = opened[1]!
    failoverStream.emitOpen()
    const change2: Change = { ...change, id: 'c-2', at: 2000 }
    failoverStream.emitMessage([change2], '11')

    // Closed leader receives nothing more; all 7 remaining tabs receive the post-failover frame.
    expect(tabs[0]!.receivedChanges).toHaveLength(1)
    for (const tab of tabs.slice(1)) {
      expect(tab.receivedChanges).toHaveLength(2)
      expect(tab.receivedChanges[1]![0]!.id).toBe('c-2')
    }
  })

  it('falls back cleanly to a direct single-tab EventSource when Web Locks or BroadcastChannel is unavailable', async () => {
    const { MockES, opened, active } = createMockEventSourceClass()
    vi.stubGlobal('EventSource', MockES)
    vi.stubGlobal('BroadcastChannel', undefined)
    vi.stubGlobal('location', { protocol: 'http:', origin: 'http://app.test', pathname: '/', hash: '#/home' })
    vi.stubGlobal('navigator', {})

    const source = serverSource('/api', { who: 'ann', doors: true, ask: false })
    const got: Change[][] = []
    const unfollow = source.follow!((changes) => got.push(changes))
    cleanup.push(() => unfollow())

    expect(opened).toHaveLength(1)
    expect(active.size).toBe(1)
    opened[0]!.emitOpen()
    opened[0]!.emitMessage([{ id: 'c-fb', of: 'room', item: 'r1', was: null, now: null, by: 'bob', at: 1 }], '1')
    expect(got).toHaveLength(1)
    expect(got[0]![0]!.id).toBe('c-fb')
  })
})

describe('W2-PR08: Zero dead invalidate frames, ephemeral air.ts typing, and reactive send updates', () => {
  const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
  const THREAD = (id: string): Thread => ({ id, wire: 'whatsapp', who: { name: 'Customer', phone: '+12025550199' }, state: 'open', read: {}, at: 1000, made: 1000 })

  it('emits 0 event: invalidate frames on normal /follow and writes 0 SQLite WAL rows for typing events', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'w2-rt-'))
    const keep = sqliteKeep(folder)
    const first = (): Held => {
      const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' })
      return { ...held, person: [...held.person!, PERSON('bob')], thread: [THREAD('t1')] }
    }
    const os = await serve({ keep, first, ...WITH })
    cleanup.push(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })

    const AT = 'http://team.test'
    const enter = async (person: string) => {
      const link = (await os.link(person)).split('/').at(-1)
      const res = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1')
      return res.headers.get('set-cookie')!.split(';')[0]!
    }
    const post = (cookie: string, path: string, body: unknown) =>
      os.fetch(new Request(AT + path, { method: 'POST', headers: { origin: AT, cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) }), '10.0.0.1')

    const ann = await enter('ann')
    const bob = await enter('bob')

    const followRes = await os.fetch(new Request(`${AT}/api/follow?paged=1&tab=ta`, { headers: { cookie: ann } }), '10.0.0.1')
    const reader = followRes.body!.pipeThrough(new TextDecoderStream()).getReader()
    cleanup.push(() => { void reader.cancel() })

    let streamText = ''
    const readUntil = async (predicate: (text: string) => boolean) => {
      for (let i = 0; i < 20 && !predicate(streamText); i++) {
        const { done, value } = await reader.read()
        if (done) break
        streamText += value
      }
      return streamText
    }

    // Trigger a persisted workspace mutation and inspect SSE frames.
    os.box.put('room', { id: 'r-new', name: 'Support', kind: 'room', people: ['ann', 'bob'], order: 2, read: {} })
    await os.box.settled()
    await readUntil((s) => s.includes('r-new'))
    expect(streamText).not.toContain('event: invalidate')

    // Snapshot SQLite WAL log count before typing traffic.
    const logCount = () => keep.beside((run) => Number([...run('SELECT COUNT(*) AS n FROM log')][0]?.n ?? 0))
    const logBefore = await logCount()

    // 1) Typing via dedicated ephemeral POST /api/typing -> delivered over SSE, 0 SQLite writes.
    const res1 = await post(bob, '/api/typing', { thread: 't1', writes: true })
    expect(res1.status).toBe(204)
    await readUntil((s) => s.includes('event: typing'))
    expect(streamText).toContain('event: typing')
    expect(streamText).toContain('"thread":"t1"')
    expect(streamText).toContain('"who":"bob"')
    expect(streamText).toContain('"writes":true')
    expect(await logCount()).toBe(logBefore)

    // 2) Legacy client sending thread.typing patch via POST /api/changes -> intercepted into air.ts, 0 SQLite writes.
    const threadBefore = os.box.one('thread', 't1')!
    const legacyPatch: Change = { id: 'legacy-type-1', of: 'thread', item: 't1', was: threadBefore, now: { ...threadBefore, typing: { bob: Date.now() } }, by: 'bob', at: Date.now() }
    const res2 = await post(bob, '/api/changes', { changes: [legacyPatch] })
    expect(res2.status).toBe(200)
    expect(await logCount()).toBe(logBefore)

    // Confirm thread row in SQLite has no persisted `typing` key.
    const persisted = await keep.beside((run) => String([...run("SELECT value FROM items WHERE kind = 'thread' AND id = 't1'")][0]?.value ?? '{}'))
    expect((JSON.parse(persisted) as Thread).typing).toBeUndefined()

    // Confirm zero `event: invalidate` frames emitted across the entire normal /follow session.
    expect(streamText).not.toContain('event: invalidate')

    // Confirm reactive `event: send` fires when send rules change (replacing 20s polling).
    const resSend = await post(ann, '/api/send', { rules: { ...USUAL, on: { email: true } } })
    expect(resSend.status).toBe(200)
    await readUntil((s) => s.includes('event: send'))
    expect(streamText).toContain('event: send')
  })

  it('auto-expires ephemeral typing state in air.ts after short TTL with zero Box writes', () => {
    vi.useFakeTimers({ now: 10_000 })
    const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' })
    const box = new Box(memorySource(), { ...held, person: [...held.person!, PERSON('bob')], thread: [THREAD('t1')] })
    const events: TypingEvent[] = []
    const ears = new Set<Listener>([{ who: 'ann', tab: 'a', typing: (ev) => events.push(ev) }])
    const air = openAir(box, ears, () => {}, 500)
    cleanup.push(() => air.stop())

    const editsBefore = box.edits
    expect(air.type('bob', 't1', true, 10_000)).toBe(true)
    expect(air.typingIn('ann', 't1', 10_100)).toEqual(['bob'])
    expect(events).toEqual([{ thread: 't1', who: 'bob', writes: true, at: 10_000 }])

    vi.advanceTimersByTime(500)
    expect(air.typingIn('ann', 't1', 10_500)).toEqual([])
    expect(events).toHaveLength(2)
    expect(events[1]).toMatchObject({ thread: 't1', who: 'bob', writes: false })
    expect(box.edits).toBe(editsBefore)
  })

  it('use-sending.ts uses reactive SSE subscription instead of 20s setInterval polling and emitTyping posts to /typing', async () => {
    const src = readFileSync(join(import.meta.dirname, '../workspace/src/send/use-sending.ts'), 'utf8')
    expect(src).not.toContain('setInterval')
    expect(src).toContain('onSendUpdate')

    const calls: Array<{ url: string; body: string }> = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: String(init?.body ?? '') })
      return new Response(null, { status: 204 })
    }))
    const source = serverSource('/api', { who: 'ann', doors: true, ask: false })
    await emitTyping(source, 't-42', true)
    expect(calls).toEqual([{ url: '/api/typing', body: JSON.stringify({ thread: 't-42', writes: true }) }])
  })
})

describe('W2-PR08: O(1) incremental unread count in talk/room-read.ts', () => {
  it('stays under 1 ms per lookup on 100,000 messages and matches exact semantics across edits and reads', () => {
    const ROOM_COUNT = 20
    const MSG_COUNT = 100_000
    const rooms: Room[] = Array.from({ length: ROOM_COUNT }, (_, r) => ({
      id: `room-${r}`,
      name: `Room ${r}`,
      kind: 'room',
      people: ['me', 'hana', 'bob'],
      order: r,
      read: { me: 50_000 },
    }))
    const messages: Message[] = new Array(MSG_COUNT)
    for (let i = 0; i < MSG_COUNT; i++) {
      const r = i % ROOM_COUNT
      messages[i] = {
        id: `m-${i}`,
        room: `room-${r}`,
        by: i % 10 === 0 ? 'me' : 'hana',
        at: i + 1,
        words: 'hi',
        marks: {},
        ...(i % 17 === 0 ? { under: 'm-0' } : {}),
        ...(i % 31 === 0 ? { talked: { from: i, to: i + 1, who: ['me', 'hana'] } } : {}),
      }
    }

    const base = bare({ name: 'BigChat' })
    const box = new Box(memorySource(), { ...base, room: rooms, message: messages })

    // Brute-force reference for exact correctness check.
    const naive = (room: Room) => {
      const read = room.read[box.me] ?? 0
      let n = 0
      for (const one of box.all('message')) if (one.room === room.id && !one.under && one.at > read && one.by !== box.me && !one.talked?.who.includes(box.me)) n += 1
      return n
    }

    // Prime index on first call, verify exact equality across all 20 rooms.
    for (const room of rooms) expect(unreadIn(box, room)).toBe(naive(room))

    // Measure 200 unread lookups across 100,000 messages: average must be strictly < 1 ms (O(1)).
    const t0 = performance.now()
    let total = 0
    for (let iter = 0; iter < 10; iter++) {
      for (const room of rooms) total += unreadIn(box, room)
    }
    const elapsedMs = performance.now() - t0
    const avgMs = elapsedMs / (10 * ROOM_COUNT)
    expect(total).toBeGreaterThan(0)
    expect(avgMs).toBeLessThan(1)

    // Incremental update checks: insert, patch, drop, read watermark advance.
    const target = rooms[0]!
    const before = unreadIn(box, target)
    box.put('message', { id: 'm-live-1', room: target.id, by: 'bob', at: MSG_COUNT + 10, words: 'new', marks: {} })
    const tInsert = performance.now()
    expect(unreadIn(box, target)).toBe(before + 1)
    expect(performance.now() - tInsert).toBeLessThan(1)

    // Thread reply (`under`) and self-authored message do not increment unread.
    box.put('message', { id: 'm-live-thread', room: target.id, by: 'bob', at: MSG_COUNT + 11, words: 'reply', under: 'm-live-1', marks: {} })
    box.put('message', { id: 'm-live-self', room: target.id, by: 'me', at: MSG_COUNT + 12, words: 'mine', marks: {} })
    expect(unreadIn(box, target)).toBe(before + 1)

    // Deleting the unread message decrements in O(1).
    box.drop('message', 'm-live-1')
    expect(unreadIn(box, target)).toBe(before)

    // Advancing read watermark recomputes via binary search in < 1 ms.
    const readRoom: Room = { ...target, read: { me: MSG_COUNT } }
    const tRead = performance.now()
    expect(unreadIn(box, readRoom)).toBe(0)
    expect(performance.now() - tRead).toBeLessThan(1)
  })
})

describe('W2-PR08: Per-user timezone quiet hours + notification digests', () => {
  const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: `${id} User`, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
  const subLine = () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${randomBytes(6).toString('hex')}`, keys: { p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url'), auth: randomBytes(16).toString('base64url') } })

  it('evaluates per-user timezone overriding house default timezone and partitions bell digests', () => {
    // 12:00 UTC is midday in UTC (house), 21:00 in Asia/Tokyo (quiet), and 08:00 in America/New_York (daytime).
    const middayUtc = Date.UTC(2026, 5, 10, 12, 0)
    const tokyoEval = evaluateBellQuiet(middayUtc, {
      userQuiet: { from: '20:00', until: '07:00', zone: 'Asia/Tokyo', digest: true },
      houseZone: 'UTC',
    })
    expect(tokyoEval.quiet).toBe(true)
    expect(tokyoEval.zone).toBe('Asia/Tokyo')
    expect(tokyoEval.action).toBe('digest')
    expect(tokyoEval.endsAt).toBe(Date.UTC(2026, 5, 10, 22, 0)) // 07:00 JST next morning

    // Explicit urgent override passes through immediately even during quiet hours.
    const urgentEval = evaluateBellQuiet(middayUtc, {
      userQuiet: { from: '20:00', until: '07:00', zone: 'Asia/Tokyo', digest: true },
      houseZone: 'UTC',
      urgent: true,
    })
    expect(urgentEval.action).toBe('deliver')

    // 23:00 UTC is night in house (UTC), but 16:00 in America/Los_Angeles (daytime).
    const nightUtc = Date.UTC(2026, 5, 10, 23, 0)
    const laEval = evaluateQuietHours(nightUtc, { personZone: 'America/Los_Angeles', houseZone: 'UTC' })
    expect(laEval.quiet).toBe(false)
    expect(laEval.zone).toBe('America/Los_Angeles')
    expect(laEval.action).toBe('deliver')

    // Bell notice partitioning holds non-urgent notices for digest while letting alarm: 'now' through.
    const notices: Notice[] = [
      { id: 'n-normal', to: 'tokyo', by: 'ann', at: middayUtc, words: 'New comment' },
      { id: 'n-urgent', to: 'tokyo', by: 'tokyo', at: middayUtc, words: 'System outage', alarm: 'now' },
    ]
    const split = partitionForBell(notices, middayUtc, {
      userQuiet: { from: '20:00', until: '07:00', zone: 'Asia/Tokyo', digest: true },
      house: { zone: 'UTC' },
    })
    expect(split.immediate.map((n) => n.id)).toEqual(['n-urgent'])
    expect(split.held.map((n) => n.id)).toEqual(['n-normal'])
    expect(summarizeDigest([{ id: '1', title: 'Comment', at: middayUtc }, { id: '2', title: 'Task', at: middayUtc }], 'en')).toEqual({
      title: '2 quiet-hours notifications',
      body: 'Comment, Task',
      count: 2,
    })
  })

  it('queues non-urgent phone pushes into a digest during user quiet hours, lets urgent alarms through, and flushes digest after quiet ends', async () => {
    const middayUtc = Date.UTC(2026, 5, 10, 12, 0) // 21:00 Asia/Tokyo
    vi.useFakeTimers({ now: middayUtc, toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const tick = () => new Promise<void>((done) => { setImmediate(done) })

    const box = new Box(memorySource(), bare({ name: 'Quay' }))
    box.patch('house', 'house', { zone: 'UTC' })
    box.put('person', person('hana', { boss: 'me' }))
    box.patch('person', 'me', { zone: 'Asia/Tokyo' })

    const kept = new Map<string, string>()
    const secrets = {
      get: async (id: string) => kept.get(id) ?? null,
      put: async (id: string, text: string) => { kept.set(id, text) },
      take: async (id: string) => { kept.delete(id) },
      list: async (from: string) => [...kept].filter(([id]) => id.startsWith(from)),
    }
    const told: Told[] = []
    const phones: Phones = openPhones({
      keep: { secrets } as unknown as Parameters<typeof openPhones>[0]['keep'],
      box,
      seat: async (id) => { box.me = id; return box },
      inFront: () => false,
      from: 'https://quay.example',
      post: async (_, words) => { told.push(JSON.parse(words) as Told); return 'sent' },
    })
    cleanup.push(() => phones.stop())

    expect(await phones.join('me', subLine(), 'Safari, iPhone')).not.toBeNull()
    await phones.key()
    await phones.setQuiet('me', { from: '20:00', until: '07:00', zone: 'Asia/Tokyo', digest: true })

    const wait = async () => {
      await vi.advanceTimersByTimeAsync(2_000)
      for (let i = 0; i < 4; i++) await tick()
    }
    await wait()
    told.length = 0

    // Two non-urgent notices arrive at 12:00 UTC (21:00 JST) -> held in digest queue, 0 pushes sent.
    const n1: Notice = { id: 'n1', to: 'me', by: 'hana', at: Date.now(), words: 'Draft ready for review' }
    const n2: Notice = { id: 'n2', to: 'me', by: 'hana', at: Date.now() + 1, words: 'Invoice updated' }
    box.put('notice', n1)
    box.put('notice', n2)
    phones.heard([{ of: 'notice', was: null, now: n1 }, { of: 'notice', was: null, now: n2 }])
    await wait()

    expect(told).toHaveLength(0)
    const queued = await phones.digest('me')
    expect(queued).toHaveLength(2)

    // Urgent alarm (`alarm: 'now'`) bypasses quiet hours and delivers immediately.
    const urgent: Notice = { id: 'n-alarm', to: 'me', by: 'me', at: Date.now(), words: 'Payment webhook down', alarm: 'now' }
    box.put('notice', urgent)
    phones.heard([{ of: 'notice', was: null, now: urgent }])
    await wait()

    expect(told).toHaveLength(1)
    expect(told[0]!.body).toContain('Payment webhook down')
    expect(told[0]!.silent).toBeUndefined()

    // While still inside quiet hours (18:00 UTC = 03:00 JST), flushDigests holds the queue.
    expect(await phones.flushDigests(Date.UTC(2026, 5, 10, 18, 0))).toBe(0)
    expect(await phones.digest('me')).toHaveLength(2)

    // Once quiet hours end in Asia/Tokyo (22:05 UTC = 07:05 JST), flushDigests delivers 1 summary push and clears queue.
    const afterQuietUtc = Date.UTC(2026, 5, 10, 22, 5)
    vi.setSystemTime(afterQuietUtc)
    expect(await phones.flushDigests(afterQuietUtc)).toBe(1)
    expect(told).toHaveLength(2)
    expect(told[1]!.tag).toBe('digest')
    expect(told[1]!.title).toBe('2 quiet-hours notifications')
    expect(await phones.digest('me')).toEqual([])
  })

  it('enforces per-user timezone quiet hours in server/send.ts and lets urgent overrides through', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'w2-send-'))
    const keep = sqliteKeep(folder)
    cleanup.push(async () => { await keep.close(); rmSync(folder, { recursive: true, force: true }) })

    const middayUtc = Date.UTC(2026, 5, 10, 12, 0) // 12:00 UTC (house daytime), 21:00 JST (user quiet)
    const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' })
    const box = new Box(memorySource(), {
      ...held,
      house: held.house!.map((h) => ({ ...h, zone: 'UTC' })),
      person: [...held.person!, person('ken', { email: 'ken@team.test', zone: 'Asia/Tokyo' })],
    })
    const sentBodies: Array<{ to: string[]; subject: string }> = []
    const send = await openSend({
      keep,
      box,
      address: 'https://team.test',
      vault: { get: async () => ({ key: 're_test', from: 'hello@team.test' }), list: async () => [] },
      fetch: (async (_url: string, init?: RequestInit) => {
        sentBodies.push(JSON.parse(String(init?.body ?? '{}')) as { to: string[]; subject: string })
        return Response.json({ id: `em-${sentBodies.length}` })
      }) as unknown as typeof fetch,
    })
    const rules: SendRules = { ...USUAL, on: { email: true }, quiet: { from: '22:00', until: '07:00' } }
    await send.setRules(rules, middayUtc)
    await send.setUserQuiet('ken', { from: '20:00', until: '07:00', zone: 'Asia/Tokyo', digest: true }, middayUtc)

    // Non-urgent autonomous email to Ken at 12:00 UTC (21:00 JST) is held for quiet hours despite house UTC being noon.
    await send.add({ once: 'quiet-1', way: 'email', to: 'ken@team.test', head: 'Weekly note', words: 'FYI', kind: 'news', by: 'ann', alone: true, until: middayUtc + 24 * 3600_000 }, middayUtc)
    // Explicit urgent override goes through immediately even during Ken's quiet window.
    await send.add({ once: 'urgent-1', way: 'email', to: 'ken@team.test', head: 'Urgent alert', words: 'Action required', kind: 'alarm', by: 'ann', alone: true, urgent: true, until: middayUtc + 24 * 3600_000 }, middayUtc)

    expect(await send.look(() => middayUtc)).toBe(1)
    expect(sentBodies.map((m) => m.subject)).toEqual(['Urgent alert'])
    expect((await send.queuedQuiet('ken@team.test'))).toHaveLength(1)

    // After 07:00 JST (22:00 UTC), the held non-urgent email is delivered.
    expect(await send.look(() => Date.UTC(2026, 5, 10, 22, 1))).toBe(1)
    expect(sentBodies.map((m) => m.subject)).toEqual(['Urgent alert', 'Weekly note'])
  })
})
