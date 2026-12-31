// origin: siso build. Who allowed a job, what it read and changed, and whether "done" is more than its own word. Each kind of work needs its own
// kind of proof, and one kind never stands for another: a page it wrote does not show that somebody looked at it.
import type { Box } from '../base/box.ts'
import type { Deed, Job, Kind, Rule } from '../base/model.ts'
import { takeBack, isSent } from '../hands/answer.ts'
import { parted } from '../hands/goods.ts'

/** `words`: the answer itself. `thing`: something in here that can be opened. `file`: a picture or a file of it. `person`: somebody looked. */
export type Proof = 'words' | 'thing' | 'file' | 'person'
export const PROOFS: Proof[] = ['words', 'thing', 'file', 'person']
type World = Pick<Box, 'one' | 'all'>

/** A question is answered with words; anything else has to leave something that can be opened, until whoever gives it says otherwise. */
export const needOf = (job: Pick<Job, 'needs' | 'title' | 'lines'>): Proof => job.needs ?? (/[?？]\s*$/.test(job.lines[0]?.words.trim() || job.title) ? 'words' : 'thing')
export const deedsOf = (box: World, job: string): Deed[] => box.all('deed').filter((one) => one.job === job).sort((a, z) => z.at - a.at)
/** What there is to show for it. Something that was taken back, or is not here any more, shows nothing. */
export function hasOf(box: World, job: Job, deeds = deedsOf(box, job.id)): Proof[] {
  // What it only points at shows nothing: it has to be its own work, and still be here.
  const own = (one: { of: Kind; id: string }) => { const it = box.one(one.of, one.id) as { bin?: number; by?: string } | undefined; return !!it && !it.bin && (it.by === job.agent || box.all('deed').some((deed) => deed.by === job.agent && deed.state === 'done' && deed.changes.some((each) => each.item === one.id))) }, made = (job.made ?? []).filter(own), out: Proof[] = []
  if (job.lines.some((one) => one.by === job.agent && one.words.trim())) out.push('words')
  if (made.length || deeds.some((one) => one.state === 'done' && one.changes.length)) out.push('thing')
  if (made.some((one) => one.of === 'file')) out.push('file')
  if (job.looked) out.push('person')
  return out
}
/** `seen`: done, and what it needs is there. `says`: it says that it is done, and nothing more. Nothing: it is not over. */
export type Stands = 'seen' | 'says'
export function standsOf(box: World, job: Job, deeds?: Deed[]): Stands | undefined {
  if (job.state !== 'done') return undefined
  // Somebody's own eyes are more than any of it.
  return job.looked || hasOf(box, job, deeds).includes(needOf(job)) ? 'seen' : 'says'
}

/** What a job stands on: who asked for it, and every yes in it. */
export interface Ground { is: 'gave' | 'rule' | 'yes' | 'money' | 'alone'; who?: string; at: number; rule?: Rule; deed?: Deed; many?: number }
export function groundsOf(box: World, job: Job, deeds = deedsOf(box, job.id)): Ground[] {
  const ran = box.all('ran').find((one) => one.did.some((did) => did.made?.of === 'job' && did.made.id === job.id)), rule = ran && box.one('rule', ran.rule), began = job.lines[0]?.at ?? job.at
  const yes = deeds.flatMap((deed): Ground[] => { if (deed.state !== 'done') return []; const all = [...(deed.yes ?? []), ...(deed.said ? [deed.said] : [])], by = new Map(all.map((one) => [one.by, one.at])); return [...by].map(([who, at]) => ({ is: 'yes', who, at, deed })) }).reverse()
  const alone = deeds.filter((one) => one.state === 'done' && !one.said && !one.yes?.length)
  return [rule ? { is: 'rule', who: rule.by, at: began, rule } : { is: 'gave', who: job.by, at: began }, ...(job.pass ? [{ is: 'money' as const, who: job.pass.by, at: job.pass.at }] : []), ...yes, ...(alone.length ? [{ is: 'alone' as const, at: alone.at(-1)!.at, many: alone.length }] : [])]
}
/** What of it can still be taken back: nothing that went out to a customer, and nothing somebody has changed since. */
export const canBack = (box: Box, deeds: Deed[]): Deed[] => deeds.filter((one) => one.state === 'done' && !one.undoes && !isSent(one) && parted(box, one).free.length > 0)
/** Everything one job changed, the last first. */
export function jobBack(box: Box, job: string): { back: number; left: number } {
  const all = deedsOf(box, job).filter((one) => one.state === 'done' && !one.undoes), how = all.map((one) => takeBack(box, one))
  return { back: how.filter((one) => one !== 'moved').length, left: how.filter((one) => one !== 'back').length }
}
/** So many things it opened are kept, each once. */
export const MOST_READ = 40
/** Something was opened for a job: written on it the first time. */
export function readFor(box: Box, job: Job, what: string) {
  const had = job.read ?? []; if (had.length >= MOST_READ || had.includes(what)) return
  box.quietly(() => { box.patch('job', job.id, { read: [...had, what] }) })
}
