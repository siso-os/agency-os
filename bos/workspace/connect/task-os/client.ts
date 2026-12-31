// origin: siso build. Thin read-only client for packages/task-os (`task-os serve` /api/board or `task-os api` /house/:id/rpc).
// Uses what Task OS already serves without rebuilding it, and never leaks bearer tokens to browsers.
import { existsSync, readFileSync } from 'node:fs'
import type { TaskOsDefaults } from './config.ts'

export interface TaskOsConfig {
  /** Base URL of Task OS (`task-os serve` or `task-os api`). */
  url: string
  /** House id to display. Required so this business never reads another business’s tasks. */
  house: string
  /** Optional bearer token for `task-os api`. Never logged or returned to clients. */
  token?: string
  /** Optional browser URL to open the full Task OS page. */
  pageUrl?: string
}

export interface TaskOsItem {
  id: string
  title: string
  state: string
  priority?: string
  score?: number
  due?: string
  who?: string
  yours?: string
  why?: string
}

export interface TaskOsCounts {
  you: number
  review: number
  blocked: number
  triage: number
  lost: number
  ready: number
  moving: number
}

export interface TaskOsStatus {
  configured: boolean
  enabled: boolean
  reachable: boolean
  mode?: 'serve' | 'api'
  address?: string
  houseId?: string
  houseName?: string
  pageUrl?: string
  counts?: TaskOsCounts
  doneThisWeek?: number
  items?: TaskOsItem[]
  summary?: string
  unreachableSince?: number
  error?: string
}

const TIMEOUT = 15_000

export function normalizeTaskOsUrl(raw: string | undefined): string | null {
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

export function resolveTaskOsConfig(
  env: (name: string) => string | undefined = (name) => process.env[name],
  vaultKeys: Record<string, string> | null = null,
  defaults: TaskOsDefaults = {},
): TaskOsConfig | null {
  const url = normalizeTaskOsUrl(env('TASK_OS_URL') ?? vaultKeys?.url ?? defaults.url)
  if (!url) return null
  const house = (env('TASK_OS_HOUSE') ?? vaultKeys?.house ?? defaults.house ?? '').trim()
  let token = (env('TASK_OS_TOKEN') ?? '').trim()
  if (!token) {
    const file = (env('TASK_OS_TOKEN_FILE') ?? '').trim()
    if (file && existsSync(file)) {
      try { token = readFileSync(file, 'utf8').trim() } catch { token = '' }
    }
  }
  if (!token) token = (vaultKeys?.token ?? '').trim()
  const pageUrl = normalizeTaskOsUrl(env('TASK_OS_PAGE_URL') ?? vaultKeys?.pageUrl ?? defaults.pageUrl) ?? (token ? undefined : url)
  return { url, house, ...(token ? { token } : {}), ...(pageUrl ? { pageUrl } : {}) }
}

interface BoardHouse {
  id: string
  name: string
  counts?: Partial<TaskOsCounts>
  doneThisWeek?: number
  work?: Array<{ id?: string; title?: string; state?: string; priority?: string; score?: number; due?: string | null; who?: string | null; yours?: string | null; why?: string | null }>
}

const STATE_WORD_MAP: Record<string, string> = {
  'waits on you': 'you',
  'to check': 'review',
  blocked: 'blocked',
  lost: 'lost',
  'just asked': 'triage',
  triage: 'triage',
  'gone quiet': 'quiet',
  moving: 'moving',
  next: 'ready',
  ready: 'ready',
  later: 'later',
  done: 'done',
  'let go': 'dropped',
  you: 'you',
  review: 'review',
  new: 'triage',
  quiet: 'quiet',
  dropped: 'dropped',
  open: 'open',
}

const RPC_LINE_RE =
  /^([A-Z][A-Z0-9]*-\d+)\s+(Waits on you|To check|Blocked|Lost|Just asked|Triage|Gone quiet|Moving|Next|Ready|Later|Done|Let go|you|review|blocked|lost|new|triage|quiet|moving|ready|next|later|done|dropped|open)\s+(.+)$/i

const LEGACY_LINE_RE =
  /^([A-Z][A-Z0-9]*-\d+)\s+[·|]\s*(?:\[(P\d)\]\s*)?(.+?)(?:\s+\(([^)]+)\))?$/i

