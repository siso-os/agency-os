// origin: siso build. A job of an agent is taken by one, who says every so often that they are still at it. Whoever goes quiet loses it and it is
// free again; after the third time nobody tries by themselves any more, and whoever gave it decides. Pure, but for the last one.
import type { Box } from '../base/box.ts'
import { newId, type Job } from '../base/model.ts'
import { mondayDrafts } from './monday.ts'
import { line } from './jobs.ts'

/** So long it is theirs after they last said something of it, and so often it may be lost. */
export const HOLDS = 30 * 60_000, MOST_LOST = 3
/** Till when it is theirs. More than one hold away is a clock that went back since: then it is one hold from now. */
export const heldUntil = ({ held }: Pick<Job, 'held'>, now: number): number => (held ? Math.min(held.until, now + HOLDS) : 0)
export const isHeld = (job: Pick<Job, 'held' | 'state'>, now: number) => job.state === 'running' && heldUntil(job, now) > now
export type NotYours = 'taken' | 'lost'
/** Whether whoever comes with this word may go on. `turn` is what they were given when they took it; a job that was never taken asks for none. */
export function mayGoOn({ held, state, lost }: Pick<Job, 'held' | 'state' | 'lost'>, turn: string | undefined, now: number): NotYours | null {
  if (held && !isHeld({ held, state }, now)) return 'lost'
  if (!turn) return held?.turn ? 'taken' : null
  // Asked something and answered since, nobody has it: they go on where they were.
  return held?.turn ? (held.turn === turn ? null : 'taken') : lost ? 'lost' : null
}
export const newTurn = () => newId().slice(-6)
/** What becomes of one that went quiet; nothing while it is not. */
export function lostNow(job: Pick<Job, 'held' | 'state' | 'lost'>, now: number): { lost: number; free: boolean } | null {
  if (job.state !== 'running' || !job.held || isHeld(job, now)) return null
  const lost = (job.lost ?? 0) + 1
  return { lost, free: lost < MOST_LOST }
}
/** The clock went on: lets go of what nobody is at any more. Gives how many. */
export function freeQuiet(box: Box, now = Date.now()): number {
  const vi = box.one('house', 'house')?.lang === 'vi', say = (en: string, viet: string) => (vi ? viet : en); let n = 0
  mondayDrafts(box, now)
  for (const job of box.all('job')) {
    // A clock that went back: a hold is never longer than it is.
    if (job.state === 'running' && job.held && job.held.until > now + HOLDS) { box.patch('job', job.id, { held: { ...job.held, until: now + HOLDS } }); continue }
    const was = lostNow(job, now); if (!was) continue
    n += 1
    const quiet = say('Nothing was heard for half an hour, so it is free again.', 'Nửa giờ không có tin, nên việc này lại trống.'), ask = say(`It was begun ${was.lost} times and nobody finished it. Should it be tried again?`, `Đã bắt đầu ${was.lost} lần mà chưa ai làm xong. Có thử lại không?`)
    box.patch('job', job.id, { state: was.free ? 'waiting' : 'asks', held: undefined, kept: undefined, lost: was.lost, at: now, steps: job.steps.map((one) => (one.state === 'now' ? { ...one, state: 'todo' as const } : one)), lines: [...job.lines, { ...line(box.me, was.free ? quiet : ask), at: now }], ...(was.free ? {} : { ask: { words: ask, lost: true as const } }) })
    if (!was.free && box.one('person', job.by) && !box.one('person', job.by)!.agent) box.put('notice', { id: newId(), to: job.by, by: job.agent, at: now, words: ask, on: { of: 'job', id: job.id } })
  }
  return n
}
