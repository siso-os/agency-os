// origin: partner. For each thing that can fail: what is tried, in which order, how long each may take and how long its effect is waited for, and
// at last a person by name. Where it stands is never a counter in memory: it is read from what was tried, and that is written down before it is
// done, so a server that starts again goes on from the same step. After the person nothing gives up: the steps come round again, slower. Pure.
import type { House } from '../base/model.ts'
import type { Two } from '../keys/services.ts'
import { HOUR, MINUTE, SECOND_LOOK } from './late.ts'
import type { Alarm } from './level.ts'

/** `again`: the same job once more. `look`: looked at afresh. `ask`: asked from here, too. `wait`: it may come back by itself. */
export type StepKind = 'again' | 'look' | 'ask' | 'wait' | 'agent' | 'person'
export interface Rung { does: StepKind; tries: number; /** It is given up after so long. */ most: number; /** So long its effect is waited for. */ rest: number }
/** `late`: it did not end in time, or the server stopped in the middle of it. */
export type Came = 'did' | 'no' | 'late'
export interface Tried { does: StepKind; at: number; ended?: number; came?: Came; /** Before that nothing else is tried. */ next: number; /** The agent or the person it went to. */ who?: string; /** The job an agent got. */ job?: string }
/** What helped the last time the same thing was wrong. */
export interface Before { at: number; /** Nothing: it came right by itself, or somebody outside did it. */ by?: StepKind; who?: string; tried: number }

const rung = (does: StepKind, tries: number, most: number, rest: number): Rung => ({ does, tries, most, rest })
const AGENT = rung('agent', 1, MINUTE, HOUR), PERSON = rung('person', 1, MINUTE, 0)
/** One per way a thing can fail. `feed` and `thing` report from elsewhere: nobody here can make them. */
export const LADDERS = {
  /** It runs every few seconds anyway: running it once more by hand is no other try. */
  quick: [rung('wait', 1, 0, 10 * MINUTE), AGENT, PERSON],
  job: [rung('again', 1, 5 * MINUTE, 5 * MINUTE), rung('again', 2, 5 * MINUTE, 15 * MINUTE), AGENT, PERSON],
  copies: [rung('look', 2, 5 * MINUTE, 10 * MINUTE), PERSON],
  offsite: [rung('look', 2, 5 * MINUTE, 10 * MINUTE), PERSON],
  thing: [rung('wait', 1, 0, 15 * MINUTE), PERSON],
  feed: [rung('wait', 1, 0, 15 * MINUTE), PERSON],
  snag: [AGENT, PERSON],
  out: [rung('ask', 2, MINUTE, 5 * MINUTE), PERSON],
} satisfies Record<string, Rung[]>
export type LadderName = keyof typeof LADDERS
/** Every warning is on one of them: a name nobody knows goes straight to a person. */
export function ladderOf(id: string, every?: number): Rung[] {
  const [name = ''] = id.split('.')
  if (name === 'job') return LADDERS[every !== undefined && every <= SECOND_LOOK ? 'quick' : 'job']
  return name in LADDERS && name !== 'quick' ? LADDERS[name as LadderName] : [PERSON]
}
/** The rests between slow rounds, after a person has it. */
export const RESTS = [HOUR, 2 * HOUR, 4 * HOUR] as const
const isMachine = ({ does }: { does: StepKind }) => does !== 'agent' && does !== 'person'
export interface Can { /** What this server is able to do at all; the rest is passed over. */ does(kind: StepKind): boolean; before?: Before }

