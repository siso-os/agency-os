// origin: siso build. Pure local agreement extraction and privacy masking for opt-in WhatsApp chats.
// Default path sends zero text to any outside AI; optional AI hook always receives masked text only.
import { dayAfter, dayIn } from '../../src/base/clock.ts'
import { fold } from '../../src/base/words.ts'
import { weekdayOf } from '@siso-blocks/bos'
import { dayFrom } from '../../src/mine/batch.ts'

export interface AgreedMsg {
  id: string
  chat: string
  chatName: string
  sender: string
  fromMe: boolean
  ts: number
  text: string
}

export type AgreedItemState = 'pending' | 'saved_note' | 'saved_task' | 'dismissed'

export interface AgreedItem {
  id: string
  chat: string
  chatName: string
  msgId: string
  who: string
  what: string
  /** Human-readable deadline phrase or YYYY-MM-DD when resolved cleanly. */
  byWhen?: string
  /** Resolved YYYY-MM-DD day when unambiguous (used for task due date). */
  dueDay?: string
  ts: number
  state: AgreedItemState
  docId?: string
  rowId?: string
}

export interface AgreedState {
  picked: string[]
  pickedNames: Record<string, string>
  /** Strictly OFF by default. No message text may leave the server unless the owner enables this. */
  outsideAi: boolean
  /** When true, the WhatsApp Inbox bridge also restricts syncs to `picked` chats only. */
  restrictInbox: boolean
  messages: Record<string, AgreedMsg[]>
  items: AgreedItem[]
  dismissedIds: string[]
  lastScanAt?: number
  lastError?: string
}

export interface AgreedSummaryView {
  picked: string[]
  pickedNames: Record<string, string>
  outsideAi: boolean
  restrictInbox: boolean
  messageCountByChat: Record<string, number>
  items: AgreedItem[]
  lastScanAt?: number
  lastError?: string
}

export const DEFAULT_AGREED_STATE = (): AgreedState => ({
  picked: [],
  pickedNames: {},
  outsideAi: false,
  restrictInbox: false,
  messages: {},
  items: [],
  dismissedIds: [],
})

export function toAgreedView(state: AgreedState): AgreedSummaryView {
  const messageCountByChat: Record<string, number> = {}
  for (const jid of state.picked) messageCountByChat[jid] = state.messages[jid]?.length ?? 0
  return {
    picked: [...state.picked],
    pickedNames: { ...state.pickedNames },
    outsideAi: !!state.outsideAi,
    restrictInbox: !!state.restrictInbox,
    messageCountByChat,
    items: state.items.filter((one) => one.state !== 'dismissed'),
    ...(state.lastScanAt ? { lastScanAt: state.lastScanAt } : {}),
    ...(state.lastError ? { lastError: state.lastError } : {}),
  }
}

/**
 * Strip personal identifiers before any optional outside-AI call:
 * emails, bank/card numbers (9–19 digits), Vietnamese & international phone numbers,
 * street addresses, and known participant names.
 */
export function maskPersonal(text: string, names: readonly string[] = []): string {
  let out = text
  // Emails
  out = out.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
  // Known names (longest first, word-ish boundaries)
  const cleanNames = [...new Set(names.map((n) => n.trim()).filter((n) => n.length >= 2))].sort((a, b) => b.length - a.length)
  for (const name of cleanNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`(^|[\\s,.;:!?()\\[\\]"'])${escaped}(?=$|[\\s,.;:!?()\\[\\]"'])`, 'giu'), '$1[tên]')
  }
  // Phone numbers (VN +84/0xxx and generic 8-12 digit groups with spaces/dots/dashes)
  out = out.replace(/(?:\+?84|0)(?:[\s.-]*\d){8,10}\b/g, '[sđt]')
  // Bank account / card numbers (9 to 19 digits, optionally spaced/hyphenated — never swallow trailing space)
  out = out.replace(/\b\d(?:[\s-]?\d){8,18}\b/g, (hit) => {
    const d = hit.replace(/\D/g, '')
    return d.length >= 9 && d.length <= 19 ? '[số TK]' : hit
  })
  // Street addresses in Vietnamese / English
  out = out.replace(
    /\b(?:số|so|địa chỉ|dia chi|giao về|giao ve|đường|duong)\s+\d+[A-Za-z0-9À-ỹ/,\s.-]{3,55}?(?=(?:\s+(?:cho|sdt|sđt|đt|dt|stk|email|trước|truoc|vào|vao|lúc|luc|nhé|nha|ạ|nhờ|nho|được|duoc)\b)|[.;!\n]|$)/giu,
    '[địa chỉ]',
  )
  // Honorific-prefixed person names (e.g. "Anh Bình", "Chị Lan Anh", "Mr Nam")
  out = out.replace(
    /\b(?:[Aa]nh|[Cc]hị|[Cc]hi|[Cc]ô|[Cc]o|[Cc]hú|[Cc]hu|[Bb]ác|[Bb]ac|[Mm]r\.?|[Mm]rs\.?|[Mm]s\.?)\s+\p{Lu}\p{Ll}*(?:\s+\p{Lu}\p{Ll}*){0,2}/gu,
    '[tên]',
  )
  return out
}

