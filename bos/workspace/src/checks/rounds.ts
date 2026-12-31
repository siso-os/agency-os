// origin: siso build. When a list comes round, and how far it is. A round nobody has begun is not kept anywhere: it follows from the
// list and the day, so a closed page or a machine that slept never loses one.
import { getRegion } from '@siso-blocks/ui'
import { nextRepeats } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Answer, type Checklist, type Round, type Step } from '../base/model.ts'
import { dayAfter, dayIn, wall } from '../calendar/times.ts'
import { works } from '../base/line.ts'

/** Named after the list and the day, and the person where everybody does their own: made twice, it is still one. */
export const roundId = (list: string, day: string, who?: string) => `${list}.${day}${who ? `.${who}` : ''}`
/** One that comes round by itself; the others were begun for something. */
export const byDay = (round: Round) => round.id === roundId(round.list, round.day, round.who)
/** The day it is where the house is, wherever this page or this server stands. */
export const today = (now = Date.now()) => dayIn(now, getRegion().timeZone ?? '')
export const daysBack = (n: number, from = Date.now()) => dayAfter(today(from), -n)
/** Nobody looks further back than this, however long ago a list began. */
const FAR = 400
/** Does it come round on this day? */
export const fallsOn = (list: Checklist, day: string) => day >= list.start && nextRepeats(list.repeat, list.start, day, 1)[0] === day
/** The days it came round between two days, both counted. */
export function daysOf(list: Checklist, from: string, until: string): string[] {
  const out: string[] = [], back = dayAfter(until, -FAR), since = from < back ? back : from
  for (let at = since < list.start ? list.start : since; at <= until;) { const next = nextRepeats(list.repeat, list.start, at, 1)[0]; if (!next || next > until) break; out.push(next); at = dayAfter(next) }
  return out
}
/** The round as it is, or as it would begin. */
export const roundOf = (list: Checklist, day: string, kept?: Round, who?: string): Round => kept ?? { id: roundId(list.id, day, who), list: list.id, day, ...(who ? { who } : {}), steps: list.steps, answers: {}, at: 0 }
/** Whose round it is: nobody's in particular, or this person's own. */
export const ownOf = (list: Checklist, who: string) => (list.each ? who : undefined)
/** The round behind an address: `key` is a day, a day and a person, or the name of one that was begun for something. */
export function roundAt(box: Pick<Box, 'one'>, list: Checklist, key: string, me: string): Round { const [day = '', who = ownOf(list, me)] = key.split('.'); return roundOf(list, day, box.one('round', `${list.id}.${key}`) ?? box.one('round', roundId(list.id, day, who)), who) }
/** Who does it, one by one, where everybody does their own. */
export const doersOf = (box: Pick<Box, 'all'>, list: Checklist) => box.all('person').filter((one) => works(one) && (!list.who.length || list.who.includes(one.id))).map((one) => one.id)
/** One day of a list as it stands: the one round, or the round of each. */
export const dayOf = (box: Pick<Box, 'all' | 'one'>, list: Checklist, day: string): Round[] => (list.each ? doersOf(box, list) : [undefined]).map((who) => roundOf(list, day, box.one('round', roundId(list.id, day, who)), who))

const blank = (value: unknown) => value === undefined || value === null || value === '' || value === false
/** A figure that should not be so. */
export const isOff = (step: Step, value: unknown) => step.ask === 'number' && typeof value === 'number' && ((step.least !== undefined && value < step.least) || (step.most !== undefined && value > step.most))
/** Answered; a wrong figure only once somebody has said a word about it. */
export const isDone = (step: Step, answer: Answer | undefined) => !!answer && !blank(answer.value) && (!isOff(step, answer.value) || !!answer.note?.trim())
export const doneIn = (round: Round) => round.steps.filter((step) => isDone(step, round.answers[step.id])).length
export const open = (round: Round) => round.steps.filter((step) => !step.free && !isDone(step, round.answers[step.id]))
export type State = 'done' | 'begun' | 'missed' | 'ahead'
export const stateOf = (round: Round, now = Date.now()): State => (round.done ? 'done' : round.day < today(now) ? 'missed' : Object.keys(round.answers).length ? 'begun' : 'ahead')
/** Past the hour it was to be finished by. */
export const isLate = (list: Checklist, round: Round, now = Date.now()) => { if (round.done || !list.time || round.day !== today(now)) return false; const [hour = 0, minute = 0] = list.time.split(':').map(Number), at = new Date(wall(now, getRegion().timeZone ?? '')); return at.getUTCHours() * 60 + at.getUTCMinutes() > hour * 60 + minute }

