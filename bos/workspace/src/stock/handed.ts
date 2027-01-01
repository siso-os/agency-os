// origin: siso build. A stock count handed in for somebody's yes: who may write that, checked on the server. Nothing moves until whoever may finishes it.
import type { StoreSlip } from '../base/model.ts'
import { isHanded } from '../store/door.ts'

/** Why this may not be written: whoever counted hands it in in their own name, only whoever may say yes sends it back, and what was handed in is what the owner reads. */
export function wrongHanded(was: StoreSlip | null, now: StoreSlip, me: string, rights: boolean, same: (a: unknown, b: unknown) => boolean): 'owner' | 'name' | 'fixed' | undefined {
  const had = was?.handed, has = now.handed
  if (now.do !== 'count') return has ? 'fixed' : undefined
  // Whoever finishes it writes down first what was sold since it was counted.
  if (same([had], [has])) return !rights && isHanded(now) && was?.state === 'draft' && !same([was.lines, was.store], [now.lines, now.store]) ? 'fixed' : undefined
  if (now.state !== 'draft') return 'fixed'
  // Taken up again: a draft like any other.
  if (!has) return undefined
  if (has.back) return !rights ? 'owner' : has.back.by !== me ? 'name' : had && !had.back && had.by === has.by && had.at === has.at && same(was!.lines, now.lines) ? undefined : 'fixed'
  // Whoever sent it back takes back that it was sent back.
  if (had?.back?.by === me && had.by === has.by && had.at === has.at) return undefined
  return has.by !== me ? 'name' : now.lines.some((line) => line.uncounted) ? 'fixed' : undefined
}
