// origin: siso build. Somebody says by hand what a line is: they point at what it paid, one thing or several, and what does not come out
// even is said too. The same for a page and for an agent.
import type { Act, Due, Noted, Told } from './match.ts'

export type Picked = { is: 'due'; one: Due } | { is: 'noted'; one: Noted } | { is: 'move'; one: Told }
/** What the rest is, when what was picked does not come to the line: a part of it was paid, the bank kept something, it was too much, or it
 *  was for something else as well. */
export type RestIs = 'part' | 'fee' | 'more' | 'heap'
const signed = ({ is, one }: Picked) => (is === 'due' ? (one.way === 'in' ? one.cents : -one.cents) : is === 'move' ? -one.cents : one.cents)
export const leftOver = (cents: number, picked: Picked[]) => cents - picked.reduce((n, one) => n + signed(one), 0)
/** Which of those it can be. */
export function restOf(cents: number, picked: Picked[]): RestIs[] {
  const left = leftOver(cents, picked), last = picked.findLast((one) => one.is === 'due' && one.one.way === 'in')
  if (!left || !picked.length || picked.some((one) => one.is === 'move')) return []
  // More came than all of it, or less.
  return left > 0 ? [...(last && cents > 0 ? ['more' as const] : []), 'heap'] : [...(last && cents > 0 && signed(last) > -left ? ['part' as const] : []), 'fee', 'heap']
}
/** What is written down then; nothing while something is left that nobody said a word about. */
export function actsOf(cents: number, picked: Picked[], rest?: RestIs, heap?: string): Act[] | undefined {
  const left = leftOver(cents, picked), said = left ? rest : undefined
  if (!picked.length || (left && (!said || !restOf(cents, picked).includes(said) || (said === 'heap' && !heap?.trim())))) return undefined
  const last = said === 'part' || said === 'more' ? picked.findLastIndex((one) => one.is === 'due' && one.one.way === 'in') : -1
  const acts = picked.map((each, n): Act => {
    const much = signed(each) + (n === last ? left : 0)
    if (each.is === 'move') return { do: 'move', id: each.one.id, account: each.one.account, cents: much }
    if (each.is === 'noted') return { do: 'tie', of: each.one.of, id: each.one.id, cents: much }
    return each.one.way === 'in' ? { do: 'pay', of: each.one.of, id: each.one.id, cents: much } : { do: 'settle', id: each.one.id, cents: much }
  })
  return [...acts, ...(said === 'fee' ? [{ do: 'fee' as const, cents: left }] : said === 'heap' ? [{ do: 'heap' as const, heap: heap!.trim(), cents: left }] : [])]
}
