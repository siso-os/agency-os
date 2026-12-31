// origin: a partner's engine for work that goes through steps, its rules taken over and told again as a list of what happened. A case keeps only its
// steps and what was done to them, in order; where it stands, whose turn it is and what is late follows from that. So two people who
// finish side by side never leave it standing still, and nothing that happened is written over.
import { validAnswers } from './validation.ts'
import { isDone } from '../checks/rounds.ts'
import { newId, type Answer, type Case, type CaseDeed, type Flow, type FlowStep, type Person } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { answers as asksOf, isAbove, isOwner, works, type World } from '../base/line.ts'

const HOUR = 3_600_000
/** Steps that are open at the same time: one after another, except those that stand beside the one before. */
export function stagesOf(steps: FlowStep[]): FlowStep[][] { const out: FlowStep[][] = []; for (const step of steps) { if (step.beside && out.length) out.at(-1)!.push(step); else out.push([step]) } return out }

/** A step that waits. `n` counts how often it has been open, `asked` is whose work brought it here, `holds` who took it. */
export interface Turn { step: FlowStep; stage: number; n: number; opened: number; due?: number; asked: string; holds?: string; /** It came back with this reason. */ back?: { by: string; at: number; why?: string } }
export interface Stand { state: 'on' | 'done' | 'off'; stage: number; stages: number; open: Turn[]; /** When it came to an end, and why, when it was stopped. */ ended?: { by: string; at: number; why?: string }
  /** What was filled in the last time each step was finished, and by whom. */
  given: Record<string, { by: string; at: number; answers: Record<string, Answer> }>
  /** How often each step has been open. */ times: Record<string, number> }
export const keyOf = (turn: Turn) => `${turn.step.id}.${turn.n}`

const kept = new WeakMap<Case, Stand>()
export function standOf(one: Case): Stand {
  const had = kept.get(one)
  if (had) return had
  const stand = one.trail.reduce((at, deed) => next(one, at, deed), begin(one))
  kept.set(one, stand)
  return stand
}
function openAt(one: Case, stand: Stand, stage: number, by: string, at: number, back?: Turn['back']): Stand {
  const times = { ...stand.times }
  const open = stagesOf(one.steps)[stage]!.map((step): Turn => { const last = stand.given[step.id]?.by; return { step, stage, n: (times[step.id] = (times[step.id] ?? 0) + 1), opened: at, ...(step.hours ? { due: at + step.hours * HOUR } : {}), asked: by, ...(back ? { back } : {}), ...(back && last && !step.yes && step.returnToLastDoer !== false ? { holds: last } : {}) } })
  return { ...stand, stage, open, times }
}
function begin(one: Case): Stand { const stages = stagesOf(one.steps).length, stand: Stand = { state: 'on', stage: 0, stages, open: [], given: {}, times: {} }; return stages ? openAt(one, stand, 0, one.by, one.made) : { ...stand, state: 'done', ended: { by: one.by, at: one.made } } }
/** One thing more that happened. What does not fit any more, for somebody was quicker, changes nothing. */
function next(one: Case, stand: Stand, deed: CaseDeed): Stand {
  if (stand.state !== 'on') return stand
  const { by, at, why } = deed
  if (deed.did === 'stop') return { ...stand, state: 'off', open: [], ended: { by, at, why } }
  const turn = stand.open.find((each) => each.step.id === deed.step)
  if (!turn || deed.attempt !== undefined && (turn.n !== deed.attempt || turn.stage !== deed.stage)) return stand
  if (deed.did === 'take' || deed.did === 'over') return deed.did === 'take' && turn.holds ? stand : { ...stand, open: stand.open.map((each) => (each === turn ? { ...each, holds: by } : each)) }
  if (deed.did === 'late' || deed.did === 'hand') return { ...stand, open: stand.open.map((each) => (each === turn && deed.to ? { ...each, holds: deed.to } : each)) }
  if (deed.did === 'free') return { ...stand, open: stand.open.map((each) => { if (each !== turn) return each; const { holds: _holds, ...left } = each; return left }) }
  if (deed.did === 'no') return turn.stage ? openAt(one, stand, turn.stage - 1, by, at, { by, at, why }) : { ...stand, state: 'off', open: [], ended: { by, at, why } }
  const given = turn.step.yes ? stand.given : { ...stand.given, [turn.step.id]: { by, at, answers: deed.answers ?? {} } }, open = stand.open.filter((each) => each !== turn), after = { ...stand, given, open }
  if (open.length) return after
  return turn.stage + 1 < stand.stages ? openAt(one, after, turn.stage + 1, by, at) : { ...after, state: 'done', ended: { by, at } }
}

export const isLate = (turn: Turn, now: number) => turn.due !== undefined && turn.due < now
export const lateIn = (one: Case, now: number) => standOf(one).open.some((turn) => isLate(turn, now))

/** Who a step is for: people by name, `@role` whoever has that role, `*owners`, `*opener` whoever opened the case, `*above` whoever is right above
 *  them. Nobody named: everybody who works here. A step whose people have all left waits for the owners. */
