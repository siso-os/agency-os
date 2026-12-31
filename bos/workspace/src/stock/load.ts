// origin: a partner's sums, taken over and set on the box. A supplier with a long way sends a container or a pallet every so many weeks. How many of each thing go
// in it, so that they last until the next one is here; how full it is by room and by weight; and what to add while there is room or leave out when it
// is too much. What a thing measures is read where somebody wrote it: what nobody wrote is counted as missing, never guessed.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Load, Row, Table } from '../base/model.ts'
import { whole } from './need.ts'
import type { Plan } from './plan.ts'
import { stockOf } from './stock.ts'

export type LoadSize = Load['size']
/** Room in cubic metres and what it may weigh in kilos. Of a container about nine tenths can be filled: the room here is what goods really take in it. */
export const SIZES: Record<LoadSize, { m3: number; kg: number }> = { c20: { m3: 28, kg: 28_000 }, c40: { m3: 58, kg: 26_500 }, hc40: { m3: 68, kg: 26_500 }, pallet: { m3: 1.5, kg: 700 } }
/** From so many days on the way, somebody is asked whether it comes by container. */
export const FAR = 21
/** Between two of them, until somebody says. */
export const EVERY = 60

const TO_M = { mm: 0.001, cm: 0.01, m: 1 } as const, figure = (text: string) => Number(text.replace(',', '.'))
/** "220 × 95 × 85 cm" in cubic metres. Three sides and what they are measured in, or nothing. */
export function volumeIn(text: string): number | undefined {
  const said = /^\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b/i.exec(text); if (!said) return
  const by = TO_M[said[6]!.toLowerCase() as keyof typeof TO_M], n = Math.round(figure(said[1]!) * figure(said[3]!) * figure(said[5]!) * by ** 3 * 1e9) / 1e9 // to the cubic millimetre
  return n > 0 ? n : undefined
}
/** "32 kg", "450 g" in kilos. */
export function weightIn(text: string): number | undefined { const said = /^\s*(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i.exec(text), n = said ? figure(said[1]!) * (said[2]!.toLowerCase() === 'g' ? 0.001 : 1) : 0; return n > 0 ? n : undefined }
const readIn = (table: Table, row: Row, id: string | undefined, words: (text: string) => number | undefined) => { const value = id && table.fields.some((one) => one.id === id) ? row.values[id] : undefined; return typeof value === 'number' ? (value > 0 ? value : undefined) : typeof value === 'string' ? words(value) : undefined }
const named = (table: Table, says: RegExp) => table.fields.find((one) => (one.type === 'text' || one.type === 'number') && says.test(fold(one.name).trim()))?.id
/** What one piece takes, as its row says it: from the columns somebody pointed at, else from a column called size or weight that says its unit. */
export function takesOf(table: Table, row: Row): { m3?: number; kg?: number } {
  const stock = stockOf(table), words = (id: string | undefined, by: (text: string) => number | undefined) => { const value = id && row.values[id]; return typeof value === 'string' ? by(value) : undefined }
  const m3 = readIn(table, row, stock?.m3, volumeIn) ?? words(named(table, /^(size|kich thuoc|packed size)$/), volumeIn), kg = readIn(table, row, stock?.kg, weightIn) ?? words(named(table, /^(weight|nang|can nang)$/), weightIn)
  return { ...(m3 ? { m3 } : {}), ...(kg ? { kg } : {}) }
}

export const loadOf = (one: Pick<Plan, 'table' | 'from'>): Load | undefined => stockOf(one.table)?.loads?.[one.from ?? '']
/** So many should be here and on their way once it is ordered: what sells until the one after this has come, and what is kept back for busy days. */
export function untilNext(one: Pick<Plan, 'rate' | 'cushion' | 'lead' | 'upTo'>, every: number): number | undefined {
  // The longer the way, the wider a busy week can miss: the cushion of one way, for both ways.
  if (one.rate !== undefined) return one.rate * (one.lead.days + every) + (one.cushion ?? 0) * Math.sqrt((one.lead.days + every) / Math.max(1, one.lead.days))
  return one.upTo
}
export function wishOf(one: Plan, every: number): number {
  if (one.stage === 'slow') return 0
  const upTo = untilNext(one, every); return upTo === undefined ? 0 : whole(upTo - one.have, one.item.pack, one.item.least)
}

export interface LoadLine { id: string; n: number; /** Whole boxes only. */ step: number; m3?: number; kg?: number; /** Sold in a day, and here or on its way without this. */ rate?: number; have: number }
export const lineOf = (one: Plan, n: number): LoadLine => ({ id: one.row.id, n, step: one.item.pack && one.item.pack > 1 ? one.item.pack : 1, ...takesOf(one.table, one.row), ...(one.rate ? { rate: one.rate } : {}), have: one.have })
export interface Full { m3: number; kg: number; /** Shares of the room and of the weight; 1 is full. */ room: number; weight: number; /** Things in it nobody measured or weighed. */ noM3: number; noKg: number }
export function fullOf(lines: readonly LoadLine[], load: Pick<Load, 'size'>): Full {
  const size = SIZES[load.size], some = lines.filter((one) => one.n > 0), add = (of: 'm3' | 'kg') => some.reduce((n, one) => n + one.n * (one[of] ?? 0), 0), m3 = add('m3'), kg = add('kg')
  return { m3, kg, room: m3 / size.m3, weight: kg / size.kg, noM3: some.filter((one) => !one.m3).length, noKg: some.filter((one) => !one.kg).length }
}
export interface Change { id: string; /** So many more, or fewer. */ by: number }
/** How many days of selling are covered with `n` of it. What nobody knows the speed of is never the first to be added or to go. */
const covers = (one: LoadLine, n: number) => (one.rate ? (one.have + n) / one.rate : NaN)
const MOST_STEPS = 20_000
/** Too full: what lasts longest goes out first, box by box. Room left: what runs out first gets more, as long as a box of it fits, and never more than lasts yet another round. */
export function changesFor(lines: readonly LoadLine[], load: Pick<Load, 'size' | 'every'>, lead: number): Change[] {
  const size = SIZES[load.size], now = new Map(lines.map((one) => [one.id, one.n])), measured = lines.filter((one) => one.m3 || one.kg); let { m3, kg } = fullOf(lines, load)
  const over = () => m3 > size.m3 + 1e-9 || kg > size.kg + 1e-9, move = (one: LoadLine, by: number) => { now.set(one.id, now.get(one.id)! + by); m3 += by * (one.m3 ?? 0); kg += by * (one.kg ?? 0) }
  if (over()) for (let n = 0; n < MOST_STEPS && over(); n += 1) {
    const can = measured.filter((one) => now.get(one.id)! > 0 && ((m3 > size.m3 && one.m3) || (kg > size.kg && one.kg))); if (!can.length) break
    const one = can.reduce((a, z) => ((covers(z, now.get(z.id)!) || 0) > (covers(a, now.get(a.id)!) || 0) ? z : a)); move(one, -Math.min(one.step, now.get(one.id)!))
  } else for (let n = 0; n < MOST_STEPS; n += 1) {
    const can = measured.filter((one) => one.rate && one.m3 && one.kg && now.get(one.id)! > 0 && m3 + one.step * one.m3 <= size.m3 && kg + one.step * one.kg <= size.kg && covers(one, now.get(one.id)! + one.step) <= lead + 2 * load.every); if (!can.length) break
    const one = can.reduce((a, z) => (covers(z, now.get(z.id)!) < covers(a, now.get(a.id)!) ? z : a)); move(one, one.step)
  }
  return lines.flatMap((one) => { const by = now.get(one.id)! - one.n; return by ? [{ id: one.id, by }] : [] }).sort((a, z) => Math.abs(z.by) - Math.abs(a.by) || (a.id < z.id ? -1 : 1))
}
/** What is gone before the next one is here, with what goes in this one. Said only of what is known to sell. */
export const shortOf = (lines: readonly LoadLine[], every: number, lead: number): number => lines.filter((one) => one.rate && covers(one, one.n) < lead + every - 1e-9).length
/** How the goods of this supplier travel. Nothing said: by themselves. */
export function sayLoad(box: Box, table: Table, from: string, load: Load | undefined): void {
  const stock = stockOf(table); if (!stock) return
  const loads = { ...stock.loads }; if (load) loads[from] = { ...load, every: Math.max(1, Math.round(load.every)) }; else delete loads[from]
  box.patch('table', table.id, { stock: { ...stock, loads } })
}