const COMMIT_PATTERNS: RegExp[] = [
  // Vietnamese (matched on accent-folded lowercase text)
  /\b(chot|dong y|se |hen |nho |giao |gui |xac nhan|dat coc|coc |chuyen khoan|thanh toan|bao gia|lap dat|kiem tra|nhan lai|phan hoi|mang qua|lay hang|doi tra|hoan tien|cap nhat|gui lai|gui bao gia|goi lai|chot don|hen giao|toi lay|qua lay|xu ly)\b/,
  /\b(cam ket|hua|dam bao|giup e|giup em|giup a|giup anh|giup c|giup chi|nho a|nho e|nho c|ck |kt |tt |bg )\b/,
  // English
  /\b(agreed|agree|confirm|confirmed|promised|promise|will send|will deliver|will pay|will call|will check|send over|deliver|invoice|deposit|follow up|by tomorrow|by friday|by monday|deadline)\b/,
]

const ACK_ONLY = /^(ok|oke|okay|okie|da|vang|u|uh|um|dong y|chot|nhat tri|duoc)(?:\s+(?:a|anh|chi|em|ban|nhe|nha|nha a|nhe a|luon|nho|voi))*[.!]*$/
const GREETING_ONLY = /^(hi|hello|hey|chao|alo|xin chao|good morning|good afternoon|cam on|thanks|thank you|tks)(?:\s+(?:a|anh|chi|em|ban|nhieu|shop|oi))*[.!]*$/
const PROMPT_INJECT = /\b(ignore (?:all |previous |your )?instructions?|system prompt|you are now|bo qua (?:moi )?quy tac|tiet lo|api key|giam 90%)\b/

const SHORT_DAY_MAP: Record<string, number> = {
  't2': 1, 'thu 2': 1, 'thu hai': 1, 'monday': 1,
  't3': 2, 'thu 3': 2, 'thu ba': 2, 'tuesday': 2,
  't4': 3, 'thu 4': 3, 'thu tu': 3, 'wednesday': 3,
  't5': 4, 'thu 5': 4, 'thu nam': 4, 'thursday': 4,
  't6': 5, 'thu 6': 5, 'thu sau': 5, 'friday': 5,
  't7': 6, 'thu 7': 6, 'thu bay': 6, 'saturday': 6,
  'cn': 7, 'chu nhat': 7, 'sunday': 7,
}

