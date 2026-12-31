// origin: siso build. The threads of what was said about something: the newest first, their answers in the order they came, settled ones put away.
import { useEffect, useState } from 'react'
import type { Remark } from '../base/model.ts'
import { jumpToPanel, useHashQuery } from '../base/url-state.ts'

export function useThreads(remarks: Remark[]) {
  const said = useHashQuery().get('said') ?? '', [old, setOld] = useState(false)
  // A notice leads to the comment itself: it comes into view and is marked for a moment, settled or not.
  const led = remarks.find((one) => one.id === said), lead = led?.under ?? led?.id
  useEffect(() => (lead ? jumpToPanel(said) : undefined), [lead, said])
  const heads = remarks.filter((one) => !one.under).sort((a, z) => z.at - a.at)
  const threads = heads.filter((one) => old || !one.done || one.id === lead).map((head) => ({ head, answers: remarks.filter((one) => one.under === head.id).sort((a, z) => a.at - z.at) }))
  return { threads, done: heads.filter((one) => one.done).length, old, setOld }
}
