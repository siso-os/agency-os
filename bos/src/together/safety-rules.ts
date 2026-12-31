// origin: siso build. Pure safety, validation, moderation, and ranking helpers for files, chat, composer, inbox, and feed.

// ---------------- Files ----------------

/** Check free space minus pending bytes against floorBytes; fail closed on statfs error even when floor is 0. (#101, #209) */
export function checkDiskHeadroom(opts: {
  freeBytes?: number | null
  pendingBytes?: number
  floorBytes: number
  statError?: boolean
}): { ok: true; remainingBytes: number } | { ok: false; gate: 'disk-unknown' | 'disk-low'; remainingBytes: number | null } {
  if (
    opts.statError ||
    typeof opts.freeBytes !== 'number' ||
    !Number.isFinite(opts.freeBytes) ||
    opts.freeBytes < 0 ||
    !Number.isFinite(opts.floorBytes) ||
    opts.floorBytes < 0
  ) {
    return { ok: false, gate: 'disk-unknown', remainingBytes: null }
  }
  const pending = typeof opts.pendingBytes === 'number' && Number.isFinite(opts.pendingBytes) && opts.pendingBytes > 0
    ? opts.pendingBytes
    : 0
  const remainingBytes = opts.freeBytes - pending
  if (remainingBytes < opts.floorBytes) {
    return { ok: false, gate: 'disk-low', remainingBytes }
  }
  return { ok: true, remainingBytes }
}

/** Reject path traversal, encoded separators, control chars, query strings, hashes, and leading slashes. (#55) */
export function validateAssetKey(raw: string): { ok: true; key: string } | { ok: false; reason: string } {
  if (typeof raw !== 'string' || !raw.length) return { ok: false, reason: 'empty' }
  if (raw.includes('?') || raw.includes('#')) return { ok: false, reason: 'query-or-hash' }
  if (/[\u0000-\u001f\u007f]/.test(raw)) return { ok: false, reason: 'control-char' }
  if (raw.startsWith('/') || raw.startsWith('\\')) return { ok: false, reason: 'leading-slash' }
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    return { ok: false, reason: 'bad-encoding' }
  }
  // Reject double-encoded separators too
  if (/%2e|%2f|%5c|%00/i.test(raw) || /%2e|%2f|%5c|%00/i.test(decoded)) {
    return { ok: false, reason: 'encoded-traversal' }
  }
  if (/[\u0000-\u001f\u007f]/.test(decoded) || decoded.includes('\\') || decoded.includes('?') || decoded.includes('#')) {
    return { ok: false, reason: 'unsafe-char' }
  }
  if (decoded.startsWith('/')) return { ok: false, reason: 'leading-slash' }
  const segments = decoded.split('/')
  if (segments.some((s) => s === '' || s === '.' || s === '..')) {
    return { ok: false, reason: 'traversal' }
  }
  return { ok: true, key: segments.join('/') }
}

export interface SyncFileRecord {
  id: string
  name: string
  referencedByOpenDecision?: boolean
}

/** Preserve existing file index on provider failure and never drop files tied to open decisions. (#105) */
export function mergeFileSync<T extends SyncFileRecord>(
  existing: T[],
  incoming: T[] | null,
  error?: string | null,
): { files: T[]; error: string | null; preserved: boolean } {
  if (error || !incoming) {
    return { files: existing, error: error ?? 'provider-error', preserved: true }
  }
  const incomingIds = new Set(incoming.map((f) => f.id))
  const kept = existing.filter((f) => f.referencedByOpenDecision && !incomingIds.has(f.id))
  return { files: [...incoming, ...kept], error: null, preserved: kept.length > 0 }
}

const ALLOWED_RASTER_MIME = new Set(['image/png', 'image/jpeg', 'image/webp'])
const ALLOWED_RASTER_EXT = /\.(png|jpe?g|webp)$/i