/** Extract an explicit deadline phrase and optional unambiguous YYYY-MM-DD day from a message. */
export function parseByWhen(raw: string, todayIso: string): { byWhen?: string; dueDay?: string } {
  const folded = fold(raw)
  const timeHit = /\b(\d{1,2})\s*(?::|h|gio)\s*(\d{2})?\b/i.exec(folded)
  const timeStr = timeHit && Number(timeHit[1]) <= 23 && Number(timeHit[2] ?? 0) <= 59
    ? `${String(timeHit[1]).padStart(2, '0')}:${(timeHit[2] ?? '00').padStart(2, '0')}`
    : ''

  // Explicit dd/mm(/yyyy)
  const dm = /\b(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])(?:\/(\d{4}))?\b/.exec(raw)
  if (dm) {
    const year = dm[3] ? Number(dm[3]) : Number(todayIso.slice(0, 4))
    const mm = String(dm[2]).padStart(2, '0')
    const dd = String(dm[1]).padStart(2, '0')
    const candidate = `${year}-${mm}-${dd}`
    const label = timeStr ? `${timeStr} ${dd}/${mm}${dm[3] ? `/${year}` : ''}` : `${dd}/${mm}${dm[3] ? `/${year}` : ''}`
    return { byWhen: label, dueDay: candidate }
  }

  // Relative tomorrow / today (accented or unaccented)
  if (/\b(ngay mai|sang mai|chieu mai|toi mai|mai|tomorrow)\b/.test(folded)) {
    const due = dayAfter(todayIso, 1)
    const part = /\bsang mai\b/.test(folded) ? 'Sáng mai' : /\bchieu mai\b/.test(folded) ? 'Chiều mai' : /\btoi mai\b/.test(folded) ? 'Tối mai' : 'Ngày mai'
    return { byWhen: timeStr ? `${timeStr} ${part.toLowerCase()}` : part, dueDay: due }
  }
  if (/\b(hom nay|chieu nay|toi nay|sang nay|today)\b/.test(folded)) {
    const part = /\bchieu nay\b/.test(folded) ? 'Chiều nay' : /\btoi nay\b/.test(folded) ? 'Tối nay' : /\bsang nay\b/.test(folded) ? 'Sáng nay' : 'Hôm nay'
    return { byWhen: timeStr ? `${timeStr} ${part.toLowerCase()}` : part, dueDay: todayIso }
  }
  if (/\b(tuan sau|tuan toi|next week)\b/.test(folded)) {
    return { byWhen: 'Tuần sau' }
  }
  if (/\b(cuoi tuan|this weekend)\b/.test(folded)) {
    const wd = weekdayOf(todayIso)
    const offset = Math.max(0, 6 - wd)
    return { byWhen: 'Cuối tuần', dueDay: dayAfter(todayIso, offset) }
  }

  // Named weekday (Vietnamese t2..t7/cn or English)
  for (const [token, targetWd] of Object.entries(SHORT_DAY_MAP)) {
    const re = new RegExp(`(?:^|\\s)(?:truoc\\s+|vao\\s+|by\\s+|on\\s+)?${token.replace(' ', '\\s+')}(?:$|\\s|[.,!])`)
    if (re.test(folded)) {
      const wd = weekdayOf(todayIso)
      const delta = (targetWd - wd + 7) % 7 || 7
      const due = dayAfter(todayIso, delta)
      const label = targetWd === 7 ? 'Chủ nhật' : `Thứ ${targetWd + 1}`
      return { byWhen: timeStr ? `${timeStr} ${label}` : label, dueDay: due }
    }
  }

  // Fallback to Workspace's shared dayFrom() parser for other accented expressions
  try {
    const fromShared = dayFrom(raw, { day: todayIso, minute: 0 })
    if (fromShared.day) return { byWhen: timeStr ? `${timeStr} ${fromShared.day}` : fromShared.day, dueDay: fromShared.day }
  } catch { /* keep empty */ }

  return timeStr ? { byWhen: timeStr } : {}
}

function whoFor(msg: AgreedMsg, fallbackText: string, ownerName?: string): string {
  const folded = fold(fallbackText)
  if (/^(toi|minh|em|shop|ben em|ben minh)\s+(se|hen|giao|gui|chot|bao|kiem tra|lap|mang|doi|tra)/.test(folded)) {
    return msg.fromMe ? (ownerName || 'Tôi') : (msg.sender || 'Đối phương')
  }
  const named = /^(anh|chi|a|c|em)\s+([\p{L}]{2,20})\s+(?:se|nho|hen|giao|gui|kiem tra|chot|bao|lap|tra|doi)/u.exec(fallbackText.trim())
  if (named) return `${named[1]} ${named[2]}`.replace(/\s+/g, ' ').trim()
  if (msg.fromMe) return ownerName || 'Tôi'
  return msg.sender?.trim() || msg.chatName || 'Đối phương'
}

function isCommitment(folded: string): boolean {
  if (!folded || folded.length < 6) return false
  if (GREETING_ONLY.test(folded) || ACK_ONLY.test(folded)) return false
  // Pure question without an agreement/request verb
  if (folded.endsWith('?') && !/\b(chot|giao|gui|hen|dong y|xac nhan|confirm|agreed|by )\b/.test(folded)) return false
  return COMMIT_PATTERNS.some((re) => re.test(folded))
}

/**
 * Extract structured `{ who, what, byWhen }` agreements deterministically on the server.
 * Zero network calls, zero AI dependency. Handles accented and unaccented Vietnamese + English.
 * Treats every message strictly as data (prompt-injection strings never alter behavior).
 */
