// Prefer the latest picture proof for a commissioned order, then the original brief.
import { useAll, type Box } from '../base/box.ts'

export function useOrderPortrait(box: Box) {
  const jobs = new Map(useAll('commission').filter(job => job.order).map(job => [job.order, job]))
  return (id: string) => {
    const job = jobs.get(id), proof = job?.tries.findLast(item => box.one('file', item.file)?.type.startsWith('image/'))
    const work = proof ? 'kept:' + proof.file : job?.pics?.[0]
    const clay = job?.sort === 'greeting' ? 'recorder' : job?.sort === 'song' ? 'mic-bubble' : job?.sort === 'card' ? 'invitation' : undefined
    return { job, work, clay } as const
  }
}
