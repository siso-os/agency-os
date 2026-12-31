// origin: siso build. Server-only rules for Cases (`flow`, `case`): who sees, who writes and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor, PlainlyFor, TurnsSightFor } from '../base/server-kind.ts'
import type { flow } from './kinds.ts'
import { validSteps } from './validation.ts'
import { shownCase } from './read.ts'
import { mayOpen, wrongCase } from './run.ts'

export const sees: SeesFor<typeof flow> = {
  flow: (me, _one, { inside }) => inside(me),
  case: (me, _one, { inside }) => inside(me),
}

export const plainly: PlainlyFor<typeof flow> = {
  case: (item,some,{here,me}) => shownCase(item,some,here,me),
}
// Claiming or handing over the step changes who sees the draft, even if no field changed.
export const turnsSight: TurnsSightFor<typeof flow> = {
  case: ({here,item,now}) => !!(now && typeof now === 'object' && 'trail' in now && here.one('case',item)?.steps.some(s => s.personal || s.fill.some(f=>f.personal))),
}

export const writes: WritesFor<typeof flow> = {
  flow: ({ me, was, now, isOwner, same }) => now && !same(now.steps,was?.steps) && !validSteps(now.steps) ? 'unfilled' : (was ? was.by === me.id || isOwner(me) ? !now || now.by === was.by || 'fixed' : 'theirs' : now!.by === me.id || 'name'),
  case: ({ me, was, now, here, isOwner, same, only }) => {
    if (!now) return ((was!.by === me.id || isOwner(me)) && !was!.trail.some((one) => one.did !== 'take' && one.did !== 'free')) || 'fixed'
    if (!Array.isArray(now.trail)) return 'fixed'
    if (!was) { const template = here.one('flow', now.flow); return now.by !== me.id ? 'name' : now.trail.length || now.drafts && Object.keys(now.drafts).length || !template || !same(now.steps, template.steps) ? 'fixed' : mayOpen(here, template, me.id) || 'step' }
    if (!only(was, now, ['trail', 'drafts', 'name', 'at'])) return 'fixed'
    if (was.name !== now.name && was.by !== me.id && !isOwner(me)) return 'theirs'
    const wrong = wrongCase(here, was, now, me.id)
    return !wrong || ({ fixed: 'fixed', name: 'name', own: 'own', agent: 'agent', over: 'stepped', gone: 'stepped', taken: 'stepped', theirs: 'step', empty: 'unfilled', why: 'unfilled' } as const)[wrong]
  },
}

export const forget: ForgetFor<typeof flow> = {
  flow: 'open',
  case: { via: ['on'], fields: ['name', 'trail.why', 'trail.answers', 'drafts'] },
}
