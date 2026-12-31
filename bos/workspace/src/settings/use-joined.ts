// origin: siso build. The outside services as the server has them. Null while they are asked, and where they cannot be: not the same as having none.
import { useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Joined } from '../keys/index.ts'

export function useJoined(): Joined[] | null {
  const { source: { services } } = useBox(), [joined, setJoined] = useState<Joined[] | null>(null)
  useEffect(() => { let here = true; services?.list().then((got) => { if (here) setJoined(got.ready ? got.all : null) }, () => {}); return () => { here = false } }, [services])
  return joined
}
