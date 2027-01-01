// origin: siso build. The look of one business, as a file of its own: `own/style.json`. It lies with the business, so an update of the
// workspace never touches it, and one business's folder can be dressed without a line of code:
//   { "style": "paper", "look": "#0a7d5a", "second": "#f2b705", "corners": "round", "faces": "house", "keeps": "Tarn Agency" }
// Its logo too, with a picture for each ground: "logo": { "url": "/logo/gold.webp", "day": "/logo/deep.webp", "wide": 1.3, "reads": "any" }, the pictures in `public/`.
// Taken in once, and again when the file has changed; what the business picks afterwards stays. With `keeps`, somebody else looks
// after it (an agency, for its client): it is worn at every start and nobody in the workspace can change it.
import { CORNERS, FACES, FRAMES, GLOWS, ICONS, LETTERS, LOOKS, SHEETS, SIDES, SPACINGS, STYLES, hexOf, isLogo, isStyle, lookFor } from '@siso-blocks/bos'
import { covers } from '../base/covers.ts'
import { isDoor } from '../base/door-style.ts'
import type { Box } from '../base/box.ts'
import type { House } from '../base/model.ts'

/** What of a house is its look. */
export const LOOKS_OF = ['look', 'second', 'letters', 'frame', 'icons', 'corners', 'spacing', 'sheet', 'glow', 'side', 'faces', 'logo', 'mark', 'door'] as const
const ONE_OF = { letters: LETTERS, frame: FRAMES, icons: ICONS, corners: CORNERS, spacing: SPACINGS, sheet: SHEETS, glow: GLOWS, side: SIDES, faces: FACES } as const
const KNOWN = ['style', 'look', 'second', 'cover', 'logo', 'door', 'keeps', ...Object.keys(ONE_OF)]

/** The file read through: what it says of the look, or a sentence about what is wrong in it. */
export function readStyle(said: unknown): Partial<House> {
  if (!said || typeof said !== 'object' || Array.isArray(said)) throw new Error('own/style.json is { "style": "paper", "look": "#0a7d5a" }')
  const given = said as Record<string, unknown>, part: Partial<House> = {}, wrong = Object.keys(given).find((key) => !KNOWN.includes(key))
  if (wrong) throw new Error(`own/style.json says "${wrong}", which is none of ${KNOWN.join(', ')}`)
  if (given.style !== undefined) { if (!isStyle(given.style)) throw new Error(`own/style.json: style is one of ${Object.keys(STYLES).join(', ')}`); Object.assign(part, STYLES[given.style]) }
  if (given.look !== undefined) { const look = lookFor(given.look); if (!look) throw new Error(`own/style.json: look is a colour like #0a7d5a, or one of ${LOOKS.join(', ')}`); part.look = look }
  if (given.cover !== undefined) {
    if (!covers.some(({ id }) => id === given.cover)) throw new Error('own/style.json: unknown cover')
    part.ground = 'master:' + String(given.cover)
    part.groundChosen = true
  }
  if (given.second !== undefined) { const second = hexOf(given.second); if (!second) throw new Error('own/style.json: second is a colour like #f2b705'); part.second = second }
  if (given.logo !== undefined) { if (!isLogo(given.logo)) throw new Error('own/style.json: logo is { "url": "/logo.webp", "wide": 1.3, "reads": "any" }: how wide it is for a height of one, and whether it reads on a light page, a dark one or any'); part.logo = given.logo }
  if (given.door !== undefined) { if (!isDoor(given.door)) throw new Error('own/style.json: door must use valid look, safe logo/glow values, hex colours, opacity 0..1, and short forgot text'); part.door = given.door }
  for (const [key, all] of Object.entries(ONE_OF)) if (given[key] !== undefined) { if (!(all as readonly unknown[]).includes(given[key])) throw new Error(`own/style.json: ${key} is one of ${all.join(', ')}`); Object.assign(part, { [key]: given[key] }) }
  if (given.keeps !== undefined) { if (typeof given.keeps !== 'string' || !given.keeps.trim() || given.keeps.length > 60) throw new Error('own/style.json: keeps is the name of whoever looks after the look'); part.keeps = given.keeps.trim() }
  return part
}

/** Puts the file on the house. Says whether it changed anything. */
export function dress(box: Box, said: unknown): boolean {
  const house = box.one('house', 'house'); if (!house) return false
  if (said === undefined) { if (!house.keeps && !house.styled) return false; box.patch('house', 'house', { keeps: undefined, styled: undefined }); return true }
  const part = readStyle(said), now = JSON.stringify(said)
  if (!part.keeps && !house.keeps && house.styled === now) return false
  const next: Partial<House> = { ...part, keeps: part.keeps, styled: now }
  if ((Object.keys(next) as (keyof House)[]).every((key) => JSON.stringify(house[key]) === JSON.stringify(next[key]))) return false
  box.patch('house', 'house', next)
  return true
}

/** Nobody in the workspace changes a look somebody else looks after. The words are why. */
export function heldLook(was: House, now: House): string | null {
  if (was.keeps !== now.keeps || was.styled !== now.styled) return now.lang === 'vi' ? 'Ai giữ giao diện được ghi trong own/style.json, không đổi ở đây.' : 'Who looks after the look stands in own/style.json. It is not changed here.'
  const changedCover = was.styled?.includes('"cover":') && (was.ground !== now.ground || was.groundChosen !== now.groundChosen)
  if (!was.keeps || (!changedCover && LOOKS_OF.every((key) => JSON.stringify(was[key]) === JSON.stringify(now[key])))) return null
  return now.lang === 'vi' ? `${was.keeps} giữ giao diện này. Hãy hỏi họ.` : `${was.keeps} looks after how this looks. Ask them.`
}
