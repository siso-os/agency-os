// origin: siso build. The picture that goes along when a page of the shop is shared: its photo, what it is called and what it costs, in the shop's colour. Drawn
// here, with our own letters: no service, no browser. Loaded with the first one that is asked for.
import * as fontkit from 'fontkit/core'
import { TTFFont } from 'fontkit/formats/TTFFont'
import { actOf, hexFrom } from '@siso-blocks/bos'
import { spelled, type Weight } from '../print/face.ts'
import { faces, letters } from '../print/ttf.ts'
import { headOf } from './head.ts'
import { fill, inkOf, lay, sheetOf, type Dots, type Ink, type Stroke } from './ink.ts'
import type { Photos } from './open.ts'

export const WIDE = 1200, HIGH = 630
const EDGE = 64, ROOM = WIDE - HIGH - EDGE * 2
export interface Says { /** The name of the shop. */ shop: string; name: string; price?: string; look?: string }
interface Outlined { unitsPerEm: number; layout: (text: string) => { glyphs: { path: { commands: Stroke[] } }[]; positions: { xAdvance: number; xOffset: number; yOffset: number }[] } }

fontkit.registerFormat(TTFFont)
const drawn = new Map<Weight, Outlined>()
const faceOf = (as: Weight) => { let one = drawn.get(as); if (!one) drawn.set(as, one = fontkit.create(letters[as] as never) as unknown as Outlined); return one }
function write(on: Dots, text: string, as: Weight, size: number, left: number, base: number, ink: Ink) {
  const face = faceOf(as), scale = size / face.unitsPerEm, { glyphs, positions } = face.layout(text); let x = left
  glyphs.forEach((one, n) => { const { xAdvance, xOffset, yOffset } = positions[n]!; fill(on, one.path.commands, x + xOffset * scale, base - yOffset * scale, scale, ink); x += xAdvance * scale })
}
/** Words over a few lines. What does not fit any more ends in three dots. */
export function wrapped(text: string, as: Weight, size: number, room: number, most: number): { lines: string[]; whole: boolean } {
  const wide = (one: string) => faces[as].width(one, size), lines = ['']; let whole = true
  for (const word of spelled(text, faces[as]).split(/\s+/).filter(Boolean)) {
    const now = lines.at(-1)!, next = now ? `${now} ${word}` : word
    if (wide(next) <= room) lines[lines.length - 1] = next; else if (now && lines.length < most) lines.push(word); else { whole = false; if (!now) lines[lines.length - 1] = word; break }
  }
  let last = lines.at(-1)!; if (wide(last) > room) whole = false
  if (!whole) { while (last && wide(`${last}…`) > room) last = last.slice(0, -1).trimEnd(); lines[lines.length - 1] = `${last}…` }
  return { lines, whole }
}
/** Nothing: a sound photo that is not for us to open (too large, or made for a printer). It goes along as it is. A broken one leaves the words standing. */
export async function draw(says: Says, photo: { bytes: Uint8Array } | null | undefined, photos: Photos): Promise<Uint8Array<ArrayBuffer> | null> {
  const { fill: ground, on } = actOf(says.look), sheet = sheetOf(WIDE, HIGH, inkOf(hexFrom(ground))), ink = inkOf(hexFrom(on)), picture = photo ? await photos.small(photo.bytes, HIGH, EDGE).catch(() => undefined) : undefined, room = picture ? ROOM : WIDE - EDGE * 2
  if (photo && !picture && headOf(photo.bytes)) return null
  if (picture) { lay(sheet, sheetOf(HIGH, HIGH, picture.plain ?? [255, 255, 255]), WIDE - HIGH, 0); lay(sheet, picture, WIDE - HIGH + Math.round((HIGH - picture.width) / 2), Math.round((HIGH - picture.height) / 2)) }
  write(sheet, wrapped(says.shop, 'bold', 32, room, 1).lines[0]!, 'bold', 32, EDGE, EDGE + 28, ink)
  // The name as large as it can stand whole over four lines, on the foot of the sheet, and the price under it.
  const sizes = picture ? [68, 60, 52, 46, 40] : [96, 84, 72, 60, 48], most = says.price ? 3 : 4, size = sizes.find((one) => wrapped(says.name, 'bold', one, room, most).whole) ?? sizes.at(-1)!, { lines } = wrapped(says.name, 'bold', size, room, most), high = Math.round(size * 1.22)
  let base = HIGH - EDGE - 6
  if (says.price) { write(sheet, wrapped(says.price, 'plain', 48, room, 1).lines[0]!, 'plain', 48, EDGE, base, ink); base -= 82 }
  lines.forEach((one, n) => write(sheet, one, 'bold', size, EDGE - Math.round(size * .04), base - (lines.length - 1 - n) * high, ink))
  return photos.write(sheet)
}
