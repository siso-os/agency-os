// origin: siso build. Transient copied-state hook that clears its timer on unmount.
import { useEffect, useRef, useState } from 'react'

export function useCopied(ms = 1500): [string | null, (id: string, text: string) => void] {
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current)
  }, [])

  const copy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedId(id)
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      setCopiedId((c) => (c === id ? null : c))
    }, ms)
  }

  return [copiedId, copy]
}
