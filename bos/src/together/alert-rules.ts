// origin: siso build. Pure, deterministic alert and notification rules for hosts and UI.

export type AlertScope = 'system' | 'personal'

export interface ManagedAlert {
  id: string
  kind: string
  scope: AlertScope
  target: string
  episode: number
  openedAt: number
  resolvedAt?: number
  pagesOnce?: boolean
  ownPage?: boolean
  lastPagedAt?: number
}

export interface WatchdogTickResult {
  kind: string
  ok: boolean
  threw?: boolean
  truncated?: boolean
  now: number
}

/** Auto-resolve system alerts only on a clean full tick (never when check threw or hit row cap). (#85, #197) */
export function reconcileSystemAlerts(
  alerts: ManagedAlert[],
  ticks: WatchdogTickResult[],
): ManagedAlert[] {
  const cleanKinds = new Set(
    ticks.filter((t) => t.ok && !t.threw && !t.truncated).map((t) => t.kind),
  )
  const tickTime = new Map(ticks.map((t) => [t.kind, t.now]))
  return alerts.map((a) => {
    if (a.resolvedAt != null) return a
    if (a.scope !== 'system') return a
    if (!cleanKinds.has(a.kind)) return a
    return { ...a, resolvedAt: tickTime.get(a.kind) ?? Date.now() }
  })
}

export interface OutageGroup {
  key: string
  kind: string
  target: string
  scope: AlertScope
  alerts: ManagedAlert[]
  firstAt: number
  lastAt: number
}

/** Group open system faults sharing kind+target within windowMs (default 10 min); never merge personal alerts. (#86) */
export function groupSystemOutages(
  alerts: ManagedAlert[],
  windowMs = 600_000,
): OutageGroup[] {
  const groups: OutageGroup[] = []
  const sorted = [...alerts].sort((a, b) => a.openedAt - b.openedAt)
  for (const alert of sorted) {
    if (alert.scope === 'personal') {
      groups.push({
        key: `personal:${alert.id}`,
        kind: alert.kind,
        target: alert.target,
        scope: 'personal',
        alerts: [alert],
        firstAt: alert.openedAt,
        lastAt: alert.openedAt,
      })
      continue
    }
    const existing = groups.find(
      (g) =>
        g.scope === 'system' &&
        g.kind === alert.kind &&
        g.target === alert.target &&
        alert.openedAt - g.firstAt <= windowMs,
    )
    if (existing) {
      existing.alerts.push(alert)
      existing.lastAt = Math.max(existing.lastAt, alert.openedAt)
    } else {
      groups.push({
        key: `system:${alert.kind}:${alert.target}:${alert.openedAt}`,
        kind: alert.kind,
        target: alert.target,
        scope: 'system',
        alerts: [alert],
        firstAt: alert.openedAt,
        lastAt: alert.openedAt,
      })
    }
  }
  return groups
}

const PUSH_KIND_LABELS: Record<string, string> = {
  disk_low: 'Storage space low',
  service_down: 'Service needs attention',
  sync_failed: 'Sync failed',
  approval_waiting: 'Approval waiting',
  escalation: 'Attention required',
}

const PUSH_REMEDIES: Record<string, string> = {
  open_alerts: 'Open the alerts screen to inspect.',
  check_storage: 'Free space or check storage health.',
  retry_sync: 'Open sync settings and retry.',
  review_queue: 'Open your approval queue.',
}

const LEAK_RE = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\b(?:\d{1,3}\.){3}\d{1,3}\b|https?:\/\/\S+|@[a-zA-Z0-9_]{2,}|\b[A-Za-z0-9_-]{28,}\b)/

const OPAQUE_ID_RE = /^[A-Z0-9-]{2,20}$/

/** Build an external push body solely from closed-list kind/remedy maps and short opaque ID; refuse leaks. (#92, #170) */
export function buildSafePushBody(
  kind: string,
  opaqueId: string,
  remedy: string,
): { ok: true; body: string; kind: string; ref: string } | { ok: false; reason: 'invalid-kind' | 'invalid-remedy' | 'invalid-ref' | 'leak-detected' } {
  const label = PUSH_KIND_LABELS[kind]
  if (!label) return { ok: false, reason: 'invalid-kind' }
  const action = PUSH_REMEDIES[remedy]
  if (!action) return { ok: false, reason: 'invalid-remedy' }
  if (!OPAQUE_ID_RE.test(opaqueId)) return { ok: false, reason: 'invalid-ref' }
  const body = `${label} (${opaqueId}). ${action}`
  if (LEAK_RE.test(body)) return { ok: false, reason: 'leak-detected' }
  return { ok: true, body, kind, ref: opaqueId }
}

