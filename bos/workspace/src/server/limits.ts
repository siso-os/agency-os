// origin: siso build. So much in a while, and then a pause, also after the server was started again: a limit that forgets itself is one for
// whoever makes it fall over. Kept beside the workspace under a hash of whom it counts, and thrown away when its time is over.
import type { Keep } from './sql.ts'

interface Count { n: number; from: number }
const MANY = 10_000
/** A short name for an address or a number, so neither is written down. */
const short = (of: string) => { let a = 0xdeadbeef, z = 0x41c6ce57; for (let n = 0; n < of.length; n += 1) { const at = of.charCodeAt(n); a = Math.imul(a ^ at, 2654435761); z = Math.imul(z ^ at, 1597334677) } a ^= a >>> 16; z ^= z >>> 13; return `${(z >>> 0).toString(36)}${(a >>> 0).toString(36)}` }

/** The limits of one part of the server. Ask for all of them first, then wait for `ready`. */
export function limits(keep: Pick<Keep, 'secrets'>, part: string) {
  const { secrets } = keep, load: ((name: string, text: string) => boolean)[] = [], lost = (error: unknown) => console.error(error)
  const key = (name: string, of: string) => `limits/${part}/${name}/${of}`
  let reading: Promise<void> | undefined
  /** The same as `slowed` (inbox/wires/web.ts), and it remembers. */
  const slowed = (name: string, most: number, per: number) => {
    const seen = new Map<string, Count>(); let swept = Date.now()
    load.push((full, text) => { if (!full.startsWith(`${name}/`)) return false; const one = JSON.parse(text) as Count; if (Date.now() - one.from > per) return false; seen.set(full.slice(name.length + 1), one); return true })
    const put = (of: string, one: Count) => { seen.set(of, one); void secrets.put(key(name, of), JSON.stringify(one)).catch(lost) }
    return (whom: string, now = Date.now()): boolean => {
      const of = short(whom)
      if (now - swept > per || seen.size > MANY) { swept = now; for (const [id, one] of seen) if (now - one.from > per) { seen.delete(id); void secrets.take(key(name, id)).catch(lost) } }
      const one = seen.get(of)
      if (!one || now - one.from > per) { put(of, { n: 1, from: now }); return false }
      // Over is over: how far over is not written down.
      if (one.n <= most) put(of, { ...one, n: one.n + 1 })
      return one.n >= most
    }
  }
  return {
    slowed,
    /** A form anybody can press. One address has `each` of them whatever the form, enough for a whole office behind it and never all there are. Each form has
     *  `all`: half for whoever is not signed in, half kept for whoever is. What is refused is taken from nobody: one that goes on pressing stops only itself. */
    fair(name: string, each: number, all: number, per: number) {
      const own = slowed(name, each, per), out = slowed(`${name}-out`, all / 2, per), inside = slowed(`${name}-in`, all / 2, per)
      return (whom: string, form: string, signedIn: boolean): boolean => own(whom) || (signedIn ? inside : out)(form)
    },
    /** What came from whom and is still ahead, by the moment it is over. */
    ahead(name: string) {
      const kept = new Map<string, Record<string, number>>(), now = Date.now(), still = (all: Record<string, number>, at: number) => Object.fromEntries(Object.entries(all).filter(([, until]) => until > at))
      load.push((full, text) => { if (!full.startsWith(`${name}/`)) return false; const all = still(JSON.parse(text) as Record<string, number>, now); if (!Object.keys(all).length) return false; kept.set(full.slice(name.length + 1), all); return true })
      return {
        add(whom: string, id: string, until: number) { const of = short(whom), all = { ...still(kept.get(of) ?? {}, Date.now()), [id]: until }; kept.set(of, all); void secrets.put(key(name, of), JSON.stringify(all)).catch(lost) },
        has: (whom: string, id: string) => id in (kept.get(short(whom)) ?? {}),
      }
    },
    /** Reads what was counted before. */
    ready: () => (reading ??= secrets.list(`limits/${part}/`).then((all) => { for (const [full, text] of all) if (!load.some((one) => one(full.slice(`limits/${part}/`.length), text))) void secrets.take(full).catch(lost) }).catch((error) => { reading = undefined; throw error })),
  }
}
