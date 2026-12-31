// origin: siso build. Hook for copying a link with timed visual feedback, clearing the timer on unmount.
import { useCallback, useEffect, useRef, useState } from 'react'

export function useCopy(ms = 1800) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const copy = useCallback((key: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedKey(key)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { setCopiedKey((cur) => (cur === key ? null : cur)) }, ms)
  }, [ms])

  return { copiedKey, copy }
}