/** Restrict saved avatar/signature uploads to raster formats (PNG, JPEG, WebP), default label, and check owner. (#117) */
export function validateImageUpload(opts: {
  name: string
  mimeType: string
  label?: string
  ownerId: string
  actorId: string
}): { ok: true; label: string } | { ok: false; reason: 'forbidden-type' | 'wrong-owner' } {
  if (opts.ownerId !== opts.actorId) return { ok: false, reason: 'wrong-owner' }
  const mime = opts.mimeType.trim().toLowerCase()
  if (mime === 'image/svg+xml' || /\.svg$/i.test(opts.name)) return { ok: false, reason: 'forbidden-type' }
  if (!ALLOWED_RASTER_MIME.has(mime) || !ALLOWED_RASTER_EXT.test(opts.name)) {
    return { ok: false, reason: 'forbidden-type' }
  }
  const label = opts.label?.trim() || 'Saved image'
  return { ok: true, label }
}

/** Validate an invoice archive expects exactly one safe .xml file; reject 0 or 2+ XMLs. (#331) */
export function validateInvoiceArchive(
  entryNames: string[],
): { ok: true; xmlEntry: string } | { ok: false; reason: 'no-xml' | 'multiple-xml' | 'unsafe-entry' } {
  for (const name of entryNames) {
    const check = validateAssetKey(name)
    if (!check.ok) return { ok: false, reason: 'unsafe-entry' }
  }
  const xmls = entryNames.filter((n) => /\.xml$/i.test(n))
  if (xmls.length === 0) return { ok: false, reason: 'no-xml' }
  if (xmls.length > 1) return { ok: false, reason: 'multiple-xml' }
  return { ok: true, xmlEntry: xmls[0]! }
}

/** Parse numeric strings and rational fractions like "30000/1001" safely; return null for 0/0 or non-finite. (#134) */
export function parseFraction(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  const s = raw.trim()
  if (!s) return null
  if (s.includes('/')) {
    const parts = s.split('/')
    if (parts.length !== 2) return null
    const num = Number(parts[0]?.trim())
    const den = Number(parts[1]?.trim())
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null
    const val = num / den
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : null
  }
  const val = Number(s)
  return Number.isFinite(val) ? val : null
}

/** Require upload, read, and cleanup roots to derive from one single root path. (#228) */
export function validateStorageRoots(roots: {
  upload: string
  read: string
  cleanup: string
}): { ok: true; root: string } | { ok: false; reason: 'empty-root' | 'mismatch' } {
  const norm = (p: string) => p.trim().replace(/\/+$/, '')
  const u = norm(roots.upload)
  const r = norm(roots.read)
  const c = norm(roots.cleanup)
  if (!u || !r || !c) return { ok: false, reason: 'empty-root' }
  if (u !== r || u !== c) return { ok: false, reason: 'mismatch' }
  return { ok: true, root: u }
}

// ---------------- Chat & moderation ----------------

export interface PiiFilterProfile {
  blockedWords: string[]
  maskPhones?: boolean
  maskEmails?: boolean
}

const MAX_CHAT_SCAN_LEN = 1000
const HIDDEN_LINE = '[hidden]'

function normalizeLeetAndLookalikes(text: string): string {
  const map: Record<string, string> = {
    '@': 'a', '4': 'a', '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '5': 's', '$': 's', '7': 't',
    а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', // Cyrillic homoglyphs
  }
  const nfkd = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  let out = ''
  for (const ch of nfkd) out += map[ch] ?? ch
  return out
}

/** Check if text contains a protected word, including leetspeak, homoglyphs, punctuation splits, or reversed spelling. (#124, #192) */
export function matchesProtectedWord(text: string, words: string[]): string[] {
  const norm = normalizeLeetAndLookalikes(text)
  const compact = norm.replace(/[^a-z0-9]/g, '')
  const tokens = norm.split(/[^a-z0-9]+/).filter(Boolean)
  const reversedTokens = tokens.map((t) => [...t].reverse().join(''))
  const hits: string[] = []
  for (const rawWord of words) {
    const w = normalizeLeetAndLookalikes(rawWord).replace(/[^a-z0-9]/g, '')
    if (!w) continue
    const wRev = [...w].reverse().join('')
    if (
      tokens.some((t) => t === w || t === wRev) ||
      reversedTokens.some((t) => t === w) ||
      (w.length >= 4 && (compact.includes(w) || compact.includes(wRev)))
    ) {
      hits.push(rawWord)
    }
  }
  return hits
}

