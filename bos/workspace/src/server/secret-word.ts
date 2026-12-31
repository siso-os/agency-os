// origin: siso build. Passwords as they are kept: stretched with PBKDF2 (six times a hundred thousand rounds of SHA-256, one after the other,
// because an isolate does a hundred thousand at once and no more), each with its own salt. The number of times stands beside
// it, so it can grow without anybody losing theirs.
const TIMES = 6, ROUNDS = 100_000, words = new TextEncoder()
const hex = (bytes: Uint8Array) => [...bytes].map((one) => one.toString(16).padStart(2, '0')).join('')
const unhex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (two) => parseInt(two, 16))

async function stretch(word: string, salt: Uint8Array<ArrayBuffer>, times: number): Promise<Uint8Array<ArrayBuffer>> {
  let now: Uint8Array<ArrayBuffer> = words.encode(word.normalize('NFKC'))
  for (let n = 0; n < times; n++) now = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, await crypto.subtle.importKey('raw', now, 'PBKDF2', false, ['deriveBits']), 256))
  return now
}
/** Takes as long wherever the two part ways. */
export function alike(a: Uint8Array, b: Uint8Array): boolean { let off = a.length ^ b.length; for (let n = 0; n < a.length; n++) off |= a[n]! ^ (b[n] ?? 0); return off === 0 }

export async function keepWord(word: string): Promise<string> { const salt = crypto.getRandomValues(new Uint8Array(16)); return `p1:${TIMES}:${hex(salt)}:${hex(await stretch(word, salt, TIMES))}` }
/** For a name nobody has, the same work is done: how long the answer takes says nothing. */
const NOBODY = `p1:${TIMES}:${'0'.repeat(32)}:${'0'.repeat(64)}`
export async function isWord(word: string, kept: string | undefined): Promise<boolean> {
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
