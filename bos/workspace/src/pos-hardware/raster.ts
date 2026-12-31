// A receipt as a picture, dot for dot. Many cheap printers have no Vietnamese letters or have them wrong; every ESC/POS printer has `GS v 0`.
import { EscPosBuilder, encodeCashDrawerKick } from './escpos.ts'
import { PosHardwareError, type PaperWidth } from './model.ts'

/** How many dots a head has across: 203 dpi, 48 mm and 72 mm of the paper. */
export const PAPER_DOTS: Readonly<Record<PaperWidth, number>> = { '58mm': 384, '80mm': 576 }
/** So many rows at once: the smallest printers hold no more than one such piece. */
const BAND = 128

export interface Dots { readonly width: number; readonly height: number; /** RGBA, as a canvas gives it. */ readonly data: Uint8ClampedArray | Uint8Array }

/** The dots that burn: dark, and not see-through. */
export function packDots({ width, height, data }: Dots, threshold = 160): Uint8Array {
  if (width % 8 || width <= 0 || height <= 0 || data.length !== width * height * 4) throw new PosHardwareError('INVALID_INPUT', 'A picture has a width in whole bytes and four values for each dot')
  const across = width / 8, out = new Uint8Array(across * height)
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const at = (y * width + x) * 4, light = (data[at]! * 299 + data[at + 1]! * 587 + data[at + 2]! * 114) / 1000
    if (data[at + 3]! > 127 && light < threshold) out[y * across + (x >> 3)]! |= 0x80 >> (x & 7)
  }
  return out
}

export interface PictureJob {
  readonly paperWidth: PaperWidth
  readonly dots: Dots
  readonly cut?: boolean
  /** Opens the drawer after it. Refused for a sale nobody paid cash for (`encodeCashDrawerKick`). */
  readonly drawer?: { readonly cashReceivedMinor: bigint }
}
/** The whole job: wake the printer, the picture in pieces, room to tear it off, the cut, the drawer. */
export function encodePictureJob({ paperWidth, dots, cut = true, drawer }: PictureJob): Uint8Array {
  if (dots.width !== PAPER_DOTS[paperWidth]) throw new PosHardwareError('INVALID_PAPER_WIDTH', `${paperWidth} takes ${PAPER_DOTS[paperWidth]} dots across`)
  const job = new EscPosBuilder(paperWidth, 'ascii-folded').init(), packed = packDots(dots), across = dots.width / 8
  for (let from = 0; from < dots.height; from += BAND) {
    const rows = Math.min(BAND, dots.height - from)
    job.raw([0x1d, 0x76, 0x30, 0, across & 0xff, across >> 8, rows & 0xff, rows >> 8]).raw(packed.subarray(from * across, (from + rows) * across))
  }
  if (cut) job.cut('partial', 3); else job.feed(4)
  if (drawer) job.raw(encodeCashDrawerKick(drawer))
  return job.build()
}

/** Reads the picture back out of a job: what the paper will show. */
export function readPictureJob(bytes: Uint8Array): { width: number; height: number; packed: Uint8Array } {
  const pieces: Uint8Array[] = []; let width = 0, height = 0
  for (let at = 0; at + 8 <= bytes.length;) {
    if (bytes[at] !== 0x1d || bytes[at + 1] !== 0x76 || bytes[at + 2] !== 0x30) { at += 1; continue }
    const across = bytes[at + 4]! + bytes[at + 5]! * 256, rows = bytes[at + 6]! + bytes[at + 7]! * 256
    pieces.push(bytes.subarray(at + 8, at + 8 + across * rows)); width = across * 8; height += rows; at += 8 + across * rows
  }
  const packed = new Uint8Array(pieces.reduce((n, one) => n + one.length, 0)); let n = 0
  for (const one of pieces) { packed.set(one, n); n += one.length }
  return { width, height, packed }
}
