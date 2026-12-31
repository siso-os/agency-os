// origin: siso build. A few words to a phone that is asleep, the way every browser takes them (RFC 8030, 8291, 8292): sealed so that
// only that phone can read them, signed so that only this house can send them, and handed to whoever the phone's maker runs for it.
/** Where one phone hears: an address at its maker's and the two keys its words are sealed with. The browser makes all three. */
export interface Line { endpoint: string; p256dh: string; auth: string }
export interface Keys { pub: string; key: JsonWebKey }

type Bytes = Uint8Array<ArrayBuffer>
const CURVE = { name: 'ECDH', namedCurve: 'P-256' }, SIGNS = { name: 'ECDSA', namedCurve: 'P-256' }, text = (words: string) => new TextEncoder().encode(words)
const out = (bytes: ArrayBuffer | Bytes) => { let all = ''; for (const one of new Uint8Array(bytes)) all += String.fromCharCode(one); return btoa(all).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') }
const back = (words: string): Bytes => Uint8Array.from(atob(words.replaceAll('-', '+').replaceAll('_', '/')), (one) => one.charCodeAt(0))
const joined = (...parts: Uint8Array[]): Bytes => { const all = new Uint8Array(parts.reduce((sum, one) => sum + one.length, 0)); let at = 0; for (const one of parts) { all.set(one, at); at += one.length } return all }

/** Only the makers' own houses. A server that posts to any address it is given can be sent into its own network. */
const HOUSES = [/^fcm\.googleapis\.com$/, /^jmt\d+\.google\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.services\.mozilla\.com$/]
export function readLine(given: unknown): Line | null {
  const { endpoint, keys } = (given ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
  if (typeof endpoint !== 'string' || endpoint.length > 1_000 || typeof keys?.p256dh !== 'string' || typeof keys.auth !== 'string') return null
  try {
    const at = new URL(endpoint)
    if (at.protocol !== 'https:' || at.port || at.username || !HOUSES.some((one) => one.test(at.hostname)) || back(keys.p256dh).length !== 65 || back(keys.auth).length !== 16) return null
    return { endpoint: at.href, p256dh: keys.p256dh, auth: keys.auth }
  } catch { return null }
}
/** The house's own pair. The phone keeps the open half, and takes words from nobody else. */
export async function makeKeys(): Promise<Keys> { const pair = await crypto.subtle.generateKey(SIGNS, true, ['sign', 'verify']); return { pub: out(await crypto.subtle.exportKey('raw', pair.publicKey)), key: await crypto.subtle.exportKey('jwk', pair.privateKey) } }

const derive = async (from: Bytes, salt: Bytes, info: Bytes, long: number): Promise<Bytes> => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', from, 'HKDF', false, ['deriveBits']), long * 8))
/** The words as only this phone can read them. */
export async function seal(words: string, { p256dh, auth }: Pick<Line, 'p256dh' | 'auth'>): Promise<Bytes> {
  const theirs = back(p256dh), salt = crypto.getRandomValues(new Uint8Array(16)), pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']) as CryptoKeyPair, ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, CURVE, false, []) }, pair.privateKey, 256))
  const mixed = await derive(shared, back(auth), joined(text('WebPush: info\0'), theirs, ours), 32), key = await derive(mixed, salt, text('Content-Encoding: aes128gcm\0'), 16), nonce = await derive(mixed, salt, text('Content-Encoding: nonce\0'), 12)
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']), joined(text(words), new Uint8Array([2])))
  return joined(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, new Uint8Array(body))
}
/** Who sends it, to be shown at that phone maker's door for half a day. */
export async function pass(endpoint: string, { key }: Keys, from: string, now = Date.now()): Promise<string> {
  const said = `${out(text('{"typ":"JWT","alg":"ES256"}'))}.${out(text(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43_200, sub: from })))}`
  return `${said}.${out(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('jwk', key, SIGNS, false, ['sign']), text(said)))}`
}
/** What came of it. `gone`: that phone hears nothing from us any more, and its line is to be forgotten. A way out that refuses
 *  (ZERO_EGRESS=1, `egress.ts`) is `not`: nothing left, and the phone keeps its line. */
export type Came = 'sent' | 'gone' | 'not'
export async function send(line: Line, words: string, keys: Keys, { from, lasts = 86_400, soon, tag, fetch: way = fetch }: { from: string; lasts?: number; /** It wakes the phone. */ soon?: boolean; /** Takes the place of an older one that was not delivered yet. */ tag?: string; /** The way out: the server's own (`serve()`), the platform's where none is given. */ fetch?: typeof fetch }): Promise<Came> {
  try {
    const answer = await way(line.endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), body: await seal(words, line),
      headers: { authorization: `vapid t=${await pass(line.endpoint, keys, from)}, k=${keys.pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(lasts), urgency: soon ? 'high' : 'normal', ...(tag ? { topic: tag } : {}) },
    })
    void answer.body?.cancel().catch(() => {})
    return answer.ok ? 'sent' : answer.status === 404 || answer.status === 410 ? 'gone' : 'not'
  } catch { return 'not' }
}
