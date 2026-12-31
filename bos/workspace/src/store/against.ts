// origin: a partner's rules, taken over as code and set on our own tables.
// Goods scanned against the paper they came with, or go out with: a purchase that arrives, a slip, an order being put together. Several phones scan
// one paper and add up. A scan sent twice is one scan, and what the paper starts is done once however often somebody finishes. No page in here.
import type { Box } from '../base/box.ts'
import { newId, type Buy, type Order, type Scan, type StoreSlip } from '../base/model.ts'
import { receive, type Wrong as BuyWrong } from '../buying/acts.ts'
import { bring } from '../order-rules/acts.ts'
import type { Stop } from '../order-rules/order.ts'
import { round3 } from '../stock/lots.ts'
import { goOn, writeSlip, type Wrong } from './slips.ts'

export interface Want { row: string; words: string; want: number }
export interface Paper { id: string; of: Scan['of']; doc: string; number: string; who: string; /** What it does with the goods. */ way: 'in' | 'out' | 'send' | 'arrive' | 'pack'; at: number; lines: Want[]; /** It waits for its goods. */ open: boolean; /** Its numbers may be put to what was scanned. */ fits: boolean }
const added = (lines: Want[]): Want[] => [...lines.reduce((all, { row, words, want }) => all.set(row, { row, words, want: round3((all.get(row)?.want ?? 0) + want) }), new Map<string, Want>()).values()]

export function paperOf(box: Pick<Box, 'one'>, id: string): Paper | undefined {
  const [of, doc = '', leg] = id.split('.') as [Scan['of'], string?, string?], has = (part: Omit<Paper, 'id' | 'of' | 'doc'>): Paper => ({ id, of, doc, ...part })
  if (of === 'buy') { const one = box.one('buy', doc); return one && has({ number: one.number, who: one.who, way: 'in', at: one.at, open: one.state === 'draft', fits: true, lines: added(one.lines.map((line) => ({ row: line.stock, words: line.words, want: line.count }))) }) }
  if (of === 'order') { const one = box.one('order', doc); return one && has({ number: one.number, who: one.who, way: 'pack', at: one.at, open: one.state === 'confirmed', fits: false, lines: added(one.lines.flatMap((line) => (line.stock ? [{ row: line.stock, words: line.words, want: line.count }] : []))) }) }
  const one = of === 'slip' ? box.one('slip', doc) : undefined; if (!one || one.do === 'count') return
  const arrive = leg === 'in'; if (arrive && one.do !== 'carry') return
  return has({ number: one.number, who: one.who ?? '', way: arrive ? 'arrive' : one.do === 'carry' ? 'send' : 'out', at: one.at, open: one.state === (arrive ? 'sent' : 'draft'), fits: !arrive, lines: added(one.lines.map((line) => ({ row: line.row, words: line.words, want: line.n }))) })
}
export const scanId = (of: Scan['of'], one: Pick<Buy | Order | StoreSlip, 'id' | 'state'>) => `${of}.${one.id}${of === 'slip' && one.state === 'sent' ? '.in' : ''}`
/** Every paper that waits for its goods, the oldest first. */
export const papersIn = (box: Pick<Box, 'one' | 'all'>): Paper[] => [...box.all('buy').map((one) => scanId('buy', one)), ...box.all('slip').map((one) => scanId('slip', one)), ...box.all('order').map((one) => scanId('order', one))].flatMap((id) => { const paper = paperOf(box, id); return paper?.open && paper.lines.length ? [paper] : [] }).sort((a, z) => a.at - z.at)

