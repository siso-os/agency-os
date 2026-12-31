// uihub: siso:bos-task-original
import { ArrowUpRight } from 'lucide-react'
import { useBox, useHeard, useHouse } from '../base/box.ts'
import { words } from '../base/words.ts'
import { MessageReview } from '../mine/api.ts'
import { Files } from './files.tsx'
import { rich } from './said.tsx'
import { taskWords } from './make.ts'
import { mayMakeTask, original, type TaskLink } from './task-link.ts'
import './message-task.css'

const useT = words(
  { source: 'Original message', note: 'Everyone can see the task. Only people with access can open the message.' },
  { source: 'Tin nhắn gốc', note: 'Mọi người đều thấy việc này. Chỉ người có quyền mới mở được tin nhắn.' },
)

export function TaskSource({ link, still }: { link: TaskLink; /** Beside a task that is not added yet: no way out to the message, it is the page behind. */ still?: boolean }) {
  const box = useBox(), t = useT()
  useHeard()
  const source = original(box, link)
  if (!source) return null
  return <section className="ws-task-source" data-still={still || undefined}>
    {still ? <b>{source.by}</b> : <a href={source.href}>{t.source} · {source.name}<ArrowUpRight aria-hidden="true" /></a>}
    <blockquote>{link.of === 'message' ? rich(source.words, box.all('person')) : source.words}</blockquote>
    {source.files?.length ? <Files ids={source.files} /> : null}
  </section>
}

export default function FromMessage({ link, close }: { link: TaskLink; close: () => void }) {
  const box = useBox(), t = useT(), lang = useHouse().lang
  useHeard()
  const source = original(box, link)
  if (!source || !mayMakeTask(box)) return null
  const available = () => mayMakeTask(box) && original(box, link)?.item === source.item
  return <MessageReview text={taskWords(box, source.item.words)} lang={lang === 'vi' ? 'vi' : 'en'} close={close}
    source={{ link, available, content: <><TaskSource link={link} still /><small>{t.note}</small></> }} />
}
