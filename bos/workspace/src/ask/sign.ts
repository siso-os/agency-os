// A reply belongs to the workspace that asked. Keep the conversation lazy and never replay old replies.
import { useEffect, useState } from 'react'
import type { Box } from '../base/box.ts'

const waiting = new WeakMap<Box, Set<(id: string) => void>>()
export function answered(box: Box, id: string) {
  waiting.get(box)?.forEach((notify) => notify(id))
}

export function useReply(box: Box, open: boolean) {
  const [reply, show] = useState('')
  useEffect(() => {
    if (open) { show(''); return }
    let timer: ReturnType<typeof setTimeout>
    const notify = (id: string) => {
      show(id)
      clearTimeout(timer)
      timer = setTimeout(() => show(''), 2200)
    }
    const listeners = waiting.get(box) ?? new Set()
    listeners.add(notify)
    waiting.set(box, listeners)
    return () => { listeners.delete(notify); clearTimeout(timer) }
  }, [box, open])
  return reply
}
