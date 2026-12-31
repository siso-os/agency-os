// origin: siso build. Who had a thing last (`LastHand`, under its title), and under a thing an agent changed: who it was, and one press to the job it
// was part of. A thing no agent touched says nothing, and what stands under the title already is not said again.
import { useAll, useBox } from '../base/box.ts'
import type { Kind, Person } from '../base/model.ts'
import { to, when, words } from '../base/words.ts'
import { AgentFace, Who } from './face.tsx'
import { changedBy } from './changed.ts'
import './who-did.css'

const useT = words({ job: 'Changed by {name} in “{job}”', act: 'Changed by {name}' }, { job: '{name} đã sửa, trong việc “{job}”', act: '{name} đã sửa' })
/** The last hand on a thing and when. An agent's leads to what it did. `word`: "changed", in the page's own words. */
export function LastHand({ of, id, by, at, word }: { of: Kind; id: string; by: Person; at: number; word: string }) {
  const box = useBox(); useAll('deed')
  const deed = by.agent ? changedBy(box, of, id) : undefined, said = `${by.name} ${word} ${when(at)}`
  return <span><Who person={by} size={20} />{deed?.by === by.id ? <a className="ws-reach" href={to('agents', deed.job && box.one('job', deed.job) ? deed.job : deed.id)}>{said}</a> : said}</span>
}
/** `above`: whoever the page names as the last hand already. */
export function WhoDid({ of, id, above }: { of: Kind; id: string; above?: string }) {
  const box = useBox(), t = useT(); useAll('deed')
  const deed = changedBy(box, of, id), agent = deed && box.one('person', deed.by), job = deed?.job ? box.one('job', deed.job) : undefined
  if (!deed || !agent?.agent || agent.id === above) return null
  return <a className="ws-who-did" href={to('agents', job?.id ?? deed.id)}><AgentFace person={agent} size={24} /><span>{(job ? t.job.replace('{job}', job.title) : t.act).replace('{name}', agent.name)}</span><time>{when(deed.at)}</time></a>
}
