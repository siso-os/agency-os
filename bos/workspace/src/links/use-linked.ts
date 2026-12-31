// origin: siso build. The cards of the links on a page: each read once while the page stands, a few at a time.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Linked, Source } from '../base/model.ts'
import { isSample, reachSample } from '../website/samples.ts'
import { lookWith } from './look.ts'

const HAD = new WeakMap<Source, Map<string, Linked | null | Promise<Linked | null>>>(), MOST = 4
let busy = 0; const waiting: (() => void)[] = []
async function turn<T>(run: () => Promise<T>): Promise<T> { if (busy >= MOST) await new Promise<void>((go) => { waiting.push(go) }); busy++; try { return await run() } finally { busy--; waiting.shift()?.() } }
const sample = lookWith(reachSample)
/** Somebody behind this page can read links: a server, or the reader beside it. The three websites the kit brings along are always read. */
const read = (source: Source, url: string): Promise<Linked> | null => (isSample(url) ? sample(url) : source.look?.(url) ?? (source.reach && !source.keys ? lookWith(source.reach)(url) : null))
function lookUp(source: Source, url: string) {
  const had = HAD.get(source) ?? new Map<string, Linked | null | Promise<Linked | null>>(); HAD.set(source, had)
  let one = had.get(url)
  if (one === undefined) { one = turn(async () => read(source, url)).catch(() => null).then((got) => { had.set(url, got); return got }); had.set(url, one) }
  return one
}
/** What a link says: `undefined` while it is asked, `null` when it stays a link. */
export function useLinked(url: string | undefined): Linked | null | undefined {
  const { source } = useBox(), now = url ? lookUp(source, url) : null, [, again] = useState(0), waits = now instanceof Promise ? now : null
  useEffect(() => { let off = false; void waits?.then(() => { if (!off) again((n) => n + 1) }); return () => { off = true } }, [waits])
  return waits ? undefined : now as Linked | null
}
/** A value once it has stood still: an address that is being typed is not asked for letter by letter. */
export function useRests<T>(value: T, long = 500): T {
  const [rests, setRests] = useState(value)
  useEffect(() => { const over = setTimeout(() => setRests(value), long); return () => clearTimeout(over) }, [value, long])
  return rests
}
