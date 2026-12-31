// origin: siso build. What runs by itself, asked of the server when somebody looks, and again while they do.
import { useCallback, useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Line, Run } from './names.ts'

export function useRuns(): { all: Run[] | null; load: () => Promise<void> } {
  const { source: { runs } } = useBox(), [all, setAll] = useState<Run[] | null>(null), load = useCallback(async () => { if (runs) setAll(await runs.list()) }, [runs])
  useEffect(() => { const look = () => { if (!document.hidden) void load().catch(() => {}) }, clock = setInterval(look, 20_000); look(); return () => clearInterval(clock) }, [load])
  return { all, load }
}
export function useLines(id: string, at: number | undefined): Line[] | null {
  const { source: { runs } } = useBox(), [lines, setLines] = useState<Line[] | null>(null)
  useEffect(() => { let off = false; void runs?.lines(id).then((all) => { if (!off) setLines(all) }, () => {}); return () => { off = true } }, [runs, id, at])
  return lines
}
