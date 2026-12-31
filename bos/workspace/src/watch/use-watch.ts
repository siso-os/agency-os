// origin: siso build. How the server stands, asked when somebody looks and again while they do. When it does not answer, what is shown gets older
// by the page's own clock, so an old "all is well" never stands there as if it were of now.
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '@siso-blocks/ui'
import { useBox } from '../base/box.ts'
import type { Watching, WatchSource } from './names.ts'

/** `on`: only owners may ask. */
export function useWatch(on = true) {
  const { source: { watch } } = useBox(), { toast } = useToast(), [had, setHad] = useState<{ said: Watching; at: number } | null>(null), [clock, setClock] = useState(() => Date.now()), [busy, setBusy] = useState('')
  const take = useCallback((said: Watching) => { const at = Date.now(); setHad({ said, at }); setClock(at) }, [])
  const load = useCallback(async () => { if (watch && on) take(await watch.look()) }, [watch, on, take])
  useEffect(() => { const look = () => { setClock(Date.now()); if (!document.hidden) void load().catch(() => {}) }, every = setInterval(look, 20_000); look(); return () => clearInterval(every) }, [load])
  /** Gives whether it went through, so a form knows when to empty itself. */
  const does = async (what: string, run: (watch: WatchSource) => Promise<Watching>, says?: string | ((now: Watching) => { ok: boolean; says: string })): Promise<string | null> => {
    setBusy(what)
    try { const now = await run(watch!); take(now); if (says) { const { ok, says: words } = typeof says === 'string' ? { ok: true, says } : says(now); toast({ type: ok ? 'success' : 'error', title: words }) } return null } catch (error) { return (error as Error).message } finally { setBusy('') }
  }
  /** The time at the server now, as far as this page can say. */
  return { now: had?.said ?? null, at: had ? had.said.now + (clock - had.at) : clock, load, does, busy }
}
