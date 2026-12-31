// origin: siso build. The past of a workspace that lives in one browser: the edits it kept, and what pages said in their versions.
import type { Change, Held, Stretch } from '../base/model.ts'
import { inTime, stagesOf } from '../docs/past.ts'
import { stretchOf } from './stretch.ts'

export function localStretch(held: Held, log: Change[], from: number, until: number): Stretch {
  const pages = (held.doc ?? []).flatMap((doc) => {
    const stages = stagesOf(doc, inTime((held.past ?? []).filter((one) => one.doc === doc.id)))
    const part = (one: (typeof stages)[number]) => ({ title: one.title, body: one.body, at: one.at, by: one.who[0] ?? doc.by }) as unknown as Change['now']
    return stages.slice(1).flatMap((one, n): Change[] => (one.at > from ? [{ id: `wrote ${doc.id} ${one.id}`, of: 'doc', item: doc.id, by: one.who[0] ?? doc.by, at: one.at, was: part(stages[n]!), now: part(one) }] : []))
  })
  const all = [...log, ...pages].sort((a, z) => a.at - z.at)
  return stretchOf(held, all, from, until, Math.min(from, ...all.slice(0, 1).map((one) => one.at)))
}
