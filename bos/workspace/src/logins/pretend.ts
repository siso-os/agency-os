// origin: siso build. The lock of a made-up shop: there is no server behind it, so its passwords are made up as well, and any password proves who sits
// there. What a server writes down (who looked, since when) is written the same way.
import type { Box } from '../base/box.ts'
import { Unsure, type Source, type Sure } from '../base/model.ts'
import { keeps, mayReveal, noted } from './logins.ts'

const TEN = 10 * 60_000, WORDS = ['oak', 'clay', 'linen', 'copper', 'willow', 'cedar', 'flint', 'amber', 'moss', 'slate']
const made = (id: string) => { let n = 7; for (const one of id) n = (n * 31 + one.charCodeAt(0)) >>> 0; return `${WORDS[n % 10]}-${WORDS[(n >>> 4) % 10]}-${100 + (n % 900)}` }
/** `pay`: what people are paid waits for the second look too, as it does on a server. */
export function pretendLogins(box: Box, { pay = false }: { pay?: boolean } = {}): Required<Pick<Source, 'logins' | 'sure'>> {
  const own = new Map<string, string>(); let until = 0
  const now = (): Sure => ({ asks: pay, code: false, until })
  const sure = (id: string, write = false) => {
    const one = box.one('login', id), me = box.one('person', box.me)
    if (!one || !(write ? keeps(one, me) : mayReveal(box, one, me))) throw new Error('Login unavailable')
    if (until <= Date.now()) throw new Unsure('') }
  const note = (id: string, did: 'saw' | 'copied' | 'set') => { const one = box.one('login', id); if (one) box.quietly(() => box.patch('login', id, noted(one, did, box.me, Date.now()))) }
  return {
    sure: { plays: true, now: async () => now(), prove: async () => { until = Date.now() + TEN; return now() } },
    logins: { async put(id, word) { sure(id, true); own.set(id, word); note(id, 'set') }, async look(id, how) { sure(id); note(id, how); return own.get(id) ?? made(id) } },
  }
}
