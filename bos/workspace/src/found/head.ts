// origin: siso build. What a photo says of itself before anybody opens it: what it is, how many dots it would take and which way up it stands. Read from the bytes, never
// from the name it came with, so a small file that claims to be enormous is turned away before room is made for it. Pure.
import { wayUp } from './plain.ts'

export interface Head { kind: 'jpeg' | 'png' | 'webp'; wide: number; tall: number; /** 1 to 8, as a telephone writes it. */ way: number }
/** A photo comes in ten rounds or so. Thousands of them are there to keep us busy. */
const ROUNDS = 100
const said = (kind: Head['kind'], wide: number, tall: number, way = 1): Head | undefined => (wide > 0 && tall > 0 ? { kind, wide, tall, way } : undefined)
function jpeg(bytes: Uint8Array, view: DataView): Head | undefined {
  let way = 1, rounds = 0
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return undefined
    const mark = bytes[at + 1]!; if (mark === 0xff) { at += 1; continue }
    if (mark === 0xe1 && way === 1) way = wayUp(bytes.subarray(at + 4, at + 2 + view.getUint16(at + 2)))
    if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) {
      for (let i = bytes.indexOf(0xff, at); i >= 0; i = bytes.indexOf(0xff, i + 1)) if (bytes[i + 1] === 0xda && (rounds += 1) > ROUNDS) return undefined
      return said('jpeg', view.getUint16(at + 7), view.getUint16(at + 5), way)
    }
    at += 2 + view.getUint16(at + 2)
  }
  return undefined
}
/** Its sheet and the picture on it may each claim a size: the larger one counts. */
function webp(bytes: Uint8Array, view: DataView): Head | undefined {
  const at24 = (i: number) => view.getUint16(i, true) + bytes[i + 2]! * 65_536; let wide = 0, tall = 0
  for (let at = 12; at + 18 <= bytes.length;) {
    const what = String.fromCharCode(...bytes.subarray(at, at + 4)), i = at + 8; let own: [number, number] | undefined
    if (what === 'VP8X') own = [at24(i + 4) + 1, at24(i + 7) + 1]
    if (what === 'VP8 ') own = [view.getUint16(i + 6, true) & 0x3fff, view.getUint16(i + 8, true) & 0x3fff]
    if (what === 'VP8L') { const both = view.getUint32(i + 1, true); own = [(both & 0x3fff) + 1, ((both >>> 14) & 0x3fff) + 1] }
    if (own) { wide = Math.max(wide, own[0]); tall = Math.max(tall, own[1]) }
    if (what === 'VP8 ' || what === 'VP8L') return said('webp', wide, tall)
    const size = view.getUint32(at + 4, true); at = i + size + (size % 2)
  }
  return undefined
}
export function headOf(bytes: Uint8Array): Head | undefined {
  if (bytes.length < 26) return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), first = view.getUint32(0)
  try {
    if (first === 0x89504e47) return said('png', view.getUint32(16), view.getUint32(20))
    if (first === 0x52494646 && view.getUint32(8) === 0x57454250) return webp(bytes, view)
    return first >>> 16 === 0xffd8 ? jpeg(bytes, view) : undefined
  } catch { return undefined }
}
