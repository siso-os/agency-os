// origin: siso build. The outside services as the server has them, asked when the settings are opened.
import { useCallback, useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Joined } from './services.ts'

export function useServices(): { ready: boolean; all: Joined[] | null; load: () => Promise<void> } {
  const { source: { services } } = useBox(), [has, setHas] = useState<{ ready: boolean; all: Joined[] | null }>({ ready: true, all: null }), load = useCallback(async () => { if (services) setHas(await services.list()) }, [services])
  useEffect(() => { void load().catch(() => {}) }, [load])
  return { ...has, load }
}
