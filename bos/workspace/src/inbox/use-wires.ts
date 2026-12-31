// origin: siso build. How the wires stand, asked of the server when the settings are opened.
import { useCallback, useEffect, useState } from 'react'
import type { Box } from '../base/box.ts'
import type { Wired } from '../base/model.ts'

export function useWires(box: Box) {
  const [wires, setWires] = useState<Wired[] | null>(null), source = box.source.wires
  const load = useCallback(async () => { if (source) setWires(await source.list()) }, [source])
  useEffect(() => { void load().catch(() => {}) }, [load])
  return { wires, load }
}
