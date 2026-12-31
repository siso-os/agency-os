// origin: siso build. How far an agent is trusted, for each kind of work: it does it alone, somebody else may say yes up to a sum, or only an owner
// does. Changing a step is one press. Where an owner lets it, its record speaks too: after twenty good ones in a row the next step is offered, and a
// mistake takes it one step back by itself.
import type { Box } from '../base/box.ts'
import { newId, type Change, type Deed, type Leash, type Person, type Reach } from '../base/model.ts'
import { REACHES, USUAL, leashOf, reachOf } from '../hands/may.ts'
import { minor } from '../money/sums.ts'
import { isOwner } from '../base/line.ts'

export interface Trust {
  /** How many things may be changed in each kind of work over a rolling hour. */ hourly?: Partial<Record<Reach, number>>
  /** Its record counts since then. Left out: only a person changes a step. */ on?: number
  /** Where somebody else than an owner may say yes: up to this, in the house's smallest coin. */ sums?: Partial<Record<Reach, number>>
  /** When a step was last changed: what was before that counts no more. */ since?: Partial<Record<Reach, number>>
  /** It stepped back by itself, for this. */ back?: Partial<Record<Reach, { at: number; deed: string; from: Leash }>>
}
/** From the shortest leash to the longest; `never` stands beside them. */
export const STEPS = ['owner', 'asks', 'alone'] as const satisfies Leash[]
export const CLEAN = 20
const up = (now: Leash): Leash | undefined => (now === 'owner' ? 'asks' : now === 'asks' ? 'alone' : undefined), down = (now: Leash): Leash | undefined => (now === 'alone' ? 'asks' : now === 'asks' ? 'owner' : undefined)
/** Who may do what here is never something an agent grows into. */
const GROWS: Reach[] = REACHES.filter((one) => one !== 'people')

/** House-wide default agent permissions, if an owner changed any from the safe defaults (`USUAL`). */
export const houseMay = (box: Pick<Box, 'one'>): Partial<Record<Reach, Leash>> | undefined => box.one('house', 'house')?.agentMay

/** Sets one house-wide default rule for every agent without its own override. */
export function setHouseStep(box: Box, reach: Reach, step: Leash) {
  const prev = box.one('house', 'house')?.agentMay ?? {}
  const next = { ...prev }
  if (step === USUAL[reach]) delete next[reach]
  else next[reach] = step
  box.patch('house', 'house', { agentMay: Object.keys(next).length ? next : undefined })
}

/** Resets every house-wide agent rule back to the safe defaults (`USUAL`). */
export function resetHouseSteps(box: Box) {
  box.patch('house', 'house', { agentMay: undefined })
}

/** Removes one or all per-agent overrides so the agent follows the business defaults. */
export function clearAgentStep(box: Box, agent: Person, reach?: Reach) {
  if (!reach) { box.patch('person', agent.id, { may: undefined }); return }
  const { [reach]: _gone, ...rest } = agent.may ?? {}
  box.patch('person', agent.id, { may: Object.keys(rest).length ? rest : undefined })
}

/** What an owner says, in one go: the step, and up to what sum. The count begins anew. */
export function setStep(box: Box, agent: Person, reach: Reach, step: Leash, sum = agent.trust?.sums?.[reach]) {
  const { [reach]: _sum, ...sums } = agent.trust?.sums ?? {}, { [reach]: _back, ...back } = agent.trust?.back ?? {}
  box.patch('person', agent.id, { may: { ...agent.may, [reach]: step }, trust: { ...agent.trust, sums: step === 'asks' && sum !== undefined ? { ...sums, [reach]: sum } : sums, since: { ...agent.trust?.since, [reach]: Date.now() }, back } })
}
/** More than somebody else than an owner may say yes to. */
export const overSum = (agent: Person, reaches: Reach[], worth: number | undefined) => worth !== undefined && reaches.some((one) => { const most = agent.trust?.sums?.[one]; return most !== undefined && worth > most })

