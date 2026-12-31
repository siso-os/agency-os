// origin: siso build. What was done by hand these seven days, asked once when an owner opens the page. Without a source that can say it, nothing.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { HandWork } from './hand.ts'

export function useHandWork(on: boolean): HandWork | null {
  const { source } = useBox(), [work, setWork] = useState<HandWork | null>(null)
  useEffect(() => { let off = false; if (on) void source.byHand?.().then((all) => { if (!off) setWork(all) }, () => {}); return () => { off = true } }, [source, on])
  return work
}
