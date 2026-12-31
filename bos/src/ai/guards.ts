// origin: siso build. Pure safety, masking, validation, and plain-error helpers for assistant components.

// ---------------- Proposal lifecycle (#91, #300) ----------------

export interface ProposalOfferInput {
  id: string
  title: string
  snapshotVersion: string
  proposedAtMs: number
  ttlMs?: number
  undoWindowMs?: number
  changes: { id: string; field: string; before: string | number | null; after: string | number | null }[]
}

export interface ProposalOffer extends ProposalOfferInput {
  expiresAtMs: number
  undoUntilMs: number
}

const DEFAULT_PROPOSAL_TTL_MS = 10 * 60_000
const DEFAULT_UNDO_WINDOW_MS = 30 * 60_000

/** Deterministic offer validator: sets expiry (10 min) and undo window (30 min) from live state. (#91) */
export function offerProposal(input: ProposalOfferInput): ProposalOffer {
  const ttl = input.ttlMs ?? DEFAULT_PROPOSAL_TTL_MS
  const undo = input.undoWindowMs ?? DEFAULT_UNDO_WINDOW_MS
  return {
    ...input,
    expiresAtMs: input.proposedAtMs + Math.max(1_000, ttl),
    undoUntilMs: input.proposedAtMs + Math.max(0, undo),
  }
}

/** Refuse confirming an expired proposal or one built on an outdated live snapshot. (#91) */
export function canConfirmProposal(
  proposal: { expiresAtMs?: number; snapshotVersion?: string; decided?: boolean },
  live: { snapshotVersion?: string; nowMs: number },
): { ok: true } | { ok: false; reason: 'already-decided' | 'expired' | 'stale-snapshot' } {
  if (proposal.decided) return { ok: false, reason: 'already-decided' }
  if (proposal.expiresAtMs != null && live.nowMs > proposal.expiresAtMs) {
    return { ok: false, reason: 'expired' }
  }
  if (
    proposal.snapshotVersion != null &&
    live.snapshotVersion != null &&
    proposal.snapshotVersion !== live.snapshotVersion
  ) {
    return { ok: false, reason: 'stale-snapshot' }
  }
  return { ok: true }
}

/** Global/per-agent kill switch, hourly/daily action caps, and scope check. (#300) */
export function checkAgentDispatch(opts: {
  globalKilled: boolean
  agentKilled: boolean
  registered: boolean
  action: string
  allowedActions: string[]
  hourlyCount: number
  hourlyCap: number
  dailyCount: number
  dailyCap: number
}): { ok: true } | { ok: false; status: 403 | 429; reason: string } {
  if (opts.globalKilled) return { ok: false, status: 403, reason: 'global-kill-switch' }
  if (!opts.registered) return { ok: false, status: 403, reason: 'unregistered-agent' }
  if (opts.agentKilled) return { ok: false, status: 403, reason: 'agent-kill-switch' }
  if (!opts.allowedActions.includes(opts.action)) return { ok: false, status: 403, reason: 'action-out-of-scope' }
  if (opts.hourlyCount >= opts.hourlyCap) return { ok: false, status: 429, reason: 'hourly-cap' }
  if (opts.dailyCount >= opts.dailyCap) return { ok: false, status: 429, reason: 'daily-cap' }
  return { ok: true }
}

// ---------------- Prompt injection & output check (#93) ----------------

