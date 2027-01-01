// origin: siso build. Connector between Agency OS's existing Inbox chat door and apps/whatsapp-link.
// Reads incoming messages from this business's own whatsapp-link instance (SSE /events + GET /chats + GET /chats/{jid}/messages)
// and delivers outgoing Inbox replies via POST /chats/{jid}/send. Never leaks tokens or crosses business boundaries.
import { existsSync, readFileSync } from 'node:fs'
import type { Box } from '../../src/base/box.ts'
import type { Lang, Thread } from '../../src/base/model.ts'
import { arrive, named } from '../../src/inbox/mail.ts'
import { digits, shown } from '../../src/base/phones.ts'
import { plainly, type Came, type Out, type Sent, type WireOut } from '../../src/wires/wire.ts'
import type { WhatsappDefaults } from './config.ts'

export interface WhatsappLinkConfig {
  /** Base URL of this business's whatsapp-link instance, e.g. http://127.0.0.1:5480. */
  url: string
  /** Bearer api-token for this business's whatsapp-link instance. Never logged or returned to clients. */
  token: string
  /** Optional allowlist of JIDs this business may read and answer. Empty means every non-broadcast chat on its dedicated instance. */
  chats?: string[]
  /** Safety-net polling interval in ms (default 15_000). */
  pollMs?: number
  /** Subscribe to GET /events SSE stream for immediate inbound delivery (default true). */
  sse?: boolean
}

export interface LinkChat {
  jid: string
  name: string
  isGroup: boolean
  lastTs: number
  unread: number
  archived?: boolean
}

export interface LinkMessage {
  chat: string
  id: string
  sender?: string
  senderName?: string
  fromMe: boolean
  ts: number
  kind: string
  text?: string
  mime?: string
  fileName?: string
  quotedId?: string
  deleted?: boolean
  agent?: boolean
}

export interface LinkHealth {
  link?: {
    state?: string
    loggedIn?: boolean
    connected?: boolean
    since?: number
    lastEvent?: number
    phone?: string
    detail?: string
  }
  counts?: { chats?: number; messages?: number; unread?: number }
  sendEnabled?: boolean
  version?: string
}

export interface LinkStatusView {
  configured: boolean
  enabled: boolean
  reachable: boolean
  state: string
  loggedIn: boolean
  connected: boolean
  sendEnabled: boolean
  phone?: string
  since?: number
  todayCount?: number
  lastMessageAt?: number
  unreachableSince?: number
  address?: string
  chatLimit?: number
  counts?: { chats?: number; messages?: number; unread?: number }
  lastSyncAt?: number
  lastError?: string
  syncedCount: number
}

type FetchFn = typeof fetch

const BASE_TIMEOUT = 15_000
const SEND_TIMEOUT = 25_000
const RETRY_WAIT_CAP = 6_000

/** Normalize a whatsapp-link base URL (loopback http or https only, no trailing slash). */
export function normalizeLinkUrl(raw: string | undefined): string | null {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '')
  if (!trimmed || !URL.canParse(trimmed)) return null
  const parsed = new URL(trimmed)
  if (parsed.username || parsed.password) return null
  if (parsed.protocol === 'https:') return parsed.origin + parsed.pathname.replace(/\/+$/, '')
  if (parsed.protocol === 'http:' && /^(127\.0\.0\.1|localhost|\[::1\]|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})$/.test(parsed.hostname)) {
    return parsed.origin + parsed.pathname.replace(/\/+$/, '')
  }
  return null
}

/** Parse comma-separated JID list into a trimmed non-empty array. */
export function parseChatList(raw: string | readonly string[] | undefined): string[] {
  if (!raw) return []
  const items: readonly string[] = typeof raw === 'string' ? raw.split(',') : raw
  return items.map((one) => String(one).trim()).filter(Boolean)
}

/** Resolve whatsapp-link settings: env overrides vault keys, which override non-secret file defaults. */
export function resolveWhatsappConfig(
  env: (name: string) => string | undefined = (name) => process.env[name],
  vaultKeys: Record<string, string> | null = null,
  defaults: WhatsappDefaults = {},
): WhatsappLinkConfig | null {
  const url = normalizeLinkUrl(env('WA_LINK_URL') ?? vaultKeys?.url ?? defaults.url)
  let token = (env('WA_LINK_TOKEN') ?? '').trim()
  if (!token) {
    const file = (env('WA_LINK_TOKEN_FILE') ?? '').trim()
    if (file && existsSync(file)) {
      try { token = readFileSync(file, 'utf8').trim() } catch { token = '' }
    }
  }
  if (!token) token = (vaultKeys?.token ?? '').trim()
  if (!url || !token) return null
  const chats = parseChatList(env('WA_LINK_CHATS') ?? vaultKeys?.chats ?? defaults.chats)
  return { url, token, ...(chats.length ? { chats } : {}) }
}

