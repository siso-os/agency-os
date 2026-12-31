// Pure SSRF-safe URL validator and deterministic HTML metadata brand, WCAG AA
// contrast, locale, currency, and industry extractor. Never performs network I/O.

import {
  BUSINESS_INDUSTRIES,
  DEFAULT_MIN_CONTRAST_RATIO,
  DEFAULT_SURFACE_HEX,
  DemoSandboxError,
  MAX_HTML_SCAN_BYTES,
  MAX_URL_LENGTH,
  isValidCurrency,
  type BrandIntakeOptions,
  type BrandIntakeResult,
  type BrandProfile,
  type BusinessIndustry,
  type ContrastAdjustment,
  type RefusedUrl,
  type SandboxCurrency,
  type SandboxLocale,
  type UrlRefusalCode,
  type UrlValidationResult,
  type ValidatedUrl,
} from './model.ts'

const SCHEME_PREFIX_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*):/
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/
const DNS_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const TLD_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

const BLOCKED_EXACT_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  'instance-data.ec2.internal',
])

const BLOCKED_INTERNAL_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.home.arpa',
  '.corp',
  '.lan',
  '.home',
  '.intranet',
] as const

const INDUSTRY_DEFAULT_COLORS: Readonly<Record<BusinessIndustry, string>> = {
  retail_shop: '#B45309',
  clinic: '#0F766E',
  hospitality: '#9A3412',
  agency: '#4338CA',
  services: '#1D4ED8',
}

const INDUSTRY_DEFAULT_TAGLINES: Readonly<Record<SandboxLocale, Readonly<Record<BusinessIndustry, string>>>> = {
  en: {
    retail_shop: 'Curated goods, inventory, and omnichannel point-of-sale workspace.',
    clinic: 'Patient scheduling, treatment notes, and billing in one workspace.',
    hospitality: 'Reservations, menu operations, and guest service ledger.',
    agency: 'Client projects, retainers, deliverables, and margin tracking.',
    services: 'Bookings, field jobs, invoicing, and repeat customer care.',
  },
  vi: {
    retail_shop: 'Quản lý sản phẩm, tồn kho và bán hàng đa kênh trong một không gian.',
    clinic: 'Lịch hẹn, hồ sơ chăm sóc và thanh toán tập trung tại một nơi.',
    hospitality: 'Đặt bàn, vận hành thực đơn và sổ doanh thu dịch vụ.',
    agency: 'Quản lý dự án khách hàng, gói dịch vụ và biên lợi nhuận.',
    services: 'Đặt lịch, điều phối công việc, hoá đơn và chăm sóc khách hàng.',
  },
}

const INDUSTRY_KEYWORDS: Readonly<Record<BusinessIndustry, readonly string[]>> = {
  retail_shop: [
    'shop',
    'store',
    'boutique',
    'ecommerce',
    'e-commerce',
    'catalog',
    'catalogue',
    'checkout',
    'add to cart',
    'shopping cart',
    'apparel',
    'sneakers',
    'fashion',
    'merchandise',
    'retail',
    'cửa hàng',
    'giỏ hàng',
    'sản phẩm',
    'mua ngay',
    'thời trang',
    'bán lẻ',
  ],
  clinic: [
    'clinic',
    'dental',
    'dentist',
    'medical',
    'healthcare',
    'doctor',
    'patient',
    'patients',
    'dermatology',
    'orthodontics',
    'therapy',
    'physiotherapy',
    'pharmacy',
    'diagnostics',
    'phòng khám',
    'nha khoa',
    'bác sĩ',
    'bệnh nhân',
    'y tế',
    'khám bệnh',
  ],
  hospitality: [
    'hotel',
    'resort',
    'restaurant',
    'bistro',
    'cafe',
    'coffee',
    'roastery',
    'bakery',
    'dining',
    'menu',
    'reservation',
    'reservations',
    'table booking',
    'rooms',
    'suites',
    'khách sạn',
    'nhà hàng',
    'quán cà phê',
    'đặt bàn',
    'thực đơn',
    'ẩm thực',
  ],
  agency: [
    'agency',
    'creative studio',
    'design studio',
    'branding',
    'brand strategy',
    'digital marketing',
    'performance marketing',
    'campaigns',
    'retainer',
    'media buying',
    'web design',
    'creative direction',
    'production studio',
    'truyền thông',
    'quảng cáo',
    'thiết kế thương hiệu',
  ],
  services: [
    'services',
    'maintenance',
    'repair',
    'plumbing',
    'electrical',
    'cleaning',
    'accounting',
    'bookkeeping',
    'law firm',
    'legal',
    'logistics',
    'salon',
    'barbershop',
    'coaching',
    'dịch vụ',
    'sửa chữa',
    'bảo trì',
    'kế toán',
    'vận chuyển',
  ],
}

const EURO_TLDS = new Set([
  'eu',
  'de',
  'fr',
  'es',
  'it',
  'nl',
  'be',
  'at',
  'ie',
  'pt',
  'fi',
  'gr',
  'lu',
  'sk',
  'si',
  'ee',
  'lv',
  'lt',
  'cy',
  'mt',
  'hr',
])

