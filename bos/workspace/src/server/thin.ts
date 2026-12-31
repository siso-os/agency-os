// origin: siso build. The smaller pictures of the shop, made when the first phone asks for one and kept at hand after that. A few at a time, so a page full of new pictures does
// not hold the business up: whoever would wait too long gets the picture as it was brought.
type Bytes = Uint8Array<ArrayBuffer>
export interface Few { /** Made at the same time. */ at?: number; /** Waiting behind those, before we say no. */ line?: number; /** Kept at hand. */ hand?: number }
/** Nothing: it could not be made, or too many are waiting. The caller sends the whole picture. */
export function openThin(load: (ref: string) => Promise<{ bytes: Uint8Array } | null>, fit: (bytes: Uint8Array, wide: number) => Promise<Bytes | undefined>, { at = 2, line = 60, hand = 240 }: Few = {}) {
  const kept = new Map<string, Promise<Bytes | undefined>>(), waits: (() => void)[] = []; let busy = 0
  const turn = async () => { if (busy < at) { busy += 1; return } await new Promise<void>((go) => { waits.push(go) }) }
  const next = () => { const go = waits.shift(); if (go) go(); else busy -= 1 }
  return async (ref: string, wide: number): Promise<Bytes | undefined> => {
    const key = `${wide} ${ref}`, had = kept.get(key); if (had) { kept.delete(key); kept.set(key, had); return had }
    if (waits.length >= line) return undefined
    const made = (async () => { await turn(); try { const one = await load(ref); return one ? await fit(one.bytes, wide) : undefined } catch { return undefined } finally { next() } })()
    kept.set(key, made); if (kept.size > hand) kept.delete(kept.keys().next().value!)
    return made
  }
}
