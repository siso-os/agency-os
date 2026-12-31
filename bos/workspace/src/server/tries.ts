// origin: a partner's count of wrong sign-ins, taken over as rules. Reserve capacity before the asynchronous password check.
// A successful sign-in releases its reservation. Independent limits cover shared networks,
// individual accounts and returning devices. All reservations expire.
import type { Keep } from './sql.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE
export const FREE = 5, FREE_ADDRESS = 30, MOST_NAME = 20, SLOW = 30_000, LONGEST = 15 * MINUTE
const MANY = 10_000, KEPT = 2_000
/** Whoever has an IPv6 address has a whole street of them: the first four groups are one house. */
export function placeOf(from: string): string {
  const one = from.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '')
  if (!one.includes(':')) return one || 'unknown'
  const four = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(one)?.[1]
  if (four) return four
  const [head = '', tail = ''] = one.split('::'), a = head ? head.split(':') : [], z = tail ? tail.split(':') : [], all = one.includes('::') ? [...a, ...Array<string>(Math.max(0, 8 - a.length - z.length)).fill('0'), ...z] : a
  return `${all.slice(0, 4).map((each) => each.replace(/^0+(?=.)/, '') || '0').join(':')}::/64`
}
const hash = async (words: string) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words))).slice(0, 12)))
export interface Try { /** The wait in milliseconds; 0 is "go on". */ wait: number; /** It was right: what it cost goes back, and so does what this one missed before. */ right(): void; /** Right so far, and there is more to come: only this try goes back. */ back(): void }

export async function openTries({ secrets }: Pick<Keep, 'secrets'>, part: string) {
  const KEY = `limits/${part}`, seen = new Map<string, number[]>()
  for (const [key, at] of JSON.parse((await secrets.get(KEY).catch(() => null)) ?? '[]') as [string, number[]][]) seen.set(key, at)
  let saving: Promise<unknown> | undefined, again = false
  const save = () => { if (saving) { again = true; return } saving = secrets.put(KEY, JSON.stringify([...seen].slice(-KEPT))).catch((error) => console.error(error)).then(() => { saving = undefined; if (again) { again = false; save() } }) }
  const of = (key: string, now: number) => (seen.get(key) ?? []).filter((at) => now - at < HOUR)
  const set = (key: string, at: number[]) => { seen.delete(key); if (at.length) seen.set(key, at.slice(-60)) }
  /** Past the free ones each wait is twice the one before. */
  const left = (at: number[], free: number, now: number) => (at.length < free ? 0 : Math.max(0, at.at(-1)! + Math.min(LONGEST, MINUTE * 2 ** (at.length - free)) - now))
  return {
    async take(name: string, from: string, /** The device, when it was in under this name before. */ known?: string, now = Date.now()): Promise<Try> {
      const who = name.trim().toLowerCase(), place = placeOf(from), [one, address, every] = await Promise.all([hash(known ? `known ${known} ${who}` : `one ${who} ${place}`), hash(`from ${place}`), hash(`name ${who}`)])
      // From here to the end of this function nothing waits: of a hundred at once each sees the one before it.
      const mine = of(one!, now), theirs = of(address!, now), all = of(every!, now), stop = Math.max(left(mine, FREE, now), left(theirs, FREE_ADDRESS, now), !known && all.length >= MOST_NAME ? all.at(-1)! + SLOW - now : 0)
      if (stop > 0) return { wait: stop, right() {}, back() {} }
      set(one!, [...mine, now]); set(address!, [...theirs, now]); set(every!, [...all, now])
      for (const key of seen.keys()) { if (seen.size <= MANY) break; seen.delete(key) }
      save()
      const less = (many: number) => { for (const key of [one!, address!, every!]) { const at = of(key, now); set(key, at.slice(0, Math.max(0, at.length - many))) } save() }
      return { wait: 0, right: () => less(of(one!, now).length), back: () => less(1) }
    },
  }
}
export type Tries = Awaited<ReturnType<typeof openTries>>
