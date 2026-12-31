// origin: siso build. The addresses only one reader has: where they say yes, where they leave, and the sign that counts a press once. Each is made from who it is for and a
// secret of this house, so nothing has to be kept for them, and nobody can make one up. Runs on the server only.
import { newKey } from '../doors/keys.ts'
import type { Keep } from '../server/sql.ts'

export type NewsKey = 'yes' | 'out'
export interface NewsKeys {
  /** The last part of the address where this reader says yes, or leaves. */ keyOf(what: NewsKey, reader: string): Promise<string>
  /** Whose it is, where it is one of ours. */ whose(what: NewsKey, key: string): Promise<string | undefined>
  /** The sign in the links of one letter to one reader: which line of the envelope they had, and that it is ours. Never who. */ signOf(letter: string, reader: string, half: 0 | 1): Promise<string>
  /** Whether a sign belongs to this letter, and from which half. */ signs(letter: string, sign: string): Promise<0 | 1 | undefined>
}
const HELD = 'news/secret', bytes = (words: string) => new TextEncoder().encode(words)

export async function openKeys(secrets: Pick<Keep['secrets'], 'get' | 'put'>): Promise<NewsKeys> {
  let own: Promise<CryptoKey> | undefined
  const made = async () => { let held = await secrets.get(HELD); if (!held) { held = newKey() + newKey(); await secrets.put(HELD, held) } return crypto.subtle.importKey('raw', bytes(held), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) }
  const seal = async (long: number, ...parts: string[]) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', await (own ??= made()), bytes(parts.join('\n')))))).replace(/\+/g, '-').replace(/\//g, '_').slice(0, long)
  return {
    keyOf: async (what, reader) => `${reader}.${await seal(22, what, reader)}`,
    async whose(what, key) { const at = key.lastIndexOf('.'), reader = key.slice(0, at); return at > 0 && key.length < 120 && key === `${reader}.${await seal(22, what, reader)}` ? reader : undefined },
    async signOf(letter, reader, half) { const who = `${half}${await seal(10, 'who', letter, reader)}`; return `${who}${await seal(8, 'sign', letter, who)}` },
    async signs(letter, sign) { const who = sign.slice(0, 11); return /^[01][\w-]{18}$/.test(sign) && sign === `${who}${await seal(8, 'sign', letter, who)}` ? (Number(sign[0]) as 0 | 1) : undefined },
  }
}
