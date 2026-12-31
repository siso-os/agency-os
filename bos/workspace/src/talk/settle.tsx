// origin: siso build. The button that has a talk settled, and the word under a message that says how that goes. The list itself is
// receipt.tsx, which comes with the first one that is on screen.
import { Check, ListChecks } from 'lucide-react'
import { AgentFace } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import type { Room } from '../base/model.ts'
import { words } from '../base/words.ts'
import { foundIn, readerFor, settle, settling } from './settle.ts'
import { insideOf } from './rooms.ts'
import './receipt.css'

const useT = words(
  { settle: 'Settle this', how: '{who} reads it and lists what was decided. You say yes once.', reads: 'reading', asks: 'to say yes to', done: 'Settled' },
  { settle: 'Chốt lại', how: '{who} đọc và liệt kê những gì đã quyết. Bạn đồng ý một lần.', reads: 'đang đọc', asks: 'chờ đồng ý', done: 'Đã chốt' },
)
export function Settle({ room, thread }: { room: Room; thread: string }) {
  const box = useBox(), t = useT(), message = useAll('message').find((one) => one.id === thread), many = useAll('message').filter((one) => one.under === thread).length, job = settling(useAll('job'), thread); usePeople()
  const agent = readerFor(box, room)
  return message && many && !job && agent && insideOf(box, room).includes(box.me) ? <button type="button" className="ws-settle" title={t.how.replace('{who}', agent.name)} onClick={() => settle(box, room, message)}><ListChecks aria-hidden="true" />{t.settle}</button> : null
}
/** On the message a talk hangs from. */
export function Settled({ thread }: { thread: string }) {
  const t = useT(), people = usePeople(), job = settling(useAll('job'), thread), deeds = foundIn(useAll('deed'), job?.id ?? ''), asks = deeds.filter((one) => one.state === 'asks').length
  if (!job) return null
  if (['waiting', 'running'].includes(job.state)) return <span className="ws-settled"><AgentFace person={people.get(job.agent)} size={20} busy />{t.reads}</span>
  return asks ? <span className="ws-settled" data-asks=""><b>{asks}</b>{t.asks}</span> : deeds.length ? <span className="ws-settled" data-done=""><Check aria-hidden="true" />{t.done}</span> : null
}
