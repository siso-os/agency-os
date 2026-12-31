// origin: siso build. Reads OpenRouter's live model list and per-1M token prices through the server when OpenRouter is selected.
import { useEffect, useState } from 'react'
import type { ModelSpec } from '@siso-blocks/loop'
import { useBox } from '../base/box.ts'

export function useOpenRouterModels(active: boolean) {
  const { source } = useBox()
  const [models, setModels] = useState<ModelSpec[]>([])
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!active || !source.services?.openRouterModels) return
    let dead = false
    setLoading(true)
    void source.services.openRouterModels()
      .then((list) => { if (!dead) setModels(list) })
      .catch(() => { if (!dead) setModels([]) })
      .finally(() => { if (!dead) setLoading(false) })
    return () => { dead = true }
  }, [active, source.services])
  return { models, loading }
}
