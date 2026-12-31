// origin: siso build. The passwords a team shares. Each is locked with a key of its own, and that key with the key of the house (seal.ts): one that is changed
// gets a new key, so what was kept before opens nothing, and the house can change its key without touching a password. Every look is
// written down before the password is handed out.
import type { Box } from '../base/box.ts'
import type { Login } from '../base/model.ts'
import { keeps, mayReveal, noted } from '../logins/logins.ts'
import { heard, said, type Seal } from './seal.ts'
import type { Keep, Run } from './sql.ts'
import { hide } from './say.ts'

/** `at` is the moment on the login it belongs to (`Login.set`): one that was thrown away and made again under the same name does not get it. */
interface Locked { key: string; word: string; at: number; /** Its login is gone since. */ gone?: number }
const HOUR = 3_600_000, bytes = new TextEncoder()
export type LoginVault = ReturnType<typeof openLogins>
export function openLogins({ keep: { secrets }, seal, box, beside }: { keep: Pick<Keep, 'secrets'>; seal: Seal; box: Box; /** Written in the same breath as the next step of the server. */ beside(also: (run: Run) => void): void }) {
  const at = (id: string) => `login/${id}`, own = (raw: Uint8Array<ArrayBuffer>, use: 'encrypt' | 'decrypt') => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use])
  const note = async (one: Login, did: 'saw' | 'copied' | 'set', by: string, now: number) => { box.quietly(() => { box.patch('login', one.id, noted(one, did, by, now)) }); await box.settled() }
  // Session use is recorded in Accounts. It must not mark the user as knowing the password.
  async function unlock(one: Login) {
    const text = await secrets.get(at(one.id)), kept = text ? (JSON.parse(text) as Locked) : null
    if (!kept || kept.at !== one.set?.at) return null
    const raw = await seal.open(`${at(one.id)}/key`, kept.key), [iv, locked] = kept.word.split(':')
    if (!raw || !iv || !locked) return null
    const word = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: heard(iv), additionalData: bytes.encode(at(one.id)) }, await own(heard(raw), 'decrypt'), heard(locked)).then((out) => new TextDecoder().decode(out), () => null)
    if (word === null) return null
    hide(word)
    return word
  }
  return {
    unlock,
    ready: seal.ready,
    /** Both in a turn of the server: what stands on the login and what is locked away go together. */
    async put(one: Login, word: string, by: string, now = Date.now()) {
      if (!keeps(one, box.one('person', by))) throw new Error('Login unavailable')
      const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12)), name = bytes.encode(at(one.id))
      const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: name }, await own(raw, 'encrypt'), bytes.encode(word)))
      hide(word)
      const kept = JSON.stringify({ key: await seal.shut(`${at(one.id)}/key`, said(raw)), word: `${said(iv)}:${said(locked)}`, at: now } satisfies Locked)
      beside((run) => { run('INSERT OR REPLACE INTO secrets (key, value) VALUES (?, ?)', at(one.id), kept) })
      await note(one, 'set', by, now)
    },
    /** Null: there is none, or this server cannot open it any more. */
    async look(one: Login, how: 'saw' | 'copied', by: string, now = Date.now()): Promise<string | null> {
      if (!mayReveal(box, one, box.one('person', by))) return null
      const word = await unlock(one)
      if (word === null) return null
      await note(one, how, by, now)
      return word
    },
    /** A login that was thrown away can be brought back for an hour. Then its password goes for good. */
    async sweep(now = Date.now()) {
      for (const [key, text] of await secrets.list('login/')) {
        const kept = JSON.parse(text) as Locked, there = !!box.one('login', key.slice(6)), { gone, ...rest } = kept
        if (there ? gone : !gone) await secrets.put(key, JSON.stringify(there ? rest : { ...rest, gone: now })); else if (gone && !there && now - gone > HOUR) await secrets.take(key)
      }
    },
  }
}
