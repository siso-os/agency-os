// origin: a partner's rules, taken over and set on the box. What is done with a parcel, each as one step: made, packed, handed over, followed, called off, and
// what the store says of one that came back. The order goes along: packed it is ready, handed over it has left the shelf.
import type { Box } from '../base/box.ts'
import { newId, type Order, type Parcel, type ParcelGot, type ParcelState, type ParcelStep } from '../base/model.ts'
import { setOut, willNot } from '../debts/acts.ts'
import { bring, comeBack, isShort } from '../order-rules/acts.ts'
import { leftOf } from '../order-rules/order.ts'
import { tillOf } from '../order-rules/pay.ts'
import { short } from '../order-rules/shelf.ts'
import { dayKey } from '../fields/values.ts'
import { siteCheckBlocks } from '../after/site-check.ts'
import { carrierOf, carriersOf, isAlive, isCode, mayStep, numberOf, ownName, type No } from './parcel.ts'
import { collection, deliverySuggestion } from './collection.ts'
import type { FreeShip } from './kinds.ts'
import { placeOf } from './day.ts'

const today = () => dayKey(Date.now())
export const parcelsOf = (box: Pick<Box, 'all'>, order: string): Parcel[] => box.all('parcel').filter((one) => one.order === order).sort((a, z) => a.at - z.at)
export const aliveOf = (box: Pick<Box, 'all'>, order: string): Parcel | undefined => parcelsOf(box, order).findLast(isAlive)
/** What a carrier goes by, for the money it holds. */
export const holderOf = (box: Pick<Box, 'one'>, parcel: Pick<Parcel, 'carrier'>) => { const house = box.one('house', 'house'); return parcel.carrier === 'own' ? ownName(house?.lang ?? 'en', carrierOf(house, 'own').name) : carrierOf(house, parcel.carrier).name }

export interface Wanted { carrier: string; name?: string; phone?: string; place?: string; cod?: number; code?: string; driver?: string; fee?: number; grams?: number; note?: string; /** Seller decision on free delivery (defaults to server suggestion). */ freeShip?: boolean; /** Required when changing the suggested free-delivery decision. */ freeShipWhy?: string }
/** Why no parcel can be made of it like this. */
export function mayMake(box: Box, id: string, { carrier, name, place, cod, code, freeShip, freeShipWhy }: Wanted): No | undefined {
  const order = box.one('order', id); if (!order) return 'gone'
  const back = aliveOf(box, id); if (order.state === 'cancelled' || order.state === 'draft') return 'closed'
  // One that was handed over goes out again only after it came back.
  if (back || (order.state === 'over' && parcelsOf(box, id).at(-1)?.got?.then !== 'again' && parcelsOf(box, id).at(-1)?.state !== 'off')) return 'alive'
  if (!carriersOf(box.one('house', 'house')).some((one) => one.id === carrier && !one.off)) return 'gone'
  if (!(name ?? order.who).trim()) return 'name'
  if (!(place ?? placeOf(order)).trim()) return 'place'
  if (siteCheckBlocks(box, id)) return 'site'
  const suggested = deliverySuggestion(box, order)
  if (freeShip !== undefined && freeShip !== suggested.free && !freeShipWhy?.trim()) return 'why'
  return collection(order, tillOf(box).order(order).owes, cod).stop ?? (code ? wrongCode(box, code) : undefined)
}
/** A number belongs to one parcel. */
const wrongCode = (box: Pick<Box, 'all'>, code: string, but?: string): No | undefined => (!isCode(code) ? 'code' : box.all('parcel').some((one) => one.code === code && one.id !== but) ? 'taken' : undefined)
export function make(box: Box, id: string, wanted: Wanted): Parcel | No {
  const stop = mayMake(box, id, wanted), order = box.one('order', id); if (stop || !order) return stop ?? 'gone'
  const { carrier, name = order.to?.name ?? order.who, phone = order.to?.phone ?? order.placed?.phone, place = placeOf(order), code, driver, fee, grams, note } = wanted, at = Date.now(), text = (key: string, value: string | undefined) => (value?.trim() ? { [key]: value.trim() } : {})
  const { cod, buyerFee } = collection(order, tillOf(box).order(order).owes, wanted.cod)
  const suggested = deliverySuggestion(box, order)
  const chosenFree = wanted.freeShip ?? suggested.free
  const freeShip: FreeShip | undefined = (suggested.free || wanted.freeShip !== undefined)
    ? {
        free: chosenFree,
        suggested: suggested.free,
        reason: suggested.reason,
        ...(chosenFree !== suggested.free ? { override: { by: box.me, at, why: wanted.freeShipWhy!.trim() } } : {}),
      }
    : undefined
  return box.put('parcel', { id: newId(), order: id, number: numberOf(order, parcelsOf(box, id)), carrier, state: 'made', steps: [{ id: newId(), to: 'made', on: today(), from: 'hand', by: box.me, at }], to: { name: name.trim(), ...text('phone', phone), ...text('place', place) }, cod, buyerFee, ...(freeShip ? { freeShip } : {}), currency: order.currency, ...text('code', code), ...(driver ? { driver } : {}), ...(fee ? { fee } : {}), ...(grams ? { grams } : {}), ...text('note', note), by: box.me, at })
}
/** Lines that lie ready. */
export const pick = (box: Box, id: string, line: string, on: boolean) => { const one = box.one('parcel', id); if (one?.state === 'made' && !one.packed) box.patch('parcel', id, { picked: on ? [...new Set([...(one.picked ?? []), line])] : (one.picked ?? []).filter((each) => each !== line) }) }
/** It is in the box: its order is ready. */
export function pack(box: Box, id: string): No | undefined {
  const one = box.one('parcel', id), order = one && box.one('order', one.order); if (!one || !order) return 'gone'
  if (one.state !== 'made' || one.packed) return 'road'
  if (isShort(box, order)) return 'unpaid'
  box.together(() => { box.patch('parcel', id, { packed: { by: box.me, at: Date.now() }, picked: order.lines.map((line) => line.id) }); if (order.state === 'confirmed') bring(box, order.id, 'ready') })
}
export const unpack = (box: Box, id: string) => { const one = box.one('parcel', id); if (one?.state === 'made' && one.packed) box.patch('parcel', id, { packed: undefined, picked: undefined }) }
/** The carrier's own number, once. */
export function code(box: Box, id: string, text: string): No | undefined {
  const one = box.one('parcel', id), said = text.trim(); if (!one) return 'gone'
  const stop = one.code && one.code !== said && one.state !== 'made' ? 'coded' : wrongCode(box, said, id)
  if (!stop) box.patch('parcel', id, { code: said }); return stop
}
export interface Moved { on?: string; from?: ParcelStep['from']; code?: string; why?: string }
export function mayGo(box: Box, id: string, to: ParcelState, { on = today(), code: said }: Moved = {}): No | undefined {
  const one = box.one('parcel', id), order = one && box.one('order', one.order); if (!one || !order) return 'gone'
  const stop = mayStep(one, to, on, today()) ?? (said ? (one.code && one.code !== said ? 'coded' : wrongCode(box, said, id)) : undefined)
  if (stop || one.state !== 'made' || to === 'off' || order.state === 'over') return stop
  if (collection(order, tillOf(box).order(order).owes, one.cod).stop) return 'shipping'
  if (siteCheckBlocks(box, order.id)) return 'site'
  if (isShort(box, order)) return 'unpaid'
  const lacks = order.state === 'cancelled' || order.state === 'draft' ? 'closed' : short(box, order); return lacks === 'shelf' || lacks === 'unseen' || lacks === 'closed' ? lacks : lacks ? 'other' : undefined
}
/** One step on. The first that leaves us takes the goods off the shelf, and what they are to take at the door is on its way to us from then. It is not
 *  a step that undo takes back: goods and money went with it. */
