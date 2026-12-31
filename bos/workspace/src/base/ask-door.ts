// origin: siso build. Asks one of a module's own doors and gives a plain answer: it is there, it waits for somebody's yes, or why not. With a server the
// server judges and writes. A workspace that is kept in this browser has no doors, so the same rules run here and write to the browser.
import type { Box } from './box.ts'
import type { ModuleRequest } from './server-kind.ts'

/** `why`: one short word of the module's rules, or a whole sentence of the house. `away`: nobody answered, so it may or may not be there. */
export type DoorSaid<T = unknown> = { ok: true; value?: T; /** It waits for somebody's yes, in these words. */ asked?: string } | { ok: false; why: string; away?: true }

async function read<T>(answer: Response): Promise<DoorSaid<T>> {
  const said = (await answer.json().catch(() => null)) as (T & { why?: string; asked?: { words: string } }) | null
  if (!answer.ok) return { ok: false, why: said?.why ?? 'other' }
  return said?.asked ? { ok: true, asked: said.asked.words } : { ok: true, ...(said ? { value: said } : {}) }
}

/** `door`: the source's own way to it, absent without a server. `rules`: the module's requests, fetched only where they have to run here. */
export async function askDoor<T = unknown>(box: Box, { door, path, query = {}, body, rules }: {
  door?: () => Promise<Response>; path: string; query?: Record<string, string>; body?: Record<string, unknown>; rules: () => Promise<readonly ModuleRequest[]>
}): Promise<DoorSaid<T>> {
  // What was typed a moment ago is judged with it, so it has to be there first.
  const before = await box.settled()
  if (before.state === 'waiting') return { ok: false, why: 'away', away: true }
  if (door) { try { return await read<T>(await door()) } catch { return { ok: false, why: 'away', away: true } } }
  const method = body ? 'POST' : 'GET', route = (await rules()).find((one) => one.path === path && one.method === method)
  if (!route || !('run' in route)) return { ok: false, why: 'other' }
  const answer = await route.run({ here: box, who: box.me, query: new URLSearchParams(query), body: body ?? {} } as Parameters<typeof route.run>[0])
  if ('response' in answer) return read<T>(answer.response)
  if ('value' in answer) return { ok: true, value: answer.value as T }
  box.quietly(() => { for (const { of, item, now } of answer.changes) if (now) box.put(of, now as never); else box.drop(of, item) })
  const saved = await box.settled()
  return saved.state === 'refused' ? (saved.deed ? { ok: true, asked: saved.why } : { ok: false, why: saved.why }) : { ok: true }
}

/** The words for an answer that is a no: the module's own for its short words, else the sentence that came with it. */
export const whyNot = <K extends string>(said: Extract<DoorSaid, { ok: false }>, words: Record<K | 'away' | 'other', string>): string =>
  said.why in words ? words[said.why as K] : said.why.includes(' ') ? said.why : words.other
