// origin: siso build. Web-standard crypto helpers (crypto.subtle only) for Node and Cloudflare Workers.
const encoder = new TextEncoder()

export const encodeUtf8 = (text: string): Uint8Array<ArrayBuffer> => encoder.encode(text) as Uint8Array<ArrayBuffer>

/** Constant-time byte comparison so an attacker cannot guess a signature or token byte by byte. */
export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length
  const len = b.length || 1
  for (let i = 0; i < b.length; i += 1) {
    diff |= (a[i % (a.length || 1)] ?? 0) ^ (b[i] ?? 0)
  }
  return diff === 0 && a.length === b.length && len > 0
}

export function equalText(a: string, b: string): boolean {
  return equalBytes(encodeUtf8(a), encodeUtf8(b))
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length))
  crypto.getRandomValues(bytes)
  return bytes
}

export function toBase64(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) out += String.fromCharCode(byte)
  return btoa(out)
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const clean = text.replace(/-/g, '+').replace(/_/g, '/')
  const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4))
  const raw = atob(clean + pad)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i)
  return out
}

export function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function toHex(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
  return out
}

export function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2))
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

export async function sha256Bytes(data: Uint8Array<ArrayBuffer> | string): Promise<Uint8Array<ArrayBuffer>> {
  const raw = typeof data === 'string' ? encodeUtf8(data) : data
  return new Uint8Array(await crypto.subtle.digest('SHA-256', raw))
}

export async function sha256Base64Url(text: string): Promise<string> {
  return toBase64Url(await sha256Bytes(text))
}

export async function sha256Hex(data: Uint8Array<ArrayBuffer> | string): Promise<string> {
  return toHex(await sha256Bytes(data))
}

export async function hmacSha256(secret: Uint8Array<ArrayBuffer> | string, data: Uint8Array<ArrayBuffer> | string): Promise<Uint8Array<ArrayBuffer>> {
  const rawKey = typeof secret === 'string' ? encodeUtf8(secret) : secret
  const rawData = typeof data === 'string' ? encodeUtf8(data) : data
  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, rawData))
}

export async function hmacSha256Hex(secret: Uint8Array<ArrayBuffer> | string, data: Uint8Array<ArrayBuffer> | string): Promise<string> {
  return toHex(await hmacSha256(secret, data))
}

export async function hmacSha256Base64(secret: Uint8Array<ArrayBuffer> | string, data: Uint8Array<ArrayBuffer> | string): Promise<string> {
  return toBase64(await hmacSha256(secret, data))
}
