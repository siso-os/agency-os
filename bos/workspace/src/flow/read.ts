// Read projections share the same field filter. Nothing outside the step needs a personal answer.
import { isOwner, type World } from '../base/line.ts'
import type { Answer, Case, Person } from '../base/model.ts'
import { keyOf, standOf, waitsFor } from './run.ts'

export function shownCase<T>(one: Case, some: T, world?: World, me?: Person): T {
  if (!some || !one.steps?.some(s => s.personal || s.fill.some(f => f.personal))) return some
  const part = some as Partial<Case>, open = standOf(one).open
  const clean = (id: string | undefined, answers: Record<string,Answer>, by?: string) => {
    const step = one.steps.find(s => s.id === id)
    const turn = open.find(t => t.step.id === id)
    if (me && world && !me.agent && (isOwner(me) || by === me.id || turn && waitsFor(world,one,turn).includes(me.id))) return answers
    return Object.fromEntries(Object.entries(answers).filter(([key]) => step && !step.personal && step.fill.some(f => f.id === key && !f.personal)))
  }
  const trail = part.trail?.map(d => d.answers ? { ...d, answers:clean(d.step,d.answers,d.by) } : d)
  const drafts = part.drafts && Object.fromEntries(Object.entries(part.drafts).map(([key,values]) => [key,clean(key.slice(0,key.lastIndexOf('.')),values)]))
  return { ...part, ...(trail && {trail}), ...(drafts && {drafts}) } as T
}

// Callers pass their scoped workspace. No draft contents leave this module.
function summary(world: World, one: Case) {
  const { drafts, ...safe } = shownCase(one,one), stand = standOf(one)
  const waiting = stand.open.map(turn => ({
    step:turn.step.id, attempt:turn.n, due:turn.due, who:waitsFor(world,one,turn),
    agentDraft:Object.values(drafts?.[keyOf(turn)] ?? {}).some(answer => world.one('person',answer.by)?.agent || answer.by.startsWith('agent:')),
  }))
  return { ...safe, state:stand.state, waiting, lastRefusal:one.trail.findLast(d=>d.did==='no')?.why }
}
export function casesBySubject(world: World, kind: NonNullable<Case['on']>['of'], codes: string[]) {
  const selected = new Set(codes), found = new Map<string,ReturnType<typeof summary>[]>()
  for (const one of world.all('case')) {
    if (one.on?.of !== kind || !selected.has(one.on.id) || standOf(one).state === 'off') continue
    const group = found.get(one.on.id) ?? []
    group.push(summary(world,one)); found.set(one.on.id,group)
  }
  return codes.map(code => {
    const cases = (found.get(code) ?? []).sort((a,b) => b.at-a.at)
    return { code, running:cases.filter(c=>c.state==='on'), closed:cases.find(c=>c.state==='done') }
  })
}
export function casesOfKind(world: World, flow: string, days: number, now = Date.now()) {
  return world.all('case').filter(one => one.flow === flow && one.at >= now - days*86_400_000 && one.at <= now).map(one => summary(world,one))
}
export function kindCounts(world: World, flow: string, from: number, until: number) {
  const counts = { yes:0, no:0 }
  for (const one of world.all('case')) if (one.flow === flow) for (const d of one.trail)
    if (d.at >= from && d.at < until && (d.did === 'yes' || d.did === 'no')) counts[d.did]++
  return counts
}
