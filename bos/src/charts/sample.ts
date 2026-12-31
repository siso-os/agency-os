// origin: siso build. Made-up figures for the charts' demos: the same every time, shaped like real trade (weekends, a holiday,
// a slow start of the month), never a customer's.
import { w } from '../core/types.ts'

/** A steady stream of numbers between 0 and 1: the same seed, the same figures. */
export function dice(seed: number) { let state = seed >>> 0; return () => { state = (state + 0x6d2b79f5) >>> 0; let x = Math.imul(state ^ (state >>> 15), 1 | state); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296 } }
export const dayAfter = (start: string, n: number) => new Date(Date.parse(`${start}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
/** Daily takings in two places: a week's rhythm, a slow climb, a holiday lull. */
export function takings(count = 30, start = '2026-11-24', scale = 1_000_000) {
  const roll = dice(41)
  return Array.from({ length: count }, (_, i) => {
    const week = [.82, .74, .8, .93, 1.24, 1.42, 1.08][new Date(Date.parse(`${dayAfter(start, i)}T00:00:00Z`)).getUTCDay() === 0 ? 6 : new Date(Date.parse(`${dayAfter(start, i)}T00:00:00Z`)).getUTCDay() - 1]!, climb = 1 + i * (.6 / Math.max(30, count))
    return { day: dayAfter(start, i), shop: Math.round((38 + roll() * 9) * week * climb) * scale, web: Math.round((17 + roll() * 7) * (1.7 - week * .5) * climb) * scale, phone: Math.round((8 + roll() * 4) * climb) * scale }
  })
}
export const months = (year = 2026) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
export const PLACES = () => [w('Quận 1', 'Harbour'), w('Thảo Điền', 'Old Mill'), w('Phú Nhuận', 'Station Road'), w('Gò Vấp', 'Northgate'), w('Bình Thạnh', 'Riverside'), w('Tân Bình', 'Airport')]
export const normal = (roll: () => number, middle: number, spread: number) => middle + spread * Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll())
