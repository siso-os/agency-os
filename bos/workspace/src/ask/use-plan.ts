// origin: siso build. What a yes would do, kept true while it is being read: whatever changes in the book works it out once more.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Module } from '../modules.tsx'
import { planOf, type Plan } from './deed.ts'

/** `undefined` while it is worked out for the first time, null when there is nothing to answer here any more. */
export function usePlan(id: string, modules: readonly Module[], on: boolean): Plan | null | undefined {
  const box = useBox(), [plan, setPlan] = useState<Plan | null>(), beat = on ? box.beat : 0
  useEffect(() => {
    if (!on) return
    let live = true
    planOf(box, modules, id).catch((error: unknown) => { console.warn('Ask', error); return undefined }).then((next) => { if (live) setPlan((had) => (had && next && had.seal === next.seal && had.bars === next.bars ? had : next ?? null)) })
    return () => { live = false }
  }, [box, beat, id, modules, on])
  return plan
}
