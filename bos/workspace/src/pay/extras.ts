// origin: siso build. What somebody typed about overtime, breaks and another money, read into terms: both numbers of a pair or neither. Pure.
import type { Terms } from '../base/model.ts'

export interface Typed { after: string; at: string; over: string; takes: string }
const number = (text: string) => { const plain = text.trim().replace(',', '.'); return plain && /^\d+(\.\d+)?$/.test(plain) ? Number(plain) : undefined }
const shown = (n: number | undefined) => (n === undefined ? '' : String(Math.round(n * 100) / 100))
export const typedFrom = (one: Pick<Terms, 'over' | 'pause'> | undefined): Typed => ({ after: shown(one?.over?.after), at: shown(one?.over && one.over.bps / 100), over: shown(one?.pause && one.pause.over / 60), takes: shown(one?.pause?.takes) })
/** What it says, or `false` where it says half of something or what nobody can mean. */
export function extrasOf(typed: Typed): Pick<Terms, 'over' | 'pause'> | false {
  const pair = (a: string, z: string) => (a.trim() || z.trim() ? [number(a), number(z)] as const : null), past = pair(typed.after, typed.at), rest = pair(typed.over, typed.takes), out: Pick<Terms, 'over' | 'pause'> = {}
  if (past) { const [after, at] = past, bps = Math.round((at ?? 0) * 100); if (after === undefined || after > 168 || !Number.isInteger(after * 60) || bps < 10_000 || bps > 50_000) return false; out.over = { after, bps } }
  if (rest) { const [hours, takes] = rest, over = Math.round((hours ?? -1) * 60); if (hours === undefined || over > 1440 || takes === undefined || !Number.isInteger(takes) || takes < 1 || takes > 600 || takes > over) return false; out.pause = { over, takes } }
  return out
}
