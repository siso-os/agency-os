// origin: siso build. The apps and keys that are connected, asked of the server when somebody looks, and the question one asks before it is let in.
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '@siso-blocks/ui'
import { useBox } from '../base/box.ts'
import type { LetIn, Linked } from './names.ts'

/** `ended`: those that were ended while the page stood open; they stay on it, so somebody sees which it was. */
export function useApps(rules: unknown): { all: Linked[] | null; at: string | null; ended: Linked[]; failed: boolean; load: () => Promise<void>; end: (one: Linked) => Promise<void>; endAll: (person: string | null) => Promise<void> } {
  const { source: { apps }, me } = useBox(), { toast } = useToast(), [now, setNow] = useState<{ all: Linked[]; at: string | null } | null>(null), [ended, setEnded] = useState<Linked[]>([]), [failed, setFailed] = useState(false)
  const load = useCallback(async () => { try { setNow(await apps!.list()); setFailed(false) } catch { setFailed(true) } }, [apps])
  // Switched off, or another role: what is there is another list a moment later.
  useEffect(() => { const wait = setTimeout(() => { void load() }, rules ? 150 : 0); return () => clearTimeout(wait) }, [load, rules])
  const ending = async (which: (one: Linked) => boolean, run: () => Promise<void>) => { try { await run(); const over = (now?.all ?? []).filter(which); setEnded((had) => [...over, ...had]); setNow((had) => had && { ...had, all: had.all.filter((one) => !which(one)) }) } catch (error) { toast({ type: 'error', title: (error as Error).message }) } }
  return { all: now?.all ?? null, at: now?.at ?? null, ended, failed, load, end: (one) => ending((each) => each.id === one.id, () => apps!.end(one.id)), endAll: (person) => ending((each) => (person === 'others' ? each.person !== me : person === null || each.person === person), () => apps!.endAll(person)) }
}

/** Undefined while it is asked, null when there is no such question any more. */
export function useLetIn(id: string): LetIn | null | undefined {
  const { source: { apps } } = useBox(), [said, setSaid] = useState<LetIn | null | undefined>(apps ? undefined : null)
  useEffect(() => { let off = false; void apps?.ask(id).then((one) => { if (!off) setSaid(one) }, () => { if (!off) setSaid(null) }); return () => { off = true } }, [apps, id])
  return said
}
