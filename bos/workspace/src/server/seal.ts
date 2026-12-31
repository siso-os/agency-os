// origin: siso build. What the business has to be able to read again (the key of an outside service, the key behind an authenticator app) is
// kept sealed. The key that opens it stands in the server's own surroundings and never in the store, and every seal is bound to the
// name it was made for: a copy of the store gives nothing away, and a sealed value moved to another name does not open.
const words = new TextEncoder()
export const said = (bytes: Uint8Array) => { let out = ''; for (const one of bytes) out += String.fromCharCode(one); return btoa(out) }
export const heard = (text: string) => Uint8Array.from(atob(text), (one) => one.charCodeAt(0))
/** Shorter than this is a word somebody thought of, not a key. */
export const LEAST_KEY = 32

export interface Seal { /** This server has a key of its own. Without one nothing is taken in. */ ready: boolean; shut(name: string, value: string): Promise<string>; /** Null: not ours, moved, changed, or sealed with another key. */ open(name: string, sealed: string): Promise<string | null> }
export function openSeal(own: string | undefined): Seal {
  const ready = !!own && own.trim().length >= LEAST_KEY
  let made: Promise<CryptoKey> | undefined
  const key = () => (made ??= crypto.subtle.importKey('raw', words.encode(own!.trim()), 'HKDF', false, ['deriveKey']).then((from) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: words.encode('business-os'), info: words.encode('seal v1') }, from, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])))
  return {
    ready,
    async shut(name, value) {
      if (!ready) throw new Error('This server has no key to seal with')
      const iv = crypto.getRandomValues(new Uint8Array(12)), kept = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: words.encode(name) }, await key(), words.encode(value)))
      return `v1:${said(iv)}:${said(kept)}`
    },
    async open(name, sealed) {
      const [version, iv, kept] = sealed.split(':')
      if (!ready || version !== 'v1' || !iv || !kept) return null
      try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: heard(iv), additionalData: words.encode(name) }, await key(), heard(kept))) } catch { return null }
    },
  }
}
