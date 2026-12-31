// origin: siso build. Whether whoever sits here has shown lately that it is them, the same for every part of the page that asks.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useBox } from '../base/box.ts'
import type { Source, Sure } from '../base/model.ts'

interface Known { sure: Sure | null; ears: Set<() => void>; ends?: ReturnType<typeof setTimeout> }
const known = new WeakMap<Source, Known>()
const of = (source: Source) => { let one = known.get(source); if (!one) known.set(source, one = { sure: null, ears: new Set() }); return one }
function set(source: Source, sure: Sure) {
  const one = of(source)
  clearTimeout(one.ends); one.sure = sure
  if (sure.asks && sure.until > Date.now()) one.ends = setTimeout(() => ask(source), Math.min(sure.until - Date.now() + 500, 2 ** 31 - 1))
  for (const run of [...one.ears]) run()
}
const ask = (source: Source) => { void source.sure?.now().then((sure) => set(source, sure), () => {}) }
export interface Here { sure: Sure | null; /** What is behind the second look is not on this page now. */ held: boolean; prove: (given: { word: string } | { code: string }) => Promise<void> }
export function useSure(): Here {
  const { source } = useBox(), hear = useState(() => (run: () => void) => { const { ears } = of(source); ears.add(run); return () => { ears.delete(run) } })[0], sure = useSyncExternalStore(hear, () => of(source).sure, () => null)
  useEffect(() => { ask(source) }, [source])
  return { sure, held: !!sure?.asks && sure.until <= Date.now(), prove: async (given) => { if (source.sure) set(source, await source.sure.prove(given)) } }
}
