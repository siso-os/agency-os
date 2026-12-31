// origin: siso build. Whether what is kept is still whole, as the server says it. Asked when somebody looks.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Ground } from '../base/model.ts'

/** Undefined while it is asked, null when nobody could say. */
export function useGround(): Ground | null | undefined {
  const { source } = useBox(), [ground, setGround] = useState<Ground | null>()
  useEffect(() => { let off = false; void source.ground?.().catch(() => null).then((said) => { if (!off) setGround(said) }); return () => { off = true } }, [source])
  return ground
}