export type ChimeTier = 'urgent' | 'target-hit' | 'big-order' | 'vip' | 'request' | 'normal'

const CHIME_RANK: Record<ChimeTier, number> = {
  urgent: 6,
  'target-hit': 5,
  'big-order': 4,
  vip: 3,
  request: 2,
  normal: 1,
}

export interface ChimeEvent {
  id: string
  tier: ChimeTier
}

/** Pick only the single loudest enabled chime per poll; fall back to urgent/big-order if prefs are unavailable. (#136) */
export function pickLoudestChime(
  events: ChimeEvent[],
  prefs: Partial<Record<ChimeTier, boolean>> | null | undefined,
): ChimeEvent | null {
  if (!events.length) return null
  const enabled = (tier: ChimeTier) => {
    if (!prefs) return tier === 'urgent' || tier === 'big-order'
    return prefs[tier] !== false
  }
  let best: ChimeEvent | null = null
  for (const ev of events) {
    if (!enabled(ev.tier)) continue
    if (!best || CHIME_RANK[ev.tier] > CHIME_RANK[best.tier]) best = ev
  }
  return best
}

/** Deduplication key scoped by episode so a resolved recurring fault re-pages cleanly. (#164) */
export function alertDedupeKey(kind: string, scope: string, episode: number): string {
  return `${kind}::${scope}::ep${Math.max(0, Math.floor(episode))}`
}

/** Decide whether a recurring fault should trigger a new page after resolution or cooldown. (#164) */
export function shouldRepage(
  existing: Pick<ManagedAlert, 'resolvedAt' | 'lastPagedAt'> | null | undefined,
  now: number,
  cooldownMs: number,
): boolean {
  if (!existing) return true
  if (existing.resolvedAt != null) return true
  if (existing.lastPagedAt == null) return true
  return now - existing.lastPagedAt >= cooldownMs
}

const KNOWN_PUSH_HOSTS = new Set([
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
  'notify.windows.com',
])

function decodeBase64UrlLength(value: string): number {
  const clean = value.trim().replace(/-/g, '+').replace(/_/g, '/')
  if (!clean || /[^A-Za-z0-9+/=]/.test(clean)) return -1
  const padLen = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0
  return Math.floor((clean.length * 3) / 4) - padLen
}

/** Validate web-push subscription strictly: HTTPS on known push hosts + exact decoded key lengths. (#109) */
export function validatePushSubscription(sub: {
  endpoint?: unknown
  keys?: { p256dh?: unknown; auth?: unknown }
}): { ok: true } | { ok: false; reason: 'invalid-endpoint' | 'bad-host' | 'bad-p256dh' | 'bad-auth' } {
  if (typeof sub.endpoint !== 'string') return { ok: false, reason: 'invalid-endpoint' }
  let url: URL
  try {
    url = new URL(sub.endpoint)
  } catch {
    return { ok: false, reason: 'invalid-endpoint' }
  }
  if (url.protocol !== 'https:') return { ok: false, reason: 'invalid-endpoint' }
  if (!KNOWN_PUSH_HOSTS.has(url.hostname.toLowerCase())) return { ok: false, reason: 'bad-host' }
  const p256dh = typeof sub.keys?.p256dh === 'string' ? decodeBase64UrlLength(sub.keys.p256dh) : -1
  if (p256dh !== 65) return { ok: false, reason: 'bad-p256dh' }
  const auth = typeof sub.keys?.auth === 'string' ? decodeBase64UrlLength(sub.keys.auth) : -1
  if (auth !== 16) return { ok: false, reason: 'bad-auth' }
  return { ok: true }
}

/** Deterministic idempotency key from entity ID + monotonic transition version. (#110) */
export function alertIdempotencyKey(entityId: string, version: number): string {
  return `${entityId}:v${Math.max(0, Math.floor(version))}`
}

