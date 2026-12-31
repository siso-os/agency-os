// origin: siso build. A photo as the world may have it: a telephone writes into it where it was taken, when and with what, and none of that belongs in a shop. Only which
// way up it stands is kept. Pure; a file that is not what it says it is comes back as it was.
const at16 = (from: Uint8Array, i: number, little = false) => (little ? from[i]! | (from[i + 1]! << 8) : (from[i]! << 8) | from[i + 1]!)
const at32 = (from: Uint8Array, i: number, little = false) => (little ? at16(from, i, true) + at16(from, i + 2, true) * 65_536 : at16(from, i) * 65_536 + at16(from, i + 2))
const word = (from: Uint8Array, i: number, n = 4) => String.fromCharCode(...from.subarray(i, i + n))
function joined(parts: Uint8Array[]): Uint8Array<ArrayBuffer> { const out = new Uint8Array(parts.reduce((n, one) => n + one.length, 0)); let i = 0; for (const one of parts) { out.set(one, i); i += one.length } return out }
/** Which way up, 1 to 8, out of what a telephone wrote. */
export function wayUp(exif: Uint8Array): number {
  if (word(exif, 0) !== 'Exif') return 1
  const from = exif.subarray(6), little = word(from, 0, 2) === 'II', first = at32(from, 4, little), many = first + 2 <= from.length ? at16(from, first, little) : 0
  for (let n = 0; n < many; n += 1) { const i = first + 2 + n * 12; if (i + 12 > from.length) break; if (at16(from, i, little) === 0x0112) { const way = at16(from, i + 8, little); return way >= 1 && way <= 8 ? way : 1 } }
  return 1
}
const onlyWay = (way: number) => new Uint8Array([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, way, 0, 0, 0, 0, 0, 0])
const ENDS = new Uint8Array([0xff, 0xd9])
function jpeg(bytes: Uint8Array): Uint8Array[] {
  const out = [bytes.subarray(0, 2)]; let i = 2, drawn = false
  while (i + 4 <= bytes.length && bytes[i] === 0xff && bytes[i + 1] !== 0xd9) {
    const mark = bytes[i + 1]!, end = i + 2 + at16(bytes, i + 2), part = bytes.subarray(i, end); if (end <= i + 2 || end > bytes.length) { if (drawn) break; return [bytes] }
    if (mark === 0xda) {
      // What is drawn goes on up to the next mark. 00 and d0 to d7 behind an ff are part of it, and a picture that comes in steps is drawn more than once.
      let at = bytes.indexOf(0xff, end); while (at >= 0 && (bytes[at + 1] === 0 || bytes[at + 1] === 0xff || (bytes[at + 1]! >= 0xd0 && bytes[at + 1]! <= 0xd7))) at = bytes.indexOf(0xff, at + (bytes[at + 1] === 0xff ? 1 : 2))
      if (at < 0) return [...out, bytes.subarray(i)]
      out.push(bytes.subarray(i, at)); drawn = true; i = at; continue
    }
    // 1: what the camera wrote; 13: what a picture desk wrote; fe: a remark; MPF: where the other pictures in the file are.
    if (mark === 0xe1) { const way = wayUp(part.subarray(4)); if (way > 1) out.push(onlyWay(way)) } else if (mark !== 0xed && mark !== 0xfe && !(mark === 0xe2 && word(part, 4, 3) === 'MPF')) out.push(part)
    i = end
  }
  // What some telephones hang on behind the picture (a film, a second picture with a place of its own) is not taken along.
  return [...out, drawn ? ENDS : bytes.subarray(i)]
}
function png(bytes: Uint8Array): Uint8Array[] {
  const out = [bytes.subarray(0, 8)]; let i = 8
  while (i + 12 <= bytes.length) { const end = i + 12 + at32(bytes, i); if (end > bytes.length) return [bytes]; if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(word(bytes, i + 4))) out.push(bytes.subarray(i, end)); i = end }
  return out
}
function webp(bytes: Uint8Array): Uint8Array[] {
  const out = [bytes.slice(0, 12)]; let i = 12
  while (i + 8 <= bytes.length) { const what = word(bytes, i), size = at32(bytes, i + 4, true), end = Math.min(bytes.length, i + 8 + size + (size % 2)); if (i + 8 + size > bytes.length) return [bytes]; if (what !== 'EXIF' && what !== 'XMP ') { const part = bytes.slice(i, end); if (what === 'VP8X') part[8]! &= ~0x0c; out.push(part) } i = end }
  const size = out.reduce((n, one) => n + one.length, 0) - 8; for (const n of [0, 1, 2, 3]) out[0]![4 + n] = (size >>> (8 * n)) & 255
  return out
}
export function plain(bytes: Uint8Array<ArrayBuffer>, type: string): Uint8Array<ArrayBuffer> {
  if (type === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8) return joined(jpeg(bytes))
  if (type === 'image/png' && word(bytes, 1, 3) === 'PNG') return joined(png(bytes))
  return type === 'image/webp' && word(bytes, 0) === 'RIFF' && word(bytes, 8) === 'WEBP' ? joined(webp(bytes)) : bytes
}
