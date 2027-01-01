// origin: siso build. Privacy filter for customer-inbox AI drafts: masks names, phones, addresses, bank numbers,
// cards, IDs, emails, and secrets before any text can leave the shop's own database. Pure, zero external deps.
// Pattern-masking approach inspired by Philter (Apache-2.0).

import type { House } from '../base/model.ts'

export type MaskKind = 'secret' | 'email' | 'card' | 'bank' | 'id' | 'phone' | 'address' | 'name'
export type MaskCounts = Record<MaskKind, number>

export interface MaskedResult {
  masked: string
  counts: MaskCounts
}

/** Owner switch for allowing masked text to be sent to an outside AI model. Strictly off by default. */
export const isOutsideAiAllowed = (house: Pick<House, 'inboxAi'> | undefined): boolean =>
  house?.inboxAi?.outsideAi === true

const luhn = (digits: string): boolean => {
  if (digits.length < 13 || digits.length > 19) return false
  let sum = 0
  let double = false
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48
    if (double) { n *= 2; if (n > 9) n -= 9 }
    sum += n
    double = !double
  }
  return sum % 10 === 0
}

const GENERIC_NAMES = new Set([
  'khach', 'khách', 'visitor', 'customer', 'guest', 'shop', 'admin', 'staff',
  'owner', 'chu', 'chủ', 'nhan vien', 'nhân viên', 'moi', 'mới', 'looking',
  'asking', 'calling', 'writing', 'ordering', 'muon', 'muốn', 'can', 'cần',
  'hoi', 'hỏi', 'tim', 'tìm', 'dat', 'đặt', 'mua', 'o', 'ở', 'dang', 'đang',
])