/** Parse lines returned by `task-os api` (`tools/call` `work`) in either `words.mjs` or legacy `·`/`|` format. */
export function parseTaskOsWorkSummary(summary: string): TaskOsItem[] {
  const items: TaskOsItem[] = []
  for (const raw of summary.split('\n')) {
    const trimmed = raw.trim()
    if (!trimmed) continue

    const m = RPC_LINE_RE.exec(trimmed)
    if (m) {
      const id = m[1]!
      const state = STATE_WORD_MAP[m[2]!.toLowerCase()] ?? m[2]!.toLowerCase()
      if (state === 'done' || state === 'dropped') continue
      let rest = m[3]!.trim()
      let priority: string | undefined
      const priMatch = /^\[(P\d)\]\s*(.*)$/i.exec(rest)
      if (priMatch) {
        priority = priMatch[1]!.toUpperCase()
        rest = priMatch[2]!.trim()
      }

      // Strip trailing `words.mjs` metadata segments (`· ago`, `· ★score`, `· waits for ...`, optional `· who`) from the right.
      const parts = rest.split(' · ').map((part) => part.trim()).filter(Boolean)
      if (parts.length > 1 && /^(?:just now|\d+\s*(?:h|d|months?)\s+ago)$/i.test(parts[parts.length - 1]!)) {
        parts.pop()
      }
      let score: number | undefined
      if (parts.length > 1) {
        const scoreMatch = /^★(\d+(?:\.\d+)?)$/.exec(parts[parts.length - 1]!)
        if (scoreMatch) {
          score = Number(scoreMatch[1])
          parts.pop()
        }
      }
      let why: string | undefined
      if (parts.length > 1 && /^waits for\s+/i.test(parts[parts.length - 1]!)) {
        why = parts.pop()!
      }
      let who: string | undefined
      if (parts.length > 1) {
        const candidate = parts[parts.length - 1]!
        if (candidate.length <= 48 && !/^https?:\/\//i.test(candidate)) {
          who = parts.pop()!
        }
      }
      const title = parts.join(' · ').trim()
      if (!title) continue
      items.push({
        id,
        title,
        state,
        ...(priority ? { priority } : {}),
        ...(typeof score === 'number' && !Number.isNaN(score) ? { score } : {}),
        ...(who ? { who } : {}),
        ...(why ? { why } : {}),
      })
      if (items.length >= 20) break
      continue
    }

    const legacy = LEGACY_LINE_RE.exec(trimmed)
    if (legacy) {
      const state = STATE_WORD_MAP[(legacy[4] ?? 'open').trim().toLowerCase()] ?? (legacy[4]?.trim() || 'open')
      if (state === 'done' || state === 'dropped') continue
      items.push({
        id: legacy[1]!,
        ...(legacy[2] ? { priority: legacy[2].toUpperCase() } : {}),
        title: legacy[3]!.trim(),
        state,
      })
      if (items.length >= 20) break
    }
  }
  return items
}

