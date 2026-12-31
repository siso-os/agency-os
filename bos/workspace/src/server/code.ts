// origin: a partner's second step, taken over as code. Authenticator interoperability follows RFC 4648, 4226 and 6238.
export const DIGITS = 6
export const SPARE = 10
export const STEP = 30
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
type Secret = Uint8Array<ArrayBuffer>

// Read one symbol at a time from adjacent octets. The last symbol is zero-padded.
export function asText(bytes: Uint8Array): string {
  return Array.from({ length: Math.ceil(bytes.length * 8 / 5) }, (_, i) => {
    const bit = i * 5, offset = bit >> 3
    const pair = bytes[offset]! * 256 + (bytes[offset + 1] ?? 0)
    return alphabet[(pair >> (11 - bit % 8)) & 31]
  }).join('')
}

export function fromText(text: string): Secret {
  const symbols = Array.from(text.toUpperCase().replace(/[=\s-]+/g, ''), letter => {
    const value = alphabet.indexOf(letter)
    if (value === -1) throw new Error('Not a key')
    return value
  })
  return Uint8Array.from({ length: Math.floor(symbols.length * 5 / 8) }, (_, i) => {
    const bit = i * 8, offset = Math.floor(bit / 5)
    const window = symbols[offset]! * 1024 + symbols[offset + 1]! * 32 + (symbols[offset + 2] ?? 0)
    return (window >>> (7 - bit % 5)) & 255
  })
}

export async function codeAt(key: Secret, step: number, digits = DIGITS): Promise<string> {
  const hmac = await crypto.subtle.importKey('raw', key, { hash: 'SHA-1', name: 'HMAC' }, false, ['sign'])
  const counter = new DataView(new ArrayBuffer(8))
  counter.setBigUint64(0, BigInt(step))
  const digest = new DataView(await crypto.subtle.sign('HMAC', hmac, counter))
  const offset = digest.getUint8(digest.byteLength - 1) & 0xf
  const truncated = digest.getUint32(offset) & 0x7fffffff
  return (truncated % (10 ** digits)).toString().padStart(digits, '0')
}

export const stepAt = (at: number) => Math.floor(at / (1000 * STEP))

export async function stepOf(key: Secret, code: string, used: number, now = Date.now(), current = () => true): Promise<number | null> {
  if (code.length !== DIGITS || /[^0-9]/.test(code)) return null
  const center = stepAt(now)
  // Complete every comparison before consulting the session, even on a replay.
  const checked = await Promise.all([-1, 0, 1].map(async delta => {
    const counter = center + delta, expected = await codeAt(key, counter)
    let difference = 0
    for (let i = DIGITS; i-- > 0;) difference |= code.charCodeAt(i) ^ expected.charCodeAt(i)
    return difference === 0 && counter > used ? counter : null
  }))
  return current() ? checked.find(value => value !== null) ?? null : null
}
export const newKey = () => asText(crypto.getRandomValues(new Uint8Array(20)))
/** What the QR code says: whose business, whose name, and the key. */
export function addressOf(house: string, name: string, key: string): string { const of = encodeURIComponent(house.replaceAll(':', ' ').trim() || 'Business'); return `otpauth://totp/${of}:${encodeURIComponent(name)}?secret=${key}&issuer=${of}&algorithm=SHA1&digits=${DIGITS}&period=${STEP}` }

/** Read off paper without a doubt: no 0 and o, no 1, l and i. Sixteen of them are too many to guess, so a plain hash is enough to keep. */
const PRINTED = 'abcdefghjkmnpqrstuvwxyz23456789', LONG = 16
export const spareOf = (typed: string): string | null => { const bare = typed.toLowerCase().replace(/[\s-]/g, ''); return bare.length === LONG && [...bare].every((one) => PRINTED.includes(one)) ? bare : null }
export function newSpare(): string {
  let out = ''
  // A byte past the last whole round would make the first letters likelier.
  while (out.length < LONG) for (const one of crypto.getRandomValues(new Uint8Array(LONG))) if (one < 256 - (256 % PRINTED.length) && out.length < LONG) out += PRINTED[one % PRINTED.length]
  return out.match(/.{4}/g)!.join('-')
}