/** Fail closed by hiding the entire line when input is non-string, >1000 chars, or filter profile is invalid. (#94) */
export function scrubChatLine(
  input: unknown,
  profile: unknown,
): { hidden: boolean; text: string; reason?: string } {
  if (typeof input !== 'string') return { hidden: true, text: HIDDEN_LINE, reason: 'non-string' }
  if (input.length > MAX_CHAT_SCAN_LEN) return { hidden: true, text: HIDDEN_LINE, reason: 'too-long' }
  if (
    !profile ||
    typeof profile !== 'object' ||
    !Array.isArray((profile as PiiFilterProfile).blockedWords) ||
    !(profile as PiiFilterProfile).blockedWords.every((w) => typeof w === 'string')
  ) {
    return { hidden: true, text: HIDDEN_LINE, reason: 'bad-profile' }
  }
  const p = profile as PiiFilterProfile
  let text = input
  if (p.maskEmails !== false) {
    text = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]')
  }
  if (p.maskPhones !== false) {
    text = text.replace(/(?:\+?\d[\s-]?){8,15}/g, '[phone]')
  }
  const hits = matchesProtectedWord(text, p.blockedWords)
  if (hits.length) {
    return { hidden: true, text: HIDDEN_LINE, reason: 'blocked-word' }
  }
  return { hidden: false, text }
}

/** Mask disguised blocked terms while sparing ordinary substrings and preserving payment amounts. (#192) */
export function maskBlockedTerms(text: string, terms: string[]): string {
  if (!terms.length) return text
  const parts = text.split(/(\s+)/)
  return parts.map((tok) => {
    if (!tok.trim()) return tok
    // Preserve obvious payment tokens like $45, 450.000đ, 1,200
    if (/^[$€£₫]?\d[\d.,]*(?:đ|vnd|usd)?$/i.test(tok.trim())) return tok
    const hits = matchesProtectedWord(tok, terms)
    return hits.length ? '[masked]' : tok
  }).join('')
}

export interface RoomSyncEntry {
  channelId?: unknown
  rosterHash?: unknown
  members?: unknown
}

const HEX64_RE = /^[0-9a-f]{64}$/i

/** Validate every room in a sync plan strictly; refuse the entire plan if any entry fails. (#96) */
export function validateRosterSyncPlan(plan: unknown): { ok: true; rooms: { channelId: string; rosterHash: string; members: string[] }[] } | { ok: false; reason: string } {
  if (!Array.isArray(plan)) return { ok: false, reason: 'not-array' }
  const out: { channelId: string; rosterHash: string; members: string[] }[] = []
  for (let i = 0; i < plan.length; i++) {
    const row = plan[i] as RoomSyncEntry | null
    if (!row || typeof row !== 'object') return { ok: false, reason: `room-${i}-invalid` }
    if (typeof row.channelId !== 'string' || !row.channelId.trim()) return { ok: false, reason: `room-${i}-missing-channel` }
    if (typeof row.rosterHash !== 'string' || !HEX64_RE.test(row.rosterHash)) return { ok: false, reason: `room-${i}-bad-hash` }
    if (!Array.isArray(row.members) || !row.members.every((m) => typeof m === 'string')) return { ok: false, reason: `room-${i}-missing-members` }
    out.push({ channelId: row.channelId, rosterHash: row.rosterHash, members: row.members })
  }
  return { ok: true, rooms: out }
}

/** Exclude held messages from translation, bound cache (LRU/FIFO), fail open to original, re-scrub outputs. (#106) */
export function prepareTranslationBatch(
  messages: { id: string; text: string; held?: boolean }[],
  translate: (text: string) => string,
  scrub: (text: string) => string,
  cache: Map<string, string>,
  maxCache = 200,
): { id: string; text: string; skipped?: boolean; fromCache?: boolean }[] {
  return messages.map((msg) => {
    if (msg.held) return { id: msg.id, text: msg.text, skipped: true }
    const cached = cache.get(msg.text)
    if (cached !== undefined) return { id: msg.id, text: scrub(cached), fromCache: true }
    try {
      const translated = translate(msg.text)
      const safe = scrub(translated)
      while (cache.size >= maxCache) {
        const oldest = cache.keys().next().value
        if (oldest === undefined) break
        cache.delete(oldest)
      }
      cache.set(msg.text, safe)
      return { id: msg.id, text: safe }
    } catch {
      return { id: msg.id, text: msg.text }
    }
  })
}

