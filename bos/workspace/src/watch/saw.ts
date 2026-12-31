// origin: partner. What our own watcher outside (`packages/siso-blocks/watch`) says when it is called: each address of the business as the internet
// sees it, now and over ninety days. Whatever answers there is a stranger until it is read here: only what has the right form is taken. Pure.
import type { Two } from '../keys/services.ts'

/** `blind`: it could not look, which is neither up nor down. */
export type SawState = 'up' | 'down' | 'blind'
/** `bars`: a letter for each of the last ninety days, the oldest first: " " not watched, "0" up all day, "1" down for under a quarter of an hour, "2" under an hour, "3" longer. */
export interface SawPart { id: string; name: Two; state: SawState; since: number; bars: string; /** Of a hundred. */ share?: number; address?: string }
export interface Saw { /** When it last looked, by its own clock. */ looked: number; /** The page a customer may see. */ page?: string; parts: SawPart[] }
export const MOST_PARTS = 30, /** It looks every minute: after so long it is asleep, though it answers. */ ASLEEP = 10 * 60_000
const words = (said: unknown): string | undefined => (typeof said === 'string' && said.trim() ? said.trim().slice(0, 60) : undefined)
const web = (said: unknown): string | undefined => { try { return typeof said === 'string' && said.length < 500 && new URL(said).protocol === 'https:' ? said : undefined } catch { return undefined } }
const isThing = (said: unknown): said is Record<string, unknown> => !!said && typeof said === 'object' && !Array.isArray(said)
export function readSaw(bytes: Uint8Array): Saw | undefined {
  let said: unknown; try { said = JSON.parse(new TextDecoder().decode(bytes)) } catch { return undefined }
  if (!isThing(said) || said.is !== 'watcher' || typeof said.looked !== 'number' || !Array.isArray(said.parts)) return undefined
  const page = web(said.page), parts = said.parts.slice(0, MOST_PARTS).flatMap((one: unknown): SawPart[] => {
    if (!isThing(one)) return []
    const id = typeof one.id === 'string' && /^[a-z0-9-]{1,40}$/.test(one.id) ? one.id : undefined, both = Array.isArray(one.name) ? one.name : [], en = words(both[0]), vi = words(both[1]) ?? en, address = web(one.address)
    if (!id || !en || !vi || (one.state !== 'up' && one.state !== 'down' && one.state !== 'blind') || typeof one.since !== 'number') return []
    return [{ id, name: [en, vi], state: one.state, since: one.since, bars: typeof one.bars === 'string' && /^[ 0-3]{1,90}$/.test(one.bars) ? one.bars.padStart(90) : ' '.repeat(90), ...(typeof one.share === 'number' && one.share >= 0 && one.share <= 100 ? { share: one.share } : {}), ...(address ? { address } : {}) }]
  })
  return { looked: said.looked, ...(page ? { page } : {}), parts }
}
