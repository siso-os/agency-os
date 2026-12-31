// origin: siso build. Single pieces, each with a number of its own: where one is now, whom it went to and when, and how long its warranty runs.
import type { Serial, Trip } from '../base/model.ts'
import { inTurn, round3 } from './lots.ts'

export interface Whereabouts { piece: Serial; /** It is here, in this place. */ here: boolean; place: string; /** The order or the row it went out for, whom to, when and why. */ order?: string; who?: string; on?: string; why?: string; /** Warranty until this day. */ until?: string; trip?: Trip }
/** The same day so many months on; a month that is too short gives its last day. */
export function monthsOn(day: string, months: number): string {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number), last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate(), at = new Date(Date.UTC(year, month - 1 + months, Math.min(date, last)))
  return at.toISOString().slice(0, 10)
}
/** Two spellings of one number are one number. */
export const sameCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, ' ')
/** Each piece, followed through all that happened to it. */
export function whereAll(pieces: Serial[], trips: Trip[], months?: number): Whereabouts[] {
  const by = new Map(pieces.map((piece): [string, Whereabouts] => [piece.id, { piece, here: false, place: '' }])), all = new Map(trips.map((one) => [one.id, one]))
  for (const trip of inTurn(trips)) for (const id of trip.pieces ?? []) {
    const one = by.get(id); if (!one) continue
    const out = trip.do === 'name' ? all.get(trip.undoes ?? '') : trip.do === 'out' || (trip.do === 'count' && trip.n < 0) ? trip : undefined
    if (out) by.set(id, { piece: one.piece, here: false, place: out.place ?? '', on: out.on, trip: out, ...(out.order ? { order: out.order } : {}), ...(trip.who ?? out.who ? { who: trip.who ?? out.who } : {}), ...(out.why ? { why: out.why } : {}), ...((one.piece.own?.months ?? months) && (!out.why || out.order) ? { until: monthsOn(out.on, one.piece.own?.months ?? months!) } : {}) })
    else if (trip.do === 'in' || trip.do === 'count') by.set(id, { piece: one.piece, here: true, place: trip.place ?? '' })
    else if (trip.do === 'move') by.set(id, { piece: one.piece, here: true, place: trip.to ?? '' })
  }
  return [...by.values()]
}
/** What went out and nobody has said which pieces it was: the trip, and how many are still to be named. */
export function unnamed(trips: Trip[]): { trip: Trip; n: number }[] {
  const said = new Map<string, number>(); for (const one of trips) if ((one.do === 'name' || (one.do === 'in' && one.undoes)) && one.undoes) said.set(one.undoes, round3((said.get(one.undoes) ?? 0) + (one.do === 'name' ? one.pieces?.length ?? 0 : one.pieces?.length ? 0 : one.n)))
  return inTurn(trips).flatMap((trip) => { const out = trip.do === 'out' ? trip.n : trip.do === 'count' && trip.n < 0 ? -trip.n : 0, n = round3(out - (trip.pieces?.length ?? 0) - (said.get(trip.id) ?? 0)); return out && n > 0 ? [{ trip, n }] : [] })
}
/** "A1, A2" or one on each line, or "SN100..SN104": the numbers somebody read out. */
export function readCodes(typed: string): string[] {
  const all = typed.split(/[\n,;]+/).map((one) => one.trim()).filter(Boolean).flatMap((one) => {
    const run = /^(.*?)(\d+)\s*(?:\.\.|–|—)\s*(.*?)(\d+)$/.exec(one); if (!run || (run[3] && run[3] !== run[1])) return [one]
    const from = Number(run[2]), to = Number(run[4]); return to < from || to - from > 499 ? [one] : Array.from({ length: to - from + 1 }, (_, n) => `${run[1]}${String(from + n).padStart(run[2]!.length, '0')}`)
  })
  return [...new Map(all.map((one) => [sameCode(one), one])).values()]
}
