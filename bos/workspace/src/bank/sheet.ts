// origin: siso build. What a statement comes to, whatever file it was: its lines, oldest first, and whether the balances the bank printed
// say that nothing is missing. Lines that stand there twice count once, unless the balances show that both were real.
import { fold } from '../base/fold.ts'

export type Format = 'csv' | 'ofx' | 'qif' | 'camt' | 'mt940' | 'lines' | 'feed'
/** One line of a statement. `cents` is less than nothing when it went out. */
export interface Line { on: string; cents: number; words: string
  /** The other side, by name and by account. */ who?: string; iban?: string
  /** The bank's own name for it. */ mark?: string
  /** What was on the account after it. */ after?: number
  /** What it was before the service that sent it took its fee. */ gross?: number }
export interface Stand { on: string; cents: number }
/** Between two balances the lines do not come to what the bank says: so much is not there. */
export interface Gap { from: string; until: string; cents: number }
export type Unread = 'day' | 'amount' | 'state' | 'short'
export interface Left { row: number; text: string; why: Unread }
export interface Sheet { format: Format; layout?: string; account?: string; currency: string; lines: Line[]; opens?: Stand; closes?: Stand; twins: Line[]; gaps: Gap[]; left: Left[]
  /** The balances were there and the lines come to them. */ proved: boolean }
export type Raw = Omit<Sheet, 'twins' | 'gaps' | 'proved'>

export const nextDay = (on: string, by = 1) => new Date(Date.parse(on) + by * 86_400_000).toISOString().slice(0, 10)
const say = (one: Line) => `${one.on} ${one.cents} ${fold(one.words)} ${fold(one.who ?? '')}`
/** How many neighbours follow from one another when the file is read this way round. */
const follows = (lines: Line[], down: boolean) => lines.reduce((n, one, at) => { const before = lines[down ? at + 1 : at - 1]; return n + Number(!!before && before.after !== undefined && one.after === before.after + one.cents) }, 0)
/** Oldest first. The balances know better than the days, on which a bank may write ten lines. */
export function inOrder(lines: Line[]): { lines: Line[]; good: number } {
  const up = follows(lines, false), down = follows(lines, true), first = lines[0], last = lines.at(-1)
  if (up || down) return { lines: down > up ? [...lines].reverse() : lines, good: Math.max(up, down) }
  const turned = first && last && first.on > last.on ? [...lines].reverse() : lines
  return { lines: [...turned].sort((a, z) => (a.on < z.on ? -1 : Number(a.on > z.on))), good: 0 }
}
/** Those that stand there twice: the bank's own name says so, or nothing shows that both were real. */
function twice(lines: Line[], proven: boolean): Set<Line> {
  const had = new Map<string, Line[]>(), out = new Set<Line>()
  for (const one of lines) {
    const key = say(one), same = had.get(key) ?? []
    if (same.some((each) => (one.mark && each.mark ? one.mark === each.mark : one.after !== undefined && each.after !== undefined ? one.after === each.after : !proven))) out.add(one); else had.set(key, [...same, one])
  }
  return out
}
export function whole(raw: Raw): Sheet {
  const all = inOrder(raw.lines).lines, sum = (list: Line[]) => list.reduce((n, one) => n + one.cents, 0), proven = !!raw.opens && !!raw.closes && raw.opens.cents + sum(all) === raw.closes.cents
  const twins = twice(all, proven), { lines } = inOrder(all.filter((one) => !twins.has(one))), first = lines[0], last = lines.at(-1), gaps: Gap[] = []
  const known = lines.findIndex((one) => one.after !== undefined), head = known >= 0 && first ? { on: nextDay(first.on, -1), cents: lines[known]!.after! - sum(lines.slice(0, known + 1)) } : undefined
  const opens = raw.opens ?? head ?? (raw.closes && first ? { on: nextDay(first.on, -1), cents: raw.closes.cents - sum(lines) } : undefined)
  let at = opens, since = 0, seen = 0
  for (const one of lines) {
    since += one.cents
    if (one.after === undefined || !at) continue
    seen += 1
    if (at.cents + since !== one.after) gaps.push({ from: at.on, until: one.on, cents: one.after - at.cents - since })
    at = { on: one.on, cents: one.after }; since = 0
  }
  const closes = raw.closes ?? (seen && at && last ? { on: last.on, cents: at.cents + since } : undefined)
  if (raw.closes && raw.opens && at && at.cents + since !== raw.closes.cents) gaps.push({ from: at.on, until: raw.closes.on, cents: raw.closes.cents - at.cents - since })
  return { ...raw, lines, twins: [...twins], gaps, ...(opens ? { opens } : {}), ...(closes ? { closes } : {}), proved: !gaps.length && lines.length > 0 && (seen === lines.length || (!!raw.opens && !!raw.closes)) }
}
