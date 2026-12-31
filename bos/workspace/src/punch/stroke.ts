// origin: siso build. Travel below the slot before the rollers take over.
export function feed(down: number) {
  return 55 * (1 - Math.exp(-Math.max(0, down) / 55))
}
export function release(down: number, across: number) {
  if (Math.hypot(down, across) <= 7) return 'tap'
  return down >= 38 && down > Math.abs(across) ? 'catch' : 'return'
}
// Stable ink on reload, with independent platen play on each impression.
export function angle(at: number) {
  return Math.sin(at * 0.000731) * 3.4
}
