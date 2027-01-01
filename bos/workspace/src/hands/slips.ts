// origin: siso build. Slips of the store for agents: what goes out without a sale, a count, and goods carried to another store. Written down it moves nothing;
// doing it is the step a person takes on the page, and waits for a yes (`opensUp`).
import type { Box } from '../base/box.ts'
import { whatIs } from '../base/code.ts'
import type { Kind, Row, Store, StoreSlip } from '../base/model.ts'
import { nameOf } from '../base/links.ts'
import { thingsOf } from '../goods/list.ts'
import { stockOf } from '../stock/stock.ts'
import { callOff, goOn, isHanded, offIn, wrongIn, writeSlip, type Draft, type Wrong as Stop } from '../store/door.ts'
import { openStores, storesOf } from '../store/stores.ts'
import { dayKey } from '../fields/values.ts'
import { addressOf, called, pick, rowBy, Wrong } from './names.ts'
import { makingFor } from '../making/hand.ts'

const MOST = 40, SLIP: Kind = 'slip'
const DOES = { out: 'goes out', count: 'count', carry: 'carried' }, WHY = { back: 'back to the supplier', waste: 'waste', own: 'for our own use' }
const STATE = { draft: 'written down, nothing moved yet', sent: 'on its way', done: 'done', off: 'called off' }
const stands = (one: StoreSlip) => isHanded(one) ? 'handed in, an owner or whoever may act alone says yes to it' : one.state === 'draft' && one.handed?.back ? `to be counted again${one.handed.back.why ? `: ${one.handed.back.why}` : ''}` : STATE[one.state]
const storeName = (box: Box, id: string | undefined) => storesOf(box).find((one) => one.id === id)?.name ?? id ?? ''
function slipWords(box: Box, one: StoreSlip): string {
  const many = one.lines.length, where = one.do === 'carry' ? `${storeName(box, one.store)} to ${storeName(box, one.to)}` : storeName(box, one.store)
  return `${one.number}, ${DOES[one.do]}${one.why ? `, ${WHY[one.why]}${one.who ? ` ${one.who}` : ''}` : ''}, ${where}, ${many} ${many === 1 ? 'product' : 'products'}, ${stands(one)} (slip/${one.id})`
}
export function wholeSlip(box: Box, one: StoreSlip): string {
  const who = nameOf(box), off = new Set(offIn(one))
  return [
    `# Slip ${slipWords(box, one)}`,
    ...one.lines.map((line) => `- ${called(box, 'row', line.row) || line.words}: ${line.n}${line.was === undefined ? '' : off.has(line) ? `, should have been ${line.was}` : ', as it should be'} (row/${line.row})`),
    ...one.steps.map((step) => `${dayKey(step.at)} ${step.to} by ${who('person', step.by)}`), one.note ?? '',
  ].filter(Boolean).join('\n')
}
function listed(box: Box): string {
  const open = box.all('slip').filter((one) => one.state === 'draft' || one.state === 'sent').sort((a, z) => z.at - a.at)
  return [`Stores: ${openStores(storesOf(box)).map((one) => `${one.name}${one.main ? ' (the main one)' : ''}`).join(', ')}`, open.length ? `Not finished, ${open.length}:\n${open.slice(0, MOST).map((one) => slipWords(box, one)).join('\n')}` : 'No slip waits for anything.'].join('\n')
}
function storeBy(stores: Store[], said: string): string {
  const key = said.trim().toLowerCase(), near = stores.filter((one) => one.name.toLowerCase().includes(key)), one = stores.find((each) => each.id === said || each.name.toLowerCase() === key) ?? (key && near.length === 1 ? near[0] : undefined)
  if (!one) throw new Wrong(`There is no one store called “${said}”. There ${stores.length === 1 ? 'is' : 'are'} ${stores.map((each) => each.name).join(', ')}.`)
  return one.id
}
/** Its address, what its code says, or its name. Two with one code are never guessed. */
function goodBy(box: Box, said: string, codes: ReturnType<typeof thingsOf>): Row {
  const heard = addressOf(said) ? { none: true as const } : whatIs(codes, said, box.all('batch'))
  if ('many' in heard) throw new Wrong(`The code ${said} is on ${heard.many.map((one) => `${one.name} (row/${one.id})`).join(', ')}. Say which by its address.`)
  const row = 'one' in heard ? box.one('row', heard.one.id)! : rowBy(box, said), table = box.one('table', row.table)
  if (!table || !stockOf(table)) throw new Wrong(`${called(box, 'row', row.id) || said} is nothing that is kept in stock.`)
  return row
}
function no(stop: Stop | undefined): void {
  if (!stop) return
  const of = stop.line?.words ?? ''
  throw new Wrong({
    empty: 'Say at least one product: lines: [{"what": "row/…", "count": 2}].', number: `${of}: the count is a number, whole for what goes by the piece, and more than 0 unless it is counted.`, few: `${of}: only ${stop.free ?? 0} can go from there.`,
    same: 'to: another store than the one it comes from.', who: 'who: the supplier it goes back to.', pieces: `${of} carries a number on each piece: a person says which ones go.`, owed: `${of} was sold before it came in. Take it in first, then count.`,
    moved: `More of ${of} has gone out since it was counted than was found: it is counted again.`, gone: `${of} is not there any more.`, state: 'That slip is finished, or called off. Write another one.',
  }[stop.why])
}
interface Given { slip?: string; do?: StoreSlip['do']; store?: string; to?: string; for?: StoreSlip['why']; who?: string; lines?: { what: string; count: number }[]; note?: string; state?: 'go' | 'off' }
export function slipFor(box: Box, raw: Record<string, unknown>): string {
  if (raw.do === 'recipe' || raw.do === 'make' || raw.do === 'kinds' || (typeof raw.slip === 'string' && raw.slip.startsWith('make/'))) return makingFor(box, { ...raw, do: raw.do ?? 'make' })
  const given = raw as Given, was = given.slip ? pick(box.all('slip'), (one) => one.number, given.slip, 'slip', SLIP) : undefined
  const writes = (['do', 'store', 'to', 'for', 'who', 'lines', 'note'] as const).some((key) => given[key] !== undefined)
  if (!was && !writes) { if (given.state) throw new Wrong('Say which slip: its address or its number.'); return listed(box) }
  if (was && writes && was.state !== 'draft') no({ why: 'state' })
  let id = was?.id ?? ''
  if (writes) {
    const stores = openStores(storesOf(box)), storeOf = (said: string) => storeBy(stores, said), what = given.do ?? was?.do
    if (!what) throw new Wrong('do: out, count or carry.')
    const codes = given.lines ? thingsOf(box) : [], sums = new Map<string, Draft['lines'][number]>()
    for (const { what: said, count } of given.lines ?? []) { const row = goodBy(box, String(said), codes), had = sums.get(row.id); sums.set(row.id, { row: row.id, words: called(box, 'row', row.id) || String(said), n: (had?.n ?? 0) + Number(count) }) }
    const why = given.for ?? was?.why ?? 'own', who = given.who ?? was?.who, to = given.to === undefined ? was?.to : storeOf(given.to), note = given.note ?? was?.note
    const draft: Draft = { do: what, store: given.store === undefined ? was?.store ?? stores[0]!.id : storeOf(given.store), lines: given.lines ? [...sums.values()] : was?.lines ?? [], ...(what === 'out' ? { why, ...(why === 'back' && who ? { who } : {}) } : {}), ...(what === 'carry' && to ? { to } : {}), ...(note ? { note } : {}) }
    no(wrongIn(box, draft)); id = writeSlip(box, draft, was?.id).id
  }
  if (given.state) no(given.state === 'off' ? callOff(box, id) : goOn(box, id))
  return `${was ? 'Changed' : 'Written'}: ${slipWords(box, box.one('slip', id)!)}`
}
