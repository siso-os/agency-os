// origin: siso build. Opens photos in the same breath as everything else, for a place that has no threads (packages/online). There is less room there, and what takes too long is
// ended by the place itself: so only photos of the size our own pages keep are opened.
import type { Code, Codes, Photos } from './open.ts'

/** Two thousand dots a side: `goods/shrink.ts` keeps nothing larger. */
export const MOST_INLINE = 4_000_000
/** Nothing: a file is missing, and a shared page keeps its plain photo. */
export const inline = (codes: Partial<Record<Code, WebAssembly.Module>>, names: readonly Code[] = ['mozjpeg_dec.wasm', 'mozjpeg_enc.wasm', 'squoosh_png_bg.wasm', 'webp_dec.wasm']): Photos | undefined => (names.every((one) => codes[one]) ? {
  small: async (bytes, side, edge) => (await import('./open.ts')).small(bytes, side, edge, codes as Codes, MOST_INLINE),
  write: async (sheet) => (await import('./open.ts')).write(sheet, codes as Codes),
} : undefined)
