// origin: siso build. Thin client for apps/client-desk's existing client page.
// Reads status/items from what client-desk already serves without rebuilding it, and never leaks keys to browsers.
import type { ClientDeskDefaults } from './config.ts'

export interface ClientDeskConfig {
  url: string
  /** Optional key (look key cookie or desk bearer token). Never returned to the browser. */
  key?: string
}

export interface ClientDeskItem {
  id: string
  title: string
  stage: string
  note?: string
  updatedAt?: number
}

export interface ClientDeskStatus {
  configured: boolean
  enabled: boolean
  reachable: boolean
  openUrl?: string
  mode?: 'feed' | 'desk' | 'page'
  title?: string
  items?: ClientDeskItem[]
  counts?: Record<string, number>
  answerCount?: number
  openedAt?: number
  unreachableSince?: number
  error?: string
}

const TIMEOUT = 12_000

export function normalizeDeskUrl(raw: string | undefined): string | null {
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

export function resolveClientDeskConfig(
  env: (name: string) => string | undefined = (name) => process.env[name],
  vaultKeys: Record<string, string> | null = null,
  defaults: ClientDeskDefaults = {},
): ClientDeskConfig | null {
  const url = normalizeDeskUrl(env('CLIENT_DESK_URL') ?? vaultKeys?.url ?? defaults.url)
  if (!url) return null
  const key = (env('CLIENT_DESK_KEY') ?? env('CLIENT_DESK_LOOK_KEY') ?? vaultKeys?.key ?? '').trim()
  return { url, ...(key ? { key } : {}) }
}

const STAGES = ['you', 'check', 'doing', 'got', 'done'] as const

function readTime(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw < 1e12 ? raw * 1000 : raw
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function parseItems(raw: unknown): { items: ClientDeskItem[]; counts: Record<string, number> } {
  const list = Array.isArray(raw) ? raw : []
  const items: ClientDeskItem[] = []
  const counts: Record<string, number> = Object.fromEntries(STAGES.map((s) => [s, 0]))
  for (const one of list) {
    if (!one || typeof one !== 'object') continue
    const rec = one as Record<string, unknown>
    const title = String(rec.title ?? '').trim()
    const stage = String(rec.stage ?? 'got').trim()
    if (!title) continue
    const updatedAt = readTime(rec.updatedAt ?? rec.doneAt ?? rec.at)
    items.push({
      id: String(rec.id ?? items.length + 1),
      title,
      stage,
      ...(typeof rec.note === 'string' && rec.note.trim() ? { note: rec.note.trim() } : {}),
      ...(updatedAt ? { updatedAt } : {}),
    })
    counts[stage] = (counts[stage] ?? 0) + 1
  }
  return { items: items.slice(0, 20), counts }
}

export async function fetchClientDeskStatus(
  config: ClientDeskConfig | null,
  enabled: boolean,
  fetchFn: typeof fetch = fetch,
): Promise<ClientDeskStatus> {
  if (!config) return { configured: false, enabled, reachable: false }
  const base = config.url.replace(/\/+$/, '')
  try {
    const headers: Record<string, string> = {}
    if (config.key) headers.cookie = `page=${config.key}`
    const res = await fetchFn(`${base}/`, { headers, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) })
    const contentType = res.headers.get('content-type') ?? ''

    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { title?: string; items?: unknown; feed?: { items?: unknown } }
      const { items, counts } = parseItems(data.items ?? data.feed?.items)
      return {
        configured: true,
        enabled,
        reachable: true,
        openUrl: base,
        mode: 'feed',
        ...(data.title ? { title: String(data.title) } : {}),
        items,
        counts,
      }
    }

    if (res.ok) {
      const html = (await res.text()).slice(0, 64_000)
      const title = /<title>([^<]{1,160})<\/title>/i.exec(html)?.[1]?.trim()
      return {
        configured: true,
        enabled,
        reachable: true,
        openUrl: base,
        mode: 'page',
        ...(title ? { title } : {}),
      }
    }

    if (res.status === 401 && config.key) {
      // If the supplied key is a desk bearer key rather than a look cookie, probe /desk/answers.
      const deskRes = await fetchFn(`${base}/desk/answers?after=0`, {
        headers: { authorization: `Bearer ${config.key}` },
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT),
      })
      if (deskRes.ok) {
        const data = (await deskRes.json()) as { answers?: unknown[]; opened?: { at?: number } }
        return {
          configured: true,
          enabled,
          reachable: true,
          openUrl: base,
          mode: 'desk',
          answerCount: Array.isArray(data.answers) ? data.answers.length : 0,
          ...(typeof data.opened?.at === 'number' ? { openedAt: data.opened.at } : {}),
        }
      }
    }

    return {
      configured: true,
      enabled,
      reachable: false,
      openUrl: base,
      error: `HTTP ${res.status}`,
    }
  } catch (error) {
    return {
      configured: true,
      enabled,
      reachable: false,
      openUrl: base,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}
