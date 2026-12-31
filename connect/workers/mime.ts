// origin: siso build. Dependency-free Web Standards RFC 5322 & MIME reader for Cloudflare Email Workers:
// nested multiparts, base64, quoted-printable, TextDecoder charsets (utf-8, iso-8859-1, windows-1258, fallback),
// RFC 2047 header words, folded headers, inline pictures, attachments, and forwarded message/rfc822.

export interface MimeAttachment {
  readonly filename: string
  readonly contentType: string
  readonly contentDisposition?: string
  readonly contentId?: string
  readonly bytes: Uint8Array<ArrayBuffer>
  readonly size: number
}

export interface ParsedMimeEmail {
  readonly headers: Record<string, string>
  readonly text: string
  readonly html?: string
  readonly attachments: readonly MimeAttachment[]
}

const MAX_DEPTH = 16

function decodeCharset(bytes: Uint8Array<ArrayBuffer>, charsetRaw?: string): string {
  const label = (charsetRaw ?? 'utf-8').trim().replace(/^["']|["']$/g, '').toLowerCase()
  const normalized = label === 'utf8' ? 'utf-8'
    : label === 'latin1' || label === 'latin-1' || label === 'iso8859-1' ? 'iso-8859-1'
    : label === 'cp1258' || label === 'win1258' ? 'windows-1258'
    : label === 'cp1252' || label === 'win1252' ? 'windows-1252'
    : label || 'utf-8'
  try {
    return new TextDecoder(normalized, { fatal: false }).decode(bytes)
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  }
}

function decodeBase64Bytes(input: string): Uint8Array<ArrayBuffer> {
  const cleaned = input.replace(/[^A-Za-z0-9+/=]/g, '')
  if (!cleaned) return new Uint8Array(new ArrayBuffer(0))
  const padLen = (4 - (cleaned.length % 4)) % 4
  const padded = cleaned + '='.repeat(padLen)
  const bin = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

function decodeQuotedPrintableBytes(bytes: Uint8Array<ArrayBuffer>, forHeaderWord = false): Uint8Array<ArrayBuffer> {
  const out: number[] = []
  let i = 0
  while (i < bytes.byteLength) {
    const b = bytes[i]!
    if (forHeaderWord && b === 0x5f) { // '_' -> space in RFC 2047 Q-encoding
      out.push(0x20)
      i += 1
      continue
    }
    if (b === 0x3d) { // '='
      // Soft line break: =\r\n or =\n
      if (!forHeaderWord) {
        if (bytes[i + 1] === 0x0d && bytes[i + 2] === 0x0a) { i += 3; continue }
        if (bytes[i + 1] === 0x0a) { i += 2; continue }
      }
      const h1 = hexDigit(bytes[i + 1])
      const h2 = hexDigit(bytes[i + 2])
      if (h1 >= 0 && h2 >= 0) {
        out.push((h1 << 4) | h2)
        i += 3
        continue
      }
    }
    out.push(b)
    i += 1
  }
  const buf = new Uint8Array(new ArrayBuffer(out.length))
  for (let j = 0; j < out.length; j += 1) buf[j] = out[j]!
  return buf
}

function hexDigit(byte: number | undefined): number {
  if (byte === undefined) return -1
  if (byte >= 0x30 && byte <= 0x39) return byte - 0x30
  if (byte >= 0x41 && byte <= 0x46) return byte - 0x41 + 10
  if (byte >= 0x61 && byte <= 0x66) return byte - 0x61 + 10
  return -1
}

function asciiBytes(str: string): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(new ArrayBuffer(str.length))
  for (let i = 0; i < str.length; i += 1) buf[i] = str.charCodeAt(i) & 0xff
  return buf
}

/** Decodes RFC 2047 encoded words (`=?charset?B?...?=` and `=?charset?Q?...?=`), collapsing whitespace between adjacent words. */
export function decodeRfc2047(value: string): string {
  // Collapse whitespace strictly between adjacent encoded words per RFC 2047 section 6.2.
  const collapsed = value.replace(/(\?=)[ \t]+(=\?)/g, '$1$2')
  return collapsed.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_full, charset: string, enc: string, body: string) => {
    try {
      const bytes = enc.toUpperCase() === 'B'
        ? decodeBase64Bytes(body)
        : decodeQuotedPrintableBytes(asciiBytes(body), true)
      return decodeCharset(bytes, charset)
    } catch {
      return _full
    }
  })
}

