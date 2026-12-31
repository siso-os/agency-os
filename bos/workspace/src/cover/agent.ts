// origin: siso build. An agent that answers for an account. Only one the house lets write to customers by itself, only for an hour no person has, and what
// it is not sure of goes to whoever leads the account. It is asked to look when somebody waits, once for each word they said.
import type { Box } from '../base/box.ts'
import { newId, type Desk, type Job, type Person, type Thread } from '../base/model.ts'
import { line, titleOf } from '../agents/jobs.ts'
import { holderOf, mayAnswer } from './fields.ts'
import { waitingOf } from './floor.ts'
import { partNow, type Has } from './shifts.ts'

/** The agent this talk is with now. Whoever took it themselves keeps it. */
export function agentOn(box: Has, thread: Thread, now: number): Person | undefined {
  const own = box.one('person', thread.whose), one = own && !own.left ? own : thread.desk ? holderOf(box, partNow(box, now), thread.desk) : undefined
  return one?.agent && thread.desk && mayAnswer(box, one) ? one : undefined
}
/** What it is asked. Nothing a customer wrote stands in it, not even their name: that is theirs to choose. */
export function asked(box: Has, desk: Desk, thread: Thread): string {
  const vi = box.one('house', 'house')?.lang === 'vi', lead = box.one('person', desk.lead)?.name ?? '', never = desk.never.join(', ')
  return (vi
    ? [`Trả lời một khách của ${desk.name}`, `Khách đang chờ ở thread/${thread.id}. Đọc cuộc trò chuyện rồi trả lời thay cho ${desk.name}.`, desk.voice && `Cách nói chuyện: ${desk.voice}`, never && `Không bao giờ nói: ${never}.`, `Nếu bạn không chắc, hoặc khách nói về tiền, phàn nàn hay cần một lời hứa, đừng trả lời: giao cuộc trò chuyện cho ${lead} và viết lý do.`]
    : [`Answer a customer of ${desk.name}`, `They wait in thread/${thread.id}. Read the talk and answer for ${desk.name}.`, desk.voice && `How it speaks: ${desk.voice}`, never && `It never says: ${never}.`, `When you are not sure, or it is about money, a complaint or a promise, do not answer: give the talk to ${lead} and write why.`]
  ).filter(Boolean).join('\n')
}
/** A job for each talk that waits for an agent and that it was not asked about yet. Run when somebody writes, and every minute for those who waited when its hours began. */
export function wake(box: Box, now = Date.now()): Job[] {
  const out: Job[] = []
  for (const thread of waitingOf(box.all('thread'), now)) {
    const agent = agentOn(box, thread, now), desk = box.one('desk', thread.desk); if (!agent || !desk || desk.off) continue
    if (box.all('turn').some((one) => one.thread === thread.id && one.unsure)) continue
    const own = box.all('job').filter((one) => one.agent === agent.id && one.on?.of === 'thread' && one.on.id === thread.id), last = box.all('turn').reduce((at, one) => (one.thread === thread.id && one.way === 'in' ? Math.max(at, one.at) : at), 0)
    if (own.some((one) => one.state === 'waiting' || one.state === 'running' || one.state === 'asks' || (one.lines[0]?.at ?? one.at) >= last)) continue
    const words = asked(box, desk, thread)
    out.push({ id: newId(), agent: agent.id, title: titleOf(words), by: desk.lead, at: now, state: 'waiting', steps: [], lines: [{ ...line(desk.lead, words), at: now }], cost: 0, on: { of: 'thread', id: thread.id } })
  }
  if (out.length) box.quietly(() => { for (const one of out) box.put('job', one) })
  return out
}
