// origin: siso build. The figure this person last saw here, so that it moves only when it is another: it changed under their eyes, or while they were away.
// Opened again with nothing new, it stands still. It is kept on this device, and forgotten when they sign out (`server.ts`).
import { useEffect, useMemo } from 'react'
import { useMe } from './box.ts'

const KEEP = 'ws-seen-', kept = new Map<string, Map<string, number>>()
/** What this person last saw here, by the name of the figure. */
function seenBy(me: string): Map<string, number> {
  let had = kept.get(me)
  if (!had) { try { had = new Map(Object.entries(JSON.parse(localStorage.getItem(KEEP + me) ?? '{}') as Record<string, number>)) } catch { had = new Map() /* this browser keeps nothing: then nothing rolls on the first look */ } kept.set(me, had) }
  return had
}
/** Only the last sixty: a figure of a day long gone is nobody's to remember. */
function keep(me: string, id: string, value: number) {
  const seen = seenBy(me)
  if (seen.get(id) === value) return
  seen.delete(id); seen.set(id, value)
  for (const old of [...seen.keys()].slice(0, Math.max(0, seen.size - 60))) seen.delete(old)
  try { localStorage.setItem(KEEP + me, JSON.stringify(Object.fromEntries(seen))) } catch { /* the same */ }
}
/** What they last saw here, by this name; and from now on it is what stands here. */
export function useSaw(id: string, value: number): number | undefined {
  const me = useMe().id, saw = useMemo(() => seenBy(me).get(id), [me, id])
  useEffect(() => { keep(me, id, value) }, [me, id, value])
  return saw
}
