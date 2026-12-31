// origin: a partner's rules, taken over as code. The arithmetic the advert rules share: a place among numbers, how far they lie apart, a seeded die so
// the same days always give the same answer, and days as "2026-12-24".
export const DAY = 86_400_000
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
/** From a to b, in days. */
export const daysTo = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY)
/** 0 is Monday. */
export const weekdayOf = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
export const sumOf = (all: readonly number[]) => all.reduce((sum, one) => sum + one, 0)
/** The number that a share `p` of them lies under, straight between neighbours. */
export function shareAt(all: readonly number[], p: number): number {
  if (!all.length) return NaN
  const up = [...all].sort((a, b) => a - b), at = Math.min(up.length - 1, Math.max(0, p * (up.length - 1))), low = Math.floor(at)
  return up[low]! + (up[Math.min(up.length - 1, low + 1)]! - up[low]!) * (at - low)
}
export const middle = (all: readonly number[]) => shareAt(all, .5)
/** How far they usually lie from `from`: the middle distance, as wide as one standard deviation when nothing is unusual. */
export const spread = (all: readonly number[], from: number) => 1.4826 * middle(all.map((one) => Math.abs(one - from)))
/** The same seed gives the same draws everywhere (mulberry32). */
export function die(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296 }
}
export function seedOf(text: string): number { let h = 0x811c9dc5; for (let n = 0; n < text.length; n++) h = Math.imul(h ^ text.charCodeAt(n), 0x01000193); return h >>> 0 }
