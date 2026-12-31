// origin: siso build. A long page whose button stands in the bar above: what is wrong with it is brought into sight, each time it is pressed.
import { useEffect, useRef, useState } from 'react'

export function useWrong() {
  const form = useRef<HTMLFormElement>(null), [times, setTimes] = useState(0)
  useEffect(() => { if (times) form.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'center' }) }, [times])
  return { form, see: () => setTimes((n) => n + 1) }
}
