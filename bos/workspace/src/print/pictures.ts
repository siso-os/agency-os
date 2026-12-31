// origin: siso build. A picture as paper takes it: PNG or JPEG as they are, an SVG drawn in lines. Reads how large one is out of its own
// first bytes, so nothing has to be shown first. Pure.
import type { Picture } from './pdf.ts'

const DATA = /^data:(image\/(?:png|jpeg|svg\+xml|webp|gif|avif))(?:;charset=[\w-]+)?(;base64)?,(.*)$/s
export const bytesOf = (base64: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(base64), (one) => one.charCodeAt(0))
/** What stands in the address itself. */
export function inAddress(url: string): { bytes: Uint8Array<ArrayBuffer>; type: string } | undefined {
  const [, type, coded, words = ''] = DATA.exec(url) ?? []
  if (!type) return undefined
  try { return { type, bytes: coded ? bytesOf(words) : new TextEncoder().encode(decodeURIComponent(words)) } } catch { return undefined }
}
const TYPES = new Set(['image/png', 'image/jpeg', 'image/svg+xml'])
export const fits = (one: { bytes: Uint8Array; type: string } | null | undefined): Picture | undefined => (one && TYPES.has(one.type) && sizeOf(one as Picture) ? { bytes: one.bytes, type: one.type as Picture['type'] } : undefined)
export function sizeOf({ bytes, type }: Picture): { wide: number; tall: number } | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), good = (wide: number, tall: number) => (wide > 0 && tall > 0 && Number.isFinite(wide / tall) ? { wide, tall } : undefined)
  if (type === 'image/png') return bytes.length > 24 && view.getUint32(0) === 0x89504e47 ? good(view.getUint32(16), view.getUint32(20)) : undefined
  if (type === 'image/svg+xml') { const head = new TextDecoder().decode(bytes.subarray(0, 2000)), box = /viewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(head); return box ? good(Number(box[1]), Number(box[2])) : undefined }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return undefined
    const mark = bytes[at + 1]!
    if (mark === 0xff) { at += 1; continue }
    if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return good(view.getUint16(at + 7), view.getUint16(at + 5))
    at += 2 + view.getUint16(at + 2)
  }
  return undefined
}