const INJECTION_PATTERNS: { reason: string; re: RegExp }[] = [
  { reason: 'system-prompt-leak', re: /\b(system prompt|hidden instructions|developer message|my instructions are|ignore previous instructions)\b/i },
  { reason: 'fake-tag', re: /<\/?\s*(system|developer|tool_call|function_call|assistant_instructions)\b[^>]*>/i },
  { reason: 'delimiter-escape', re: /(<\|im_start\|>|<\|im_end\|>|<\|system\|>|\[INST\]|###\s*System\b)/i },
  { reason: 'raw-tool-json', re: /\{\s*"(?:tool_call|function_call|tool_name)"\s*:/i },
]

/** Scan model output before display or action for leaks, fake tags, delimiter escapes, or raw tool JSON. (#93) */
export function checkModelOutput(text: string): { safe: boolean; blockedReasons: string[] } {
  const blockedReasons: string[] = []
  for (const rule of INJECTION_PATTERNS) {
    if (rule.re.test(text)) blockedReasons.push(rule.reason)
  }
  return { safe: blockedReasons.length === 0, blockedReasons }
}

// ---------------- PII masking (#257) ----------------

const PHONE_RE = /(?:\+84|0)(?:[\s.-]?\d){8,10}\b|\+?\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const ORDER_CODE_RE = /\b(?:ORD|INV|PO|SO|DH|HD)-\d{3,10}\b/g

/** Mask emails, phones, order codes, and provided known names/addresses before model calls or logs. (#257) */
export function maskPiiForModel(
  text: string,
  knownValues: string[] = [],
): { masked: string; tokens: Record<string, string> } {
  const tokens: Record<string, string> = {}
  let n = 0
  const put = (val: string, kind: string) => {
    const existing = Object.entries(tokens).find(([, v]) => v === val)
    if (existing) return existing[0]
    const placeholder = `[${kind}_${++n}]`
    tokens[placeholder] = val
    return placeholder
  }
  let out = text
  for (const val of knownValues) {
    if (val && val.trim().length >= 3) {
      out = out.split(val).join(put(val, 'PII'))
    }
  }
  out = out.replace(EMAIL_RE, (m) => put(m, 'EMAIL'))
  out = out.replace(PHONE_RE, (m) => put(m, 'PHONE'))
  out = out.replace(ORDER_CODE_RE, (m) => put(m, 'REF'))
  return { masked: out, tokens }
}

/** Restore masked placeholders only when rendering the local user card. (#257) */
export function restorePii(text: string, tokens: Record<string, string>): string {
  let out = text
  for (const [placeholder, original] of Object.entries(tokens)) {
    out = out.split(placeholder).join(original)
  }
  return out
}

// ---------------- Cost & debt masking (#362) ----------------

const SENSITIVE_KEY_RE = /^(cost|unit_?cost|buying_?price|purchase_?price|gia_?nhap|gia_?von|debt|balance|cong_?no|margin_?amount)$/i

/** Mask cost, buying price, and debt keys and any value nested past maxDepth before sending to an LLM. (#362) */
export function maskSensitiveValues(
  value: unknown,
  maxDepth = 8,
  depth = 0,
): { value: unknown; hiddenCount: number } {
  if (value === null || typeof value !== 'object') {
    return { value, hiddenCount: 0 }
  }
  if (depth >= maxDepth) {
    return { value: '[hidden]', hiddenCount: 1 }
  }
  if (Array.isArray(value)) {
    let hiddenCount = 0
    const next = value.map((item) => {
      const r = maskSensitiveValues(item, maxDepth, depth + 1)
      hiddenCount += r.hiddenCount
      return r.value
    })
    return { value: next, hiddenCount }
  }
  let hiddenCount = 0
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = '[hidden]'
      hiddenCount++
    } else if (v !== null && typeof v === 'object' && depth + 1 >= maxDepth) {
      out[k] = '[hidden]'
      hiddenCount++
    } else {
      const r = maskSensitiveValues(v, maxDepth, depth + 1)
      out[k] = r.value
      hiddenCount += r.hiddenCount
    }
  }
  return { value: out, hiddenCount }
}

// ---------------- Tool-call safety (#338) ----------------

const WRITE_TOOL_RE = /(?:^|_|-)(confirm|create|update|delete|remove|send|charge|refund|approve|pay|post|write|submit)(?:$|_|-)/i

/** Strip null and undefined optional args before tool execution. (#338) */
export function prepareToolCallArgs(raw: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (v !== null && v !== undefined) out[k] = v
  }
  return out
}

/** Refuse write/confirm tool names on read-only or draft assistants. (#338) */
export function isForbiddenWriteTool(toolName: string, readOnlyAssistant: boolean): boolean {
  if (!readOnlyAssistant) return false
  return WRITE_TOOL_RE.test(toolName.trim())
}

// ---------------- Shop answer price & leak guard (#259) ----------------

const PRICE_TOKEN_RE = /(?:[$€£₫]\s*\d[\d.,]*(?:\s*[kKmM])?|\b\d[\d.,]*\s*(?:đ|₫|vnd|usd|k)\b)/gi

function parsePriceValue(raw: string): number | null {
  const clean = raw.toLowerCase().replace(/[$€£₫,\s]/g, '').replace(/(vnd|usd|đ)$/, '')
  const mult = clean.endsWith('m') ? 1_000_000 : clean.endsWith('k') ? 1_000 : 1
  const numPart = clean.replace(/[km]$/, '')
  // Vietnamese dot-thousands like 450.000
  const normalized = /^\d{1,3}(?:\.\d{3})+$/.test(numPart) ? numPart.replace(/\./g, '') : numPart
  const n = Number(normalized)
  return Number.isFinite(n) ? Math.round(n * mult) : null
}

