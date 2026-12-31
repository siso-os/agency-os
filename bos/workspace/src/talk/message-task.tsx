// uihub: siso:bos-message-task
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Circle, ListPlus } from 'lucide-react'
import { DropdownMenuItem } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { late } from '../base/late.ts'
import { words } from '../base/words.ts'
import { mayMakeTask, tasksFor, type TaskLink } from './task-link.ts'
import './message-task.css'

const FromMessage = late(() => import('./task-review.tsx'))
const useT = words(
  { make: 'Make a task', task: 'Task', done: 'Done' },
  { make: 'Tạo việc', task: 'Việc', done: 'Đã xong' },
)
export function MakeTask({ open }: { open: () => void }) {
  const box = useBox(), t = useT()
  return mayMakeTask(box) ? <DropdownMenuItem onClick={open}><ListPlus />{t.make}</DropdownMenuItem> : null
}

export function MessageTasks({ link, open, close }: { link: TaskLink; open?: boolean; close?: () => void }) {
  const t = useT(), box = useBox(), [adding, setAdding] = useState(false), tasks = tasksFor(box, useAll('row'), link)
  const work = useRef<HTMLDivElement>(null), had = useRef(tasks.length)
  // Made from the last message, the new line would stand under the edge of the chat.
  useEffect(() => { if (tasks.length > had.current) work.current?.scrollIntoView?.({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); had.current = tasks.length }, [tasks.length])
  const button = link.of === 'turn' && !tasks.length && mayMakeTask(box)
  if (!tasks.length && !button && !adding && !open) return null
  return <div className="ws-message-work" ref={work}>
    {button ? <button type="button" onClick={() => setAdding(true)}><ListPlus aria-hidden="true" />{t.make}</button> : null}
    {tasks.map(task => <a href={task.href} key={task.id} data-done={task.done || undefined}>
      {task.done ? <CheckCircle2 aria-label={t.done} /> : <Circle aria-hidden="true" />}
      <span>{t.task}: {[task.title, task.who, task.when].filter(Boolean).join(' · ')}</span>
    </a>)}
    {adding || open ? <FromMessage link={link} close={() => { setAdding(false); close?.() }} /> : null}
  </div>
}
