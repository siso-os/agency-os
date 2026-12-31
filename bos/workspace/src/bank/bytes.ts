// origin: siso build. The words in a file, whichever way it was written down: UTF-8, UTF-16 as a spreadsheet saves it, or the old
// Windows letters many banks still send.
const starts = (bytes: Uint8Array, ...with_: number[]) => with_.every((one, n) => bytes[n] === one)
/** What it is by its first bytes, when those are no words at all. */
export const isOther = (bytes: Uint8Array): 'pdf' | 'sheet' | undefined => (starts(bytes, 0x25, 0x50, 0x44, 0x46) ? 'pdf' : starts(bytes, 0x50, 0x4b, 3, 4) || starts(bytes, 0xd0, 0xcf, 0x11, 0xe0) ? 'sheet' : undefined)

/** Of a UTF-16 file without its mark every second byte is nothing. */
function sixteen(bytes: Uint8Array): 'utf-16le' | 'utf-16be' | undefined {
  if (starts(bytes, 0xff, 0xfe)) return 'utf-16le'
  if (starts(bytes, 0xfe, 0xff)) return 'utf-16be'
  const some = bytes.subarray(0, 200), none = (odd: number) => some.reduce((n, one, at) => n + Number(at % 2 === odd && one === 0), 0)
  return some.length < 8 ? undefined : none(1) > some.length / 4 ? 'utf-16le' : none(0) > some.length / 4 ? 'utf-16be' : undefined
}
export function wordsOf(bytes: Uint8Array): string {
  const wide = sixteen(bytes), said = /encoding=["']([\w-]+)["']/i.exec(String.fromCharCode(...bytes.subarray(0, 120)))?.[1]
  const as = (name: string, fatal = false) => new TextDecoder(name, { fatal }).decode(bytes).replace(/^\ufeff/, '')
  if (wide) return as(wide)
  if (said && !/^utf-?8$/i.test(said)) try { return as(said) } catch { /* a name nobody knows: read it as the others */ }
  try { return as('utf-8', true) } catch { return as('windows-1252') }
}
