// origin: siso build. Passwords as they are kept: stretched with PBKDF2 (six times a hundred thousand rounds of SHA-256, one after the other,
// because an isolate does a hundred thousand at once and no more), each with its own salt. The number of times stands beside
// it, so it can grow without anybody losing theirs.
import { pbkdf2 as pbkdf2Cb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const pbkdf2 = promisify(pbkdf2Cb)
const TIMES = 6, ROUNDS = 100_000, words = new TextEncoder()
export const LEGACY_PBKDF2_PREFIX = 'legacy-pbkdf2-sha256'
export const LEGACY_PBKDF2_ROUNDS = 260_000
const LEGACY_KEY_LEN = 32
const HEX64 = /^[0-9a-f]{64}$/i
const ZERO32 = Buffer.alloc(LEGACY_KEY_LEN)

const hex = (bytes: Uint8Array) => [...bytes].map((one) => one.toString(16).padStart(2, '0')).join('')
const unhex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (two) => parseInt(two, 16))

async function stretch(word: string, salt: Uint8Array<ArrayBuffer>, times: number): Promise<Uint8Array<ArrayBuffer>> {
  let now: Uint8Array<ArrayBuffer> = words.encode(word.normalize('NFKC'))
  for (let n = 0; n < times; n++) now = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, await crypto.subtle.importKey('raw', now, 'PBKDF2', false, ['deriveBits']), 256))
  return now
}
/** Takes as long wherever the two part ways. */
export function alike(a: Uint8Array, b: Uint8Array): boolean { let off = a.length ^ b.length; for (let n = 0; n < a.length; n++) off |= a[n]! ^ (b[n] ?? 0); return off === 0 }

/** Encode a legacy PBKDF2-HMAC-SHA256 hash (UTF-8 salt bytes) for storage in Agency OS.
 *  Salt is stored as base64 of its UTF-8 bytes so arbitrary UTF-8 salts round-trip losslessly. */
export function encodeLegacyPbkdf2Word(passHashHex: string, salt: string, rounds = LEGACY_PBKDF2_ROUNDS): string {
  if (!HEX64.test(passHashHex)) throw new Error('Expected a 32-byte hex pass_hash')
  if (typeof salt !== 'string' || !salt.length) throw new Error('Expected a non-empty salt')
  if (!Number.isSafeInteger(rounds) || rounds < 1) throw new Error('Expected positive integer rounds')
  return `${LEGACY_PBKDF2_PREFIX}:${rounds}:${Buffer.from(salt, 'utf8').toString('base64')}:${passHashHex.toLowerCase()}`
}

export function isLegacyPbkdf2Word(kept: string | undefined): boolean {
  return typeof kept === 'string' && kept.startsWith(`${LEGACY_PBKDF2_PREFIX}:`)
}

/** Verify a password against a legacy PBKDF2-HMAC-SHA256 hash.
 *  Salt is encoded as raw UTF-8 string bytes (Buffer.from(salt, 'utf8')), NEVER hex-decoded. */
export async function verifyLegacyPbkdf2Password(word: string, passHashHex: string, salt: string, rounds = LEGACY_PBKDF2_ROUNDS): Promise<boolean> {
  if (!Number.isSafeInteger(rounds) || rounds < 1) return false
  const validHex = HEX64.test(passHashHex)
  const expected = validHex ? Buffer.from(passHashHex, 'hex') : ZERO32
  const derived = await pbkdf2(Buffer.from(word, 'utf8'), Buffer.from(salt, 'utf8'), rounds, LEGACY_KEY_LEN, 'sha256')
  const matched = derived.length === expected.length && timingSafeEqual(derived, expected)
  return validHex && matched
}

export async function keepWord(word: string): Promise<string> { const salt = crypto.getRandomValues(new Uint8Array(16)); return `p1:${TIMES}:${hex(salt)}:${hex(await stretch(word, salt, TIMES))}` }
/** For a name nobody has, the same work is done: how long the answer takes says nothing. */
const NOBODY = `p1:${TIMES}:${'0'.repeat(32)}:${'0'.repeat(64)}`
export async function isWord(word: string, kept: string | undefined): Promise<boolean> {
  if (isLegacyPbkdf2Word(kept)) {
    const parts = kept!.split(':')
    if (parts.length !== 4) return false
    const [, roundsText, saltB64, hashHex] = parts
    const rounds = Number(roundsText)
    if (!Number.isSafeInteger(rounds) || rounds < 1 || !saltB64 || !hashHex) return false
    const salt = Buffer.from(saltB64, 'base64').toString('utf8')
    return verifyLegacyPbkdf2Password(word, hashHex, salt, rounds)
  }
  const [, times, salt, hash] = (kept ?? NOBODY).split(':')
  return alike(await stretch(word, unhex(salt!), Number(times)), unhex(hash!)) && !!kept
}

/** What everybody tries first. */
const FIRST_TRIED = /^(?:pass(?:word|wort)?|mat ?khau|qwerty|asdf|letmein|welcome|admin|iloveyou|abc|123|0123|xinchao)[\W\d_]*$/i
export const LEAST = 10, MOST = 200
/** Why this may not be a password, or nothing. Long beats clever: no rule about capitals and signs. */
export function weak(word: string, theirs: string[]): 'short' | 'long' | 'easy' | 'own' | null {
  const plain = word.normalize('NFKC').toLowerCase(), bare = plain.replace(/[\W_]/g, '')
  if ([...word].length < LEAST) return 'short'
  if (word.length > MOST) return 'long'
  if (new Set(plain).size < 4 || FIRST_TRIED.test(plain) || '01234567890123456789'.includes(plain) || 'abcdefghijklmnopqrstuvwxyz'.includes(plain) || 'qwertyuiopasdfghjklzxcvbnm'.includes(plain)) return 'easy'
  if (theirs.some((one) => { const name = one.toLowerCase().replace(/[\W_]/g, ''); return name.length > 3 && bare.replace(name, '').length < 5 && bare.includes(name) })) return 'own'
  return null
}
