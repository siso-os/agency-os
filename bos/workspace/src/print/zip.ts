// origin: siso build. Several files as one: a zip that packs nothing smaller, since a PDF is packed already. Every system opens it by itself.
const TABLE = Uint32Array.from({ length: 256 }, (_, one) => { let n = one; for (let k = 0; k < 8; k += 1) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n })
const sumOf = (bytes: Uint8Array) => { let n = -1; for (const one of bytes) n = TABLE[(n ^ one) & 255]! ^ (n >>> 8); return (n ^ -1) >>> 0 }
/** No two of one name: the second is `Quote 1039 (2).pdf`. */
export function apart(names: string[]): string[] {
  const had = new Set<string>()
  return names.map((name) => { const dot = name.lastIndexOf('.'), [stem, end] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']; let one = name; for (let n = 2; had.has(one.toLowerCase()); n += 1) one = `${stem} (${n})${end}`; had.add(one.toLowerCase()); return one })
}
export function zipOf(files: { name: string; bytes: Uint8Array }[], at: number): Uint8Array<ArrayBuffer> {
  const day = new Date(at), time = (day.getHours() << 11) | (day.getMinutes() << 5) | (day.getSeconds() >> 1), date = ((day.getFullYear() - 1980) << 9) | ((day.getMonth() + 1) << 5) | day.getDate(), names = apart(files.map((one) => one.name)).map((one) => new TextEncoder().encode(one))
  const long = files.reduce((sum, { bytes }, n) => sum + 76 + 2 * names[n]!.length + bytes.length, 22), out = new Uint8Array(long), view = new DataView(out.buffer), list: number[] = []
  /** What is said of a file, before it and again in the list at the end: names in UTF-8, nothing packed. */
  const about = (to: number, { bytes }: { bytes: Uint8Array }, name: Uint8Array) => { for (const [n, half] of [20, 0x0800, 0, time, date].entries()) view.setUint16(to + n * 2, half, true); for (const [n, whole] of [sumOf(bytes), bytes.length, bytes.length].entries()) view.setUint32(to + 10 + n * 4, whole, true); view.setUint16(to + 22, name.length, true) }
  let to = 0
  for (const [n, one] of files.entries()) { list.push(to); view.setUint32(to, 0x04034b50, true); about(to + 4, one, names[n]!); out.set(names[n]!, to + 30); out.set(one.bytes, to + 30 + names[n]!.length); to += 30 + names[n]!.length + one.bytes.length }
  const from = to
  // Said to be made on Unix, or an older reader takes the names for those of DOS and spoils every accent.
  for (const [n, one] of files.entries()) { view.setUint32(to, 0x02014b50, true); view.setUint16(to + 4, 0x0314, true); about(to + 6, one, names[n]!); view.setUint32(to + 38, 0o100644 * 65536, true); view.setUint32(to + 42, list[n]!, true); out.set(names[n]!, to + 46); to += 46 + names[n]!.length }
  view.setUint32(to, 0x06054b50, true); view.setUint16(to + 8, files.length, true); view.setUint16(to + 10, files.length, true); view.setUint32(to + 12, to - from, true); view.setUint32(to + 16, from, true)
  return out
}