/** Extract the WhatsApp JID for an Agency OS thread. */
export function jidFor(thread: Pick<Thread, 'who'>): string | null {
  const user = thread.who.user?.trim()
  if (user && user.includes('@')) return user
  const phone = digits(thread.who.phone ?? '')
  return phone.length >= 6 ? `${phone}@s.whatsapp.net` : null
}

/** Convert one whatsapp-link Message + Chat into Agency OS's standard Came shape. */
export function toCame(chat: Pick<LinkChat, 'jid' | 'name' | 'isGroup'>, msg: LinkMessage): Came | null {
  if (!msg.id || msg.fromMe || msg.agent || msg.deleted) return null
  if (!chat.jid || chat.jid === 'status@broadcast' || chat.jid.endsWith('@broadcast')) return null
  const at = msg.ts > 0 ? (msg.ts < 1e12 ? msg.ts * 1000 : msg.ts) : Date.now()
  const [jidUser = '', jidServer = ''] = chat.jid.split('@')
  const direct = !chat.isGroup && jidServer === 's.whatsapp.net'
  const phone = direct ? digits(jidUser) : ''
  const name = (chat.name || msg.senderName || (phone ? shown(phone) : chat.jid)).trim()
  const text = (msg.text ?? '').trim()
  const body = text || (msg.kind && msg.kind !== 'text' ? `[${msg.kind}]` : '')
  if (!body) return null
  const words = chat.isGroup && msg.senderName && !body.startsWith(`${msg.senderName}:`) ? `${msg.senderName}: ${body}` : body
  return {
    id: msg.id,
    at,
    who: {
      user: chat.jid,
      ...(phone ? { phone } : {}),
      name,
    },
    words,
    ...(msg.quotedId ? { to: msg.quotedId } : {}),
  }
}

const authHeaders = (token: string, more: Record<string, string> = {}) => ({
  authorization: `Bearer ${token}`,
  ...more,
})

const waitMs = (ms: number, signal?: AbortSignal) => new Promise<void>((done) => {
  if (ms <= 0 || signal?.aborted) return done()
  const timer = setTimeout(done, ms)
  ;(timer as { unref?: () => void }).unref?.()
  signal?.addEventListener('abort', () => { clearTimeout(timer); done() }, { once: true })
})

/** WireOut implementation speaking apps/whatsapp-link's HTTP API for outbound Inbox replies. */
export function whatsappLinkWire(config: WhatsappLinkConfig, fetchFn: FetchFn = fetch): WireOut & { line?: string } {
  const base = config.url.replace(/\/+$/, '')
  const allowed = (jid: string) => !config.chats?.length || config.chats.includes(jid)

  async function postSend(jid: string, payload: Record<string, unknown>, retried = false): Promise<Sent> {
    try {
      const response = await fetchFn(`${base}/chats/${encodeURIComponent(jid)}/send`, {
        method: 'POST',
        headers: authHeaders(config.token, { 'content-type': 'application/json' }),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(SEND_TIMEOUT),
      })
      const body = (await response.json().catch(() => ({}))) as { id?: string; error?: string; code?: string; retryAfterMs?: number }
      if (response.ok && body.id) return { id: String(body.id) }
      if (response.status === 429 && !retried && typeof body.retryAfterMs === 'number' && body.retryAfterMs > 0 && body.retryAfterMs <= RETRY_WAIT_CAP) {
        await waitMs(body.retryAfterMs + 50)
        return postSend(jid, payload, true)
      }
      if (response.status === 403) return { error: 'send_disabled', sure: true }
      if (response.status === 503) return { error: 'link_down', sure: true }
      if (response.status >= 400 && response.status < 500) return { error: String(body.code || body.error || response.status), sure: true }
      return { error: 'unsure', sure: false }
    } catch {
      return { error: 'unsure', sure: false }
    }
  }

  return {
    async read() {
      return { answer: plainly('Method not allowed.', 405) }
    },
    async send(out: Out): Promise<Sent> {
      const jid = jidFor(out.thread)
      if (!jid) return { error: 'nobody', sure: true }
      if (!allowed(jid)) return { error: 'forbidden_chat', sure: true }
      const payload: Record<string, unknown> = {
        key: out.turn.id,
        ...(out.to ? { replyTo: out.to } : {}),
      }
      if (out.file && /^image\/(png|jpeg)$/.test(out.file.type)) {
        payload.image = Buffer.from(out.file.bytes).toString('base64')
        payload.caption = out.turn.words
      } else {
        payload.text = out.turn.words
      }
      return postSend(jid, payload)
    },
    async state() {
      try {
        const res = await fetchFn(`${base}/health`, {
          headers: authHeaders(config.token),
          signal: AbortSignal.timeout(BASE_TIMEOUT),
        })
        if (!res.ok) return { why: String(res.status) }
        const health = (await res.json()) as LinkHealth
        if (health.link?.connected) return { line: 'WhatsApp Link' }
        return { why: health.link?.state || 'disconnected' }
      } catch {
        return { why: 'unreachable' }
      }
    },
  }
}

