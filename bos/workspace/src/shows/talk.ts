// origin: siso build. Pure engine for talk beside the live picture: unified multi-place stream, 5-second gift+chat merge,
// repeated-giver xN streaks, burst folding (>18 msgs/10s keeps newest 12 without losing any), spam/prompt-injection guard,
// house blocked-word masking (accounting preserved), and bounded LRU live translation queue.
import type { ShowTalkItem } from '../base/model.ts'

export const MERGE_WINDOW_MS = 5_000
export const BURST_WINDOW_MS = 10_000
export const BURST_LIMIT = 18
export const BURST_KEEP = 12
export const TRANSLATION_BATCH_SIZE = 20
export const TRANSLATION_CACHE_MAX = 500
export const TRANSLATION_BACKOFF_MS = 30_000

const COMMAND_PATTERNS: RegExp[] = [
  /\bignore\s+(?:all\s+|any\s+)?(?:previous|prior|above)\s+instructions?\b/i,
  /\bsystem\s*:/i,
  /\b(?:developer|assistant)\s*prompt\b/i,
  /^\s*\/(?:run|exec|admin|sudo|reset|grant|pay|send)\b/i,
  /\bforget\s+(?:your|all)\s+rules?\b/i,
  /\bact\s+as\s+(?:an?\s+)?(?:admin|owner|system)\b/i,
]

const SPAM_PATTERNS: RegExp[] = [
  /(https?:\/\/\S+.*){2,}/i,
  /(.)\1{9,}/,
  /(?:\b(?:free\s+crypto|dm\s+for\s+promo|buy\s+followers|click\s+my\s+bio)\b)/i,
]

const isEmojiOnly = (text: string): boolean => {
  const clean = text.trim()
  if (!clean) return false
  return /^[\p{Extended_Pictographic}\p{Emoji_Presentation}\s\u200d\ufe0f]+$/u.test(clean)
}

export interface GuardResult {
  text: string
  held: boolean
  why?: 'spam' | 'command' | 'blocked'
  masked: boolean
}

export function guardTalkText(raw: string | undefined, blockedWords: readonly string[] = []): GuardResult {
  if (!raw || !raw.trim()) return { text: '', held: false, masked: false }
  const text = raw.trim()
  if (isEmojiOnly(text)) return { text, held: false, masked: false }

  for (const re of COMMAND_PATTERNS) {
    if (re.test(text)) return { text, held: true, why: 'command', masked: false }
  }
  for (const re of SPAM_PATTERNS) {
    if (re.test(text)) return { text, held: true, why: 'spam', masked: false }
  }

  let maskedText = text
  let masked = false
  for (const word of blockedWords) {
    const clean = word.trim()
    if (!clean) continue
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`\\b${escaped}\\b`, 'gi')
    if (re.test(maskedText)) {
      maskedText = maskedText.replace(re, '•••')
      masked = true
    }
  }
  return { text: maskedText, held: false, ...(masked ? { why: 'blocked' as const } : {}), masked }
}

export interface TalkRow {
  id: string
  at: number
  who: string
  place?: string
  kind: 'chat' | 'gift' | 'join'
  text?: string
  translated?: string
  amount: number
  count: number
  returning: boolean
  masked: boolean
  mergedFrom: number
}

export interface FoldedTalk {
  rows: TalkRow[]
  foldedCount: number
  foldedItems: ShowTalkItem[]
  heldItems: (ShowTalkItem & { why: 'spam' | 'command' | 'blocked' })[]
  totalGiftCents: number
}