export function peopleFor(world: World, one: Pick<Case, 'by'>, step: FlowStep): string[] {
  const all = world.all('person'), here = (id: string) => { const person = world.one('person', id); return person && !person.left && person.access !== 'guest' ? [id] : [] }, owners = all.filter(isOwner).map((each) => each.id)
  if (!step.who.length) {
    const ids = all.filter(works).map(each => each.id)
    // Prefer the opener for unclaimed work, keeping the approver available for the next stage.
    return step.returnToLastDoer !== undefined && !step.yes && ids.includes(one.by) ? [one.by,...ids.filter(id=>id!==one.by)] : ids
  }
  const found = [...new Set(step.who.flatMap((who) => (who === '*owners' ? owners : who === '*opener' ? here(one.by) : who === '*above' ? asksOf(world, one.by, 'deed') : who[0] === '@' ? all.filter((each) => works(each) && each.roles?.includes(who.slice(1))).map((each) => each.id) : here(who))))]
  return found.length ? found : owners
}
/** Whom a step waits for this moment: whoever holds it, or all it is for. A yes is never asked of whoever wants it, unless nobody else is there. */
export function waitsFor(world: World, one: Case, turn: Turn): string[] {
  const holds = turn.holds && world.one('person', turn.holds)
  if (holds && !holds.left) return [holds.id]
  const all = peopleFor(world, one, turn.step)
  if (!turn.step.yes) return all
  // Existing templates keep their original routing. A new approval is always independent.
  if (turn.step.returnToLastDoer !== undefined) {
    const eligible = (id: string) => id !== one.by && id !== turn.asked && !world.one('person',id)?.agent
    const people = all.filter(eligible)
    return people.length ? people : world.all('person').filter(isOwner).map(p => p.id).filter(eligible)
  }
  const others = all.filter((id) => id !== turn.asked && !world.one('person', id)?.agent), owners = world.all('person').filter(isOwner).map((each) => each.id)
  return others.length ? others : owners.some((id) => id !== turn.asked) ? owners.filter((id) => id !== turn.asked) : owners
}
const isFor = (world: World, one: Case, turn: Turn, who: Person) => (turn.step.yes ? waitsFor(world, one, { ...turn, holds: undefined }).includes(who.id) || (isOwner(who) && turn.asked !== who.id) : isOwner(who) || peopleFor(world, one, turn.step).includes(who.id))

/** The one person whose move it is, always somebody's: who holds the step, or the only one it is for; else, until somebody takes it, whoever opened the
 *  case, whoever is above them when they are gone, and an owner in the end. */
export function whoseMove(world: World, one: Case, turn: Turn): string | undefined {
  const waits = waitsFor(world, one, turn), by = world.one('person', one.by), there = (id: string | undefined) => { const who = world.one('person', id); return !!who && works(who) }
  if ((turn.holds && waits[0] === turn.holds) || waits.length === 1) return waits[0]
  if (!turn.step.yes && there(one.by) && by?.access !== 'guest') return one.by
  return [by?.boss, ...waits, ...world.all('person').filter(isOwner).map((each) => each.id)].find((id) => there(id) && !(turn.step.yes && id === turn.asked))
}

