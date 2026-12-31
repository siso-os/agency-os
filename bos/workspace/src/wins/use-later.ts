// origin: siso build. One thing after a moment, once there is a reason for it.
import { useEffect, useRef } from 'react'
export function useLater(ms: number | undefined, run: () => void): void {
  const last = useRef(run); last.current = run
  useEffect(() => { if (ms === undefined) return; const timer = setTimeout(() => { last.current() }, ms); return () => { clearTimeout(timer) } }, [ms])
}