const VIETNAMESE_DIACRITIC_RE = /[ăâđêôơưĂÂĐÊÔƠƯàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/
const GENERIC_SUBDOMAIN_PREFIXES = new Set(['www', 'shop', 'store', 'app', 'portal', 'm', 'web', 'demo', 'go'])

function refuseUrl(code: UrlRefusalCode, reason: string, rawInput: string): RefusedUrl {
  const sanitizedPreview = rawInput.replace(CONTROL_CHAR_RE, ' ').trim().slice(0, 96)
  return {
    ok: false,
    code,
    reason,
    inputPreview: sanitizedPreview,
  }
}

function parseIpv4Part(part: string): { readonly value: number; readonly obfuscated: boolean } | null {
  if (part.length === 0) return null
  if (/^0[xX][0-9a-fA-F]+$/.test(part)) {
    const val = Number.parseInt(part.slice(2), 16)
    return Number.isFinite(val) ? { value: val, obfuscated: true } : null
  }
  if (/^0[0-7]+$/.test(part) && part.length > 1) {
    const val = Number.parseInt(part, 8)
    return Number.isFinite(val) ? { value: val, obfuscated: true } : null
  }
  if (/^[0-9]+$/.test(part)) {
    const val = Number.parseInt(part, 10)
    return Number.isFinite(val) ? { value: val, obfuscated: false } : null
  }
  return null
}

/**
 * Parses standard dotted-quad IPv4 as well as obfuscated forms (integer, hex,
 * octal, shorthand 2- or 3-part IPv4) into an unsigned 32-bit integer.
 */
function parseIpv4Candidate(host: string): { readonly ipv4: number; readonly obfuscated: boolean } | null {
  const parts = host.split('.')
  if (parts.length === 0 || parts.length > 4) return null

  const parsedParts: { readonly value: number; readonly obfuscated: boolean }[] = []
  for (const part of parts) {
    const parsed = parseIpv4Part(part)
    if (!parsed) return null
    parsedParts.push(parsed)
  }

  const anyObfuscated = parsedParts.some((p) => p.obfuscated) || parts.length !== 4
  if (parts.length === 1) {
    const p0 = parsedParts[0]!.value
    if (p0 < 0 || p0 > 0xffffffff) return null
    return { ipv4: p0 >>> 0, obfuscated: true }
  }
  if (parts.length === 2) {
    const a = parsedParts[0]!.value
    const b = parsedParts[1]!.value
    if (a < 0 || a > 0xff || b < 0 || b > 0xffffff) return null
    return { ipv4: (((a << 24) >>> 0) + b) >>> 0, obfuscated: true }
  }
  if (parts.length === 3) {
    const a = parsedParts[0]!.value
    const b = parsedParts[1]!.value
    const c = parsedParts[2]!.value
    if (a < 0 || a > 0xff || b < 0 || b > 0xff || c < 0 || c > 0xffff) return null
    return { ipv4: (((a << 24) >>> 0) + ((b << 16) >>> 0) + c) >>> 0, obfuscated: true }
  }
  const a = parsedParts[0]!.value
  const b = parsedParts[1]!.value
  const c = parsedParts[2]!.value
  const d = parsedParts[3]!.value
  if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) {
    return null
  }
  return {
    ipv4: (((a << 24) >>> 0) + ((b << 16) >>> 0) + ((c << 8) >>> 0) + d) >>> 0,
    obfuscated: anyObfuscated,
  }
}

function classifyBlockedIpv4(ipv4: number): { readonly code: UrlRefusalCode; readonly reason: string } | null {
  const first = (ipv4 >>> 24) & 0xff
  const second = (ipv4 >>> 16) & 0xff
  const third = (ipv4 >>> 8) & 0xff

  // 127.0.0.0/8 loopback
  if (first === 127) {
    return { code: 'LOOPBACK_IPV4_BLOCKED', reason: 'Loopback IPv4 address (127.0.0.0/8) is blocked.' }
  }
  // 10.0.0.0/8 RFC 1918 private
  if (first === 10) {
    return { code: 'PRIVATE_IPV4_BLOCKED', reason: 'Private RFC 1918 IPv4 address (10.0.0.0/8) is blocked.' }
  }
  // 172.16.0.0/12 RFC 1918 private
  if (first === 172 && second >= 16 && second <= 31) {
    return { code: 'PRIVATE_IPV4_BLOCKED', reason: 'Private RFC 1918 IPv4 address (172.16.0.0/12) is blocked.' }
  }
  // 192.168.0.0/16 RFC 1918 private
  if (first === 192 && second === 168) {
    return { code: 'PRIVATE_IPV4_BLOCKED', reason: 'Private RFC 1918 IPv4 address (192.168.0.0/16) is blocked.' }
  }
  // 169.254.0.0/16 link-local & cloud metadata service
  if (first === 169 && second === 254) {
    return {
      code: 'LINK_LOCAL_IPV4_BLOCKED',
      reason: 'Link-local / metadata IPv4 address (169.254.0.0/16) is blocked.',
    }
  }
  // 100.64.0.0/10 Carrier-Grade NAT
  if (first === 100 && second >= 64 && second <= 127) {
    return { code: 'PRIVATE_IPV4_BLOCKED', reason: 'Shared CGNAT IPv4 address (100.64.0.0/10) is blocked.' }
  }
  // 0.0.0.0/8 "this network"
  if (first === 0) {
    return { code: 'RESERVED_IPV4_BLOCKED', reason: 'Unspecified IPv4 range (0.0.0.0/8) is blocked.' }
  }
  // 192.0.0.0/24 IETF protocol assignments
  if (first === 192 && second === 0 && third === 0) {
    return { code: 'RESERVED_IPV4_BLOCKED', reason: 'Reserved IPv4 range (192.0.0.0/24) is blocked.' }
  }
  // 198.18.0.0/15 benchmarking
  if (first === 198 && (second === 18 || second === 19)) {
    return { code: 'RESERVED_IPV4_BLOCKED', reason: 'Benchmarking IPv4 range (198.18.0.0/15) is blocked.' }
  }
  // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved / broadcast
  if (first >= 224) {
    return { code: 'RESERVED_IPV4_BLOCKED', reason: 'Multicast or reserved IPv4 range (224.0.0.0+) is blocked.' }
  }
  return null
}