export type Wrong = 'over' | 'gone' | 'theirs' | 'taken' | 'empty' | 'own' | 'why' | 'agent'
/** Why this cannot be done to a case as it stands. A server asks the same before it writes. */
export function wrongDeed(world: World, one: Case, deed: CaseDeed): Wrong | undefined {
  if (!deed || typeof deed.id !== 'string' || (deed.why !== undefined && typeof deed.why !== 'string')) return 'gone'
  const stand = standOf(one), who = world.one('person', deed.by), why = deed.why?.trim()
  if (stand.state !== 'on') return 'over'
  if (!deed.id || one.trail.some(d => d.id === deed.id) || !Number.isFinite(deed.at) || !['stop','take','over','hand','free','done','yes','no'].includes(deed.did)) return 'gone'
  if (deed.did !== 'done' && deed.answers && Object.keys(deed.answers).length) return 'empty'
  if (!who || who.left || who.access === 'guest') return 'theirs'
  if (deed.did === 'stop') return who.agent ? 'agent' : !why ? 'why' : one.by === who.id || isOwner(who) ? undefined : 'theirs'
  const turn = stand.open.find((each) => each.step.id === deed.step)
  if (!turn || (deed.attempt !== undefined || deed.stage !== undefined) && (turn.n !== deed.attempt || turn.stage !== deed.stage)) return 'gone'
  if (turn.step.yes && turn.step.returnToLastDoer !== undefined && (who.id === one.by || who.id === turn.asked)) return 'own'
  if (turn.back && turn.step.returnToLastDoer && turn.holds && turn.holds !== who.id && !isOwner(who) && !world.one('person',turn.holds)?.left) return 'taken'
  const holds = turn.holds && !world.one('person', turn.holds)?.left ? turn.holds : undefined, fits = isFor(world, one, turn, who)
  if (deed.did === 'take') return turn.holds ? 'taken' : turn.step.yes ? 'own' : fits ? undefined : 'theirs'
  if (deed.did === 'over') return turn.step.yes || !turn.holds || turn.holds === who.id ? 'gone' : who.agent ? 'agent' : !why && holds ? 'why' : fits || isAbove(world, who.id, turn.holds) ? undefined : 'theirs'
  if (deed.did === 'hand') { const to = world.one('person', deed.to); return turn.step.yes || !to || !works(to) || to.agent || to.access === 'guest' || to.id === holds ? 'gone' : who.agent ? 'agent' : !why ? 'why' : (holds ? holds === who.id || isOwner(who) || isAbove(world, who.id, holds) : fits) ? undefined : 'theirs' }
  if (deed.did === 'free') return turn.holds === who.id ? undefined : 'theirs'
  if (turn.step.yes) return who.agent ? 'agent' : deed.did === 'done' ? 'gone' : !fits ? (turn.asked === who.id ? 'own' : 'theirs') : deed.did === 'no' && !why ? 'why' : undefined
  if (deed.did !== 'done') return 'gone'
  if (who.agent && (turn.step.personal || turn.step.fill.some(field => field.personal) || !turn.step.who.includes(who.id))) return 'agent'
  if (holds ? holds !== who.id && !isOwner(who) : !fits) return holds ? 'taken' : 'theirs'
  if (!validAnswers(turn.step, deed.answers ?? {}) || missing(turn.step, deed.answers ?? {}).length) return 'empty'
  return undefined
}
/** What has to be filled in still. */
export const missing = (step: FlowStep, answers: Record<string, Answer>) => step.fill.filter((each) => !each.free && !isDone(each, answers[each.id]))
/** What stands in the form of an open step: what somebody has begun, or what was there before it came back. */
export const formOf = (one: Case, turn: Turn): Record<string, Answer> => one.drafts?.[keyOf(turn)] ?? (turn.back ? standOf(one).given[turn.step.id]?.answers : undefined) ?? {}
/** An agent may write a draft into any step that is open; it is a person who finishes it. */
export const mayFill = (world: World, one: Case, turn: Turn, who: Person | undefined) => !!who && !turn.step.yes && (who.agent ? true : turn.holds ? turn.holds === who.id || isOwner(who) : isFor(world, one, turn, who))
export const mayOpen = (world: World, flow: Flow, who: string) => { const one = world.one('person', who); return !!one && !one.left && one.access !== 'guest' && !flow.bin && flow.steps.length > 0 && (isOwner(one) || !flow.opens.length || flow.opens.includes(who) || !!one.roles?.some((role) => flow.opens.includes(`@${role}`))) }

/** A new case takes the steps with it: what is changed in them afterwards counts for the next one. */
export const newCase = (flow: Flow, by: string, name: string, on?: Case['on'], at = Date.now()): Case => ({ id: newId(), flow: flow.id, name: name.trim() || flow.name, steps: flow.steps, trail: [], by, made: at, at, ...(on ? { on } : {}) })
/** Is what somebody made of a case one step, or several, that they may do? Only the end of the trail and the drafts ever change. */
export function wrongCase(world: World, was: Case, now: Case, me: string): Wrong | 'fixed' | 'name' | undefined {
  if (now.trail.length < was.trail.length || was.trail.some((deed, n) => !same(deed, now.trail[n]))) return 'fixed'
  let at = was
  for (const deed of now.trail.slice(was.trail.length)) {
    if (!deed || standOf(at).stage !== standOf(was).stage) return 'fixed'
    if (deed.did === 'yes' || deed.did === 'no') {
      if (me === was.by || me === standOf(at).open.find(t => t.step.id === deed.step)?.asked) return 'own'
    }
    if (deed.step && (standOf(at).times[deed.step] ?? 0) > 1 && deed.attempt === undefined) return 'gone'
    if (deed.by !== me) return 'name'
    const wrong = wrongDeed(world, at, deed)
    if (wrong) return wrong
    if (deed.answers) {
      const turn = standOf(at).open.find(t => t.step.id === deed.step)!
      const old = formOf(at,turn)
      if (Object.entries(deed.answers).some(([key,value])=>value.by !== me && !same(value,old[key]))) return 'name'
    }
    at = { ...at, trail: [...at.trail, deed] }
  }
  const open = new Map([...standOf(was).open, ...standOf(at).open].map((turn) => [keyOf(turn), turn])), person = world.one('person', me)
  for (const key of new Set([...Object.keys(was.drafts ?? {}), ...Object.keys(now.drafts ?? {})])) {
    const a = was.drafts?.[key], z = now.drafts?.[key], turn = open.get(key)
    if (same(a, z)) continue
    if (!z && !standOf(at).open.some(t=>keyOf(t)===key)) continue
    if (!turn) return 'gone'
    if (z && (!standOf(at).open.some(t => keyOf(t) === key) || !validAnswers(turn.step,z,person?.agent))) return 'empty'
    if (!mayFill(world, was, turn, person)) return 'theirs'
    // Words of somebody else may stand in it again after it came back; what is new is in your own name.
    const old = { ...formOf(was, turn), ...a }
    if (Object.entries(z ?? {}).some(([id, answer]) => answer.by !== me && !same(old[id], answer))) return 'name'
  }
  return undefined
}
