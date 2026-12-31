import { useEffect, useState } from 'react'

/** False for the first drawing, true as soon as it is needed (`now`) or the page has gone quiet. */
export function useSoon(now: boolean): boolean {
  const [soon, setSoon] = useState(now)
  if (now && !soon) setSoon(true)
  useEffect(() => {
    if (soon) return
    if (typeof requestIdleCallback !== 'function') { const wait = setTimeout(() => setSoon(true)); return () => clearTimeout(wait) }
    const wait = requestIdleCallback(() => setSoon(true), { timeout: 3_000 })
    return () => cancelIdleCallback(wait)
  }, [soon])
  return soon || now
}
