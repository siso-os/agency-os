// origin: a partner's engine for work that goes through steps, set on the box. What one press does to a case; the rules are in `run.ts`.
import type { Box } from '../base/box.ts'
import { formatNumber } from '@siso-blocks/ui'
import { newId, type Answer, type Case, type CaseDeed, type Flow, type FlowStep, type Step } from '../base/model.ts'
import { formOf, isLate, keyOf, missing, newCase, stagesOf, standOf, waitsFor, whoseMove, wrongDeed, type Turn, type Wrong } from './run.ts'

export const flowsOf = (box: Pick<Box, 'all'>) => box.all('flow').filter((one) => !one.bin).sort((a, z) => a.order - z.order)
export const makeFlow = (box: Box, part: Partial<Flow> = {}): Flow => box.put('flow', { id: newId(), name: '', icon: 'Workflow:action', order: Math.max(0, ...box.all('flow').map((one) => one.order)) + 1, steps: [], opens: [], by: box.me, at: Date.now(), ...part })
export const newStep = (part: Partial<FlowStep> = {}): FlowStep => ({ id: newId(), returnToLastDoer: false, words: '', who: [], fill: [], ...part })
export const openCase = (box: Box, flow: Flow, name: string, on?: Case['on']) => box.put('case', newCase(flow, box.me, name, on))

/** Adds one thing to what happened, or says why it cannot be. */
export function act(box: Box, id: string, deed: Omit<CaseDeed, 'id' | 'by' | 'at'>, telling?: string, /** Said to whoever held a step that somebody else passed on. */ left?: string): Wrong | undefined {
  const one = box.one('case', id)
  if (!one) return 'gone'
  const turn = standOf(one).open.find(each => each.step.id === deed.step)
  const whole: CaseDeed = { ...(turn && { attempt:turn.n, stage:turn.stage }), ...deed, id: newId(), by: box.me, at: Math.max(Date.now(), one.trail.at(-1)?.at ?? 0) }, wrong = wrongDeed(box, one, whole)
  if (wrong) return wrong
  const next: Case = { ...one, trail: [...one.trail, whole], at: whole.at }, open = new Set(standOf(next).open.map(keyOf)), drafts = Object.fromEntries(Object.entries(one.drafts ?? {}).filter(([key]) => open.has(key)))
  box.together(() => {
    box.put('case', { ...next, drafts: Object.keys(drafts).length ? drafts : undefined })
    // Whoever began it hears how it ended, and whoever held a step that it is somebody else's now.
    const to = standOf(next).state !== 'on' ? one.by : deed.did === 'over' ? deed.from : undefined
    if (deed.did === 'hand' && deed.to && deed.to !== box.me && telling) box.put('notice', { id: newId(), to: deed.to, by: box.me, at: whole.at, words: `${telling}: ${one.name}. ${whole.why ?? ''}`, on: { of: 'case', id } })
    if (deed.did === 'hand' && deed.from && deed.from !== box.me && left) box.put('notice', { id: newId(), to: deed.from, by: box.me, at: whole.at, words: `${left}: ${one.name}. ${whole.why ?? ''}`, on: { of: 'case', id } })
    if (to && to !== box.me && telling) box.put('notice', { id: newId(), to, by: box.me, at: whole.at, words: `${telling}: ${one.name}${whole.why ? `. ${whole.why}` : ''}`, on: { of: 'case', id } })
  })
  return undefined
}
export const take = (box: Box, id: string, step: string) => act(box, id, { did: 'take', step })
export const finish = (box: Box, id: string, turn: Turn, telling?: string) => { const one = box.one('case', id); return one ? act(box, id, { did: 'done', step: turn.step.id, attempt: turn.n, stage: turn.stage, answers: formOf(one, turn) }, telling) : 'gone' }
/** One answer in an open step, kept as it is typed. Whoever begins to fill in a step that nobody holds has taken it. */
export function fill(box: Box, id: string, turn: Turn, field: string, value: unknown, note?: string) {
  const one = box.one('case', id), key = keyOf(turn)
  if (!one) return
  const had = formOf(one, turn), next: Record<string, Answer> = { ...had }, said = note ?? had[field]?.note
  if (value === null || value === undefined || value === '' || value === false) delete next[field]; else next[field] = { value, by: box.me, at: Date.now(), ...(said ? { note: said } : {}) }
  box.together(() => { if (!turn.holds && !box.one('person', box.me)?.agent) take(box, id, turn.step.id); box.patch('case', id, { drafts: { ...box.one('case', id)?.drafts, [key]: next } }) })
}

export interface Line { one: Case; flow?: Flow; turns: Turn[]; late: boolean; mine: boolean; /** The earliest it is due. */ due?: number; stage: number; stages: number }
/** Every case that is on its way: what is late first, then what is due first. */
export function linesOf(box: Box, now: number): Line[] {
  const flows = new Map(box.all('flow').map((one) => [one.id, one]))
  return box.all('case').flatMap((one): Line[] => { const stand = standOf(one), turns = stand.open, dues = turns.flatMap((turn) => (turn.due === undefined ? [] : [turn.due])); return stand.state === 'on' ? [{ one, flow: flows.get(one.flow), turns, late: turns.some((turn) => isLate(turn, now)), mine: turns.some((turn) => waitsFor(box, one, turn).includes(box.me)), ...(dues.length ? { due: Math.min(...dues) } : {}), stage: stand.stage, stages: stand.stages }] : [] })
    .sort((a, z) => (a.due ?? Infinity) - (z.due ?? Infinity) || a.one.made - z.one.made)
}
/** What of it waits for `box.me`: a step that is theirs by name or taken by them, and every yes. One that anybody may take
 *  asks whoever opened the case until somebody has it (`whoseMove`): it is never nobody's. */
export const turnsFor = (box: Box): { one: Case; turn: Turn }[] => box.all('case').flatMap((one) => standOf(one).open.filter((turn) => (turn.holds && waitsFor(box, one, turn)[0] === turn.holds ? turn.holds === box.me : turn.step.who.length > 0 ? waitsFor(box, one, turn).includes(box.me) : whoseMove(box, one, turn) === box.me) || (!!turn.step.yes && waitsFor(box, one, turn).includes(box.me))).map((turn) => ({ one, turn })))
export const mayFinish = (one: Case, turn: Turn) => !missing(turn.step, formOf(one, turn)).length

/** What whoever says yes has to know: all that was written down in the step before it. A picture is looked at on the page of the case. */
export function givenTo(one: Case, turn: Turn): [name: string, value: string][] {
  const { given } = standOf(one)
  return (stagesOf(one.steps)[turn.stage - 1] ?? []).flatMap((step) => step.fill.flatMap((each): [string, string][] => { const answer = given[step.id]?.answers[each.id]; return answer && !step.personal && !each.personal && each.ask !== 'tick' && each.ask !== 'photo' ? [[each.words, sayAnswer(each, answer)]] : [] }))
}
export const sayAnswer = (step: Step, answer: Answer) => [typeof answer.value === 'number' ? formatNumber(answer.value) : String(answer.value ?? ''), step.unit, answer.note ? `(${answer.note})` : ''].filter(Boolean).join(' ')
