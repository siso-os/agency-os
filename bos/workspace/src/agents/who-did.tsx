// origin: siso build. Under a thing an agent changed: who it was, and one press to the job it was part of. A thing no agent touched says nothing.
import { useAll, useBox } from '../base/box.ts'
import type { Kind } from '../base/model.ts'
import { to, when, words } from '../base/words.ts'
import { AgentFace } from './face.tsx'
import { changedBy } from './changed.ts'
import './who-did.css'

const useT = words({ job: 'Changed by {name} in “{job}”', act: 'Changed by {name}' }, { job: '{name} đã sửa, trong việc “{job}”', act: '{name} đã sửa' })
export function WhoDid({ of, id }: { of: Kind; id: string }) {
  const box = useBox(), t = useT(); useAll('deed')
  const deed = changedBy(box, of, id), agent = deed && box.one('person', deed.by), job = deed?.job ? box.one('job', deed.job) : undefined
  if (!deed || !agent?.agent) return null
  return <a className="ws-who-did" href={to('agents', job?.id ?? deed.id)}><AgentFace person={agent} size={24} /><span>{(job ? t.job.replace('{job}', job.title) : t.act).replace('{name}', agent.name)}</span><time>{when(deed.at)}</time></a>
}
