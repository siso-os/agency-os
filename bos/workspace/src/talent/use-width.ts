// origin: siso build. How many whole weeks of days fit beside the names, as the window is now.
import { useEffect, useRef, useState } from 'react'

export function useWeeks(names: number, day: number, least = 2, most = 5) {
  const at = useRef<HTMLDivElement>(null), [weeks, setWeeks] = useState(least)
  useEffect(() => {
    const box = at.current; if (!box) return
    const see = new ResizeObserver(([entry]) => setWeeks(Math.min(most, Math.max(least, Math.floor(((entry?.contentRect.width ?? 0) - names) / day / 7)))))
    see.observe(box); return () => see.disconnect()
  }, [names, day, least, most])
  return { at, days: weeks * 7 }
}
