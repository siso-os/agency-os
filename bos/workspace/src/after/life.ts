// origin: a partner's rules, taken over as code and set on the box. One piece and its whole life: where it is now, whom it went to and when, how long its
// warranty runs, and all that happened to it, read from what was written down where it happened. Nothing is kept twice.
import type { ClaimState, ErrandState, OwnIs, Row, Serial, Trip } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { inTurn } from '../stock/lots.ts'
import { tripsOf } from '../stock/stock.ts'
import { isOpen } from './claim.ts'
import { stillOn } from './errand.ts'
import { coverOf, handedOn, pieceNow, today } from './sold.ts'

/** Here on our shelf, being brought, with them, or here again because something is wrong with it. */
export type At = 'here' | 'way' | 'theirs' | 'mend' | 'out'
export interface Happened { id: string; at: number; day: string; is: 'came' | 'moved' | 'sold' | 'handed' | 'back' | 'out' | 'claim' | 'visit' | 'own' | 'swap'; who?: string; by?: string; why?: string; place?: string; number?: string; on?: { of: 'order' | 'claim' | 'errand'; id: string }; claim?: ClaimState; visit?: ErrandState; own?: OwnIs }
export interface Life { piece: Serial; row: Row; name: string; at: At; place?: string; who?: string; person?: string; order?: string; from?: string; until?: string; /** So many days of its warranty are left; below nothing it is over. */ left?: number; past: Happened[]; /** What is open for it now. */ claim?: string; errand?: string }
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
export function lifeOf(here: World, id: string, on = today(here)): Life | undefined {
  const now = pieceNow(here, id); if (!now) return
  const { piece, row } = now, trips = inTurn(tripsOf(here, row)), byId = new Map(trips.map((one) => [one.id, one])), past: Happened[] = [], table = here.one('table', row.table), name = String(row.values[table?.fields[0]?.id ?? ''] ?? '')
  for (const [n, trip] of trips.entries()) {
    if (!trip.pieces?.includes(id)) continue
    const out = trip.do === 'name' ? byId.get(trip.undoes ?? '') ?? trip : trip, order = here.one('order', out.order), base = { id: trip.id, at: trip.at, day: out.on, by: trip.by, ...(trip.place ? { place: trip.place } : {}) }
    // It was laid apart from the others: one entry and not three.
    if (trip.do === 'in' && trip.n < 0) { const own = trips.slice(n + 1).find((one) => one.do === 'in' && one.n > 0 && one.pieces?.includes(id)); if (own) { past.push({ ...base, is: 'own', ...(piece.own ? { own: piece.own.is, why: piece.own.fault } : {}) }); byId.set(`own ${own.id}`, own) } continue }
    if (byId.has(`own ${trip.id}`)) continue
    if (trip.do === 'out' || trip.do === 'name' || (trip.do === 'count' && trip.n < 0)) past.push({ ...base, ...sent(here, out) })
    else if (trip.do === 'in' || trip.do === 'count') past.push({ ...base, is: trip.undoes ? 'back' : 'came', ...(trip.why ? { why: trip.why } : {}), ...(order ? { number: order.number, on: { of: 'order', id: order.id } } : {}) })
    else if (trip.do === 'move') past.push({ ...base, is: 'moved', place: trip.to ?? '' })
  }
  const order = here.one('order', now.order), handed = order && handedOn(here, order), step = order?.steps.findLast((one) => one.to === 'over')
  if (order && handed && step && step.at - (now.trip?.at ?? step.at) > 3_600_000) past.push({ id: step.id, at: step.at, day: handed, is: 'handed', who: order.who, by: step.by, number: order.number, on: { of: 'order', id: order.id } })
  const claims = here.all('claim').filter((one) => one.piece === id), errands = here.all('errand').filter((one) => one.piece === id)
  for (const one of claims) for (const each of one.steps) past.push({ id: each.id, at: each.at, day: today(here, each.at), is: 'claim', claim: each.to, by: each.by, number: one.number, on: { of: 'claim', id: one.id }, ...(each.why ?? (each === one.steps[0] ? one.words : undefined) ? { why: each.why ?? one.words } : {}) })
  for (const one of errands) for (const each of one.trail) if (each.to !== 'going' && each.to !== 'there') past.push({ id: each.id, at: each.at, day: today(here, each.at), is: 'visit', visit: each.to, by: each.by, number: one.number, on: { of: 'errand', id: one.id }, ...(each.why ? { why: each.why } : {}) })
  const claim = claims.find(isOpen), errand = errands.find(stillOn), cover = now.here ? undefined : coverOf(here, { piece: id }, on), mending = claim && !['asked'].includes(claim.state), swapped = here.one('claim', now.order)
  const at: At = mending ? 'mend' : now.here ? 'here' : order ? (order.state === 'over' ? 'theirs' : 'way') : swapped ? 'theirs' : 'out', who = now.who ?? order?.who, person = order?.row ?? swapped?.row
  return { piece, row, name, at, ...(now.here ? { place: now.place } : { ...(who ? { who } : {}), ...(person ? { person } : {}), ...(order ? { order: order.id } : {}) }), ...(cover?.from ? { from: cover.from } : {}), ...(cover?.until ? { until: cover.until, left: days(on, cover.until) } : {}), ...(claim ? { claim: claim.id } : {}), ...(errand ? { errand: errand.id } : {}), past: past.reverse().sort((a, z) => z.at - a.at) }
}
function sent(here: World, trip: Trip): Omit<Happened, 'id' | 'at' | 'day'> {
  const one = here.one('order', trip.order), claim = here.one('claim', trip.order), who = trip.who ?? one?.who
  return { is: one ? 'sold' : claim ? 'swap' : 'out', ...(who ? { who } : {}), ...(one ? { number: one.number, on: { of: 'order' as const, id: one.id } } : claim ? { number: claim.number, on: { of: 'claim' as const, id: claim.id } } : trip.why ? { why: trip.why } : {}) }
}