/** Merge multi-place talk into one calm stream: 5s gift+chat join, xN repeat giver streaks, >18/10s folding with zero loss. */
export function foldTalkStream(items: readonly ShowTalkItem[], blockedWords: readonly string[] = [], now?: number): FoldedTalk {
  const sorted = [...items].sort((a, z) => a.at - z.at)
  const visible: TalkRow[] = []
  const heldItems: (ShowTalkItem & { why: 'spam' | 'command' | 'blocked' })[] = []
  let totalGiftCents = 0

  for (const item of sorted) {
    const isGift = item.kind === 'gift' || (item.amount !== undefined && item.amount > 0)
    if (isGift) totalGiftCents += Math.round(item.amount ?? 0)

    const guard = guardTalkText(item.text, blockedWords)
    if (item.held || guard.held) {
      heldItems.push({ ...item, why: item.why ?? guard.why ?? 'spam' })
      continue
    }

    const rowKind: TalkRow['kind'] = isGift ? 'gift' : (item.kind ?? 'chat')
    const prev = visible.at(-1)

    // Same giver gifting again consecutively counts up instead of adding a new line.
    if (isGift && prev && prev.kind === 'gift' && prev.who.toLowerCase() === item.who.toLowerCase()) {
      prev.amount += Math.round(item.amount ?? 0)
      prev.count += 1
      prev.at = item.at
      if (guard.text) prev.text = guard.text
      if (item.translated) prev.translated = item.translated
      if (item.returning) prev.returning = true
      if (guard.masked) prev.masked = true
      prev.mergedFrom += 1
      continue
    }

    // A gift joins words written by the same giver within 5 seconds of it (either order).
    if (prev && prev.who.toLowerCase() === item.who.toLowerCase() && Math.abs(item.at - prev.at) <= MERGE_WINDOW_MS) {
      if (isGift && prev.kind === 'chat') {
        prev.kind = 'gift'
        prev.amount += Math.round(item.amount ?? 0)
        prev.count = Math.max(1, prev.count)
        prev.at = item.at
        if (guard.text) prev.text = prev.text ? `${prev.text} ${guard.text}` : guard.text
        if (item.returning) prev.returning = true
        if (guard.masked) prev.masked = true
        prev.mergedFrom += 1
        continue
      }
      if (!isGift && prev.kind === 'gift' && guard.text) {
        prev.text = prev.text ? `${prev.text} ${guard.text}` : guard.text
        prev.at = item.at
        if (item.translated) prev.translated = item.translated
        if (guard.masked) prev.masked = true
        prev.mergedFrom += 1
        continue
      }
    }

    visible.push({
      id: item.id,
      at: item.at,
      who: item.who,
      ...(item.place ? { place: item.place } : {}),
      kind: rowKind,
      ...(guard.text ? { text: guard.text } : {}),
      ...(item.translated ? { translated: item.translated } : {}),
      amount: Math.round(item.amount ?? 0),
      count: isGift ? 1 : 0,
      returning: !!item.returning,
      masked: guard.masked,
      mergedFrom: 1,
    })
  }

  // Burst condensation: >18 messages inside 10s keeps the newest 12 expanded and folds the older ones (none lost).
  const refNow = now ?? (visible.at(-1)?.at ?? 0)
  const inBurst = visible.filter((row) => refNow - row.at <= BURST_WINDOW_MS)
  if (inBurst.length > BURST_LIMIT && visible.length > BURST_KEEP) {
    const cut = visible.length - BURST_KEEP
    const foldedRows = visible.slice(0, cut)
    const foldedIds = new Set(foldedRows.map((one) => one.id))
    return {
      rows: visible.slice(cut),
      foldedCount: foldedRows.reduce((sum, one) => sum + one.mergedFrom, 0),
      foldedItems: sorted.filter((one) => foldedIds.has(one.id)),
      heldItems,
      totalGiftCents,
    }
  }

  return { rows: visible, foldedCount: 0, foldedItems: [], heldItems, totalGiftCents }
}

/** Bounded live translation client: max 1 in-flight batch/s, 20 lines/batch, 500-entry LRU cache (nulls cached), 30s backoff. */
export interface TranslationFetcher {
  (lines: string[], targetLang: string): Promise<{ status: number; translations?: (string | null)[] }>
}
export function createTranslationQueue(fetcher: TranslationFetcher) {
  const cache = new Map<string, string | null>()
  let inFlight = false
  let lastRunAt = 0
  let backoffUntil = 0

  const keyOf = (lang: string, line: string) => `${lang}\n${line}`
  const remember = (key: string, value: string | null) => {
    if (cache.has(key)) cache.delete(key)
    cache.set(key, value)
    if (cache.size > TRANSLATION_CACHE_MAX) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
  }

  return {
    peek(line: string, lang: string): string | null | undefined {
      const key = keyOf(lang, line)
      return cache.has(key) ? cache.get(key) : undefined
    },
    async translate(lines: string[], lang: string, now = Date.now()): Promise<Map<string, string | null>> {
      const out = new Map<string, string | null>()
      const pending: string[] = []
      for (const line of lines) {
        const key = keyOf(lang, line)
        if (cache.has(key)) out.set(line, cache.get(key)!)
        else if (!pending.includes(line)) pending.push(line)
      }
      if (!pending.length || inFlight || now < backoffUntil || now - lastRunAt < 1000) return out
      const batch = pending.slice(0, TRANSLATION_BATCH_SIZE)
      inFlight = true
      lastRunAt = now
      try {
        const res = await fetcher(batch, lang)
        if (res.status === 429 || res.status === 503) {
          backoffUntil = now + TRANSLATION_BACKOFF_MS
          return out
        }
        if (res.status >= 200 && res.status < 300 && res.translations) {
          for (let i = 0; i < batch.length; i += 1) {
            const val = res.translations[i] ?? null
            remember(keyOf(lang, batch[i]!), val)
            out.set(batch[i]!, val)
          }
        }
      } finally {
        inFlight = false
      }
      return out
    },
    get cacheSize() { return cache.size },
    get backoffUntil() { return backoffUntil },
  }
}
