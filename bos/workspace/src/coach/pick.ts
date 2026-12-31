// origin: siso build. Which work a person should look at. A few pieces from everybody, chosen by lot and not by anybody, and more where something went
// wrong. Each says why it is there. The lot is the same for everybody who looks, so nobody can press until it suits them.
import type { Score, Turn } from '../base/model.ts'
import { below, works, type World } from '../base/line.ts'
import { signOf } from '../ways/ways.ts'
import { hand } from '../rota/word.ts'
import { mayLook } from './may.ts'
import { agentLook, idOf, keyOf, readKey, resultIn, standing, type On } from './score.ts'

const DAY = 86_400_000, WEEK = 7 * DAY, MINUTE = 60_000
/** So many from everybody in seven days, and so many more where something went wrong. */
export const EACH = 2, MORE = 2
export type Why = 'asked' | 'again' | 'practice' | 'wrong' | 'late' | 'unsure' | 'fair'
export interface Pick { key: string; on: On; who: string; why: Why; at: number; agent?: Score }

export interface Piece { on: On; at: number; /** They let somebody wait for much longer than we promise. */ late?: true }
/** What somebody did in that time that can be looked at: talks they answered in, calls they wrote something down of. */
export function workOf(box: World, who: string, from: number, until: number, talks = talksBy(box)): Piece[] {
  const mine = [...talks].flatMap(([thread, turns]): Piece[] => {
    const own = turns.filter((one) => one.way === 'out' && one.by === who && one.at >= from && one.at < until), last = own.at(-1); if (!last || !turns.some((one) => one.way === 'in')) return []
    const on = box.one('thread', thread), soon = (box.one('desk', on?.desk)?.hours.soon ?? 24 * 60) * MINUTE
    const late = own.some((one) => { const n = turns.indexOf(one), asked = turns[n - 1]; return asked?.way === 'in' && one.at - asked.at > soon * 3 })
    return [{ on: { of: 'thread', id: thread }, at: last.at, ...(late ? { late: true as const } : {}) }]
  })
  return [...mine, ...box.all('call').filter((one) => one.by === who && one.how === 'spoke' && !!one.words?.trim() && one.at >= from && one.at < until).map((one): Piece => ({ on: { of: 'call', id: one.id }, at: one.at }))]
}
export function talksBy(box: World): Map<string, Turn[]> {
  const all = new Map<string, Turn[]>()
  for (const one of box.all('turn')) if (one.way !== 'note') { const heap = all.get(one.thread); if (heap) heap.push(one); else all.set(one.thread, [one]) }
  for (const heap of all.values()) heap.sort((a, z) => a.at - z.at)
  return all
}
/** Everybody whose work this person may look at. */
export const teamOf = (box: World, me: string) => below(box, hand(box, me)).filter(works)

const lot = (at: number, key: string) => parseInt(signOf(`${Math.floor(at / WEEK)} ${key}`), 36)
const ORDER: Why[] = ['asked', 'again', 'practice', 'wrong', 'late', 'unsure', 'fair']
export function picksFor(box: World, me: string, now: number): Pick[] {
  const by = hand(box, me), out: Pick[] = [], team = teamOf(box, me), talks = talksBy(box), had = new Set<string>(), add = (one: Pick) => { if (!had.has(one.key)) { had.add(one.key); out.push(one) } }
  for (const one of box.all('score')) {
    const key = keyOf(one.on, one.who)
    if (one.judge === by && !one.done && one.how) add({ key, on: one.on, who: one.who, why: 'asked', at: one.at })
    // They asked for another look: somebody else than the first gives it, if there is anybody.
    if (one.asks && one.done && one.how !== 'again' && one.how !== 'twice' && standing(box, key)?.id === one.id && mayLook(box, by, one.who) && (one.judge !== by || !box.all('person').some((each) => works(each) && each.id !== by && mayLook(box, each.id, one.who)))) add({ key, on: one.on, who: one.who, why: 'again', at: one.asks.at })
  }
  for (const one of box.all('practice')) if (mayLook(box, by, one.who)) { const on: On = { of: 'practice', id: one.id }, key = keyOf(on, one.who); if (!standing(box, key)) add({ key, on, who: one.who, why: 'practice', at: one.at }) }
  for (const { id: who } of team) {
    const all = workOf(box, who, now - WEEK, now + 1, talks).map((piece) => { const key = keyOf(piece.on, who), agent = agentLook(box, key), found = agent && resultIn(box, agent); return { ...piece, who, key, agent, done: !!standing(box, key), why: (found?.is === 'again' ? 'wrong' : piece.late ? 'late' : agent && Object.values(agent.lines).some((one) => one.unsure) ? 'unsure' : 'fair') as Why } })
    const done = all.filter((one) => one.done), open = all.filter((one) => !one.done).sort((a, z) => lot(now, a.key) - lot(now, z.key)), some = open.slice(0, Math.max(0, EACH - done.filter((one) => one.why === 'fair').length)), more = open.filter((one) => one.why !== 'fair' && !some.includes(one)).sort((a, z) => ORDER.indexOf(a.why) - ORDER.indexOf(z.why)).slice(0, Math.max(0, MORE - done.filter((one) => one.why !== 'fair').length))
    for (const { key, on, why, at, agent } of [...some, ...more]) add({ key, on, who, why, at, ...(agent ? { agent } : {}) })
  }
  return out.sort((a, z) => ORDER.indexOf(a.why) - ORDER.indexOf(z.why) || a.at - z.at)
}
/** The next one after this, for whoever goes through them. */
export const nextAfter = (picks: Pick[], key: string): Pick | undefined => { const n = picks.findIndex((one) => one.key === key), rest = picks.filter((one) => one.key !== key); return n < 0 ? rest[0] : rest[n] ?? rest[0] }
/** Who could look as well: above them, and neither whoever looked first nor me. */
export const seconds = (box: World, key: string, me: string) => { const at = readKey(key); return !at ? [] : box.all('person').filter((one) => works(one) && one.id !== me && mayLook(box, one.id, at.who) && !box.one('score', idOf(key, one.id))) }