export interface Told extends Want { n: number }
/** What the paper says beside what was scanned. */
export function toldIn(paper: Paper, scan: Pick<Scan, 'scans'> | undefined): { lines: Told[]; off: Told[]; want: number; n: number } {
  const by = new Map<string, number>(); for (const one of scan?.scans ?? []) by.set(one.row, round3((by.get(one.row) ?? 0) + one.n))
  const lines = paper.lines.map((line) => ({ ...line, n: by.get(line.row) ?? 0 }))
  return { lines, off: lines.filter((one) => one.n !== one.want), want: round3(lines.reduce((sum, one) => sum + one.want, 0)), n: round3(lines.reduce((sum, one) => sum + one.n, 0)) }
}
export type No = /** the paper does not wait any more */ 'closed' | /** it is not on it */ 'other' | /** less than none */ 'below'
/** So many more of one thing. `id` names the scan: sent again it changes nothing. */
export function scanned(box: Box, id: string, row: string, n = 1, scan = newId()): No | undefined {
  const paper = paperOf(box, id), had = box.one('scan', id); if (!paper?.open || had?.done) return 'closed'
  const line = toldIn(paper, had).lines.find((one) => one.row === row); if (!line) return 'other'
  if (had?.scans.some((one) => one.id === scan)) return
  if (!Number.isFinite(n) || round3(line.n + n) < 0) return 'below'
  // It is begun by itself: when a second phone began it too, both have what they scanned in it.
  box.together(() => { if (!had) box.put('scan', { id, of: paper.of, doc: paper.doc, scans: [], by: box.me, at: Date.now() }); box.patch('scan', id, { scans: [...(had?.scans ?? []), { id: scan, row, n: round3(n), by: box.me, at: Date.now() }] }) })
}
/** What came is shared out over the lines of one thing, in turn; what is over goes to the last of them. */
function share<T>(lines: readonly T[], told: Told[], rowOf: (one: T) => string, nOf: (one: T) => number, put: (one: T, n: number) => T): T[] {
  const left = new Map(told.map((one) => [one.row, one.n])), last = new Map(lines.map((one, at) => [rowOf(one), at]))
  return lines.flatMap((one, at) => { const row = rowOf(one), open = left.get(row) ?? 0, n = last.get(row) === at ? open : Math.min(open, nOf(one)); left.set(row, round3(open - n)); return n > 0 ? [n === nOf(one) ? one : put(one, n)] : [] })
}
/** `fit`: the paper is put to what was scanned first. `anyway`: it is done as the paper says, and what differed is kept. */
export type How = 'fit' | 'anyway'
export type End = { done: true; /** It had been done before. */ again?: true; off: Told[] } | { no: 'closed' | 'none' | 'differs'; off: Told[] } | { no: 'wrong'; of: 'buy'; wrong: BuyWrong } | { no: 'wrong'; of: 'slip'; wrong: Wrong } | { no: 'wrong'; of: 'order'; wrong: Stop }
export function finish(box: Box, id: string, how?: How): End {
  const paper = paperOf(box, id), had = box.one('scan', id); if (had?.done) return { done: true, again: true, off: had.done.off }
  if (!paper?.open) return { no: 'closed', off: [] }
  const told = toldIn(paper, had); if (!told.n) return { no: 'none', off: told.off }
  if (told.off.length && !(how === 'fit' ? paper.fits : how === 'anyway' && paper.way === 'arrive')) return { no: 'differs', off: told.off }
  return box.together((): End => {
    if (paper.of === 'buy') {
      const buy = box.one('buy', paper.doc)!, came = told.off.length ? new Map([...buy.lines.map((one) => [one.id, 0] as const), ...share(buy.lines, told.lines, (one) => one.stock, (one) => one.count, (one, count) => ({ ...one, count })).map((one) => [one.id, one.count] as const)]) : undefined
      const wrong = receive(box, buy.id, came); if (wrong) return { no: 'wrong', of: 'buy', wrong }
    } else if (paper.of === 'slip') {
      const slip = box.one('slip', paper.doc)!; if (told.off.length && how === 'fit') writeSlip(box, { ...slip, lines: share(slip.lines, told.lines, (one) => one.row, (one) => one.n, (one, n) => ({ ...one, n })) }, slip.id)
      const wrong = goOn(box, slip.id); if (wrong) { if (told.off.length && how === 'fit') writeSlip(box, slip, slip.id); return { no: 'wrong', of: 'slip', wrong } }
    } else { const wrong = bring(box, paper.doc, 'ready'); if (wrong) return { no: 'wrong', of: 'order', wrong } }
    box.patch('scan', id, { done: { by: box.me, at: Date.now(), off: told.off } }); return { done: true, off: told.off }
  })
}
