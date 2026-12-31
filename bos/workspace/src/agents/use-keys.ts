// origin: siso build. The keys one agent comes in with, as the server knows them. Null while they are asked for.
import { useCallback, useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { AgentKey } from '../base/model.ts'

export function useKeys(agent: string, on: boolean): { keys: AgentKey[] | null; read: () => void } {
  const { source } = useBox(), [all, setAll] = useState<AgentKey[] | null>(null)
  const read = useCallback(() => { if (on) void source.keys?.list().then(setAll, () => setAll([])) }, [source, on])
  useEffect(read, [read])
  return { keys: all?.filter((one) => one.agent === agent) ?? null, read }
}