/**
 * Parses an IPv6 literal (without surrounding brackets) into a 128-bit unsigned BigInt.
 * Supports `::` zero compression and embedded IPv4 dotted-quad suffixes (e.g. `::ffff:127.0.0.1`).
 */
function parseIpv6ToBigInt(literal: string): bigint | null {
  if (literal.length === 0 || literal.includes('%')) return null
  const lower = literal.toLowerCase()

  const doubleColonParts = lower.split('::')
  if (doubleColonParts.length > 2) return null

  const parseSegmentList = (segmentStr: string, allowIpv4Tail: boolean): number[] | null => {
    if (segmentStr === '') return []
    const rawParts = segmentStr.split(':')
    const out: number[] = []
    for (let i = 0; i < rawParts.length; i += 1) {
      const part = rawParts[i]!
      if (part.includes('.')) {
        if (!allowIpv4Tail || i !== rawParts.length - 1) return null
        const ipv4 = parseIpv4Candidate(part)
        if (!ipv4 || ipv4.obfuscated) return null
        out.push((ipv4.ipv4 >>> 16) & 0xffff)
        out.push(ipv4.ipv4 & 0xffff)
        continue
      }
      if (!/^[0-9a-f]{1,4}$/.test(part)) return null
      out.push(Number.parseInt(part, 16))
    }
    return out
  }

  let groups: number[]
  if (doubleColonParts.length === 1) {
    const parsed = parseSegmentList(doubleColonParts[0]!, true)
    if (!parsed || parsed.length !== 8) return null
    groups = parsed
  } else {
    const head = parseSegmentList(doubleColonParts[0]!, false)
    const tail = parseSegmentList(doubleColonParts[1]!, true)
    if (!head || !tail) return null
    const missing = 8 - (head.length + tail.length)
    if (missing < 1) return null
    groups = [...head, ...new Array<number>(missing).fill(0), ...tail]
  }

  let value = 0n
  for (const g of groups) {
    value = (value << 16n) | BigInt(g)
  }
  return value
}

function classifyBlockedIpv6(ipv6: bigint): { readonly code: UrlRefusalCode; readonly reason: string } | null {
  // ::/128 unspecified or ::1/128 loopback
  if (ipv6 === 0n || ipv6 === 1n) {
    return {
      code: 'PRIVATE_OR_LOOPBACK_IPV6_BLOCKED',
      reason: 'IPv6 loopback (::1) or unspecified (::) address is blocked.',
    }
  }
  const top16 = Number((ipv6 >> 112n) & 0xffffn)
  const top8 = (top16 >>> 8) & 0xff

  // fc00::/7 unique local addresses (fc00:: - fdff::)
  if ((top8 & 0xfe) === 0xfc) {
    return {
      code: 'PRIVATE_OR_LOOPBACK_IPV6_BLOCKED',
      reason: 'Unique local IPv6 address (fc00::/7) is blocked.',
    }
  }
  // fe80::/10 link-local (fe80:: - febf::) and fec0::/10 deprecated site-local
  if ((top16 & 0xffc0) === 0xfe80 || (top16 & 0xffc0) === 0xfec0) {
    return {
      code: 'PRIVATE_OR_LOOPBACK_IPV6_BLOCKED',
      reason: 'Link-local or site-local IPv6 address (fe80::/10) is blocked.',
    }
  }
  // ff00::/8 multicast
  if (top8 === 0xff) {
    return {
      code: 'PRIVATE_OR_LOOPBACK_IPV6_BLOCKED',
      reason: 'Multicast IPv6 address (ff00::/8) is blocked.',
    }
  }
  // ::ffff:0:0/96 IPv4-mapped IPv6
  if ((ipv6 >> 32n) === 0xffffn) {
    const embeddedIpv4 = Number(ipv6 & 0xffffffffn) >>> 0
    const blockedV4 = classifyBlockedIpv4(embeddedIpv4)
    if (blockedV4) {
      return {
        code: 'PRIVATE_OR_LOOPBACK_IPV6_BLOCKED',
        reason: `IPv4-mapped IPv6 address embeds a blocked IPv4 target: ${blockedV4.reason}`,
      }
    }
  }
  // 64:ff9b::/96 NAT64 well-known prefix
  if ((ipv6 >> 32n) === 0x0064_ff9b_0000_0000_0000_0000n) {
    const embeddedIpv4 = Number(ipv6 & 0xffffffffn) >>> 0
    const blockedV4 = classifyBlockedIpv4(embeddedIpv4)
    if (blockedV4) {
      return {
        code: 'PRIVATE_OR_LOOPBACK_IPV6_BLOCKED',
        reason: `NAT64 IPv6 address embeds a blocked IPv4 target: ${blockedV4.reason}`,
      }
    }
  }
  // 2002::/16 6to4 prefix embeds IPv4 in bits 16..47
  if (top16 === 0x2002) {
    const embeddedIpv4 = Number((ipv6 >> 80n) & 0xffffffffn) >>> 0
    const blockedV4 = classifyBlockedIpv4(embeddedIpv4)
    if (blockedV4) {
      return {
        code: 'PRIVATE_OR_LOOPBACK_IPV6_BLOCKED',
        reason: `6to4 IPv6 address embeds a blocked IPv4 target: ${blockedV4.reason}`,
      }
    }
  }
  return null
}

