// origin: siso build. An owner looks at the app as somebody else or as a role. The server checks who may see what and refuses every write;
// here it is written down who looked as whom, and a block with a server of its own is asked as them and only reads.
import { newId, type Look, type Person } from '../base/model.ts'
import type { Here } from './sight.ts'
import type { Keep } from './sql.ts'

/** Synthetic person id used when previewing as a role rather than a named person. */
export const AS_A_ROLE = 'as-a-role'
/** So long one look lasts, and so long it stays written down. */
export const LOOK_LASTS = 30 * 60_000, LOOK_KEPT = 400 * 24 * 3_600_000
interface Kept extends Look { /** The browser it is in. */ from: string }
export async function openLooks({ secrets }: Keep, here: Here) {
  const all = new Map((await secrets.list('look/')).map(([key, text]) => [key, JSON.parse(text) as Kept] as const)), now = () => Date.now()
  const put = async (key: string, one: Kept) => { all.set(key, one); await secrets.put(key, JSON.stringify(one)) }
  const end = async (theirs: (one: Kept) => boolean) => { for (const [key, one] of all) if (one.until > now() && theirs(one)) await put(key, { ...one, until: now() }) }
  return {
    /** Whom this browser looks as just now (a real person, or a synthetic member holding one role). */
    as: (from: string): Person | undefined => {
      const one = [...all.values()].find((each) => each.from === from && each.until > now())
      if (!one) return undefined
      if (one.role) {
        const role = here.one('role', one.as)
        return role ? { id: AS_A_ROLE, name: role.name, role: '', team: '', email: '', access: 'member', roles: [role.id] } : undefined
      }
      const person = here.one('person', one.as)
      return person && !person.left ? person : undefined
    },
    async begin(who: string, as: string, from: string, role = false): Promise<Look> {
      await end((one) => one.from === from)
      for (const [key, one] of all) if (one.at < now() - LOOK_KEPT) { all.delete(key); await secrets.take(key) }
      const id = newId(), at = now(), one: Kept = { id, who, as, at, until: at + LOOK_LASTS, from, ...(role ? { role: true as const } : {}) }
      await put(`look/${id}`, one)
      return plain(one)
    },
    end: (from: string) => end((one) => one.from === from),
    /** What they may do has changed. */
    stop: (whose: ReadonlySet<string>) => end((one) => whose.has(one.who) || (!one.role && whose.has(one.as))),
    /** An owner reads all of it, everybody else who looked as them. */
    list: (who: string, owner: boolean): Look[] => [...all.values()].filter((one) => owner || (!one.role && one.as === who)).sort((a, z) => z.at - a.at).slice(0, 100).map(plain),
  }
}
const plain = ({ id, who, as, at, until, role }: Kept): Look => ({ id, who, as, at, until, ...(role ? { role } : {}) })