export interface LiveCueItem {
  id: string
  priority: number
  value?: number
}

/** Cap live cue queue depth during event storms by dropping the lowest-value items first. (#113) */
export function capLiveCueQueue<T extends LiveCueItem>(queue: T[], maxDepth: number): T[] {
  if (maxDepth <= 0) return []
  if (queue.length <= maxDepth) return [...queue]
  return [...queue]
    .sort((a, b) => b.priority - a.priority || (b.value ?? 0) - (a.value ?? 0))
    .slice(0, maxDepth)
}

export interface ChatMuteRule {
  handle: string
  channel?: string
  allChannels?: boolean
  expiresAt?: number
}

export interface FilterableChatEvent {
  id: string
  channel: string
  handle: string
  kind: 'chat' | 'payment'
  amount?: number
  note?: string
}

/** Filter muted handles per channel (NFC lowercased) with expiry; keep paid receipts intact. (#123) */
export function filterChatWithMutes(
  events: FilterableChatEvent[],
  mutes: ChatMuteRule[],
  now = Date.now(),
): FilterableChatEvent[] {
  const nfc = (s: string) => s.normalize('NFC').trim().toLowerCase()
  const isMuted = (ev: FilterableChatEvent) =>
    mutes.some(
      (m) =>
        (m.expiresAt == null || m.expiresAt > now) &&
        nfc(m.handle) === nfc(ev.handle) &&
        (m.allChannels || (m.channel != null && nfc(m.channel) === nfc(ev.channel))),
    )
  const out: FilterableChatEvent[] = []
  for (const ev of events) {
    if (!isMuted(ev)) {
      out.push(ev)
      continue
    }
    if (ev.kind === 'payment') {
      out.push({ ...ev, note: undefined })
    }
  }
  return out
}

const QUESTION_WORD_RE = /\b(who|what|when|where|why|how|which|can you|do you|is there|are there|bao giờ|khi nào|ở đâu|tại sao|như thế nào|có không|mấy)\b/i
const EMOJI_ONLY_RE = /^[\p{Extended_Pictographic}\s\uFE0F\u200D]+$/u

/** Classify chat message: detect questions (with or without '?'), hold repetitive spam, allow emoji praise bursts. (#142) */
export function classifyChatMessage(
  text: string,
  recentLines: string[] = [],
): { isQuestion: boolean; isSpam: boolean; isEmojiPraise: boolean } {
  const trimmed = text.trim()
  const isEmojiPraise = trimmed.length > 0 && EMOJI_ONLY_RE.test(trimmed)
  const isQuestion = !isEmojiPraise && (trimmed.includes('?') || QUESTION_WORD_RE.test(trimmed))
  const norm = trimmed.toLowerCase()
  const repeats = !isEmojiPraise && norm.length >= 6
    ? recentLines.filter((l) => l.trim().toLowerCase() === norm).length
    : 0
  return { isQuestion, isSpam: repeats >= 2, isEmojiPraise }
}

const NAME_VARIANTS: Record<string, string[]> = {
  alexander: ['alex', 'xander', 'al'],
  elizabeth: ['liz', 'beth', 'eliza', 'lizzy'],
  katherine: ['kate', 'katie', 'kat', 'kathy'],
  michael: ['mike', 'mikey', 'mick'],
  nicholas: ['nick', 'nicky'],
  robert: ['rob', 'bob', 'bobby'],
  william: ['will', 'bill', 'liam', 'billy'],
  nguyen: ['ng'],
  christopher: ['chris', 'topher'],
  jonathan: ['jon', 'jonny'],
}

/** Suggest un-added short forms/variants for a recognized first name, omitting already hidden ones. (#141) */
export function suggestNameVariants(name: string, alreadyHidden: string[]): string[] {
  const key = name.trim().toLowerCase()
  const known = NAME_VARIANTS[key] ?? []
  const hiddenSet = new Set(alreadyHidden.map((s) => s.trim().toLowerCase()))
  return known.filter((v) => !hiddenSet.has(v.toLowerCase()))
}

// ---------------- Composer ----------------

