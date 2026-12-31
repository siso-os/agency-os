// origin: siso build. Server-only rules for Staff training: who sees a course, a lesson and a receipt, and what may be written. The rules in `rules.ts`
// are run here on the server's own records and its own list of people, whatever the page said. Never imported by pages.
import { isAbove, isOwner } from '../base/line.ts'
import type { Person } from '../base/model.ts'
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { Why } from '../base/kind.ts'
import type { training } from './kinds.ts'
import type { Action, Lesson, Training } from './model.ts'
import { access, applyTraining, assigned } from './rules.ts'

/** A phone's clock may run ahead a little. */
const AHEAD = 5 * 60_000
const WHY: Record<string, Why> = { denied: 'role', duplicate: 'said', stale: 'moved', incomplete: 'unfilled', invalid: 'unfilled' }
const why = (error: unknown): Why => { const known = error instanceof Error ? WHY[error.message] : undefined; if (known) return known; throw error }

const reads = (people: readonly Person[], me: Person, lesson: Lesson) => { const { me: active, author } = access(people, me.id); return !!active && (author || assigned(me, lesson)) }

export const sees: SeesFor<typeof training> = {
  traintrack: (me, one, { here }) => {
    const people = here.all('person'), { me: active, author } = access(people, me.id)
    return !!active && (author || here.all('trainlesson').some((each) => each.track === one.code && assigned(me, each)))
  },
  trainlesson: (me, one, { here }) => reads(here.all('person'), me, one),
  // A receipt is for whoever it is about, whoever leads them and an owner: never a colleague.
  trainattempt: (me, one, { here }) => !!access(here.all('person'), me.id).me && (one.staff === me.id || isOwner(me) || isAbove(here, me.id, one.staff)),
}

export const writes: WritesFor<typeof training> = {
  traintrack: ({ me, was, now, here }) => {
    if (me.agent) return 'agent'
    if (was || !now) return 'fixed'
    if (now.by !== me.id) return 'name'
    const data: Training = { tracks: here.all('traintrack').filter((each) => each.id !== now.id), lessons: [], attempts: [] }
    try { applyTraining(data, here.all('person'), me.id, { type: 'track', track: now }); return true }
    catch (error) { return why(error) }
  },
  trainlesson: ({ me, was, now, here, same }) => {
    if (me.agent) return 'agent'
    if (!now || (was && was.code !== now.code)) return 'fixed'
    if (now.by !== me.id) return 'name'
    const others = here.all('trainlesson').filter((each) => each.id !== now.id)
    const data: Training = { tracks: here.all('traintrack'), lessons: was ? [...others, was] : others, attempts: [] }
    const { id: _id, by: _by, at: _at, ...lesson } = now
    try {
      const made = applyTraining(data, here.all('person'), me.id, { type: 'publish', lesson }).lessons.find((each) => each.code === now.code)!
      // Spaces the rules would trim away are not kept by the back door.
      return (same(made.role, now.role) && same(made.team, now.team)) || 'unfilled'
    } catch (error) { return why(error) }
  },
  trainattempt: ({ me, was, now, here, same }) => {
    if (me.agent) return 'agent'
    if (!now) return 'fixed'
    if (now.staff !== me.id || now.by !== me.id) return 'name'
    if (was?.completedAt != null) return same(was, now) || 'fixed'
    if (was && (was.staff !== now.staff || was.lesson !== now.lesson || was.version !== now.version || was.startedAt !== now.startedAt)) return 'fixed'
    if (here.all('trainattempt').some((each) => each.id !== now.id && each.staff === now.staff && each.lesson === now.lesson && each.version === now.version)) return 'said'
    const latest = Date.now() + AHEAD
    if (now.startedAt > latest || (now.completedAt ?? 0) > latest || (now.completedAt != null && now.completedAt < now.startedAt)) return 'fixed'
    if (now.completedAt == null && now.acknowledgedVersion != null) return 'unfilled'
    if (new Set(now.checked).size !== now.checked.length) return 'unfilled'
    // The go is played again from nothing: every step it says is ticked, then the finish.
    const people = here.all('person'), lessons = here.all('trainlesson'), at = { code: now.lesson, version: now.version }
    const steps: Action[] = [{ type: 'step', ...at, index: 0, checked: now.checked.includes(0) }, ...now.checked.map((index): Action => ({ type: 'step', ...at, index, checked: true }))]
    if (now.completedAt != null) steps.push({ type: 'finish', ...at, acknowledged: now.acknowledgedVersion === now.version })
    try {
      steps.reduce((data, action) => applyTraining(data, people, me.id, action, now.startedAt), { tracks: [], lessons, attempts: [] } as Training)
      return true
    } catch (error) { return why(error) }
  },
}

export const forget: ForgetFor<typeof training> = { traintrack: 'open', trainlesson: 'open', trainattempt: 'open' }
