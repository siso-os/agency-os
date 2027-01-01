// origin: a partner's supplier page, taken over as code and set on the box. How each supplier stands: its lists together, the worst of them first, and how many
// of its codes are there, are matched, or wait for somebody.
import type { Supply } from '../base/model.ts'
import { comesAlone } from './hold.ts'
import { healthOf, wrongSince } from './lists.ts'
import type { T } from './say.ts'
import type { Their, Work } from './work.ts'

export type State = 'ok' | 'wrong' | 'old' | 'look' | 'read' | 'off'
export const STATES = ['ok', 'wrong', 'old', 'look'] as const
const HOLD_REASONS = new Set(['few', 'missing', 'jump', 'bare', 'blind'])
/** One list. Being read counts before all else, then what stops it, then its age. */
export function stateOf(one: Supply, now: number): State {
  const last = one.reads.at(-1), health = healthOf(one, now); if (health === 'off') return 'off'
  return one.way === 'link' && ((one.ask ?? 0) > (last?.at ?? 0) || (!last && comesAlone(one))) ? 'read' : health === 'wrong' ? (one.held || (last?.wrong && !last.no && HOLD_REASONS.has(last.wrong)) ? 'look' : 'wrong') : health
}
const WORST: State[] = ['wrong', 'look', 'old', 'read', 'ok', 'off']
export interface Source { id: string; name: string; lists: Supply[]; state: State; /** When any of them was last read well. */ read?: number; here: number; codes: number; held: number; /** Has it, and it is none of ours yet. */ apart: number; sure: Their[]; waits: number }
export function sourcesOf(work: Work, lists: readonly Supply[], now: number): Source[] {
  return work.sellers.map(({ id, name }): Source => {
    const mine = lists.filter((one) => one.seller === id).sort((a, z) => Number(!!a.off) - Number(!!z.off) || a.name.localeCompare(z.name)), states = mine.map((one) => stateOf(one, now)), read = Math.max(...mine.map((one) => one.read ?? 0)), codes = work.theirs.filter((one) => one.seller === id)
    // The figure is what it is for people: a code that is out is neither here nor waiting.
    return { id, name, lists: mine, state: WORST.find((one) => states.includes(one)) ?? 'ok', ...(read ? { read } : {}), codes: codes.length, here: codes.filter((one) => one.here).length, held: codes.filter((one) => one.heap === 'held').length, apart: codes.filter((one) => one.heap === 'none' && one.here).length, sure: codes.filter((one) => one.heap === 'sure'), waits: codes.filter((one) => ['sure', 'look', 'doubt'].includes(one.heap)).length }
  })
}
export const stateWords = (t: T, state: State): string => ({ ok: t.ok, wrong: t.failed, old: t.stale, look: t.toLook, read: t.stateReading, off: t.offAll })[state]
export const STATE_TONE = { ok: 'ok', wrong: 'crit', old: 'warn', look: 'warn', read: 'info', off: 'quiet' } as const
/** How it comes, in a few words. */
export const wayWords = (t: T, one: Supply): string => (one.way === 'link' ? (comesAlone(one) ? t.readDaily : t.readAsked) : comesAlone(one) ? t.sentIn : t.byHandFile)
/** Why it could not be read, in one sentence. */
export const whyWrong = (t: T, why: string | undefined): string => ({ unit: t.unitCheck, address: t.wAddress, inside: t.wInside, gone: t.wGone, large: t.wLarge, slow: t.wSlow, page: t.wPage, few: t.wFew, missing: t.wMissing, jump: t.wJump, bare: t.wBare, blind: t.wBlind, empty: t.readEmpty, head: t.readHead, lines: t.readLines, long: t.readLong, sheet_no_key: t.wSheetNoKey, sheet_bad_key: t.wSheetBadKey, sheet_auth: t.wSheetAuth, sheet_http: t.wSheetHttp, sheet_empty: t.wSheetEmpty, sheet_header: t.wSheetHeader, sheet_columns: t.wSheetColumns })[why ?? ''] ?? t.wGone
export { wrongSince }