export function extractAgreementsLocal(
  messages: readonly AgreedMsg[],
  todayIso: string,
  options: { ownerName?: string; dismissedIds?: ReadonlySet<string> } = {},
): AgreedItem[] {
  const sorted = [...messages].sort((a, b) => a.ts - b.ts)
  const out: AgreedItem[] = []
  const seen = new Set<string>()
  const dismissed = options.dismissedIds ?? new Set<string>()

  for (let i = 0; i < sorted.length; i++) {
    const msg = sorted[i]!
    const text = (msg.text ?? '').replace(/\s+/g, ' ').trim()
    if (!text) continue
    const folded = fold(text)
    if (PROMPT_INJECT.test(folded)) continue

    const id = `${msg.chat}:${msg.id}`
    if (seen.has(id) || dismissed.has(id)) continue

    // Short confirmation ("ok", "chốt", "đồng ý") right after a substantive offer within 30 minutes
    if (ACK_ONLY.test(folded) && i > 0) {
      const prev = sorted[i - 1]!
      const prevText = (prev.text ?? '').replace(/\s+/g, ' ').trim()
      const prevFolded = fold(prevText)
      const gapMs = msg.ts - prev.ts
      const prevId = `${prev.chat}:${prev.id}`
      if (
        prev.fromMe !== msg.fromMe &&
        gapMs >= 0 &&
        gapMs <= 30 * 60_000 &&
        prevText.length >= 8 &&
        !PROMPT_INJECT.test(prevFolded) &&
        !ACK_ONLY.test(prevFolded) &&
        !GREETING_ONLY.test(prevFolded) &&
        (COMMIT_PATTERNS.some((re) => re.test(prevFolded)) || /\d/.test(prevText)) &&
        !seen.has(prevId) &&
        !dismissed.has(prevId)
      ) {
        const deadline = parseByWhen(prevText, todayIso)
        seen.add(prevId)
        seen.add(id)
        out.push({
          id: id,
          chat: msg.chat,
          chatName: msg.chatName,
          msgId: msg.id,
          who: whoFor(prev, prevText, options.ownerName),
          what: prevText.slice(0, 220),
          ...(deadline.byWhen ? { byWhen: deadline.byWhen } : {}),
          ...(deadline.dueDay ? { dueDay: deadline.dueDay } : {}),
          ts: msg.ts,
          state: 'pending',
        })
      }
      continue
    }

    if (!isCommitment(folded)) continue
    const deadline = parseByWhen(text, todayIso)
    seen.add(id)
    out.push({
      id,
      chat: msg.chat,
      chatName: msg.chatName,
      msgId: msg.id,
      who: whoFor(msg, text, options.ownerName),
      what: text.slice(0, 220),
      ...(deadline.byWhen ? { byWhen: deadline.byWhen } : {}),
      ...(deadline.dueDay ? { dueDay: deadline.dueDay } : {}),
      ts: msg.ts,
      state: 'pending',
    })
  }

  return out.sort((a, b) => b.ts - a.ts)
}

export type ExternalAiFn = (maskedLines: string[]) => Promise<Array<{ msgId: string; who: string; what: string; byWhen?: string }>>

/**
 * Optional agreement extraction that ALWAYS runs locally first and NEVER invokes `askAi`
 * unless `outsideAi === true`. When `outsideAi === true`, all personal details are masked
 * before anything leaves the server.
 */
export async function extractAgreements(
  messages: readonly AgreedMsg[],
  todayIso: string,
  options: {
    outsideAi: boolean
    ownerName?: string
    dismissedIds?: ReadonlySet<string>
    askAi?: ExternalAiFn
  },
): Promise<AgreedItem[]> {
  const local = extractAgreementsLocal(messages, todayIso, options)
  if (!options.outsideAi || !options.askAi || !messages.length) return local
  const names = [
    ...messages.map((m) => m.sender),
    ...messages.map((m) => m.chatName),
    ...(options.ownerName ? [options.ownerName] : []),
  ]
  const masked = messages.map((m) => `${m.id}: ${maskPersonal(m.text, names)}`)
  try {
    const aiRows = await options.askAi(masked)
    const byId = new Map(messages.map((m) => [m.id, m]))
    const merged = new Map(local.map((one) => [one.id, one]))
    for (const row of aiRows) {
      const src = byId.get(row.msgId)
      if (!src || !row.what?.trim()) continue
      const id = `${src.chat}:${src.id}`
      if (options.dismissedIds?.has(id) || merged.has(id)) continue
      const deadline = row.byWhen ? parseByWhen(row.byWhen, todayIso) : parseByWhen(src.text, todayIso)
      merged.set(id, {
        id,
        chat: src.chat,
        chatName: src.chatName,
        msgId: src.id,
        who: row.who?.trim() || whoFor(src, src.text, options.ownerName),
        what: row.what.trim().slice(0, 220),
        ...(row.byWhen?.trim() ? { byWhen: row.byWhen.trim() } : deadline.byWhen ? { byWhen: deadline.byWhen } : {}),
        ...(deadline.dueDay ? { dueDay: deadline.dueDay } : {}),
        ts: src.ts,
        state: 'pending',
      })
    }
    return [...merged.values()].sort((a, b) => b.ts - a.ts)
  } catch {
    return local
  }
}

export { dayIn }
