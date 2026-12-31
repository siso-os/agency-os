// origin: siso build. One number, one invoice, and one order. A page takes the next number after those it sees, and it does not see all of them: somebody else's was
// written a moment ago, or belongs to a customer they do not know of. So the source says which one is free. A new paper takes that by itself (`base/renumber.ts`);
// a number somebody typed is theirs to change. What had the same number before this was asked stays as it is. Pure.
import type { Bill, Change, Kinds, Lang, Order, Reserved, TakenNumber } from '../base/model.ts'
type Make = Kinds['make']
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'

type Here = Pick<World, 'all' | 'one'> & Partial<Pick<Box, 'numbers'>>
type Step = Pick<Change, 'of' | 'item' | 'was' | 'now'>
/** The number after the highest that begins the same way: INV-0007, INV-0008. */
export function nextFree(number: string, has: ReadonlySet<string>): string {
  const [, head = '', digits = ''] = /^(.*?)(\d{1,12})$/.exec(number) ?? [undefined, `${number}-`, '1'], n = Math.max(Number(digits), ...[...has].flatMap((one) => { const rest = one.startsWith(head) ? one.slice(head.length) : ''; return /^\d{1,12}$/.test(rest) ? [Number(rest)] : [] }))
  return `${head}${String(n + 1).padStart(digits.length, '0')}`
}
/** Our own papers: a supplier's bill has the number they gave it. */
const ours = (of: string, one: unknown): string => (of === 'order' ? (one as Order).number : of === 'bill' && (one as Bill).way === 'in' ? (one as Bill).number : of === 'make' ? (one as Make).number : '')?.trim() ?? ''
/** Numbers in these edits that something else has already, and the one that is free for each. `made`: the paper is new. `reserved`: numbers kept for sales
 *  that are still to come. Nobody else gets one of those, and the sale it is kept for goes in with it and with no other. */
export function takenIn(here: Here, changes: Step[], reserved?: Reserved): (TakenNumber & { made: boolean })[] {
  const out: (TakenNumber & { made: boolean })[] = [], mine = new Map<string, Map<string, string>>(), sets = new Map<string, Map<string, string>>(), of_ = (of: 'order' | 'bill' | 'make') => { let has = sets.get(of); if (!has) sets.set(of, has = new Map(here.all(of).flatMap((one) => { const number = ours(of, one); return number ? [[number, one.id] as const] : [] }))); return has }
  for (const { of, item, was, now } of changes) {
    if ((of !== 'order' && of !== 'bill' && of !== 'make') || !now) continue
    const number = ours(of, now); if (!number || (was && ours(of, was) === number)) continue
    const waits = of === 'order' ? reserved : undefined, own = was ? undefined : waits?.numberOf(item), other = own !== undefined && own !== number
    // Kept on the disk with an index: only the number is looked up, and the next free one when it is taken.
    const kept = here.numbers?.(of)
    if (kept) {
      const said = mine.get(of) ?? new Map<string, string>(), by = said.get(number) ?? kept.has(number).at(-1) ?? waits?.saleOf(number); mine.set(of, said)
      if (!other && (by === undefined || by === item)) { said.set(number, item); continue }
      const head = /^(.*?)\d{1,12}$/.exec(number)?.[1] ?? `${number}-`, top = kept.highest(head), next = other ? own : nextFree(number, new Set([...said.keys(), ...(waits?.numbers() ?? []), ...(top === undefined ? [] : [`${head}${top}`])]))
      said.set(next, item); out.push({ of, item, number: next, made: !was })
      continue
    }
    const has = of_(of), by = has.get(number) ?? waits?.saleOf(number); if (!other && (by === undefined || by === item)) { has.set(number, item); continue }
    const next = other ? own : nextFree(number, new Set([...has.keys(), ...(waits?.numbers() ?? [])])); has.set(next, item); out.push({ of, item, number: next, made: !was })
  }
  return out
}
export const takenSays = (next: string, lang: Lang) => (lang === 'vi' ? `Số này đã dùng rồi. Số trống tiếp theo là ${next}.` : `That number is taken. The next free one is ${next}.`)
