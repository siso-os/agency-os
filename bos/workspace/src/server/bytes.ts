// origin: siso build. What a file is, by its first bytes: its name and what was said of it when it was sent are only words, and a page
// with a script in it that calls itself a picture must not be opened as one.
const starts = (bytes: Uint8Array, at: number, ...these: number[]) => these.every((one, n) => bytes[at + n] === one)
const words = (bytes: Uint8Array, at: number, many: number) => String.fromCharCode(...bytes.subarray(at, at + many))

/** The type its bytes say, for all that a browser would show or play here. Nothing when they say none of these. */
export function sniff(bytes: Uint8Array): string | undefined {
  if (starts(bytes, 0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (starts(bytes, 0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (/^GIF8[79]a/.test(words(bytes, 0, 6))) return 'image/gif'
  if (words(bytes, 0, 2) === 'BM' && starts(bytes, 6, 0, 0, 0, 0)) return 'image/bmp'
  if (words(bytes, 0, 5) === '%PDF-') return 'application/pdf'
  if (words(bytes, 0, 4) === 'RIFF') return { WEBP: 'image/webp', WAVE: 'audio/wav', 'AVI ': 'video/x-msvideo' }[words(bytes, 8, 4)]
  if (words(bytes, 0, 4) === 'OggS') return 'audio/ogg'
  if (words(bytes, 0, 4) === 'fLaC') return 'audio/flac'
  if (words(bytes, 0, 5) === '#!AMR') return 'audio/amr'
  if (words(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1]! & 0xe6) === 0xe2)) return 'audio/mpeg'
  if (bytes[0] === 0xff && (bytes[1]! & 0xf6) === 0xf0) return 'audio/aac'
  if (starts(bytes, 0, 0x1a, 0x45, 0xdf, 0xa3)) return 'video/webm'
  if (words(bytes, 4, 4) === 'ftyp') { const brand = words(bytes, 8, 4); return /^avi[fs]/.test(brand) ? 'image/avif' : /^(heic|heix|mif1)/.test(brand) ? 'image/heic' : /^M4[AB]/.test(brand) ? 'audio/mp4' : brand === 'qt  ' ? 'video/quicktime' : 'video/mp4' }
}
const SHOWS = /^(image|audio|video)\/|^application\/pdf$/, FILM = /^(audio|video)\//
/** What it is kept as. The bytes have the last word on everything that is shown in place; of other files the name for them stays, and they
 *  are only ever saved. A voice and a film come in the same wrapping, so which of the two it is may be said. */
export function typeOf(bytes: Uint8Array, said: string): string {
  const is = sniff(bytes), told = said.toLowerCase()
  if (!is) return SHOWS.test(told) ? 'application/octet-stream' : said
  return FILM.test(is) && FILM.test(told) ? said : is
}
