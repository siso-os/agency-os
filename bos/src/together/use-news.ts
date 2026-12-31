// uihub: siso:bos-notifications
// Selection belongs to the rows on this page. A newly arrived row is never part of an earlier selection.
import { useState } from 'react'
import { useWindow } from '../core/frame.tsx'

export function useNews<T extends { id: string }>(items: readonly T[], eligible: (item: T) => boolean) {
  const page = useWindow(items, 30)
  const [picked, set] = useState<ReadonlySet<string>>(() => new Set())
  const choices = page.shown.filter(eligible), selected = choices.filter(one => picked.has(one.id))
  if (selected.length !== picked.size) set(new Set(selected.map(one => one.id)))
  const toggle = (id: string) => set(old => {
    const next = new Set(old)
    if (!next.delete(id)) next.add(id)
    return next
  })
  return { ...page, choices, selected, picked, toggle, clear: () => set(new Set()) }
}
