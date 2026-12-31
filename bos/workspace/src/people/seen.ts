// origin: siso build. What the system sees of somebody new by itself: the link was made and used, the form is filled in, the paper is signed, the first shift is
// worked. It ticks the step in nobody's name. A step that was opened again counts only what happened after that. A page runs this, or a server.
import type { Box } from '../base/box.ts'
import type { Kind, Stay, StayStep } from '../base/model.ts'
import { fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import type { World } from '../base/line.ts'
import { missing, standOf } from './stay.ts'
import { withCourses } from '../ways/course.ts'

type Here = Pick<World, 'all' | 'one'>
/** When it happened, as far as anybody can see from here. */
export function sawAt(here: Here, stay: Stay, step: StayStep, since: number): number | undefined {
  const after = (at: number | undefined) => (at !== undefined && at > since ? at : undefined)
  switch (step.sees) {
    case 'link': return stay.link && !stay.link.off ? after(stay.link.at) : undefined
    case 'in': return after(stay.link?.used)
    case 'form': return missing(stay, step).length || !step.fill?.length ? undefined : after(Math.max(0, ...step.fill.map((one) => stay.answers?.[one.id]?.at ?? 0)))
    case 'signed': return after(here.one('letter', step.paper?.letter)?.signed?.at)
    case 'paid': return after(here.all('terms').filter((one) => one.who === stay.id).reduce((most, one) => Math.max(most, one.at), 0) || undefined)
    case 'shift': { if (!stay.first) return undefined; const from = fromWall(wallOf(stay.first), zoneOf(here)); return here.all('shift').filter((one) => one.who === stay.id && one.start >= from && one.end !== undefined && one.end > one.start && one.end > since).map((one) => one.end!).sort((a, z) => a - z)[0] }
    case 'course': return after(step.course ? stay.went?.[step.course]?.done : undefined)
    default: return undefined
  }
}
/** Ticks what it sees, for everybody who is new, and says how many that were. */
export function look(box: Box, now = Date.now()): number {
  let many = 0
  for (const one of box.all('stay')) {
    if (one.asks || !box.one('person', one.id) || box.one('person', one.id)!.left) continue
    const steps = withCourses(box, one, box.one('person', one.id)!)
    if (steps) { box.quietly(() => { box.patch('stay', one.id, { steps, at: now }) }); many += 1 }
    // One tick may open the next step, so it looks again until nothing is new.
    for (let more = true; more;) {
      more = false
      const stay = box.one('stay', one.id)!
      for (const { step, is, back } of standOf(stay)) {
        const at = is === 'next' && step.sees ? sawAt(box, stay, step, back?.at ?? 0) : undefined
        if (at === undefined) continue
        // Seen twice, by two pages, it is one tick.
        const id = `saw ${step.id} ${stay.trail.filter((each) => each.step === step.id && each.did === 'again').length}`
        if (stay.trail.some((each) => each.id === id)) continue
        box.quietly(() => { box.patch('stay', stay.id, { trail: [...stay.trail, { id, step: step.id, did: 'saw', by: '', at }], at: now }) })
        many += 1; more = true; break
      }
    }
  }
  return many
}
/** What these are about may tick something. */
export const SHOWS = new Set<Kind>(['stay', 'letter', 'terms', 'shift', 'person', 'role'])
