// origin: siso build. What can be done with a job: give one, answer it, stop it. A server reads the same edits, so nothing here talks to an agent.
import { short } from '../base/cut.ts'
import type { CrewState } from '@siso-blocks/bos/crew'
import type { Box } from '../base/box.ts'
import { newId, type Decision, type Deed, type Job, type JobLine, type Person } from '../base/model.ts'
import { isBlown } from '../hands/fuse.ts'
import type { Proof } from './proof.ts'
import type { Pass } from './purse.ts'

/** The same validation runs when a result arrives and when a saved workflow resumes. */
export function validDecision(box: Box, job: Job, fact: unknown): fact is Decision {
  if (!fact || typeof fact !== 'object' || !('value' in fact) || !('evidence' in fact)) return false
  if (typeof fact.value !== 'boolean' && !Number.isFinite(fact.value)) return false
  return Array.isArray(fact.evidence) && fact.evidence.length > 0 && fact.evidence.every(ref => {
    if (!ref || typeof ref.id !== 'string' || !ref.id.trim()) return false
    if (ref.of === 'deed') {
      const deed = box.one('deed', ref.id)
      return deed?.job === job.id && deed.by === job.agent && deed.state === 'done'
    }
    return (ref.of === 'row' || ref.of === 'doc' || ref.of === 'file') && !!box.one(ref.of, ref.id)
  })
}

export const line = (by: string, words: string): JobLine => ({ id: newId(), by, at: Date.now(), words })
/** The title is the first line of what was asked, cut at a word, and never within a name or a number. */
export const titleOf = (words: string, longest = 72) => short(words.trim().split('\n')[0]!.trim(), longest)
export function giveJob(box: Box, agent: string, words: string, on?: Job['on'], /** The most it may cost, and what has to be there before it is done. */ more: { most?: number; needs?: Proof } = {}): Job {
  return box.put('job', { id: newId(), agent, title: titleOf(words), by: box.me, at: Date.now(), state: 'waiting', steps: [], lines: [line(box.me, words.trim())], cost: 0, on, ...(more.most !== undefined ? { most: more.most } : {}), ...(more.needs ? { needs: more.needs } : {}) })
}
/** What you write goes to the agent: one that had finished or was stopped starts again. */
export function tell(box: Box, job: Job, words: string) { const now = box.one('job', job.id) ?? job; box.patch('job', job.id, { lines: [...now.lines, line(box.me, words.trim())], at: Date.now(), state: now.state === 'running' ? 'running' : 'waiting', ask: undefined, lost: undefined, looked: undefined, decision: undefined }) }
/** Your yes or no to what it may not do alone. */
export function answer(box: Box, job: Job, yes: boolean, words: string) { const now = box.one('job', job.id) ?? job; if (now.state !== 'asks') return; box.patch('job', job.id, { state: (now.ask?.lost || now.ask?.money) && !yes ? 'stopped' : 'waiting', ...(yes && now.ask?.money ? { pass: { by: box.me, at: Date.now(), cents: now.ask.money.needs, from: now.cost } satisfies Pass } : {}), ask: undefined, held: undefined, lost: undefined, at: Date.now(), lines: [...now.lines, { ...line(box.me, words), did: [{ words: now.ask?.words ?? '', ok: yes }] }] }) }
export const stop = (box: Box, job: Job) => box.patch('job', job.id, { state: 'stopped', ask: undefined, held: undefined, kept: undefined, at: Date.now(), steps: job.steps.map((one) => (one.state === 'now' ? { ...one, state: 'todo' as const } : one)) })
/** Somebody looked at what came of it, and says that it is done. */
export const looked = (box: Box, job: Job) => box.patch('job', job.id, { looked: { by: box.me, at: Date.now() } })
export const ORDER: Job['state'][] = ['asks', 'running', 'waiting', 'done', 'stopped']
/** How an agent's character stands beside one job, or beside one thing it did. Stopped or refused is quiet: nothing went wrong. */
export const jobMood = (state: Job['state']): CrewState => (state === 'running' ? 'working' : state === 'asks' ? 'asking' : state === 'waiting' ? 'thinking' : state === 'done' ? 'done' : 'resting')
export const deedMood = (state: Deed['state']): CrewState => (state === 'asks' ? 'asking' : state === 'done' ? 'done' : 'resting')
/** How it stands on its own: what needs you comes first. */
export function moodOf(box: Box, agent: Person, jobs: Job[], still?: boolean): CrewState {
  if (isBlown(box, agent)) return 'stuck'
  if (agent.off || still) return 'resting'
  const live = new Set(jobs.filter((one) => one.agent === agent.id).map((one) => one.state))
  return live.has('asks') || box.all('deed').some((one) => one.by === agent.id && one.state === 'asks') ? 'asking' : live.has('running') ? 'working' : live.has('waiting') ? 'thinking' : 'resting'
}

export { isAgencyOnlyAgent, isShopHouse, isShopWorkspace, mondayAgent } from './monday.ts'