/** Decodes RFC 2231 / RFC 5987 parameter values (`charset'lang'percent-encoded`) or RFC 2047 fallback. */
function decodeParamValue(raw: string, extended: boolean): string {
  const trimmed = raw.trim().replace(/^"(.*)"$/, '$1')
  if (extended) {
    const match = /^([^']*)'[^']*'(.*)$/.exec(trimmed)
    if (match) {
      const charset = match[1] || 'utf-8'
      const encoded = match[2]!
      const bytes: number[] = []
      for (let i = 0; i < encoded.length; i += 1) {
        if (encoded[i] === '%' && i + 2 < encoded.length) {
          const v = Number.parseInt(encoded.slice(i + 1, i + 3), 16)
          if (Number.isFinite(v)) { bytes.push(v); i += 2; continue }
        }
        bytes.push(encoded.charCodeAt(i) & 0xff)
      }
      const buf = new Uint8Array(new ArrayBuffer(bytes.length))
      for (let i = 0; i < bytes.length; i += 1) buf[i] = bytes[i]!
      return decodeCharset(buf, charset)
    }
  }
  return decodeRfc2047(trimmed)
}

function parseHeaderParams(headerValue: string): { main: string; params: Record<string, string> } {
  const parts: string[] = []
  let cur = ''
  let inQuote = false
  let escaped = false
  for (let i = 0; i < headerValue.length; i += 1) {
    const ch = headerValue[i]!
    if (escaped) { cur += ch; escaped = false; continue }
    if (ch === '\\' && inQuote) { escaped = true; continue }
    if (ch === '"') { inQuote = !inQuote; cur += ch; continue }
    if (ch === ';' && !inQuote) { parts.push(cur); cur = ''; continue }
    cur += ch
  }
  parts.push(cur)
  const main = (parts.shift() ?? '').trim().toLowerCase()
  const rawParams: Record<string, { value: string; extended: boolean }> = {}
  const continuations = new Map<string, Map<number, { value: string; extended: boolean }>>()
  for (const part of parts) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    const keyRaw = part.slice(0, eq).trim().toLowerCase()
    const val = part.slice(eq + 1).trim()
    const contMatch = /^([^*]+)\*(\d+)(\*?)$/.exec(keyRaw)
    if (contMatch) {
      const base = contMatch[1]!
      const idx = Number(contMatch[2])
      const ext = contMatch[3] === '*'
      let map = continuations.get(base)
      if (!map) { map = new Map(); continuations.set(base, map) }
      map.set(idx, { value: val.replace(/^"(.*)"$/, '$1'), extended: ext })
      continue
    }
    const extended = keyRaw.endsWith('*')
    const key = extended ? keyRaw.slice(0, -1) : keyRaw
    if (extended || !rawParams[key]) rawParams[key] = { value: val, extended }
  }
  const params: Record<string, string> = {}
  for (const [key, info] of Object.entries(rawParams)) {
    params[key] = decodeParamValue(info.value, info.extended)
  }
  for (const [base, map] of continuations) {
    const ordered = [...map.entries()].sort((a, b) => a[0] - b[0])
    const joined = ordered.map(([, v]) => v.value).join('')
    const isExt = ordered.some(([, v]) => v.extended)
    params[base] = decodeParamValue(joined, isExt)
  }
  return { main, params }
}

function findHeaderBodySplit(raw: Uint8Array<ArrayBuffer>): { headEnd: number; bodyStart: number } {
  for (let i = 0; i < raw.byteLength; i += 1) {
    if (raw[i] === 0x0d && raw[i + 1] === 0x0a && raw[i + 2] === 0x0d && raw[i + 3] === 0x0a) {
      return { headEnd: i, bodyStart: i + 4 }
    }
    if (raw[i] === 0x0a && raw[i + 1] === 0x0a) {
      return { headEnd: i, bodyStart: i + 2 }
    }
  }
  return { headEnd: raw.byteLength, bodyStart: raw.byteLength }
}

function parseHeadersBytes(headBytes: Uint8Array<ArrayBuffer>): Record<string, string> {
  const headText = new TextDecoder('latin1').decode(headBytes)
  const unfolded = headText.replace(/\r?\n[ \t]+/g, ' ')
  const headers: Record<string, string> = {}
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const key = line.slice(0, colon).trim().toLowerCase()
    const rawVal = line.slice(colon + 1).trim()
    // Decode RFC 2047 words on human-readable headers; keep structured/auth headers raw.
    const val = (key === 'subject' || key === 'from' || key === 'to' || key === 'cc' || key === 'reply-to')
      ? decodeRfc2047(rawVal)
      : rawVal
    headers[key] = headers[key] ? `${headers[key]}; ${val}` : val
  }
  return headers
}

function decodeTransferBody(bodyBytes: Uint8Array<ArrayBuffer>, encodingRaw: string | undefined): Uint8Array<ArrayBuffer> {
  const enc = (encodingRaw ?? '').trim().toLowerCase()
  if (enc === 'base64') {
    const ascii = new TextDecoder('latin1').decode(bodyBytes)
    return decodeBase64Bytes(ascii)
  }
  if (enc === 'quoted-printable') {
    return decodeQuotedPrintableBytes(bodyBytes, false)
  }
  return bodyBytes
}

function indexOfBytes(haystack: Uint8Array<ArrayBuffer>, needle: Uint8Array<ArrayBuffer>, from: number): number {
  if (needle.byteLength === 0 || from + needle.byteLength > haystack.byteLength) return -1
  outer: for (let i = from; i <= haystack.byteLength - needle.byteLength; i += 1) {
    for (let j = 0; j < needle.byteLength; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer
    }
    return i
  }
  return -1
}

function splitMultipart(body: Uint8Array<ArrayBuffer>, boundary: string): Uint8Array<ArrayBuffer>[] {
  const dashBoundary = asciiBytes(`--${boundary}`)
  const parts: Uint8Array<ArrayBuffer>[] = []
  let pos = indexOfBytes(body, dashBoundary, 0)
  while (pos !== -1) {
    let partStart = pos + dashBoundary.byteLength
    // Closing delimiter `--boundary--` ends this multipart.
    if (body[partStart] === 0x2d && body[partStart + 1] === 0x2d) break
    // Skip optional transport padding and CRLF/LF after boundary line.
    while (partStart < body.byteLength && (body[partStart] === 0x20 || body[partStart] === 0x09)) partStart += 1
    if (body[partStart] === 0x0d && body[partStart + 1] === 0x0a) partStart += 2
    else if (body[partStart] === 0x0a) partStart += 1

    const nextPos = indexOfBytes(body, dashBoundary, partStart)
    if (nextPos === -1) break
    // Strip the single CRLF/LF immediately preceding the next boundary delimiter.
    let partEnd = nextPos
    if (partEnd >= partStart + 2 && body[partEnd - 2] === 0x0d && body[partEnd - 1] === 0x0a) partEnd -= 2
    else if (partEnd >= partStart + 1 && body[partEnd - 1] === 0x0a) partEnd -= 1

    const slice = new Uint8Array(new ArrayBuffer(Math.max(0, partEnd - partStart)))
    slice.set(body.subarray(partStart, partEnd))
    parts.push(slice)
    pos = nextPos
  }
  return parts
}

interface Collector {
  texts: string[]
  htmls: string[]
  attachments: MimeAttachment[]
}

function walkPart(raw: Uint8Array<ArrayBuffer>, out: Collector, depth: number): Record<string, string> {
  const { headEnd, bodyStart } = findHeaderBodySplit(raw)
  const headSlice = new Uint8Array(new ArrayBuffer(headEnd))
  headSlice.set(raw.subarray(0, headEnd))
  const headers = parseHeadersBytes(headSlice)

  const bodySlice = new Uint8Array(new ArrayBuffer(raw.byteLength - bodyStart))
  bodySlice.set(raw.subarray(bodyStart))

  const ct = parseHeaderParams(headers['content-type'] ?? 'text/plain; charset=utf-8')
  const cd = parseHeaderParams(headers['content-disposition'] ?? '')
  const mainType = ct.main || 'text/plain'

  if (mainType.startsWith('multipart/') && ct.params.boundary && depth < MAX_DEPTH) {
    const children = splitMultipart(bodySlice, ct.params.boundary)
    for (const child of children) walkPart(child, out, depth + 1)
    return headers
  }

  const decodedBytes = decodeTransferBody(bodySlice, headers['content-transfer-encoding'])

  // Forwarded email (`message/rfc822`): recursively extract forwarded subject, text, html, and attachments.
  if (mainType === 'message/rfc822' && depth < MAX_DEPTH) {
    const nested: Collector = { texts: [], htmls: [], attachments: [] }
    const nestedHeaders = walkPart(decodedBytes, nested, depth + 1)
    const fwdLines: string[] = ['---------- Forwarded message ----------']
    if (nestedHeaders.from) fwdLines.push(`From: ${nestedHeaders.from}`)
    if (nestedHeaders.date) fwdLines.push(`Date: ${nestedHeaders.date}`)
    if (nestedHeaders.subject) fwdLines.push(`Subject: ${nestedHeaders.subject}`)
    if (nestedHeaders.to) fwdLines.push(`To: ${nestedHeaders.to}`)
    const fwdText = nested.texts.join('\n\n').trim()
    if (fwdText) fwdLines.push('', fwdText)
    out.texts.push(fwdLines.join('\n'))
    if (nested.htmls.length) out.htmls.push(...nested.htmls)
    if (nested.attachments.length) out.attachments.push(...nested.attachments)
    return headers
  }

  const filename = cd.params.filename || ct.params.name || ''
  const contentId = (headers['content-id'] ?? '').trim().replace(/^<|>$/g, '') || undefined
  const disposition = cd.main || undefined

  // Explicit attachment, inline file with filename/cid, calendar invite, or non-text/non-html media.
  const isCalendar = mainType === 'text/calendar'
  const isAttachment = disposition === 'attachment'
    || isCalendar
    || (mainType !== 'text/plain' && mainType !== 'text/html' && mainType !== 'message/delivery-status')
    || (!!filename && disposition === 'inline')

  if (isAttachment) {
    const fallbackName = isCalendar
      ? 'invite.ics'
      : contentId
        ? `${contentId}.${mainType.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'bin'}`
        : `attachment.${mainType.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'bin'}`
    out.attachments.push({
      filename: filename || fallbackName,
      contentType: mainType,
      ...(disposition ? { contentDisposition: disposition } : {}),
      ...(contentId ? { contentId } : {}),
      bytes: decodedBytes,
      size: decodedBytes.byteLength,
    })
    return headers
  }

  const decodedText = decodeCharset(decodedBytes, ct.params.charset)
  if (mainType === 'text/html') {
    if (decodedText.trim()) out.htmls.push(decodedText)
  } else if (mainType === 'text/plain' || mainType === 'message/delivery-status') {
    if (decodedText.trim()) out.texts.push(decodedText)
  }
  return headers
}

/** Parses raw RFC 5322 / MIME bytes into decoded headers, text, HTML, and attachments. */
export function parseMimeEmail(raw: Uint8Array<ArrayBuffer> | string): ParsedMimeEmail {
  const bytes = typeof raw === 'string' ? asciiBytes(raw) : raw
  const collector: Collector = { texts: [], htmls: [], attachments: [] }
  const headers = walkPart(bytes, collector, 0)
  const text = collector.texts.join('\n\n').trim()
  const html = collector.htmls.length ? collector.htmls.join('\n') : undefined
  return {
    headers,
    text,
    ...(html ? { html } : {}),
    attachments: collector.attachments,
  }
}
