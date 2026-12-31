// origin: siso build. How somebody comes to work here: a few steps, each of them somebody's move. What the system can see it ticks itself; what it
// cannot, a person says, and it is shown as said. Every step is only added to, so two people on one list both keep what they did. Pure: the page
// draws it; what may be written of it stands in `stay-may.ts`.
import { isDone } from '../checks/rounds.ts'
import { newId, type Answer, type Stay, type StayDeed, type StayStep, type Step } from '../base/model.ts'
import { answers as asksOf, isOwner, type World } from '../base/line.ts'

type Here = Pick<World, 'all' | 'one'>
/** One step as it stands. `held`: it waits for these. `back`: it was opened again. */
export interface Stood { step: StayStep; is: 'done' | 'next' | 'held'; done?: StayDeed; back?: StayDeed; held: StayStep[] }
const kept = new WeakMap<Stay, Stood[]>()
export function standOf(stay: Stay): Stood[] {
  const had = kept.get(stay)
  if (had) return had
  const last = new Map<string, { done?: StayDeed; back?: StayDeed }>()
  // The first who ticked it did it; the one who was a moment later changes nothing.
  for (const deed of stay.trail) { const one = last.get(deed.step) ?? {}; if (deed.did === 'again') last.set(deed.step, { back: deed }); else if (!one.done) last.set(deed.step, { ...one, done: deed }) }
  const done = (id: string) => !!last.get(id)?.done
  const out = stay.steps.map((step): Stood => { const held = (step.after ?? []).filter((id) => !done(id)).flatMap((id) => stay.steps.find((one) => one.id === id) ?? []); return { step, ...last.get(step.id), held, is: done(step.id) ? 'done' : held.length ? 'held' : 'next' } })
  kept.set(stay, out)
  return out
}
export const isNew = (stay: Stay | undefined): stay is Stay => !!stay && !stay.asks && stay.steps.length > 0 && standOf(stay).some((one) => one.is !== 'done')
/** Whose move a step is. A paper is first ours, to send, and then theirs, to sign. */
export const whoseOf = (step: StayStep): StayStep['whose'] => (step.sees === 'signed' && step.paper ? 'them' : step.whose)
export function waitsFor(here: Here, stay: Stay, step: StayStep): string[] {
  const whose = whoseOf(step), owners = here.all('person').filter(isOwner).map((one) => one.id)
  if (whose === 'them') return [stay.id]
  const above = whose === 'owner' ? [] : asksOf(here, stay.id, 'deed').filter((id) => id !== stay.id)
  return above.length ? above : owners
}
/** The one thing to do now. What this person can do themselves goes before what somebody else has to. */
export function nextOf(here: Here, stay: Stay, me?: string): Stood | undefined {
  const open = standOf(stay).filter((one) => one.is === 'next')
  return open.find((one) => !!me && waitsFor(here, stay, one.step).includes(me)) ?? open[0]
}
export const doneIn = (stay: Stay) => standOf(stay).filter((one) => one.is === 'done').length
export const deedNow = (step: string, did: StayDeed['did'], by: string, why?: string, at = Date.now()): StayDeed => ({ id: newId(), step, did, by, at, ...(why?.trim() ? { why: why.trim() } : {}) })
/** Nobody has filled this in the way it was asked: an account of two letters is none. */
export const isFilled = (field: Step & { hush?: true }, answer: Answer | undefined) => isDone(field, answer) && (!field.hush || String(answer!.value).replace(/\s/g, '').length >= 6)
export const missing = (stay: Stay, step: StayStep) => (step.fill ?? []).filter((one) => !one.free && !isFilled(one, stay.answers?.[one.id]))

/** The part of it somebody gets: where the pay goes is for them and whoever pays; that a last day is planned they hear from a person, not from here. */
export function stayFor(stay: Stay, some: Partial<Stay>, me: string, pays: boolean): Partial<Stay> {
  const out = { ...some }, hush = new Set(stay.steps.flatMap((step) => (step.fill ?? []).filter((one) => one.hush).map((one) => one.id)))
  if (me === stay.id) delete out.leaves
  if (out.answers && me !== stay.id && !pays && hush.size) out.answers = Object.fromEntries(Object.entries(out.answers).filter(([key]) => !hush.has(key)))
  return out
}