/** Deduplicate alert queue items using entity ID + transition version. (#110) */
export function dedupeAlertBatch<T extends { entityId: string; version: number }>(items: T[]): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const key = alertIdempotencyKey(item.entityId, item.version)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

/** Isolate logger and notifier so a throwing logger never suppresses escalation delivery. (#129) */
export function dispatchEscalation<T>(
  event: T,
  deps: { log: (ev: T) => void; notify: (ev: T) => void },
): { logged: boolean; notified: boolean; errors: string[] } {
  let logged = false
  let notified = false
  const errors: string[] = []
  try {
    deps.log(event)
    logged = true
  } catch (err) {
    errors.push(`log:${err instanceof Error ? err.message : String(err)}`)
  }
  try {
    deps.notify(event)
    notified = true
  } catch (err) {
    errors.push(`notify:${err instanceof Error ? err.message : String(err)}`)
  }
  return { logged, notified, errors }
}

export interface ModerationHit {
  category: string
  at: number
  text?: string
}

/** Count critical moderation hits inside a sliding window; escalate with category counts only (never text). (#140) */
export function evaluateModerationEscalation(
  hits: ModerationHit[],
  opts: { now: number; windowMs: number; threshold: number },
): { escalate: boolean; total: number; counts: Record<string, number> } {
  const counts: Record<string, number> = {}
  let total = 0
  for (const hit of hits) {
    if (opts.now - hit.at <= opts.windowMs && opts.now >= hit.at) {
      total++
      counts[hit.category] = (counts[hit.category] ?? 0) + 1
    }
  }
  return { escalate: total >= opts.threshold, total, counts }
}

export interface QualityAlertRule {
  id: string
  what: string
  action: string
  pages: boolean
  supersededBy?: string
}

/** Require plain what/action lines, and require non-paging minor rules to reference a paging severe sibling. (#148) */
export function validateQualityRules(rules: QualityAlertRule[]): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const byId = new Map(rules.map((r) => [r.id, r]))
  for (const rule of rules) {
    if (!rule.what.trim() || !rule.action.trim()) {
      errors.push(`${rule.id}: missing what or action`)
    }
    if (!rule.pages) {
      if (!rule.supersededBy) {
        errors.push(`${rule.id}: minor rule missing supersededBy`)
      } else {
        const parent = byId.get(rule.supersededBy)
        if (!parent || !parent.pages) {
          errors.push(`${rule.id}: supersededBy must point to a paging rule`)
        }
      }
    }
  }
  return { ok: errors.length === 0, errors }
}

/** Never re-page one-shot (`pagesOnce`) or self-paging (`ownPage`) alerts through the generic escalator. (#130) */
export function shouldEscalateAlert(
  alert: Pick<ManagedAlert, 'pagesOnce' | 'ownPage' | 'lastPagedAt' | 'resolvedAt'>,
  now: number,
  delayMs: number,
): boolean {
  if (alert.resolvedAt != null) return false
  if (alert.ownPage) return false
  if (alert.pagesOnce && alert.lastPagedAt != null) return false
  if (alert.lastPagedAt == null) return true
  return now - alert.lastPagedAt >= delayMs
}

/** Extract first paragraph and trim cleanly to whole sentences fitting maxChars, else word-boundary ellipsis. (#143) */
export function trimPushBody(text: string, maxChars = 90): string {
  const firstPara = text.trim().split(/\r?\n\s*\r?\n/)[0]?.replace(/\s+/g, ' ').trim() ?? ''
  if (!firstPara) return ''
  if (firstPara.length <= maxChars) return firstPara
  const sentences = firstPara.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) ?? [firstPara]
  let acc = ''
  for (const s of sentences) {
    const candidate = `${acc}${s}`.trim()
    if (candidate.length <= maxChars) {
      acc = `${candidate} `
    } else {
      break
    }
  }
  const trimmed = acc.trim()
  if (trimmed) return trimmed
  const sliced = firstPara.slice(0, Math.max(1, maxChars - 1))
  const lastSpace = sliced.lastIndexOf(' ')
  const cut = lastSpace > maxChars * 0.4 ? sliced.slice(0, lastSpace) : sliced
  return `${cut.replace(/[.,;:!?-]+$/, '').trim()}…`
}
