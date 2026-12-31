// origin: siso build. The keys to a customer's own page (`server/trade.ts`): six figures sent to them, a link that works once, and what their browser holds
// after that. Only the SHA-256 of each is kept. A code belongs to the browser that asked for it, so nobody guesses at one somebody else was sent, and
// it is gone after five wrong ones. Whoever is unknown gets a ticket as well, which no code opens: from outside the two are the same.
import type { Keep } from './sql.ts'

const MINUTE = 60_000, DAY = 86_400_000
export const CODE_LASTS = 10 * MINUTE, LINK_LASTS = 3 * DAY, IN_LASTS = 30 * DAY, WRONG = 5
const MOST = 5_000, KEY = 'trade/door'
interface Ask { row: string | null; person?: string; code: string; left: number; until: number }
interface Link { row: string; person?: string; by: string; until: number }
interface In { row: string; person?: string; at: number; on: string; until: number }
interface Held { asks: [string, Ask][]; links: [string, Link][]; ins: [string, In][] }
const plain = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const secret = () => plain(crypto.getRandomValues(new Uint8Array(32)))
const hash = async (words: string) => plain(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words))))
/** Six figures, each as likely as any other. */
const sixOf = () => { for (;;) { const [n] = crypto.getRandomValues(new Uint32Array(1)); if (n! < 4_294_000_000) return String(n! % 1_000_000).padStart(6, '0') } }

export async function openLatch({ secrets }: Pick<Keep, 'secrets'>) {
  const held = JSON.parse((await secrets.get(KEY)) ?? '{"asks":[],"links":[],"ins":[]}') as Held, asks = new Map(held.asks), links = new Map(held.links), ins = new Map(held.ins)
  let saving: Promise<unknown> = Promise.resolve()
  const sweep = <T extends { until: number }>(all: Map<string, T>, now: number) => { for (const [key, one] of all) if (one.until <= now) all.delete(key); for (const key of all.keys()) { if (all.size <= MOST) break; all.delete(key) } }
  /** On the disk before anybody is told: a link that was used is used, also after the server fell over. */
  const save = (now = Date.now()) => { sweep(asks, now); sweep(links, now); sweep(ins, now); const next = saving.catch(() => {}).then(() => secrets.put(KEY, JSON.stringify({ asks: [...asks], links: [...links], ins: [...ins] }))); saving = next; return next }
  const fresh = <T extends { until: number }>(all: Map<string, T>, key: string): T | undefined => { const one = all.get(key); return one && one.until > Date.now() ? one : undefined }
  const begin = async (row: string, on: string, person?: string) => { const token = secret(), now = Date.now(); ins.set(await hash(token), { row, ...(person ? { person } : {}), at: now, on, until: now + IN_LASTS }); return token }
  return {
    /** A ticket for whoever asks, and the code that opens it where there is somebody. */
    async ask(row: string | null, person?: string): Promise<{ ticket: string; code: string }> { const ticket = secret(), code = sixOf(), key = await hash(ticket); asks.set(key, { row, ...(person ? { person } : {}), code: await hash(`${ticket} ${code}`), left: WRONG, until: Date.now() + CODE_LASTS }); await save(); return { ticket, code } },
    async enter(ticket: string, code: string, on: string): Promise<{ row: string; person?: string; token: string } | null> {
      const key = await hash(ticket), said = await hash(`${ticket} ${code}`), one = fresh(asks, key); if (!one) return null
      // From here to where it is taken nothing waits: of two at once one is first.
      const right = said === one.code && one.row !== null; one.left -= 1; if (right || one.left <= 0) asks.delete(key)
      const token = right ? await begin(one.row!, on, one.person) : ''; await save(); return right ? { row: one.row!, ...(one.person ? { person: one.person } : {}), token } : null
    },
    async link(row: string, by: string, person?: string): Promise<{ token: string; until: number }> { const token = secret(), until = Date.now() + LINK_LASTS; links.set(await hash(token), { row, ...(person ? { person } : {}), by, until }); await save(); return { token, until } },
    /** Is it one, without using it up. */
    async isLink(token: string): Promise<boolean> { return !!fresh(links, await hash(token)) },
    async use(token: string, on: string): Promise<{ row: string; person?: string; token: string } | null> { const key = await hash(token), one = fresh(links, key); if (!one) return null; links.delete(key); const made = await begin(one.row, on, one.person); await save(); return { row: one.row, ...(one.person ? { person: one.person } : {}), token: made } },
    async who(token: string): Promise<string | null> { return fresh(ins, await hash(token))?.row ?? null },
    async session(token: string): Promise<{ row: string; person?: string } | null> { const one = fresh(ins, await hash(token)); return one ? { row: one.row, ...(one.person ? { person: one.person } : {}) } : null },
    async leave(token: string) { if (ins.delete(await hash(token))) await save() },
    /** Everybody who is in as this customer, and every way in that was given out. */
    async shut(row: string) { let some = 0; for (const all of [asks, links, ins] as Map<string, { row: string | null }>[]) for (const [key, one] of all) if (one.row === row) { all.delete(key); some += 1 } if (some) await save() },
    inside: (row: string) => [...ins.values()].filter((one) => one.row === row && one.until > Date.now()).map(({ at, on, person }) => ({ at, on, ...(person ? { person } : {}) })).sort((a, z) => z.at - a.at),
  }
}
export type Latch = Awaited<ReturnType<typeof openLatch>>
