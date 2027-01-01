// origin: siso build. An agent looks at the suppliers' codes that seem to be on the wrong thing of ours, and asks to have them parted. A person says yes, and one press puts
// them back for seven days. It hears names and codes, never a price.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { MOST_PARTS, knowsSuppliers, ourName, partMatches, workFor, type Doubt, type LeftWhy, type PartAsk, type Their } from '../supply/door.ts'
import { addressOf, rowBy, Wrong } from './names.ts'

const LISTED = 40, MAX_LISTED = 100
export const WHATS = ['colour', 'size', 'kind', 'model', 'brand'] as const
interface Given { part?: { code: string; product: string; seller?: string; why: string; what?: string[] }[]; seller?: string; page?: number; page_size?: number }
const LEFT: Record<LeftWhy, string> = { unmatched: 'is not matched to anything', other: 'is on something else now', several: 'is a code of more than one supplier: say seller', sure: 'is proven by its barcode or the maker’s code, so only a person parts it', twice: 'was named twice' }

function reason(doubt: Doubt): string {
  if (doubt.of === 'gone') return 'our product is gone'
  if (doubt.of === 'double') return `this supplier’s code ${doubt.codes.join(', ')} is the same product`
  if (doubt.of === 'price') return 'their price has moved a lot since it was matched'
  if (doubt.of === 'waiting') return 'waiting for approval from the old system'
  return doubt.points.slice(0, 3).map((point) => `${point.fact ?? point.of}: ${point.theirs.join(', ') || 'not said'} there, ${point.ours.join(', ') || 'not said'} here`).join('; ')
}
const line = (box: Box, one: Their) => `${one.code} of ${one.who} (row/${one.seller}), “${one.line.name}”, is on ${one.gone ? 'a product that is gone' : `${ourName(box, one.held!.row)} (row/${one.held!.row})`}: ${(one.doubts ?? []).map(reason).join('; ')}`

export function matchesFor(box: Box, given: Given): string {
  if (!knowsSuppliers(box)) throw new Wrong('Who supplies what is not for you.')
  const seller = given.seller ? rowBy(box, given.seller).id : undefined
  if (!given.part?.length) {
    const all = workFor(box, Date.now()).theirs.filter((one) => !!one.doubts && (!seller || one.seller === seller)).sort((a, z) => a.who.localeCompare(z.who) || a.code.localeCompare(z.code))
    if (!all.length) return 'No match looks wrong.'
    const pageSize = Math.min(MAX_LISTED, Math.max(1, Number.isFinite(given.page_size) ? Math.floor(given.page_size!) : LISTED))
    const pages = Math.ceil(all.length / pageSize)
    const page = Math.max(1, Number.isFinite(given.page) ? Math.floor(given.page!) : 1)
    const shown = all.slice((page - 1) * pageSize, page * pageSize)
    const head = `${all.length === 1 ? 'One match looks' : `${all.length} matches look`} wrong`
    const where = pages > 1 || page > 1 ? ` (page ${page} of ${pages}, ${shown.length} shown${page < pages ? `; pass page ${page + 1}` : ''})` : ''
    return `${head}${where}. Part only what you are sure is another product.${shown.length ? `\n${shown.map((one) => line(box, one)).join('\n')}` : ''}`
  }
  if (given.part.length > MOST_PARTS) throw new Wrong(`part: ${MOST_PARTS} at most in one go.`)
  const missing: string[] = [], asks = given.part.flatMap((one, n): PartAsk[] => {
    const why = one.why.trim(), odd = one.what?.find((each) => !(WHATS as readonly string[]).includes(each))
    if (why.length < 5 || why.length > 300) throw new Wrong(`part[${n + 1}].why: what is different, in 5 to 300 letters.`)
    if (odd) throw new Wrong(`part[${n + 1}].what is one of ${WHATS.join(', ')}.`)
    // One it cannot name does not hold up the rest.
    try { return [{ code: one.code, row: productBy(box, one.product), ...(one.seller || seller ? { seller: one.seller ? rowBy(box, one.seller).id : seller! } : {}), why, ...(one.what?.length ? { what: one.what as PartAsk['what'] } : {}) }] } catch (error) { if (!(error instanceof Wrong)) throw error; missing.push(`${one.code}: ${error.message}`); return [] }
  })
  const { done, left, bare, price } = partMatches(box, asks), names = (rows: string[]) => rows.map((row) => ourName(box, row)).join('; ')
  const stays = [...left.map(({ ask, why, on }) => `${ask.code} ${LEFT[why]}${on ? ` (${ourName(box, on)}, row/${on})` : ''}`), ...missing]
  if (!done.length) throw new Wrong(`Nothing to part. ${stays.join('. ')}`)
  return [`Parted: ${done.map(({ ask, pair }) => `${pair.code} of ${rowName(box, pair.seller)} from ${ourName(box, ask.row)}`).join('; ')}.`, ...(stays.length ? [`Left as they are: ${stays.join('; ')}.`] : []), ...(bare.length ? [`No supplier has these any more: ${names(bare)}.`] : []), ...(price.length ? [`Look at our price of: ${names(price)}.`] : [])].join('\n')
}
/** By its address, by the code on its label, or by what it is called. */
function productBy(box: Box, said: string): string {
  if (!addressOf(said)) { const key = said.trim().toUpperCase(), held = [...new Set(workFor(box, Date.now()).theirs.flatMap((one) => (one.held && !one.gone ? one.held.row : [])))], hit = held.filter((row) => ourName(box, row).toUpperCase().endsWith(`, ${key}`)); if (hit.length === 1) return hit[0]! }
  return rowBy(box, said).id
}
