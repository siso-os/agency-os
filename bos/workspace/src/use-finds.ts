// origin: siso build. What the search does beside drawing: it asks a business's own server while the words stand, and reads ahead while nobody types.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { withSearchIndex } from './base/alike.ts'
import type { Box } from './base/box.ts'
import type { SearchHit } from './base/model.ts'
import { meant } from './find-order.ts'
import { findsIn, langOf } from './finds.tsx'
import type { Module } from './modules.tsx'

/** How long the words stand before the server is asked. */
const STAND_MS = 180
/** A result belongs to one request, including a retry of the same words. Never borrow a prefix. */
export function useLiveHits(box: Box, asked: string) {
  const q = meant(asked).trim(), [attempt, retry] = useState(0)
  const request = useMemo(() => box.source.find && q.length >= 2 ? { box, q, attempt } : null, [box, q, attempt])
  const [reply, setReply] = useState<{ request: typeof request; hits?: SearchHit[] }>()
  useEffect(() => {
    if (!request) return
    const ac = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const hits = await box.source.find!(q, ac.signal)
        if (!ac.signal.aborted) setReply({ request, hits: Array.isArray(hits) ? hits : undefined })
      } catch { if (!ac.signal.aborted) setReply({ request }) }
    }, STAND_MS)
    return () => { clearTimeout(timer); ac.abort() }
  }, [request, box, q])
  const current = reply?.request === request ? reply : undefined
  return { live: current?.hits, out: !!request && !current, failed: !!current && !current.hits, retry: () => retry(n => n + 1) }
}
/** Reads what can be found while the person still looks at the opening, a few modules at a time and only when nothing else is to do, so the first letter
 *  costs no more than the next. Gives back how to stop it. */
function warmFinds(box: Box, modules: Module[]): () => void {
  const finds = findsIn(langOf(box)), left = modules.flatMap((one) => one.find ?? finds[one.id] ?? []), later = typeof requestIdleCallback === 'function'
  let next = 0
  const step = (rest?: IdleDeadline) => {
    const until = performance.now() + Math.min(8, rest?.timeRemaining() ?? 8)
    withSearchIndex(box.projection, ['qz'], () => { do left.shift()?.(box, ['qz']); while (left.length && performance.now() < until) }, true)
    next = left.length ? wait() : 0
  }
  const wait = () => (later ? requestIdleCallback(step, { timeout: 400 }) : setTimeout(step, 16) as unknown as number)
  next = wait()
  return () => { if (later) cancelIdleCallback(next); else clearTimeout(next) }
}
export function useWarmFinds(box: Box, modules: Module[]): void { useEffect(() => warmFinds(box, modules), [box, modules]) }

export function useOrderedMatches<T extends { id: string }>(asked: string, matches: T[]): T[] {
  // Preserve the first order for these words, but always draw the current, visible records and permissions.
  const order = useRef<{ asked: string; ids: string[] }>({ asked: '', ids: [] })
  const items = useMemo(() => {
    if (order.current.asked !== asked) return matches
    const ranks = new Map(order.current.ids.map((id, n) => [id, n]))
    return [...matches].sort((a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity))
  }, [asked, matches])
  useLayoutEffect(() => { order.current = { asked, ids: items.map(one => one.id) } }, [asked, items])
  return items
}