const touches = (deed: Deed, reach: Reach) => deed.changes.some((one: Change) => reachOf(one) === reach)
/** agreeAs attributes the replacement change to the editor. A review comment alone leaves the draft intact. */
function approvedUnchanged(box: Pick<Box, 'one'>, deed: Deed): boolean {
  const reviewer = deed.said && box.one('person', deed.said.by)
  return !!reviewer && !reviewer.agent && reviewer.id !== deed.by && !deed.said?.app && deed.changes.every(change => change.by === deed.by)
}
export interface Went { /** Good ones in a row, up to now. */ clean: number; mistake?: Deed }
export function recordOf(box: Pick<Box, 'one' | 'all'>, agent: Person, reach: Reach): Went {
  const from = Math.max(agent.trust?.on ?? 0, agent.trust?.since?.[reach] ?? 0), all = box.all('deed').filter((one) => one.by === agent.id && !one.app && !one.undoes && one.state !== 'asks' && (one.said?.at ?? one.at) > from && touches(one, reach)).sort((a, z) => (z.said?.at ?? z.at) - (a.said?.at ?? a.at)); let clean = 0, broken = false
  for (const one of all) {
    if (one.state === 'no' || (one.state === 'back' && one.said?.by !== agent.id)) return { clean, mistake: one }
    if (one.state !== 'done' || !approvedUnchanged(box, one)) broken = true
    if (!broken) clean++
  }
  return { clean }
}
export function trustTelemetry(box: Pick<Box, 'one' | 'all'>, agent: Person) {
  const defaults = houseMay(box)
  return REACHES.map(capability => {
    const { clean, mistake } = recordOf(box, agent, capability)
    return { capability, clean, threshold: CLEAN, step: leashOf(agent, capability, defaults), offered: offered(box, agent, capability) ?? null, incident: mistake?.id ?? agent.trust?.back?.[capability]?.deed ?? null }
  })
}
/** The step its record speaks for, when it speaks for one. */
export function offered(box: Pick<Box, 'one' | 'all'>, agent: Person, reach: Reach): Leash | undefined {
  const step = leashOf(agent, reach, houseMay(box)), next = agent.trust?.on && !agent.off && GROWS.includes(reach) ? up(step) : undefined
  if (!next) return undefined
  const { clean, mistake } = recordOf(box, agent, reach)
  return clean >= CLEAN && (!mistake || !down(step)) ? next : undefined
}

export const WORK: Record<'en' | 'vi', Record<Reach, string>> = {
  en: { rows: 'changing rows in tables', pages: 'writing pages and notes', talk: 'messages and jobs', customers: 'writing to customers', days: 'the calendar', money: 'invoices and bills', setup: 'tables and setup', people: 'people and settings', delete: 'taking things away' },
  vi: { rows: 'sửa dòng trong bảng', pages: 'viết trang và ghi chú', talk: 'tin nhắn và giao việc', customers: 'viết cho khách', days: 'lịch', money: 'hoá đơn', setup: 'bảng và thiết lập', people: 'con người và cài đặt', delete: 'bỏ đi thứ gì đó' },
}
/** What a step means from now on, in one sentence. */
export function meansOf(box: Pick<Box, 'one'>, agent: Person, reach: Reach, step = leashOf(agent, reach, houseMay(box))): string {
  const { currency = 'USD', lang = 'en' } = box.one('house', 'house') ?? {}, vi = lang === 'vi', name = agent.name, sum = agent.trust?.sums?.[reach], most = sum === undefined ? '' : minor(sum, currency)
  // Words that went out cannot be called back, and what is large or opens something to the world is asked all the same.
  if (step === 'alone') return reach === 'customers' ? (vi ? `${name} tự gửi. Đã gửi thì không rút lại được.` : `${name} sends it at once. What is sent cannot be taken back.`) : vi ? `${name} tự làm. Bạn có thể rút lại.` : `${name} does it at once. You can take it back.`
  if (step === 'asks') return most ? (vi ? `${name} hỏi trước. Người phụ trách được duyệt đến ${most}, trên mức đó là chủ.` : `${name} asks first. Whoever leads it may say yes up to ${most}, above that an owner.`) : vi ? `${name} hỏi trước. Người phụ trách được duyệt.` : `${name} asks first. Whoever leads it may say yes.`
  if (step === 'owner') return vi ? `${name} hỏi trước. Chỉ chủ được duyệt.` : `${name} asks first. Only an owner says yes.`
  return vi ? `${name} không được làm việc này.` : `${name} may not do this at all.`
}
/** Where the clock looks: whoever made a mistake since its step was set steps back by one, and the owners hear why. Gives how many did. */
export function stepBacks(box: Box, now = Date.now()): number {
  const vi = box.one('house', 'house')?.lang === 'vi'; let n = 0
  for (const { id } of box.all('person').filter((one) => one.agent && one.trust?.on && !one.left)) for (const reach of GROWS) {
    const agent = box.one('person', id)!, step = leashOf(agent, reach, houseMay(box)), next = down(step), deed = next && recordOf(box, agent, reach).mistake; if (!next || !deed) continue
    const { [reach]: _sum, ...sums } = agent.trust?.sums ?? {}, left = next === 'asks' ? agent.trust?.sums : sums
    box.patch('person', id, { may: { ...agent.may, [reach]: next }, trust: { ...agent.trust, sums: left, since: { ...agent.trust?.since, [reach]: now }, back: { ...agent.trust?.back, [reach]: { at: now, deed: deed.id, from: step } } } }); n += 1
    for (const to of box.all('person')) if (isOwner(to)) box.put('notice', { id: newId(), to: to.id, by: id, at: now, words: vi ? `Sau khi một việc bị từ chối hoặc rút lại (${WORK.vi[reach]}), từ nay: ${meansOf(box, box.one('person', id)!, reach)}` : `A proposal was rejected or work was taken back (${WORK.en[reach]}). From now on: ${meansOf(box, box.one('person', id)!, reach)}`, on: { of: 'deed', id: deed.id } })
  }
  return n
}