/** What to do now, or null: something still goes, or its effect is waited for. */
export function nextStep(rungs: readonly Rung[], tried: readonly Tried[], now: number, { does, before }: Can): Rung | null {
  const last = tried.at(-1)
  if (last && (last.ended === undefined || now < last.next)) return null
  const can = rungs.filter((one) => one.does === 'person' || does(one.does))
  // Somebody has it. What a machine can do comes round again, and nobody is told twice from here: `againAt` says when.
  const told = tried.findIndex((one) => one.does === 'person')
  if (told >= 0) { const some = can.filter((one) => isMachine(one) && one.does !== 'wait'); return some.length && now >= last!.next ? { ...some[(tried.length - told - 1) % some.length]!, rest: restAt(tried.length - told) } : null }
  // What helped the last time comes first.
  const order = before?.by ? [...can.filter((one) => isMachine(one) && one.does === before.by), ...can.filter((one) => !isMachine(one) || one.does !== before.by)] : can
  let left = tried.length
  for (const one of order) { if (left < one.tries) return one; left -= one.tries }
  // More was tried than there are steps now: an agent was taken off it in between. It ends with a person all the same.
  return PERSON
}
const restAt = (round: number) => RESTS[Math.min(Math.max(round, 1), RESTS.length) - 1]!
/** How long a person has it before the machine tries again. */
export const PERSON_REST = RESTS[0]
/** What was begun and never ended: the server stopped, or it hangs. It counts as tried, or it would be tried for ever. */
export function closeLost(tried: Tried[], rungs: readonly Rung[], now: number, isGoing: boolean): boolean {
  const last = tried.at(-1)
  if (!last || last.ended !== undefined || isGoing) return false
  Object.assign(last, { ended: now, came: 'late' as const, next: now + Math.min(rungs.find((one) => one.does === last.does)?.rest ?? 0, HOUR) }); return true
}
/** How it was mended, to begin with that the next time. To wait and to ask mend nothing, and a step that did not work gets no praise. */
export function learnt(tried: readonly Tried[], now: number, seen?: string): Before | undefined {
  if (!tried.length) return undefined
  const last = tried.at(-1)!, by = seen ? 'person' : last.does === 'agent' || ((last.does === 'again' || last.does === 'look') && last.came === 'did') ? last.does : undefined, who = seen ?? (by === 'agent' ? last.who : undefined)
  return { at: now, tried: tried.filter(isMachine).length, ...(by ? { by } : {}), ...(who ? { who } : {}) }
}
/** Who has it now: somebody who took it, whoever was told, an agent, or the machine. */
export function holderOf(tried: readonly Tried[], seen?: string): { kind: 'machine' | 'agent' | 'person'; who?: string } {
  if (seen) return { kind: 'person', who: seen }
  const told = tried.findLast((one) => one.does === 'person') ?? tried.findLast((one) => one.does === 'agent')
  return told ? { kind: told.does as 'agent' | 'person', ...(told.who ? { who: told.who } : {}) } : { kind: 'machine' }
}
/** Said in the past: what was done. */
export const DID: Record<StepKind, Two> = { again: ['Ran it again', 'Đã chạy lại'], look: ['Looked again', 'Đã xem lại'], ask: ['Asked it from here', 'Đã hỏi thử từ đây'], wait: ['Waited for it', 'Đã chờ'], agent: ['Gave it to', 'Đã giao cho'], person: ['Told', 'Đã báo cho'] }
/** What an agent is asked to do about it. The names are of the house; what went wrong inside is on the page, not in here. */
export const askAgent = (name: Two, line: Two, tried: readonly Tried[], vi: boolean): string => { const n = vi ? 1 : 0, did = tried.filter(isMachine).map((one) => DID[one.does][n]); return [`${name[n]}. ${line[n]}.`, did.length ? `${vi ? 'Đã thử' : 'Tried so far'}: ${did.join(', ')}.` : '', vi ? 'Hãy tìm nguyên nhân và sửa nếu lỗi nằm ở dữ liệu ở đây. Nếu phải đổi chương trình hoặc cần người quyết định, hãy nói rõ là gì, và đừng thay đổi gì.' : 'Find out why, and put it right if it lies in what is kept here. If the program has to change or a person has to decide, say what, and change nothing.'].filter(Boolean).join('\n') }
/** Said to whoever has it now. */
export const askPerson = (name: Two, line: Two, tried: readonly Tried[], vi: boolean): string => { const n = vi ? 1 : 0, many = tried.filter(isMachine).length + tried.filter((one) => one.does === 'agent').length; return `${name[n]}: ${line[n]}. ${many ? (vi ? `Đã thử ${many} cách mà chưa được. ` : `Tried ${many === 1 ? 'once' : `${many} times`}, and it did not help. `) : ''}${vi ? 'Giờ bạn phụ trách việc này.' : 'It is yours now.'}` }
/** Whoever is named for this kind and still works here; else the first owner. */
export function fixerOf(house: Pick<House, 'mends'> | undefined, kind: Alarm, isHere: (id: string) => boolean, owner: string | undefined): string | undefined { const named = house?.mends?.[kind]; return named && isHere(named) ? named : owner }
