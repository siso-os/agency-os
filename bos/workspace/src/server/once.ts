// origin: siso build. What comes from outside can be sent twice: a double press, a phone that tries again. A form carries a key made
// when it opened, and the first answer to that key is written down in the same transaction as what it changed (`do-once`).
import { replay, forgetOnce, onceHere, type OnceRun } from './foundation.ts'
import type { Keep, Run } from './sql.ts'

const lines = (run: Run): OnceRun => (sql, params) => [...run(sql, ...params)]
export interface Ask { key: string; fingerprint: string }
/** What a key looks like: one of ours, and nothing long enough to fill the store with. */
export const ONCE = /^[\w-]{16,64}$/
const NEW = new Error('new')

/** Has this been answered? Looks, and leaves nothing behind. */
export async function answered<R>(keep: Keep, ask: Ask): Promise<{ kept: R } | 'other' | null> {
  try {
    const got = await keep.beside((run) => {
      const first = onceHere<R>(lines(run), ask, () => { throw NEW }, Date.now())
      if (first.kind === 'replayed') replay(keep, run, ask.key.startsWith('s/'))
      return first
    })
    return got.kind === 'replayed' ? { kept: got.value } : got.kind === 'mismatch' ? 'other' : null
  } catch (error) { if (error === NEW) return null; throw error }
}
/** After a week a form that is sent again is a new one. */
const KEPT_FOR = 7 * 86_400_000
/** Writes the answer down; to be run inside the transaction that writes what it is the answer to. */
export const keepAnswer = <R>(ask: Ask, answer: R) => (run: Run) => { const now = Date.now(); forgetOnce(lines(run), KEPT_FOR, now); onceHere(lines(run), ask, () => answer, now) }