function extractRawAuthorityHost(urlString: string): string | null {
  const afterSchemeIdx = urlString.indexOf('://')
  if (afterSchemeIdx < 0) return null
  const rest = urlString.slice(afterSchemeIdx + 3)
  const endIdx = rest.search(/[/?#]/)
  const authority = endIdx < 0 ? rest : rest.slice(0, endIdx)
  if (!authority) return null
  const atIdx = authority.lastIndexOf('@')
  const hostPort = atIdx >= 0 ? authority.slice(atIdx + 1) : authority
  if (hostPort.startsWith('[')) {
    const closeIdx = hostPort.indexOf(']')
    return closeIdx >= 0 ? hostPort.slice(0, closeIdx + 1) : hostPort
  }
  const colonIdx = hostPort.lastIndexOf(':')
  return colonIdx >= 0 ? hostPort.slice(0, colonIdx) : hostPort
}

/**
 * Validates and normalizes an external public HTTP/HTTPS URL with fail-closed
 * SSRF protection against private, loopback, link-local, metadata, and
 * non-HTTP(S) schemes. Never opens sockets or performs DNS lookups.
 */
export function validatePublicUrl(rawUrl: string): UrlValidationResult {
  if (typeof rawUrl !== 'string') {
    return refuseUrl('EMPTY_URL', 'URL input must be a non-empty string.', '')
  }
  const trimmed = rawUrl.trim()
  if (trimmed.length === 0) {
    return refuseUrl('EMPTY_URL', 'URL cannot be empty.', rawUrl)
  }
  if (trimmed.length > MAX_URL_LENGTH) {
    return refuseUrl('URL_TOO_LONG', `URL exceeds maximum length of ${MAX_URL_LENGTH} characters.`, trimmed)
  }
  if (CONTROL_CHAR_RE.test(trimmed) || trimmed.includes('\\')) {
    return refuseUrl('INVALID_URL', 'URL contains control characters or disallowed backslashes.', trimmed)
  }

  // Check explicit scheme first so file://, gopher://, javascript:, data:, ftp:// fail closed immediately.
  const schemeMatch = SCHEME_PREFIX_RE.exec(trimmed)
  let candidateUrl = trimmed
  if (schemeMatch) {
    const scheme = schemeMatch[1]!.toLowerCase()
    if (scheme !== 'http' && scheme !== 'https') {
      return refuseUrl(
        'DISALLOWED_SCHEME',
        `Scheme "${scheme}:" is not allowed; only public http:// and https:// URLs are permitted.`,
        trimmed,
      )
    }
    if (!trimmed.toLowerCase().startsWith(`${scheme}://`)) {
      return refuseUrl('INVALID_URL', 'HTTP(S) URL must include "://".', trimmed)
    }
  } else {
    if (trimmed.startsWith('/') || trimmed.includes('://')) {
      return refuseUrl('INVALID_URL', 'Relative or malformed URLs are not allowed.', trimmed)
    }
    candidateUrl = `https://${trimmed}`
  }

  // Inspect raw host before WHATWG URL normalization so hex/octal/integer IPv4 obfuscation is explicitly caught.
  const rawHost = extractRawAuthorityHost(candidateUrl)
  if (rawHost && !rawHost.startsWith('[')) {
    const rawIpv4 = parseIpv4Candidate(rawHost.replace(/\.+$/, ''))
    if (rawIpv4) {
      const blocked = classifyBlockedIpv4(rawIpv4.ipv4)
      if (blocked) {
        return refuseUrl(blocked.code, blocked.reason, trimmed)
      }
      if (rawIpv4.obfuscated) {
        return refuseUrl(
          'NUMERIC_HOST_OBFUSCATION_BLOCKED',
          'Obfuscated numeric/octal/hex IPv4 hostnames are blocked.',
          trimmed,
        )
      }
    }
  }

  let parsed: URL
  try {
    parsed = new URL(candidateUrl)
  } catch {
    return refuseUrl('INVALID_URL', 'URL failed RFC/WHATWG URL parsing.', trimmed)
  }

  const scheme = parsed.protocol.slice(0, -1).toLowerCase()
  if (scheme !== 'http' && scheme !== 'https') {
    return refuseUrl('DISALLOWED_SCHEME', `Scheme "${parsed.protocol}" is not allowed.`, trimmed)
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return refuseUrl('CREDENTIALS_NOT_ALLOWED', 'Embedded URL credentials (user:pass@host) are blocked.', trimmed)
  }
  if (parsed.port !== '') {
    const portNum = Number(parsed.port)
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65_535) {
      return refuseUrl('INVALID_PORT', `Port "${parsed.port}" is invalid.`, trimmed)
    }
  }

  const rawHostname = parsed.hostname.toLowerCase()
  if (!rawHostname) {
    return refuseUrl('EMPTY_HOST', 'URL must include a hostname.', trimmed)
  }

  // Bracketed IPv6 literal
  if (rawHostname.startsWith('[') || rawHostname.endsWith(']') || rawHostname.includes(':')) {
    const unwrapped = rawHostname.startsWith('[') && rawHostname.endsWith(']')
      ? rawHostname.slice(1, -1)
      : rawHostname
    const ipv6 = parseIpv6ToBigInt(unwrapped)
    if (ipv6 === null) {
      return refuseUrl('PRIVATE_OR_LOOPBACK_IPV6_BLOCKED', 'Malformed or unsupported IPv6 literal is blocked.', trimmed)
    }
    const blockedV6 = classifyBlockedIpv6(ipv6)
    if (blockedV6) {
      return refuseUrl(blockedV6.code, blockedV6.reason, trimmed)
    }
    return {
      ok: true,
      normalizedUrl: `${scheme}://${parsed.host}${parsed.pathname || '/'}`,
      origin: `${scheme}://${parsed.host}`,
      scheme,
      hostname: rawHostname,
      port: parsed.port ? Number(parsed.port) : null,
      pathname: parsed.pathname || '/',
    }
  }

  const hostname = rawHostname.replace(/\.+$/, '')
  if (!hostname) {
    return refuseUrl('EMPTY_HOST', 'Hostname cannot be empty.', trimmed)
  }
  if (BLOCKED_EXACT_HOSTS.has(hostname)) {
    return refuseUrl('LOCALHOST_BLOCKED', `Local or metadata hostname "${hostname}" is blocked.`, trimmed)
  }
  for (const suffix of BLOCKED_INTERNAL_SUFFIXES) {
    if (hostname.endsWith(suffix)) {
      return refuseUrl(
        'INTERNAL_TLD_BLOCKED',
        `Internal hostname suffix "${suffix}" is blocked.`,
        trimmed,
      )
    }
  }

  // Normalized IPv4 literal check
  const parsedIpv4 = parseIpv4Candidate(hostname)
  if (parsedIpv4) {
    const blockedV4 = classifyBlockedIpv4(parsedIpv4.ipv4)
    if (blockedV4) {
      return refuseUrl(blockedV4.code, blockedV4.reason, trimmed)
    }
    if (parsedIpv4.obfuscated) {
      return refuseUrl(
        'NUMERIC_HOST_OBFUSCATION_BLOCKED',
        'Obfuscated numeric IPv4 hostnames are blocked.',
        trimmed,
      )
    }
    return {
      ok: true,
      normalizedUrl: `${scheme}://${hostname}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname || '/'}`,
      origin: `${scheme}://${hostname}${parsed.port ? `:${parsed.port}` : ''}`,
      scheme,
      hostname,
      port: parsed.port ? Number(parsed.port) : null,
      pathname: parsed.pathname || '/',
    }
  }

  // Require a valid public multi-label DNS hostname (reject single-label internal names like "db" or "redis").
  const labels = hostname.split('.')
  if (labels.length < 2) {
    return refuseUrl(
      'INTERNAL_TLD_BLOCKED',
      `Single-label hostname "${hostname}" is treated as internal and blocked.`,
      trimmed,
    )
  }
  for (const label of labels) {
    if (!DNS_LABEL_RE.test(label)) {
      return refuseUrl('INVALID_URL', `Hostname label "${label}" is not a valid DNS label.`, trimmed)
    }
  }
  const tld = labels[labels.length - 1]!
  if (!TLD_RE.test(tld)) {
    return refuseUrl('INVALID_URL', `Top-level domain "${tld}" is not valid.`, trimmed)
  }

  const port = parsed.port ? Number(parsed.port) : null
  const hostWithPort = port !== null ? `${hostname}:${port}` : hostname
  const pathname = parsed.pathname || '/'
  return {
    ok: true,
    normalizedUrl: `${scheme}://${hostWithPort}${pathname}`,
    origin: `${scheme}://${hostWithPort}`,
    scheme,
    hostname,
    port,
    pathname,
  }
}

// --- WCAG 2.1 Color & Contrast Helpers ---

export function normalizeHexColor(input: string): string | null {
  const trimmed = input.trim()
  const match = HEX_COLOR_RE.exec(trimmed)
  if (!match) return null
  const digits = match[1]!
  if (digits.length === 3) {
    const r = digits[0]!
    const g = digits[1]!
    const b = digits[2]!
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
  }
  return `#${digits}`.toUpperCase()
}

function hexToRgb(hex: string): readonly [number, number, number] {
  const normalized = normalizeHexColor(hex)
  if (!normalized) {
    throw new DemoSandboxError('INVALID_HEX_COLOR', `Invalid hex color: "${hex}"`)
  }
  return [
    Number.parseInt(normalized.slice(1, 3), 16),
    Number.parseInt(normalized.slice(3, 5), 16),
    Number.parseInt(normalized.slice(5, 7), 16),
  ]
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`.toUpperCase()
}

function rgbToHsl(r: number, g: number, b: number): readonly [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l]
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) {
    h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
  } else if (max === gn) {
    h = ((bn - rn) / d + 2) / 6
  } else {
    h = ((rn - gn) / d + 4) / 6
  }
  return [h, s, l]
}

function hslToRgb(h: number, s: number, l: number): readonly [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255)
    return [v, v, v]
  }
  const hue2rgb = (p: number, q: number, tIn: number): number => {
    let t = tIn
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ]
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex)
  const toLinear = (channel: number): number => {
    const s = channel / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

export function wcagContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex)
  const l2 = relativeLuminance(backgroundHex)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

function roundRatio(ratio: number): number {
  return Math.round(ratio * 100) / 100
}

/**
 * Ensures a brand primary hex color meets WCAG AA contrast (`>= targetRatio`,
 * default 4.5:1) against `surfaceHex` by preserving hue and binary-searching
 * HSL lightness only when needed.
 */
export function ensureWcagAaContrast(
  primaryHex: string,
  surfaceHex: string = DEFAULT_SURFACE_HEX,
  targetRatio: number = DEFAULT_MIN_CONTRAST_RATIO,
): ContrastAdjustment {
  const normalizedPrimary = normalizeHexColor(primaryHex)
  const normalizedSurface = normalizeHexColor(surfaceHex)
  if (!normalizedPrimary) {
    throw new DemoSandboxError('INVALID_HEX_COLOR', `Invalid primary hex color: "${primaryHex}"`)
  }
  if (!normalizedSurface) {
    throw new DemoSandboxError('INVALID_HEX_COLOR', `Invalid surface hex color: "${surfaceHex}"`)
  }
  if (!Number.isFinite(targetRatio) || targetRatio < 1 || targetRatio > 21) {
    throw new DemoSandboxError('INVALID_CONTRAST_TARGET', `Contrast target must be between 1 and 21 (got ${targetRatio}).`)
  }

  const originalRatio = wcagContrastRatio(normalizedPrimary, normalizedSurface)
  let adjustedHex = normalizedPrimary
  let adjustedRatio = originalRatio
  let wasAdjusted = false

  if (originalRatio < targetRatio) {
    wasAdjusted = true
    const [r, g, b] = hexToRgb(normalizedPrimary)
    const [h, s, l] = rgbToHsl(r, g, b)
    const surfaceLum = relativeLuminance(normalizedSurface)
    const darken = surfaceLum >= 0.5

    // Binary search lightness toward darker (0) or lighter (1) to find the closest passing color.
    let lo = darken ? 0 : l
    let hi = darken ? l : 1
    let bestHex = darken ? '#111827' : '#F8FAFC'
    let bestRatio = wcagContrastRatio(bestHex, normalizedSurface)

    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2
      const [mr, mg, mb] = hslToRgb(h, s, mid)
      const candidate = rgbToHex(mr, mg, mb)
      const ratio = wcagContrastRatio(candidate, normalizedSurface)
      if (ratio >= targetRatio) {
        bestHex = candidate
        bestRatio = ratio
        if (darken) {
          lo = mid
        } else {
          hi = mid
        }
      } else if (darken) {
        hi = mid
      } else {
        lo = mid
      }
    }

    // If saturation prevented meeting target at midpoints, verify extreme darkened/lightened hue fallback.
    if (bestRatio < targetRatio) {
      const fallbackHex = darken ? '#0F172A' : '#FFFFFF'
      const fallbackRatio = wcagContrastRatio(fallbackHex, normalizedSurface)
      if (fallbackRatio >= bestRatio) {
        bestHex = fallbackHex
        bestRatio = fallbackRatio
      }
    }

    adjustedHex = bestHex
    adjustedRatio = bestRatio
  }

  const whiteRatio = wcagContrastRatio('#FFFFFF', adjustedHex)
  const darkRatio = wcagContrastRatio('#111827', adjustedHex)
  const onPrimaryInkHex: '#FFFFFF' | '#111827' = whiteRatio >= darkRatio ? '#FFFFFF' : '#111827'
  const onPrimaryContrastRatio = Math.max(whiteRatio, darkRatio)

  return {
    originalHex: normalizedPrimary,
    adjustedHex,
    surfaceHex: normalizedSurface,
    originalRatio: roundRatio(originalRatio),
    adjustedRatio: roundRatio(adjustedRatio),
    targetRatio,
    wasAdjusted,
    meetsWcagAa: adjustedRatio >= targetRatio,
    onPrimaryInkHex,
    onPrimaryContrastRatio: roundRatio(onPrimaryContrastRatio),
  }
}

// --- Pure HTML Metadata Parsing ---

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-fA-F]{1,6});/g, (_, hex: string) => {
      const cp = Number.parseInt(hex, 16)
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
    })
    .replace(/&#([0-9]{1,7});/g, (_, dec: string) => {
      const cp = Number.parseInt(dec, 10)
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
    })
}

function cleanText(input: string, maxLen = 120): string {
  return decodeHtmlEntities(input).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

interface ParsedHtmlMetadata {
  readonly htmlLang: string | null
  readonly title: string | null
  readonly metaByKey: ReadonlyMap<string, string>
  readonly jsonLdName: string | null
  readonly jsonLdCurrency: string | null
  readonly jsonLdTypes: readonly string[]
  readonly stylePrimaryHex: string | null
  readonly visibleTextSample: string
}

function parseTagAttributes(tagText: string): ReadonlyMap<string, string> {
  const attrs = new Map<string, string>()
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g
  let match: RegExpExecArray | null
  while ((match = attrRe.exec(tagText)) !== null) {
    const key = match[1]!.toLowerCase()
    const val = match[2] ?? match[3] ?? match[4] ?? ''
    attrs.set(key, decodeHtmlEntities(val).trim())
  }
  return attrs
}

function parseHtmlMetadata(rawHtml: string): ParsedHtmlMetadata {
  const html = rawHtml.slice(0, MAX_HTML_SCAN_BYTES)
  const metaByKey = new Map<string, string>()

  const htmlTagMatch = /<html\b([^>]*)>/i.exec(html)
  const htmlLang = htmlTagMatch ? (parseTagAttributes(htmlTagMatch[1]!).get('lang') ?? null) : null

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  const title = titleMatch ? cleanText(titleMatch[1]!, 160) : null

  const metaTagRe = /<meta\b([^>]*)>/gi
  let metaMatch: RegExpExecArray | null
  while ((metaMatch = metaTagRe.exec(html)) !== null) {
    const attrs = parseTagAttributes(metaMatch[1]!)
    const key = (attrs.get('property') ?? attrs.get('name') ?? attrs.get('itemprop') ?? '').toLowerCase()
    const content = attrs.get('content')
    if (key && content && !metaByKey.has(key)) {
      metaByKey.set(key, content)
    }
  }

  let jsonLdName: string | null = null
  let jsonLdCurrency: string | null = null
  const jsonLdTypes: string[] = []
  const ldRe = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  let ldMatch: RegExpExecArray | null
  while ((ldMatch = ldRe.exec(html)) !== null) {
    const rawJson = ldMatch[1]!.trim()
    if (!rawJson || rawJson.length > 32_768) continue
    try {
      const parsed: unknown = JSON.parse(rawJson)
      const nodes: unknown[] = Array.isArray(parsed) ? parsed : [parsed]
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue
        const rec = node as Record<string, unknown>
        if (!jsonLdName && typeof rec.name === 'string' && rec.name.trim()) {
          jsonLdName = cleanText(rec.name, 80)
        }
        if (!jsonLdCurrency && typeof rec.priceCurrency === 'string' && rec.priceCurrency.trim()) {
          jsonLdCurrency = rec.priceCurrency.trim().toUpperCase()
        }
        if (typeof rec['@type'] === 'string' && rec['@type'].trim()) {
          jsonLdTypes.push(rec['@type'].trim().toLowerCase())
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks gracefully.
    }
  }

  let stylePrimaryHex: string | null = null
  const styleVarRe = /--(?:brand-primary|brand-color|primary-color|primary|accent-color|theme-color)\s*:\s*(#[0-9a-fA-F]{3,6})\b/i
  const styleVarMatch = styleVarRe.exec(html)
  if (styleVarMatch) {
    stylePrimaryHex = normalizeHexColor(styleVarMatch[1]!)
  }

  // Strip script and style tags before taking a bounded visible-text sample for signal scoring.
  const withoutBlocks = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
  const visibleTextSample = cleanText(withoutBlocks, 4000)

  return {
    htmlLang,
    title,
    metaByKey,
    jsonLdName,
    jsonLdCurrency,
    jsonLdTypes,
    stylePrimaryHex,
    visibleTextSample,
  }
}

function brandNameFromHostname(hostname: string): string {
  const labels = hostname.split('.').filter(Boolean)
  let primary = labels[0] ?? 'Workspace'
  if (labels.length >= 3 && GENERIC_SUBDOMAIN_PREFIXES.has(primary)) {
    primary = labels[1]!
  }
  const words = primary
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
  return words.join(' ') || 'Workspace'
}

function cleanBrandTitle(rawTitle: string): string {
  const parts = rawTitle.split(/\s*(?:\||—|–|·|•| - |: )\s*/).map((s) => s.trim()).filter(Boolean)
  if (parts.length === 0) return rawTitle.trim()
  // Prefer the concise brand segment (usually first, or last if first is a long sentence).
  const first = parts[0]!
  const last = parts[parts.length - 1]!
  if (first.length <= 42) return first
  if (last.length <= 36) return last
  return first.slice(0, 48).trim()
}

function detectLocale(hostname: string, meta: ParsedHtmlMetadata | null, fallback?: SandboxLocale): SandboxLocale {
  const htmlLang = meta?.htmlLang?.toLowerCase() ?? ''
  const ogLocale = meta?.metaByKey.get('og:locale')?.toLowerCase() ?? ''
  if (htmlLang.startsWith('vi') || ogLocale.startsWith('vi')) return 'vi'
  if (htmlLang.startsWith('en') || ogLocale.startsWith('en')) return 'en'

  if (hostname.endsWith('.vn')) return 'vi'
  const textToCheck = `${meta?.title ?? ''} ${meta?.metaByKey.get('description') ?? ''} ${meta?.visibleTextSample ?? ''}`
  if (VIETNAMESE_DIACRITIC_RE.test(textToCheck)) return 'vi'
  return fallback ?? 'en'
}

function detectCurrency(
  hostname: string,
  locale: SandboxLocale,
  meta: ParsedHtmlMetadata | null,
  fallback?: SandboxCurrency,
): SandboxCurrency {
  const explicitCandidates = [
    meta?.metaByKey.get('product:price:currency'),
    meta?.metaByKey.get('og:price:currency'),
    meta?.metaByKey.get('currency'),
    meta?.jsonLdCurrency ?? undefined,
  ]
  for (const candidate of explicitCandidates) {
    if (candidate) {
      const upper = candidate.trim().toUpperCase()
      if (isValidCurrency(upper)) return upper
    }
  }

  const text = `${meta?.title ?? ''} ${meta?.metaByKey.get('description') ?? ''} ${meta?.visibleTextSample ?? ''}`
  if (/(?:₫|\bVND\b|\bVNĐ\b)/i.test(text)) return 'VND'
  if (/(?:£|\bGBP\b)/i.test(text)) return 'GBP'
  if (/(?:€|\bEUR\b)/i.test(text)) return 'EUR'
  if (/(?:\$\s?\d|\bUSD\b)/i.test(text)) return 'USD'

  const labels = hostname.split('.')
  const tld = labels[labels.length - 1] ?? ''
  if (tld === 'vn' || locale === 'vi') return 'VND'
  if (tld === 'uk') return 'GBP'
  if (EURO_TLDS.has(tld)) return 'EUR'
  return fallback ?? 'USD'
}

function classifyIndustry(
  url: ValidatedUrl,
  meta: ParsedHtmlMetadata | null,
  fallbackIndustry: BusinessIndustry,
): {
  readonly industry: BusinessIndustry
  readonly confidence: 'matched' | 'fallback'
  readonly matchedSignals: readonly string[]
} {
  const haystack = [
    url.hostname.replace(/[.-]/g, ' '),
    url.pathname.replace(/[/_-]+/g, ' '),
    meta?.title ?? '',
    meta?.metaByKey.get('description') ?? '',
    meta?.metaByKey.get('og:description') ?? '',
    meta?.metaByKey.get('keywords') ?? '',
    ...(meta?.jsonLdTypes ?? []),
    meta?.visibleTextSample ?? '',
  ]
    .join(' ')
    .toLowerCase()

  let bestIndustry: BusinessIndustry | null = null
  let bestScore = 0
  let bestSignals: string[] = []

  for (const industry of BUSINESS_INDUSTRIES) {
    const signals: string[] = []
    for (const kw of INDUSTRY_KEYWORDS[industry]) {
      if (haystack.includes(kw)) {
        signals.push(kw)
      }
    }
    if (signals.length > bestScore) {
      bestScore = signals.length
      bestIndustry = industry
      bestSignals = signals
    }
  }

  if (bestIndustry && bestScore > 0) {
    return {
      industry: bestIndustry,
      confidence: 'matched',
      matchedSignals: bestSignals.slice(0, 8),
    }
  }

  return {
    industry: fallbackIndustry,
    confidence: 'fallback',
    matchedSignals: [],
  }
}

/**
 * Validates a URL against SSRF rules and deterministically extracts a clean
 * white-label BrandProfile (name, WCAG AA contrast-safe primary hex, currency,
 * locale, and industry) from supplied HTML metadata or URL fallback.
 */
export function intakeBrandFromUrl(
  rawUrl: string,
  options: BrandIntakeOptions = {},
): BrandIntakeResult {
  const validated = validatePublicUrl(rawUrl)
  if (!validated.ok) {
    return { ok: false, url: validated }
  }

  const surfaceHex = normalizeHexColor(options.surfaceHex ?? DEFAULT_SURFACE_HEX)
  if (!surfaceHex) {
    throw new DemoSandboxError(
      'INVALID_HEX_COLOR',
      `Invalid surfaceHex option: "${options.surfaceHex ?? ''}"`,
    )
  }
  const minContrastRatio = options.minContrastRatio ?? DEFAULT_MIN_CONTRAST_RATIO
  const fallbackIndustry: BusinessIndustry = options.fallbackIndustry ?? 'services'

  const hasHtml = typeof options.html === 'string' && options.html.trim().length > 0
  const meta = hasHtml ? parseHtmlMetadata(options.html!) : null

  const locale = options.chosenLocale ?? detectLocale(validated.hostname, meta, options.fallbackLocale)
  const currency = options.chosenCurrency ?? detectCurrency(validated.hostname, locale, meta, options.fallbackCurrency)
  const industryMatch = classifyIndustry(validated, meta, fallbackIndustry)

  const rawBrandName =
    meta?.metaByKey.get('og:site_name') ??
    meta?.metaByKey.get('application-name') ??
    meta?.jsonLdName ??
    (meta?.metaByKey.get('og:title') ? cleanBrandTitle(meta.metaByKey.get('og:title')!) : null) ??
    (meta?.title ? cleanBrandTitle(meta.title) : null) ??
    brandNameFromHostname(validated.hostname)

  const brandName = cleanText(rawBrandName, 64) || brandNameFromHostname(validated.hostname)

  const rawTagline =
    meta?.metaByKey.get('description') ??
    meta?.metaByKey.get('og:description') ??
    INDUSTRY_DEFAULT_TAGLINES[locale][industryMatch.industry]
  const tagline = cleanText(rawTagline, 160) || INDUSTRY_DEFAULT_TAGLINES[locale][industryMatch.industry]

  const chosenHex = options.chosenHex === undefined ? null : normalizeHexColor(options.chosenHex)
  if (options.chosenHex !== undefined && !chosenHex) {
    throw new DemoSandboxError('INVALID_HEX_COLOR', `Invalid chosenHex option: "${options.chosenHex}"`)
  }
  const rawColorCandidate =
    chosenHex ??
    meta?.metaByKey.get('theme-color') ??
    meta?.metaByKey.get('msapplication-tilecolor') ??
    meta?.stylePrimaryHex ??
    null
  const parsedColor = rawColorCandidate ? normalizeHexColor(rawColorCandidate) : null
  const basePrimaryHex = parsedColor ?? INDUSTRY_DEFAULT_COLORS[industryMatch.industry]

  const contrast = ensureWcagAaContrast(basePrimaryHex, surfaceHex, minContrastRatio)

  const brand: BrandProfile = {
    sourceUrl: validated.normalizedUrl,
    hostname: validated.hostname,
    brandName,
    tagline,
    primaryHex: contrast.adjustedHex,
    surfaceHex: contrast.surfaceHex,
    contrast,
    currency,
    locale,
    industry: industryMatch.industry,
    industryConfidence: industryMatch.confidence,
    matchedIndustrySignals: industryMatch.matchedSignals,
    extractionSource: hasHtml ? 'html_metadata' : 'url_fallback',
  }

  return {
    ok: true,
    url: validated,
    brand,
  }
}