/** Guard voice dictation startup with a cancellation token across async capability checks. (#115) */
export function createVoiceStarter(deps: {
  checkCapability: () => Promise<boolean>
  startMic: () => void
  onError: (reason: string) => void
}) {
  let token = 0
  let cancelled = false
  return {
    async start() {
      cancelled = false
      const myToken = ++token
      try {
        const ok = await deps.checkCapability()
        if (cancelled || myToken !== token) return false
        if (!ok) {
          deps.onError('unsupported')
          return false
        }
        deps.startMic()
        return true
      } catch {
        if (!cancelled && myToken === token) deps.onError('permission-denied')
        return false
      }
    },
    cancel() {
      cancelled = true
      token++
    },
  }
}

/** Allow naming the current venue inside itself while blocking foreign venue promos and protected terms. (#131) */
export function checkOutgoingChannelGate(
  text: string,
  opts: { currentVenue: string; foreignVenues: string[]; blockedTerms?: string[] },
): { ok: true } | { ok: false; blocked: string[] } {
  const lower = text.toLowerCase()
  const current = opts.currentVenue.trim().toLowerCase()
  const blocked: string[] = []
  for (const venue of opts.foreignVenues) {
    const v = venue.trim().toLowerCase()
    if (!v || v === current) continue
    if (lower.includes(v)) blocked.push(venue)
  }
  if (opts.blockedTerms?.length) {
    blocked.push(...matchesProtectedWord(text, opts.blockedTerms))
  }
  return blocked.length ? { ok: false, blocked } : { ok: true }
}

// ---------------- Inbox ----------------

/** Refuse silently reassigning an external chat ID already owned by another customer. (#324) */
export function checkThreadLink(
  existingOwnerId: string | null | undefined,
  targetCustomerId: string,
): { ok: true } | { ok: false; status: 409; reason: 'merge-first' } {
  if (existingOwnerId && existingOwnerId !== targetCustomerId) {
    return { ok: false, status: 409, reason: 'merge-first' }
  }
  return { ok: true }
}

/** Refuse polling when a named inbox reader is downgraded from admin or deactivated. (#346) */
export function checkInboxReaderScope(
  role: string,
  active: boolean,
): { ok: true } | { ok: false; reason: 'inactive' | 'not-admin' } {
  if (!active) return { ok: false, reason: 'inactive' }
  if (role !== 'admin') return { ok: false, reason: 'not-admin' }
  return { ok: true }
}

export interface WaitLedgerRow {
  senderId: string
  at: string
  messageCount: number
  waitMs: number
  tier: 'none' | '2m' | '15m' | '60m'
}

/** Build a privacy-safe waiting-time ledger row with zero message body text; escalate at 2/15/60 min. (#482) */
export function buildWaitLedgerRow(
  input: { senderId: string; at: string; messageCount: number; body?: unknown },
  nowMs: number,
): WaitLedgerRow {
  const waitMs = Math.max(0, nowMs - new Date(input.at).getTime())
  const tier: WaitLedgerRow['tier'] =
    waitMs >= 60 * 60_000 ? '60m' : waitMs >= 15 * 60_000 ? '15m' : waitMs >= 2 * 60_000 ? '2m' : 'none'
  return {
    senderId: input.senderId,
    at: input.at,
    messageCount: Math.max(1, Math.floor(input.messageCount)),
    waitMs,
    tier,
  }
}

// ---------------- Timeline feed ----------------

export type PriorityTag = 'repeat-vip' | 'first-big-buyer' | 'limited-offer'

const PRIORITY_RANK: Record<PriorityTag, number> = {
  'repeat-vip': 3,
  'first-big-buyer': 2,
  'limited-offer': 1,
}

/** Promote repeat VIPs, first-time big buyers, and limited offers above routine activity. (#138) */
export function rankActivityFeed<T extends { priorityTag?: PriorityTag; at: string }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => {
    const pa = a.priorityTag ? PRIORITY_RANK[a.priorityTag] : 0
    const pb = b.priorityTag ? PRIORITY_RANK[b.priorityTag] : 0
    if (pb !== pa) return pb - pa
    return new Date(b.at).getTime() - new Date(a.at).getTime()
  })
}
