// origin: siso build. All that needs somebody, in heaps they can take in at a glance: who asks, with all they ask in one place; what may be answered in one go
// as one heap; and one's own work as one. They stand in the one order there is (../base/need.ts), as behind the bell and on My day:
// inside each rank whoever has waited longest. Pure: ./asks.tsx draws it.
import type { Box } from '../base/box.ts'
import { byNeed } from '../base/need.ts'
import type { Need } from '../needs.ts'
import { apart } from '../today/board.ts'
import { mayTogether } from '../yes/queue.ts'

export interface Line { one: Need; /** Without the sum in it. */ words: string; line?: string; sum?: string }
export interface Heap {
  id: string
  /** `who`: all that one person or agent asks. `kind`: the same question from several, to be answered together. `own`: nobody asks, it is this person's to do. `of`: a place asks. */
  is: 'who' | 'kind' | 'own' | 'of'
  /** Whose it is, each once, in the order of their lines. */
  who: string[]
  of: string
  lines: Line[]
  /** Those that one yes may answer, two at least. */
  together: Need[]
}
/** A line that is nothing but money is the sum. */
const MONEY = /^(?=.*\p{Sc})[^\p{L}]*\d[^\p{L}]*$/u
export const lineOf = (box: Box, one: Need): Line => { const { title, line, sum } = apart(box, one); return !sum && line && MONEY.test(line) ? { one, words: title, sum: line } : { one, words: title, line, sum } }
/** Hours are only agreed to here: what they come to is paid by a question of its own. */
const HOURS = 'time'
/** Money is never agreed to from a list: what stands there is the way to it, and the yes stands beside the whole of it. A sum nobody knows counts as one. */
export const isMoney = (box: Box, one: Need) => one.of !== HOURS && (!!one.worth || billsOf(one) > 0 || !!lineOf(box, one).sum)
/** How many bills one question holds. */
export const billsOf = (one: Need) => one.whole?.filter(([of]) => of === 'bill').length ?? 0
/** May be answered where it stands: all there is to know is in the row, and no money moves by it. Every list asks this one. */
export const mayPress = (box: Box, one: Need) => !!one.yes && !one.yes.opens && !one.unseen && !isMoney(box, one)
/** One yes for several: never about money, never what opens a page or has to be looked at, and never one's own tasks, which are done and not agreed to. */
export function mayJoin(box: Box, one: Need): boolean {
  const { sum } = apart(box, one)
  return mayPress(box, one) && !one.yes!.now && !one.worth && !one.task && mayTogether({ ...one, words: one.title, sum, deed: box.one('deed', one.id), long: false })
}
export function heapsOf(box: Box, needs: readonly Need[], now: number): Heap[] {
  const all = [...needs].sort(byNeed(now, box.me)), kinds = new Map<string, Need[]>(), heaps = new Map<string, Heap>()
  for (const one of all) if (mayJoin(box, one)) { const kind = `${one.of} ${one.yes!.label}`; kinds.set(kind, [...(kinds.get(kind) ?? []), one]) }
  const joined = new Map([...kinds].flatMap(([kind, ones]) => (ones.length > 1 ? ones.map((one) => [one.id, kind] as const) : [])))
  for (const one of all) {
    const kind = joined.get(one.id), who = one.by && one.by !== box.me && box.one('person', one.by) ? one.by : undefined
    const is: Heap['is'] = kind ? 'kind' : who ? 'who' : one.rank === 'loss' ? 'of' : one.task || one.rank === 'rest' || one.rank === 'late' || !one.yes ? 'own' : 'of', id = kind ? `kind ${kind}` : who ? `who ${who}` : is === 'own' ? 'own' : `of ${one.of}`
    const heap = heaps.get(id) ?? { id, is, who: [], of: one.of, lines: [], together: kind ? kinds.get(kind)! : [] }
    heap.lines.push(lineOf(box, one)); if (who && !heap.who.includes(who)) heap.who.push(who); heaps.set(id, heap)
  }
  return [...heaps.values()]
}
/** The same heaps with each question as it is now, for as long as somebody is at work on them (./still.ts): nothing changes its place. */
export function again(box: Box, heaps: readonly Heap[], needs: readonly Need[]): Heap[] {
  const now = new Map(needs.map((one) => [one.id, one]))
  return heaps.map((heap) => ({ ...heap, lines: heap.lines.map((line) => { const one = now.get(line.one.id); return one && one !== line.one ? lineOf(box, one) : line }), together: heap.together.map((one) => now.get(one.id) ?? one) }))
}
export interface Shown { heap: Heap; lines: Line[]; /** So many of this heap are folded away. */ more: number }
/** As many lines as there is room for, at most `each` of one heap, whole heaps in their order; what does not fit is told in one line. */
export function fitted(heaps: readonly Heap[], room: number, each: number, open: ReadonlySet<string> = new Set()): { shown: Shown[]; rest: Heap[] } {
  const shown: Shown[] = [], rest: Heap[] = []
  let left = room
  for (const heap of heaps) {
    // One line of a long heap at the foot of the list says less than the heap in the line below it.
    if (left <= 0 || rest.length) { rest.push(heap); continue }
    // Folding a single line away costs the line that says so.
    const most = open.has(heap.id) ? heap.lines.length : heap.lines.length <= each + 1 ? heap.lines.length : each, n = Math.min(most, Math.max(left, 1))
    shown.push({ heap, lines: heap.lines.slice(0, n), more: heap.lines.length - n }); left -= n
  }
  return { shown, rest }
}
/** All of them with all that is in them. */
export const wholeOf = (heaps: readonly Heap[]): { shown: Shown[]; rest: Heap[] } => ({ shown: heaps.map((heap) => ({ heap, lines: heap.lines, more: 0 })), rest: [] })
/** The heaps that did not fit, for one line: how many things, how many of them their own to do, who asks, and which places ask of themselves. */
export const toldOf = (rest: readonly Heap[]) => ({ n: rest.reduce((all, one) => all + one.lines.length, 0), own: rest.find((one) => one.is === 'own')?.lines.length ?? 0, who: [...new Set(rest.flatMap((one) => one.who))], places: [...new Set(rest.filter((one) => one.is === 'of').map((one) => one.of))] })
/** Since when somebody waits; nothing for one's own work, or for what came this minute. */
export function sinceOf({ is, lines }: Heap, now: number): number | undefined { const at = Math.min(...lines.map((each) => each.one.at).filter((one) => one > 0)); return is !== 'own' && Number.isFinite(at) && now - at > 60_000 ? at : undefined }
/** What it is called where all of it says the same. */
export const sameWords = ({ lines }: Heap) => (lines.every((each) => each.words === lines[0]!.words) ? lines[0]!.words : undefined)