export function move(box: Box, id: string, to: ParcelState, said: Moved = {}): No | undefined {
  const stop = mayGo(box, id, to, said), one = box.one('parcel', id); if (stop || !one) return stop ?? 'gone'
  const { on = today(), from = 'hand', code: text, why } = said
  box.quietly(() => {
    box.patch('parcel', id, { state: to, steps: [...one.steps, { id: newId(), to, on, from, by: box.me, at: Date.now(), ...(why?.trim() ? { why: why.trim() } : {}) }], ...(text && !one.code ? { code: text } : {}) })
    if (one.state === 'made' && to !== 'off') leaves(box, box.one('parcel', id)!, on)
  })
}
function leaves(box: Box, one: Parcel, on: string) {
  for (const to of ['ready', 'over'] as const) { const order = box.one('order', one.order)!; if ((to === 'ready' && order.state === 'confirmed') || (to === 'over' && order.state === 'ready')) bring(box, order.id, to) }
  if (!one.cod) return
  // An earlier try that came back holds nothing any more.
  for (const each of box.all('transit')) if (each.order === one.order && each.how === 'carrier' && !each.off) willNot(box, each.id, AGAIN[box.one('house', 'house')?.lang ?? 'en'])
  setOut(box, { how: 'carrier', cents: one.cod, currency: one.currency, order: one.order, holder: holderOf(box, one), code: one.code ?? one.number, on })
}
const AGAIN = { en: 'It came back and went out again', vi: 'Hàng hoàn về và đã gửi lại' }, BACK = { en: 'The parcel came back', vi: 'Hàng hoàn về' }
export const callOff = (box: Box, id: string, why?: string): No | undefined => move(box, id, 'off', why ? { why } : {})

/** The store has it back. What is broken or missing is said; whole things go back on the shelf or out again. */
export function receive(box: Box, id: string, { how, then, why }: Pick<ParcelGot, 'how' | 'then' | 'why'>): No | undefined {
  const one = box.one('parcel', id), order: Order | undefined = one && box.one('order', one.order); if (!one || !order) return 'gone'
  if (one.state !== 'back') return 'road'
  if (one.got) return 'answered'
  if (how !== 'whole' && !why?.trim()) return 'why'
  const { lang } = box.one('house', 'house')!, words = [BACK[lang], why?.trim()].filter(Boolean).join(': ')
  box.quietly(() => {
    box.patch('parcel', id, { got: { how, then, ...(why?.trim() ? { why: why.trim() } : {}), by: box.me, at: Date.now() } })
    if (then === 'again') return
    const lines = order.lines.flatMap((line) => { const left = leftOf(order, line), count = one.part ? Math.min(left, one.part.find((each) => each.line === line.id)?.count ?? 0) : left; return count > 0 ? [{ line: line.id, count }] : [] })
    if (lines.length) comeBack(box, order.id, lines, { why: words, shelf: how === 'whole' })
    for (const each of box.all('transit')) if (each.order === one.order && each.how === 'carrier' && !each.off) willNot(box, each.id, BACK[lang])
  })
}
