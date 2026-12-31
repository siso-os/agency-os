// origin: siso build. A square code for the door, after ISO 18004: bytes, correction M, up to version 20 (660 letters). Text in, one SVG path out.
const FIX = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26], HEAPS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16]
const roomOf = (v: number) => { let all = (16 * v + 128) * v + 64; if (v > 1) { const n = Math.floor(v / 7) + 2; all -= (25 * n - 10) * n - 55; if (v > 6) all -= 36 } return Math.floor(all / 8) }
const times = (x: number, y: number) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x } return z }
function fixOf(data: number[], many: number): number[] {
  const by = Array.from({ length: many }, (_, n) => Number(n === many - 1)); let root = 1
  for (let i = 0; i < many; i++) { for (let j = 0; j < many; j++) { by[j] = times(by[j]!, root); if (j + 1 < many) by[j]! ^= by[j + 1]! } root = times(root, 2) }
  const out: number[] = Array(many).fill(0)
  for (const one of data) { const lead = one ^ out.shift()!; out.push(0); by.forEach((each, n) => { out[n]! ^= times(each, lead) }) }
  return out
}
export function code(text: string): boolean[][] {
  const said = [...new TextEncoder().encode(text)]; let v = 1
  while (v < 21 && (roomOf(v) - FIX[v]! * HEAPS[v]!) * 8 < 4 + (v < 10 ? 8 : 16) + said.length * 8) v++
  if (v > 20) throw new Error('Too long for a code')
  const room = roomOf(v) - FIX[v]! * HEAPS[v]!, bits: number[] = [], add = (value: number, many: number) => { for (let i = many - 1; i >= 0; i--) bits.push((value >>> i) & 1) }
  add(4, 4); add(said.length, v < 10 ? 8 : 16); for (const one of said) add(one, 8)
  add(0, Math.min(4, room * 8 - bits.length)); while (bits.length % 8) bits.push(0)
  for (let pad = 0xec; bits.length < room * 8; pad ^= 0xec ^ 0x11) add(pad, 8)
  const bytes = Array.from({ length: room }, (_, n) => bits.slice(n * 8, n * 8 + 8).reduce((all, one) => all * 2 + one, 0)), heaps = HEAPS[v]!, short = Math.floor(room / heaps), longs = room % heaps, data: number[][] = []
  for (let n = 0, at = 0; n < heaps; n++) { const many = short + (n >= heaps - longs ? 1 : 0); data.push(bytes.slice(at, at + many)); at += many }
  const fixes = data.map((one) => fixOf(one, FIX[v]!)), all: number[] = []
  for (let i = 0; i <= short; i++) for (const one of data) if (i < one.length) all.push(one[i]!)
  for (let i = 0; i < FIX[v]!; i++) for (const one of fixes) all.push(one[i]!)
  const size = v * 4 + 17, grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false)), held: boolean[][] = grid.map((one) => [...one])
  const set = (x: number, y: number, dark: boolean) => { grid[y]![x] = dark; held[y]![x] = true }
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (cx + x >= 0 && cx + x < size && cy + y >= 0 && cy + y < size) { const far = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, far !== 2 && far !== 4) }
  const marks: number[] = []; if (v > 1) { const n = Math.floor(v / 7) + 2, step = Math.ceil((size - 13) / (n * 2 - 2)) * 2; for (let i = 0, at = size - 7; i < n - 1; i++, at -= step) marks.unshift(at); marks.unshift(6) }
  marks.forEach((cx, i) => { marks.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === marks.length - 1) || (i === marks.length - 1 && j === 0)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1) }) })
  const sort = (mask: number) => {
    let left = mask; for (let i = 0; i < 10; i++) left = (left << 1) ^ ((left >>> 9) * 0x537)
    const said = ((mask << 10) | left) ^ 0x5412, bit = (i: number) => ((said >>> i) & 1) === 1
    for (let i = 0; i < 6; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true)
  }
  sort(0)
  if (v > 6) { let left = v; for (let i = 0; i < 12; i++) left = (left << 1) ^ ((left >>> 11) * 0x1f25); const said = (v << 12) | left; for (let i = 0; i < 18; i++) { const dark = ((said >>> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, dark); set(b, a, dark) } }
  let n = 0
  for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let down = 0; down < size; down++) for (let j = 0; j < 2; j++) { const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - down : down; if (!held[y]![x] && n < all.length * 8) { grid[y]![x] = ((all[n >>> 3]! >>> (7 - (n & 7))) & 1) === 1; n++ } } }
  // One mask always: a reader takes any of them, and what is scored best is only a little quicker to see.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!held[y]![x] && (x + y) % 2 === 0) grid[y]![x] = !grid[y]![x]
  return grid
}
export const codePath = (grid: boolean[][], edge = 4) => grid.map((line, y) => line.map((dark, x) => (dark ? `M${x + edge} ${y + edge}h1v1h-1z` : '')).join('')).join('')