export interface WhatsappBridgeOptions {
  box: Box
  inTurn: <T>(run: () => Promise<T>) => Promise<T>
  getConfig: () => Promise<WhatsappLinkConfig | null>
  isEnabled: () => boolean
  /** Optional dynamic allowlist from the owner's chat picker. Returning an array (even empty) strictly restricts syncs. */
  allowlist?: () => Promise<string[] | null>
  fetch?: FetchFn
  pollMs?: number
  sse?: boolean
}

/**
 * Live bidirectional bridge for ONE business:
 * - Inbound: subscribes to GET /events (SSE) + safety-net sync, pulling customer messages into this business's Box Inbox.
 * - Outbound: exposes a WireOut for postRoom so replies typed in this business's Inbox go to this business's whatsapp-link.
 */
export function openWhatsappLink({
  box,
  inTurn,
  getConfig,
  isEnabled,
  allowlist,
  fetch: fetchFn = fetch,
  pollMs = 15_000,
  sse = true,
}: WhatsappBridgeOptions) {
  let stopped = false
  let lastSyncAt: number | undefined
  let lastError: string | undefined
  let unreachableSince: number | undefined
  let syncedCount = 0
  let lastEventId = ''
  let sseController: AbortController | null = null
  let sseTask: Promise<void> | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let syncChain: Promise<number> = Promise.resolve(0)

  const lang = (): Lang => box.one('house', 'house')?.lang ?? 'en'

  async function syncNow(onlyChat?: string): Promise<number> {
    if (stopped || !isEnabled()) return 0
    const config = await getConfig()
    if (!config) return 0
    const picked = allowlist ? await allowlist() : null
    if (picked !== null && picked.length === 0) {
      lastSyncAt = Date.now()
      lastError = undefined
      return 0
    }
    const base = config.url.replace(/\/+$/, '')
    const allowed = (jid: string) =>
      (!config.chats?.length || config.chats.includes(jid)) &&
      (picked === null || picked.includes(jid))

    let targets: LinkChat[] = []
    if (onlyChat) {
      if (!allowed(onlyChat) || onlyChat === 'status@broadcast' || onlyChat.endsWith('@broadcast')) return 0
      targets = [{ jid: onlyChat, name: '', isGroup: onlyChat.endsWith('@g.us'), lastTs: 0, unread: 0 }]
    } else {
      const res = await fetchFn(`${base}/chats?limit=200`, {
        headers: authHeaders(config.token),
        signal: AbortSignal.timeout(BASE_TIMEOUT),
      })
      if (!res.ok) throw new Error(`whatsapp-link /chats HTTP ${res.status}`)
      const data = (await res.json()) as { chats?: LinkChat[] }
      targets = (data.chats ?? []).filter((c) => c.jid && allowed(c.jid) && c.jid !== 'status@broadcast' && !c.jid.endsWith('@broadcast'))
    }

    const came: Came[] = []
    for (const target of targets) {
      const res = await fetchFn(`${base}/chats/${encodeURIComponent(target.jid)}/messages?limit=60`, {
        headers: authHeaders(config.token),
        signal: AbortSignal.timeout(BASE_TIMEOUT),
      })
      if (!res.ok) continue
      const data = (await res.json()) as { chat?: LinkChat; messages?: LinkMessage[] }
      const chat = data.chat?.jid ? data.chat : target
      for (const msg of data.messages ?? []) {
        const one = toCame(chat, msg)
        if (!one) continue
        const turnId = await named('whatsapp', one.id)
        if (box.one('turn', turnId)) continue
        came.push(one)
      }
    }

    let added = 0
    if (came.length) {
      await inTurn(async () => {
        const fresh: Came[] = []
        for (const one of came) {
          const turnId = await named('whatsapp', one.id)
          if (!box.one('turn', turnId)) fresh.push(one)
        }
        if (fresh.length) {
          await arrive(box, 'whatsapp', { came: fresh }, lang())
          await box.settled()
          added = fresh.length
        }
      })
    }

    lastSyncAt = Date.now()
    lastError = undefined
    syncedCount += added
    return added
  }

  /** Serialized sync so concurrent SSE events and manual refreshes never race. */
  const sync = (onlyChat?: string): Promise<number> => {
    const next = syncChain.then(() => syncNow(onlyChat).catch((error) => {
      lastError = error instanceof Error ? error.message : String(error)
      return 0
    }))
    syncChain = next.catch(() => 0)
    return next
  }

  let stopController: AbortController | null = null
  async function runSseLoop() {
    let backoff = 1_000
    stopController = new AbortController()
    while (!stopped) {
      if (!isEnabled()) {
        await waitMs(2_000, stopController.signal)
        continue
      }
      const config = await getConfig()
      if (!config) {
        await waitMs(3_000, stopController.signal)
        continue
      }
      const controller = new AbortController()
      sseController = controller
      try {
        const base = config.url.replace(/\/+$/, '')
        const headers = authHeaders(config.token, {
          accept: 'text/event-stream',
          ...(lastEventId ? { 'last-event-id': lastEventId } : {}),
        })
        const res = await fetchFn(`${base}/events`, { headers, signal: controller.signal })
        if (!res.ok || !res.body) throw new Error(`whatsapp-link /events HTTP ${res.status}`)
        backoff = 1_000
        await sync()
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let eventName = ''
        let dataLines: string[] = []
        while (!stopped) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          for (;;) {
            const nl = buffer.indexOf('\n')
            if (nl < 0) break
            const line = buffer.slice(0, nl).replace(/\r$/, '')
            buffer = buffer.slice(nl + 1)
            if (line === '') {
              if (dataLines.length) {
                const raw = dataLines.join('\n')
                if (eventName === 'resync') {
                  void sync()
                } else if (eventName === 'message' || eventName === 'chat') {
                  try {
                    const parsed = JSON.parse(raw) as { chat?: string }
                    void sync(parsed.chat || undefined)
                  } catch {
                    void sync()
                  }
                }
              }
              eventName = ''
              dataLines = []
              continue
            }
            if (line.startsWith(':')) continue
            if (line.startsWith('id:')) lastEventId = line.slice(3).trim()
            else if (line.startsWith('event:')) eventName = line.slice(6).trim()
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
          }
        }
      } catch (error) {
        if (!stopped && !controller.signal.aborted) {
          lastError = error instanceof Error ? error.message : String(error)
        }
      } finally {
        if (sseController === controller) sseController = null
      }
      if (!stopped) {
        await waitMs(backoff, stopController?.signal)
        backoff = Math.min(10_000, backoff * 2)
      }
    }
  }

  function start() {
    if (stopped) return
    void sync()
    if (sse && !sseTask) sseTask = runSseLoop()
    if (pollMs > 0 && !pollTimer) {
      pollTimer = setInterval(() => { void sync() }, pollMs)
      ;(pollTimer as { unref?: () => void }).unref?.()
    }
  }

  async function stop() {
    stopped = true
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
    stopController?.abort()
    sseController?.abort()
    await syncChain.catch(() => {})
    await sseTask?.catch(() => {})
  }

  async function wire(): Promise<(WireOut & { line?: string }) | null> {
    if (stopped || !isEnabled()) return null
    const config = await getConfig()
    return config ? whatsappLinkWire(config, fetchFn) : null
  }

  const toMs = (raw?: number): number | undefined => (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? (raw < 1e12 ? raw * 1000 : raw) : undefined)

  function inboxFigures(): { todayCount: number; lastMessageAt?: number } {
    const waThreads = new Set(box.all('thread').filter((one) => one.wire === 'whatsapp').map((one) => one.id))
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)
    const floor = todayStart.getTime()
    let todayCount = 0
    let lastMessageAt: number | undefined
    for (const turn of box.all('turn')) {
      if (!waThreads.has(turn.thread) || turn.way !== 'in') continue
      if (turn.at >= floor) todayCount += 1
      if (!lastMessageAt || turn.at > lastMessageAt) lastMessageAt = turn.at
    }
    return { todayCount, ...(lastMessageAt ? { lastMessageAt } : {}) }
  }

  async function status(): Promise<LinkStatusView> {
    const enabled = isEnabled()
    const config = await getConfig()
    if (!config) {
      unreachableSince = undefined
      return { configured: false, enabled, reachable: false, state: 'unconfigured', loggedIn: false, connected: false, sendEnabled: false, lastSyncAt, lastError, syncedCount }
    }
    const base = config.url.replace(/\/+$/, '')
    const chatLimit = config.chats?.length
    const figures = inboxFigures()
    try {
      const res = await fetchFn(`${base}/health`, {
        headers: authHeaders(config.token),
        signal: AbortSignal.timeout(BASE_TIMEOUT),
      })
      if (!res.ok) {
        unreachableSince ??= Date.now()
        return { configured: true, enabled, reachable: false, state: `http_${res.status}`, loggedIn: false, connected: false, sendEnabled: false, unreachableSince, address: base, ...(chatLimit ? { chatLimit } : {}), lastSyncAt, lastError: `HTTP ${res.status}`, syncedCount }
      }
      unreachableSince = undefined
      const health = (await res.json()) as LinkHealth
      const since = toMs(health.link?.since)
      const lastMessageAt = figures.lastMessageAt ?? toMs(health.link?.lastEvent)
      const phone = typeof health.link?.phone === 'string' && health.link.phone.trim() ? health.link.phone.trim() : undefined
      return {
        configured: true,
        enabled,
        reachable: true,
        state: health.link?.state ?? 'unknown',
        loggedIn: !!health.link?.loggedIn,
        connected: !!health.link?.connected,
        sendEnabled: !!health.sendEnabled,
        ...(phone ? { phone } : {}),
        ...(since ? { since } : {}),
        todayCount: figures.todayCount,
        ...(lastMessageAt ? { lastMessageAt } : {}),
        address: base,
        ...(chatLimit ? { chatLimit } : {}),
        counts: health.counts,
        lastSyncAt,
        lastError,
        syncedCount,
      }
    } catch (error) {
      unreachableSince ??= Date.now()
      return {
        configured: true,
        enabled,
        reachable: false,
        state: 'unreachable',
        loggedIn: false,
        connected: false,
        sendEnabled: false,
        unreachableSince,
        address: base,
        ...(chatLimit ? { chatLimit } : {}),
        lastSyncAt,
        lastError: error instanceof Error ? error.message : String(error),
        syncedCount,
      }
    }
  }

  async function qr(): Promise<{ ok: boolean; state: string; active: boolean; png?: string; error?: string }> {
    const config = await getConfig()
    if (!config) return { ok: false, state: 'unconfigured', active: false, error: 'WhatsApp Link is not configured yet.' }
    try {
      const res = await fetchFn(`${config.url.replace(/\/+$/, '')}/qr`, {
        headers: authHeaders(config.token),
        signal: AbortSignal.timeout(BASE_TIMEOUT),
      })
      if (!res.ok) return { ok: false, state: `http_${res.status}`, active: false, error: `HTTP ${res.status}` }
      const data = (await res.json()) as { state?: string; active?: boolean; png?: string }
      return { ok: true, state: data.state ?? 'unknown', active: !!data.active, ...(data.png ? { png: data.png } : {}) }
    } catch (error) {
      return { ok: false, state: 'unreachable', active: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  async function pair(): Promise<{ ok: boolean; state?: string; error?: string }> {
    const config = await getConfig()
    if (!config) return { ok: false, error: 'WhatsApp Link is not configured yet.' }
    try {
      const res = await fetchFn(`${config.url.replace(/\/+$/, '')}/pair`, {
        method: 'POST',
        headers: authHeaders(config.token),
        signal: AbortSignal.timeout(BASE_TIMEOUT),
      })
      const data = (await res.json().catch(() => ({}))) as { state?: string; error?: string }
      if (!res.ok) return { ok: false, error: data.error || `HTTP ${res.status}` }
      return { ok: true, state: data.state }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  return { start, stop, sync, wire, status, qr, pair }
}

export type WhatsappBridge = ReturnType<typeof openWhatsappLink>
