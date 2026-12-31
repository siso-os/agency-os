// origin: own build. News as one person has it: the stories, which of them they read, and how the sources stand.
import { useMemo } from 'react'
import { useAll, useBox, useMe } from '../base/box.ts'
import type { NewsStory } from './kinds.ts'
import { isPicked, sourcesOn } from './list.ts'
import { storiesOf } from './view.ts'

export function useNews() {
  const box = useBox(), me = useMe(), all = useAll('newsstory'), pick = useAll('newspick')[0], went = useAll('newsgot')[0]?.went, reads = useAll('newsread')
  const stories = useMemo(() => storiesOf(all, pick), [all, pick]), read = useMemo(() => new Set(reads.find((one) => one.id === me.id)?.ids), [reads, me.id]), on = useMemo(() => (isPicked(pick) ? sourcesOn(pick) : []), [pick])
  /** Only a workspace kept in this browser can be cleared, and nothing fetches for that one. */
  const alone = !!box.source.clear
  /** What is gone from the page is forgotten here too, so the list stays short. */
  const mark = (some: readonly NewsStory[], is: boolean) => { const next = new Set([...read].filter((id) => all.some((one) => one.id === id))); for (const { id } of some) if (is) next.add(id); else next.delete(id); box.put('newsread', { id: me.id, ids: [...next] }) }
  return {
    box, me, pick, picked: isPicked(pick), stories, read, mark, went, on, alone, sample: all.some((one) => one.sample),
    wrong: on.filter((one) => went?.[one.id]?.wrong), /** No source was asked yet. */ waits: !alone && on.length > 0 && !on.some((one) => went?.[one.id]), last: Math.max(0, ...on.map((one) => went?.[one.id]?.good ?? 0)),
  }
}
