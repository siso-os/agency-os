// origin: siso build. Opens a photo and writes a picture, with Google's own readers and writers as they come in the @jsquash packages. Those are files of machine code: whoever
// runs us hands them over (`CODES`), and nothing is ever fetched. Every photo gets a reader of its own where that can be, so what one took is given back.
import openJpeg, { init as readyJpeg } from '@jsquash/jpeg/decode.js'
import writeJpeg, { init as readySheet } from '@jsquash/jpeg/encode.js'
import openPng, { init as readyPng } from '@jsquash/png/decode.js'
import openWebp, { init as readyWebp } from '@jsquash/webp/decode.js'
import { headOf } from './head.ts'
import type { Dots, Ink } from './ink.ts'
export type { Dots, Ink } from './ink.ts'
import { groundOf, scaled, upright } from './scale.ts'

/** The files, by the names they lie beside a server under, and where the packages have them. `server/dev.mjs` lays them there. */
export const CODES = { 'mozjpeg_dec.wasm': '@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm', 'mozjpeg_enc.wasm': '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm', 'squoosh_png_bg.wasm': '@jsquash/png/codec/pkg/squoosh_png_bg.wasm', 'webp_dec.wasm': '@jsquash/webp/codec/dec/webp_dec.wasm' } as const
export type Code = keyof typeof CODES
export type Codes = Record<Code, WebAssembly.Module>
/** A photo made to fit, and the one light colour it stood on. */
export interface Small extends Dots { plain?: Ink }
export interface Photos {
  /** Fits a square of `side`, or a little less where it stands on one light colour. Nothing: no photo we can open, or far too large. */
  small: (bytes: Uint8Array, side: number, edge: number) => Promise<Small | undefined>
  /** The whole picture `wide` across, as a JPEG file. Left out where there is no room to make one: then a page has the picture as it was brought. */
  fit?: (bytes: Uint8Array, wide: number) => Promise<Uint8Array<ArrayBuffer> | undefined>
  /** A picture as a JPEG file. */
  write: (sheet: Dots) => Promise<Uint8Array<ArrayBuffer>>
}

/** What they say of a broken file is nobody's business: it would fill the log. */
const QUIET = { print: () => {}, printErr: () => {} }
const ready = (init: unknown, code: WebAssembly.Module) => (init as (code: WebAssembly.Module, how: typeof QUIET) => Promise<void>)(code, QUIET)
/** All the dots of a photo as it was taken, which is not always the right way up. */
export async function dotsOf(bytes: Uint8Array, codes: Pick<Codes, 'mozjpeg_dec.wasm' | 'squoosh_png_bg.wasm' | 'webp_dec.wasm'>, most: number): Promise<{ dots: Dots; way: number } | undefined> {
  const head = headOf(bytes); if (!head || head.wide * head.tall > most) return undefined
  const file = bytes.slice().buffer as ArrayBuffer
  if (head.kind === 'jpeg') { await ready(readyJpeg, codes['mozjpeg_dec.wasm']); return { dots: await openJpeg(file), way: head.way } }
  if (head.kind === 'png') { await readyPng(codes['squoosh_png_bg.wasm']); return { dots: await openPng(file), way: 1 } }
  await ready(readyWebp, codes['webp_dec.wasm']); return { dots: await openWebp(file), way: 1 }
}
export async function small(bytes: Uint8Array, side: number, edge: number, codes: Codes, most: number): Promise<Small | undefined> {
  const got = await dotsOf(bytes, codes, most); if (!got) return undefined
  const plain = groundOf(got.dots), dots = upright(scaled(got.dots, plain ? side - edge : side, !!plain), got.way)
  return { ...dots, ...(plain ? { plain } : {}) }
}
export async function write(sheet: Dots, codes: Pick<Codes, 'mozjpeg_enc.wasm'>, quality = 84): Promise<Uint8Array<ArrayBuffer>> {
  await ready(readySheet, codes['mozjpeg_enc.wasm']); return new Uint8Array(await writeJpeg(sheet as ImageData, { quality }))
}
export async function fit(bytes: Uint8Array, wide: number, codes: Codes, most: number): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const got = await dotsOf(bytes, codes, most); if (!got) return undefined
  const { width, height } = got.dots, across = got.way > 4 ? height : width; if (across <= wide) return undefined
  // What can be seen through stays as it was brought: a JPEG would fill it in.
  for (let i = 3; i < got.dots.data.length; i += 4) if (got.dots.data[i]! < 250) return undefined
  return write(upright(scaled(got.dots, Math.round(Math.max(width, height) * wide / across), true), got.way), codes, 78)
}