const esc = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const SECRET_RE = /(?<![\p{L}\p{N}])(mật\s*khẩu|mat\s*khau|password|passwd|passcode|otp|mã\s*xác\s*thực|ma\s*xac\s*thuc|mã\s*pin|ma\s*pin|pin|cvv|cvc)\s*([:=\-]?\s*)([^\s,;]{3,32})/giu
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi
const CARD_RE = /(?<!\d)(?:\d[\s-]?){13,19}(?!\d)/g
const BANK_LABEL_RE = /(?<![\p{L}\p{N}])(stk|số\s*tài\s*khoản|so\s*tai\s*khoan|số\s*tk|so\s*tk|tài\s*khoản|tai\s*khoan|tk\s*ngân\s*hàng|tk\s*ngan\s*hang|ngân\s*hàng|ngan\s*hang|tk|bank(?:\s+account)?|account(?:\s+(?:no|num|number))?|acct|iban|vietcombank|vcb|techcombank|tcb|mbbank|mb\s*bank|mb|acb|bidv|agribank|vpbank|tpbank|sacombank|vietinbank|hdbank|shb|vib|msb|ocb)(?![\p{L}\p{N}])(\s*(?:[:=\-#]|\bla\b|\blà\b)?\s*)([A-Z]{2}\d{2}[A-Z0-9\s-]{8,28}|\d[\d\s.-]{5,21}\d)/giu
const ID_LABEL_RE = /(?<![\p{L}\p{N}])(cccd|cmnd|căn\s*cước|can\s*cuoc|chứng\s*minh|chung\s*minh|hộ\s*chiếu|ho\s*chieu|passport|id\s*(?:no|number|card)?)(?![\p{L}\p{N}])(\s*[:=\-#]?\s*)([A-Z]?\d[\d\s-]{6,15}\d)/giu
const VN_CCCD_RE = /(?<!\d)0\d{11}(?!\d)/g
const PHONE_RE = /(?<!\d)(?:\+\d{1,3}[\s.-]?(?:\(0\)[\s.-]?)?\d(?:[\s.-]?\d){7,12}|0(?:\d[\s.-]?){8,10}\d)(?!\d)/g
const ADDR_LABEL_RE = /(?<![\p{L}\p{N}])(địa\s*chỉ|dia\s*chi|đ\/c|d\/c|dc|giao\s+(?:đến|tới|về|cho|den|toi|ve)|ship\s+(?:đến|tới|về|den|toi|ve|to)|deliver(?:y)?\s+to|address)\s*[:=\-]?\s+([^\n;|]{4,140}?)(?=\s*(?:[,.;-]?\s*(?:sđt|sdt|đt|dt|phone|tel|email|tên|ten|name|ghi\s*chú|ghi\s*chu|note)(?![\p{L}\p{N}])|[;\n|]|$))/giu
const VN_STREET_RE = /(?:^|[\s,(])((?:số|so)?\s*\d+[a-z]?(?:\/\d+[a-z]?)*\s+(?:đường|duong|phố|pho|ngõ|ngo|ngách|ngach|hẻm|hem|tổ|to|khu)\s+[^\n;]{2,80}?)(?=\s*(?:[;\n]|(?:sđt|sdt|phone|tel|email)(?![\p{L}\p{N}])|$))/giu
const VN_WARD_RE = /(?:^|[\s,(])([^\n,;]{0,40}\d[^\n,;]{0,40}(?<![\p{L}\p{N}])(?:phường|phuong|quận|quan|huyện|huyen|thành\s*phố|thanh\s*pho|tp\.?\s*hcm|tphcm|q\.?\s*\d{1,2}|p\.?\s*\d{1,2})(?![\p{L}\p{N}])[^\n;]{0,50}?)(?=\s*(?:[;\n]|(?:sđt|sdt|phone|tel|email)(?![\p{L}\p{N}])|$))/giu
const EN_STREET_RE = /\b\d+[a-z]?\s+[a-z][a-z'’-]{1,30}(?:\s+[a-z][a-z'’-]{1,30}){0,3}\s+(?:street|st|road|rd|lane|ln|avenue|ave|drive|dr|square|sq|close|court|ct|place|pl|way|boulevard|blvd)\b(?:,\s*[a-z][a-z\s'’-]{1,30})?/gi
const SELF_NAME_LABEL_RE = /(?<![\p{L}\p{N}])(họ\s*và\s*tên|ho\s*va\s*ten|họ\s*tên|ho\s*ten|tên\s+(?:mình|em|tôi|anh|chị|khách)\s+là|ten\s+(?:minh|em|toi|anh|chi|khach)\s+la|tên\s+là|ten\s+la|người\s+nhận|nguoi\s+nhan|my\s+name\s+is|my\s+name's|name\s+is|full\s+name|receiver|recipient|tên|name)\s*[:=\-]?\s+([\p{L}][\p{L}'’.-]+(?:\s+[\p{L}][\p{L}'’.-]+){0,3})/giu
const SELF_NAME_AM_RE = /(?:^|[\s,.!;(])(I'm|I am|mình là|em là|tôi là|minh la|toi la|em la)\s+(\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){0,3})(?=\s*(?:[,.!;)]|$|\s+(?:ở|o|và|va|nhé|nhe|ạ|a|cần|can|muốn|muon|mua|đặt|dat|from|and|here|at)\b))/gu

const STOP_AFTER_NAME = /\s+(?:và|va|ở|o|nhé|nhe|nha|ạ|a|sđt|sdt|đt|dt|địa|dia|dc|đ\/c|phone|tel|email|and|from|here|at|to|please|pls|cần|can|muốn|muon|đặt|dat|mua|cho|hỏi|hoi)(?:\s.*)?$/iu

/** Masks personal and sensitive data in free text before it leaves to any external AI. */
export function maskForAi(text: string, opts: { knownNames?: readonly string[] } = {}): MaskedResult {
  const counts: MaskCounts = { secret: 0, email: 0, card: 0, bank: 0, id: 0, phone: 0, address: 0, name: 0 }
  if (!text) return { masked: '', counts }

  let out = text.replace(/[⟦⟧]/g, '')

  out = out.replace(SECRET_RE, (_, label: string, sep: string) => {
    counts.secret += 1
    return `${label}${sep}[MÃ]`
  })

  out = out.replace(EMAIL_RE, () => {
    counts.email += 1
    return '[EMAIL]'
  })

  out = out.replace(CARD_RE, (match) => {
    const digits = match.replace(/\D/g, '')
    if (!luhn(digits)) return match
    counts.card += 1
    return '[THẺ]'
  })

  out = out.replace(BANK_LABEL_RE, (match, label: string, sep: string, acct: string) => {
    const raw = acct.replace(/\D/g, '')
    if (raw.length < 6) return match
    counts.bank += 1
    return `${label}${sep}[STK]`
  })

  out = out.replace(ID_LABEL_RE, (_, label: string, sep: string) => {
    counts.id += 1
    return `${label}${sep}[MÃ]`
  })

  out = out.replace(VN_CCCD_RE, () => {
    counts.id += 1
    return '[MÃ]'
  })

  out = out.replace(PHONE_RE, (match) => {
    const digits = match.replace(/\D/g, '')
    if (digits.length < 9 || digits.length > 15) return match
    counts.phone += 1
    return '[SĐT]'
  })

  out = out.replace(ADDR_LABEL_RE, (match, label: string, value: string) => {
    // Only mask when value looks like a place/address (contains a digit, comma, or place word).
    if (!/\d|,|\b(?:đường|duong|phố|pho|phường|phuong|quận|quan|huyện|huyen|tp|hcm|hà nội|ha noi|đà nẵng|da nang|street|st|road|rd|lane|ave)\b/i.test(value)) {
      return match
    }
    counts.address += 1
    return `${label}: [ĐỊA CHỈ]`
  })

  out = out.replace(VN_STREET_RE, (match, addr: string) => {
    counts.address += 1
    return match.slice(0, match.length - addr.length) + '[ĐỊA CHỈ]'
  })

  out = out.replace(VN_WARD_RE, (match, addr: string) => {
    if (addr.includes('[ĐỊA CHỈ]')) return match
    counts.address += 1
    return match.slice(0, match.length - addr.length) + '[ĐỊA CHỈ]'
  })

  out = out.replace(EN_STREET_RE, () => {
    counts.address += 1
    return '[ĐỊA CHỈ]'
  })

  // Mask self-introduced names.
  out = out.replace(SELF_NAME_LABEL_RE, (match, label: string, rawName: string) => {
    const cleaned = rawName.replace(STOP_AFTER_NAME, '').trim()
    const key = cleaned.toLowerCase()
    if (cleaned.length < 2 || cleaned.startsWith('[') || GENERIC_NAMES.has(key) || GENERIC_NAMES.has(cleaned.split(/\s+/)[0]!.toLowerCase())) {
      return match
    }
    counts.name += 1
    const rest = rawName.slice(cleaned.length)
    return `${label} [TÊN]${rest}`
  })

  out = out.replace(SELF_NAME_AM_RE, (match, intro: string, rawName: string) => {
    const cleaned = rawName.replace(STOP_AFTER_NAME, '').trim()
    const key = cleaned.toLowerCase()
    if (cleaned.length < 2 || cleaned.startsWith('[') || GENERIC_NAMES.has(key)) return match
    counts.name += 1
    const lead = match.slice(0, match.indexOf(intro))
    const rest = rawName.slice(cleaned.length)
    return `${lead}${intro} [TÊN]${rest}`
  })

  // Mask known names (customer profile, staff names) longest-first.
  const names = [...new Set((opts.knownNames ?? []).map((one) => one.trim()).filter((one) => {
    if (one.length < 2) return false
    if (/^\+?\d[\d\s.-]*$/.test(one)) return false
    return !GENERIC_NAMES.has(one.toLowerCase())
  }))].sort((a, z) => z.length - a.length)

  for (const name of names) {
    // Only mask full names or single names with >= 3 letters to avoid corrupting short common words.
    if (!/\s/.test(name) && name.length < 3) continue
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(name)}(?![\\p{L}\\p{N}])`, 'giu')
    out = out.replace(re, () => {
      counts.name += 1
      return '[TÊN]'
    })
  }

  return { masked: out, counts }
}