export const live = (box: Box) => box.all('list').filter((one) => !one.bin).sort((a, z) => (a.time ?? '99').localeCompare(z.time ?? '99') || a.order - z.order)
export const mineToo = (list: Checklist, me: string) => !list.who.length || list.who.includes(me)
/** What comes round today, by the hour it is due; of a list everybody does for themselves only one's own. One begun for something (a new
 *  starter) stands until it is finished. */
export const roundsNow = (box: Box, now = Date.now(), me = box.me) => live(box).flatMap((list) => {
  const day = today(now), begun = box.all('round').filter((one) => one.list === list.id && !byDay(one) && !one.done).map((round) => ({ list, round }))
  return fallsOn(list, day) ? [...dayOf(box, list, day).filter((round) => !round.who || round.who === me).map((round) => ({ list, round })), ...begun] : begun
})

/** One answer in a round. The first one begins it: from then on it keeps the steps as they were. */
export function answerStep(box: Box, round: Round, step: string, value: unknown, note?: string) {
  const now = box.one('round', round.id)
  box.together(() => { if (!now) box.put('round', { ...round, at: Date.now() }); const was = (now ?? round).answers, next = { ...was }; if (blank(value)) delete next[step]; else next[step] = { value, by: box.me, at: Date.now(), ...(note ?? was[step]?.note ? { note: note ?? was[step]?.note } : {}) }; box.patch('round', round.id, { answers: next, at: Date.now() }) })
}
export const finish = (box: Box, round: Round) => { if (!open(round).length) box.patch('round', round.id, { done: Date.now(), by: box.me }) }
/** Begins one now, for something: a person who starts, a job, a page. */
export const beginFor = (box: Box, list: Checklist, on?: Round['on'], id = `${list.id}.${newId()}`): Round => box.put('round', { ...roundOf(list, today()), id, at: Date.now(), on })
export const makeList = (box: Box, part: Partial<Checklist> = {}): Checklist => box.put('list', { id: newId(), name: '', icon: 'ListTodo:action', order: Math.max(0, ...box.all('list').map((one) => one.order)) + 1, steps: [], repeat: { every: 'day' }, start: today(), who: [], by: box.me, at: Date.now(), ...part })

/** The last days of a list as one mark each, oldest first: those it came round on, and any that were done before it was given other days. */
export const marksOf = (box: Box, list: Checklist, days: number, now = Date.now()) => [...new Set([...box.all('round').filter((one) => one.list === list.id && byDay(one) && one.day >= daysBack(days - 1, now)).map((one) => one.day), ...daysOf(list, daysBack(days - 1, now), today(now))])].sort().map((day) => {
  const all = dayOf(box, list, day), each = all.map((one) => stateOf(one, now)), state: State = all.length && each.every((one) => one === 'done') ? 'done' : each.some((one) => one === 'missed') ? 'missed' : each.some((one) => one !== 'ahead') ? 'begun' : 'ahead'
  return { day, round: all[0] ?? roundOf(list, day), state, off: all.some((round) => round.steps.some((step) => isOff(step, round.answers[step.id]?.value))) }
})
/** A figure in every round, for a line through them. */
export const figuresOf = (marks: { day: string; round: Round }[], step: string) => marks.flatMap(({ day, round }) => { const value = round.answers[step]?.value; return typeof value === 'number' ? [{ day, value }] : [] })
