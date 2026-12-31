// origin: siso build. A talk becomes what it decided: an agent reads it, what it would change stands in one list under the talk, and one yes
// does all of it. The agent works the way it does for any job, so what it may do alone and what waits is the same as everywhere.
import type { Box } from '../base/box.ts'
import type { Deed, Job, Message, Person, Room } from '../base/model.ts'
import { giveJob } from '../agents/jobs.ts'
import { agree, mayAnswer, refuse, takeBack } from '../hands/answer.ts'
import { leashOf } from '../hands/may.ts'
import { sayIn } from './rooms.ts'

/** Who reads it: an agent that is in the room, else one that may come in. */
export function readerFor(box: Pick<Box, 'all'>, room: Room): Person | undefined { const all = box.all('person').filter((one) => one.agent && !one.off && !one.left && leashOf(one, 'talk') !== 'never'); return all.find((one) => room.people.includes(one.id)) ?? (room.kind === 'room' && !room.closed ? all[0] : undefined) }
/** The job that reads this talk. A stopped one makes room for another. */
export const settling = (jobs: Job[], thread: string) => jobs.findLast((one) => one.on?.of === 'room' && one.on.at === thread && one.state !== 'stopped')
/** What it did, or would do once somebody says yes, in the order it was found. */
export const foundIn = (deeds: Deed[], job: string) => deeds.filter((one) => one.job === job).sort((a, z) => a.at - z.at)

const shown = (message: Message) => message.words.replace(/@\[\w+:[^\]]+\]\s?/g, '').split(/[\n.]/)[0]!.trim()
export function settle(box: Box, room: Room, thread: Message): Job | undefined {
  const agent = readerFor(box, room), vi = box.one('house', 'house')?.lang === 'vi', about = shown(thread)
  if (!agent) return undefined
  return box.together(() => {
    const job = giveJob(box, agent.id, vi
      ? `Chốt: ${about}\nĐọc những gì đã nói dưới message/${thread.id}. Chỉ làm những gì đã được quyết ở đó: sửa các dòng và trang liên quan, ghi việc mỗi người đã nhận kèm ngày họ nói. Mỗi việc một lần. Nếu chưa quyết gì, hãy nói còn vướng điều gì.`
      : `Settle: ${about}\nRead what was said under message/${thread.id}. Do what was decided there and nothing else: change the rows and pages it is about, and put in the tasks people took, with the day they named. Each thing once. If nothing was decided, say what is still open.`, { of: 'room', id: room.id, at: thread.id })
    sayIn(box, room, '', thread.id, undefined, { carries: { of: 'job', id: job.id } })
    return job
  })
}
/** One answer to all of it: what is left out is refused. How many could not be done any more. */
export function yesTo(box: Box, deeds: Deed[], out: ReadonlySet<string>): number {
  let moved = 0
  for (const one of deeds) if (one.state === 'asks' && mayAnswer(box, box.me, one)) { if (out.has(one.id)) refuse(box, one); else if (agree(box, one) === 'moved') moved += 1 }
  return moved
}
export const undoAll = (box: Box, deeds: Deed[]): number => [...deeds].reverse().filter((one) => one.state === 'done').map((one) => takeBack(box, one)).filter((one) => one !== 'back').length
