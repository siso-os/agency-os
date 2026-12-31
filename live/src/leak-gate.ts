// origin: siso build. Leak-prevention gate that redacts stream keys, credentials, bearer tokens, and private hosts.

const PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'rtmp-url', regex: /rtmps?:\/\/[^\s"'<>]+/gi },
  { label: 'url-creds', regex: /https?:\/\/[^/\s:@]+:[^/\s@]+@[^\s"'<>]+/gi },
  { label: 'bearer', regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi },
  { label: 'stream-key', regex: /(stream[_-]?key|ingest[_-]?key|rtmp[_-]?key)\s*[:=]\s*["']?[A-Za-z0-9\-_]{8,}["']?/gi },
  { label: 'private-ip', regex: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})\b/g },
]

export interface LeakScanResult {
  safe: boolean
  findings: string[]
  redacted: string
}

/** Scan and redact secrets or private addresses before text leaves the sidecar into logs or agent messages. */
export function scanForLeaks(text: string): LeakScanResult {
  const findings: string[] = []
  let redacted = text
  for (const rule of PATTERNS) {
    rule.regex.lastIndex = 0
    if (rule.regex.test(redacted)) {
      findings.push(rule.label)
      rule.regex.lastIndex = 0
      redacted = redacted.replace(rule.regex, `[redacted:${rule.label}]`)
    }
  }
  return { safe: findings.length === 0, findings, redacted }
}

/** Strip keys whose names look sensitive from a structured diagnostic object. */
export function sanitizeDiagnostic<T extends Record<string, unknown>>(input: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (/(secret|token|password|stream.?key|credential|auth)/i.test(key)) {
      out[key] = '[redacted]'
      continue
    }
    if (typeof value === 'string') {
      out[key] = scanForLeaks(value).redacted
    } else {
      out[key] = value
    }
  }
  return out
}
