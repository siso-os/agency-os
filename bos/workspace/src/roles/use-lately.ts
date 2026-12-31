// origin: siso build. When everybody last came in, asked of the server once. Where there is none, nothing is known of it.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'

const NONE: Record<string, number> = {}
export function useLately(): Record<string, number> {
  const { source } = useBox(), [said, setSaid] = useState(NONE)
  useEffect(() => { let here = true; source.lately?.().then((all) => { if (here) setSaid(all) }, () => {}); return () => { here = false } }, [source])
  return said
}