export async function fetchTaskOsStatus(
  config: TaskOsConfig | null,
  enabled: boolean,
  fetchFn: typeof fetch = fetch,
): Promise<TaskOsStatus> {
  if (!config) return { configured: false, enabled, reachable: false }
  const house = (config.house ?? '').trim()
  if (!house) return { configured: false, enabled, reachable: false, error: 'Choose which house to show.' }
  const base = config.url.replace(/\/+$/, '')

  try {
    // Mode 1: authenticated per-house JSON-RPC (`task-os api`)
    if (config.token) {
      const res = await fetchFn(`${base}/house/${encodeURIComponent(house)}/rpc`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${config.token}`,
          'x-task-os-via': 'bos',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'work', arguments: {} },
        }),
        signal: AbortSignal.timeout(TIMEOUT),
      })
      if (!res.ok) {
        return { configured: true, enabled, reachable: false, mode: 'api', address: base, houseId: house, ...(config.pageUrl ? { pageUrl: config.pageUrl } : {}), error: `HTTP ${res.status}` }
      }
      const rpc = (await res.json()) as { result?: { content?: Array<{ text?: string }>; isError?: boolean }; error?: { message?: string } }
      if (rpc.error || rpc.result?.isError) {
        return { configured: true, enabled, reachable: false, mode: 'api', address: base, houseId: house, ...(config.pageUrl ? { pageUrl: config.pageUrl } : {}), error: rpc.error?.message || rpc.result?.content?.[0]?.text || 'RPC error' }
      }
      const summary = rpc.result?.content?.map((c) => c.text ?? '').join('\n').trim() ?? ''
      const items = parseTaskOsWorkSummary(summary)
      return {
        configured: true,
        enabled,
        reachable: true,
        mode: 'api',
        address: base,
        houseId: house,
        houseName: house,
        ...(config.pageUrl ? { pageUrl: config.pageUrl } : {}),
        items,
        summary,
      }
    }

    // Mode 2: local/tailnet `task-os serve` board JSON (`GET /api/board`)
    const res = await fetchFn(`${base}/api/board`, { signal: AbortSignal.timeout(TIMEOUT) })
    if (!res.ok) {
      return { configured: true, enabled, reachable: false, mode: 'serve', address: base, ...(config.pageUrl ? { pageUrl: config.pageUrl } : {}), error: `HTTP ${res.status}` }
    }
    const board = (await res.json()) as { houses?: BoardHouse[] }
    const houses = board.houses ?? []
    const picked = houses.find((one) => one.id.toLowerCase() === house.toLowerCase())
    if (!picked) {
      return { configured: true, enabled, reachable: true, mode: 'serve', address: base, ...(config.pageUrl ? { pageUrl: config.pageUrl } : {}), error: `House "${house}" not found.` }
    }
    const items: TaskOsItem[] = (picked.work ?? [])
      .filter((one) => one.state && !['done', 'dropped'].includes(one.state))
      .slice(0, 20)
      .map((one, idx) => ({
        id: String(one.id ?? idx + 1),
        title: String(one.title ?? '').trim(),
        state: String(one.state ?? 'open'),
        ...(one.priority ? { priority: String(one.priority) } : {}),
        ...(typeof one.score === 'number' ? { score: one.score } : {}),
        ...(typeof one.due === 'string' && one.due.trim() ? { due: one.due.trim() } : {}),
        ...(typeof one.who === 'string' && one.who.trim() ? { who: one.who.trim() } : {}),
        ...(typeof one.yours === 'string' && one.yours.trim() ? { yours: one.yours.trim() } : {}),
        ...(typeof one.why === 'string' && one.why.trim() ? { why: one.why.trim() } : {}),
      }))
      .filter((one) => !!one.title)

    return {
      configured: true,
      enabled,
      reachable: true,
      mode: 'serve',
      address: base,
      houseId: picked.id,
      houseName: picked.name,
      ...(config.pageUrl ? { pageUrl: config.pageUrl } : {}),
      counts: {
        you: picked.counts?.you ?? 0,
        review: picked.counts?.review ?? 0,
        blocked: picked.counts?.blocked ?? 0,
        triage: picked.counts?.triage ?? 0,
        lost: picked.counts?.lost ?? 0,
        ready: picked.counts?.ready ?? 0,
        moving: picked.counts?.moving ?? 0,
      },
      doneThisWeek: picked.doneThisWeek ?? 0,
      items,
    }
  } catch (error) {
    return {
      configured: true,
      enabled,
      reachable: false,
      address: base,
      ...(config.pageUrl ? { pageUrl: config.pageUrl } : {}),
      error: error instanceof Error ? error.message : String(error),
    }
  }
}