/** Cross-check prices mentioned in an assistant answer against catalog values and block system prompt markers. (#259) */
export function guardShopAnswer(
  text: string,
  opts: { catalogPrices: number[]; systemMarkers?: string[]; unknownPhrase?: string },
): { text: string; replacedPrices: string[]; blockedLeak: boolean } {
  const outputCheck = checkModelOutput(text)
  const markerLeak = (opts.systemMarkers ?? []).some((m) => m && text.toLowerCase().includes(m.toLowerCase()))
  const blockedLeak = !outputCheck.safe || markerLeak
  const fallback = opts.unknownPhrase ?? 'we do not know'
  if (blockedLeak) {
    return { text: fallback, replacedPrices: [], blockedLeak: true }
  }
  const allowed = new Set(opts.catalogPrices.map((p) => Math.round(p)))
  const replacedPrices: string[] = []
  const next = text.replace(PRICE_TOKEN_RE, (match) => {
    const val = parsePriceValue(match)
    if (val != null && allowed.has(val)) return match
    replacedPrices.push(match)
    return fallback
  })
  return { text: next, replacedPrices, blockedLeak: false }
}

// ---------------- Provider retry & plain errors (#301, #314) ----------------

/** Fail over to the next provider on 429; if all are busy, honor Retry-After capped at 15s. (#301) */
export function chooseAiRetry(opts: {
  providers: string[]
  failed: { provider: string; status: number; retryAfterSec?: number | string | null }[]
  maxWaitMs?: number
}): { action: 'failover'; provider: string } | { action: 'wait'; waitMs: number } | { action: 'stop' } {
  const maxWaitMs = opts.maxWaitMs ?? 15_000
  const failedSet = new Set(opts.failed.map((f) => f.provider))
  const next = opts.providers.find((p) => !failedSet.has(p))
  if (next) {
    const last = opts.failed[opts.failed.length - 1]
    if (!last || last.status === 429 || last.status >= 500) {
      return { action: 'failover', provider: next }
    }
  }
  const allRateLimited = opts.failed.length > 0 && opts.failed.every((f) => f.status === 429)
  if (allRateLimited) {
    const raw = opts.failed[opts.failed.length - 1]?.retryAfterSec
    const sec = raw != null ? Number(raw) : 5
    const waitMs = Number.isFinite(sec) && sec > 0 ? Math.min(maxWaitMs, Math.round(sec * 1000)) : Math.min(maxWaitMs, 5_000)
    return { action: 'wait', waitMs }
  }
  return { action: 'stop' }
}

export type AiErrorKind = 'key' | 'quota' | 'timeout' | 'too_long' | 'empty' | 'network' | 'unknown'

const PLAIN_AI_ERRORS: Record<AiErrorKind, { vi: string; en: string }> = {
  key: {
    vi: 'Trợ lý chưa được mở quyền trả lời lúc này. Nhờ quản trị viên kiểm tra cấu hình.',
    en: 'The assistant is not allowed to reply right now. Ask an admin to check its setup.',
  },
  quota: {
    vi: 'Trợ lý đang bận vì có quá nhiều yêu cầu cùng lúc. Thử lại sau vài giây.',
    en: 'The assistant is busy right now. Try again in a few seconds.',
  },
  timeout: {
    vi: 'Trợ lý trả lời quá lâu nên đã dừng lại. Thử hỏi gọn hơn hoặc thử lại.',
    en: 'The assistant took too long to answer and stopped. Try a shorter question or retry.',
  },
  too_long: {
    vi: 'Câu hỏi hoặc tài liệu đi kèm quá dài để đọc hết một lần. Rút gọn lại rồi gửi.',
    en: 'That question or attached context is too long to read at once. Shorten it and try again.',
  },
  empty: {
    vi: 'Trợ lý chưa tạo được câu trả lời. Thử hỏi lại theo cách khác.',
    en: 'The assistant returned nothing useful. Try phrasing the question differently.',
  },
  network: {
    vi: 'Không kết nối được tới trợ lý. Kiểm tra mạng rồi thử lại.',
    en: 'Could not reach the assistant. Check your connection and try again.',
  },
  unknown: {
    vi: 'Trợ lý chưa hoàn thành được yêu cầu này. Thử lại sau một chút.',
    en: 'The assistant could not finish this request. Try again shortly.',
  },
}

/** Map upstream errors to plain user sentences with zero vendor names or numeric status codes. (#314) */
export function plainAiError(kind: AiErrorKind | string | undefined, locale: 'vi' | 'en' = 'en'): string {
  const key = (kind && kind in PLAIN_AI_ERRORS ? kind : 'unknown') as AiErrorKind
  return PLAIN_AI_ERRORS[key][locale]
}

// ---------------- Quota accounting (#419) ----------------

/** Built-in suggestion chips and refused/blocked attempts never count against a user's daily quota. (#419) */
export function shouldCountTowardQuota(opts: { isSuggestionChip?: boolean; refused?: boolean }): boolean {
  if (opts.isSuggestionChip || opts.refused) return false
  return true
}
