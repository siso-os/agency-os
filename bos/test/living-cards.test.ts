// The cut-paper cards: every picture that is named is there, with its depth and words that can be read on its paper; and every helper and every
// reason for thanks has one of its own.
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { CARD_PICTURES, isCardPicture } from '../src/scenery/cards.ts'
import { handDrawn } from '../src/scenery/living.ts'
import { helperIds } from '../workspace/src/deck/helpers.ts'
import { markOf, MARKS } from '../workspace/src/wins/marks.ts'

const folder = join(import.meta.dirname, '../src/scenery/cards'), names = Object.keys(CARD_PICTURES) as (keyof typeof CARD_PICTURES)[]
const light = (hex: string, dark = 0) => { const [r, g, b] = [1, 3, 5].map((n) => { const c = parseInt(hex.slice(n, n + 2), 16) / 255 * (1 - dark); return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }) as [number, number, number]; return .2126 * r + .7152 * g + .0722 * b }

it('names what lies in the folder, and nothing else', () => {
  const there = readdirSync(folder).filter((one) => one.endsWith('.webp'))
  expect(there.sort()).toEqual(names.flatMap((one) => [`${one}.webp`, `${one}-depth.webp`]).sort())
  // A page of them is still a light page.
  for (const one of there) expect(statSync(join(folder, one)).size, one).toBeLessThan(90_000)
})
it('writes words on the paper that can be read', () => {
  for (const one of names) {
    const { paper, ink, shade = 0 } = CARD_PICTURES[one], pair = [light(paper, shade), light(ink)].sort((a, z) => z - a) as [number, number]
    expect((pair[0] + .05) / (pair[1] + .05), one).toBeGreaterThanOrEqual(4.5)
  }
})
it('has a picture for every helper and every reason for thanks, each its own', () => {
  for (const id of helperIds) expect(isCardPicture(id), id).toBe(true)
  const cards = MARKS.map((one) => markOf(one.mark).card)
  expect(new Set(cards).size).toBe(cards.length)
})
it('stays still where the browser has no graphics card of its own', () => {
  for (const one of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)', 'Google SwiftShader', 'llvmpipe (LLVM 19.1, 128 bits)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)', 'Apple Software Renderer']) expect(handDrawn(one), one).toBe(true)
  for (const one of ['ANGLE (Mesa, AGX G16G B0, OpenGL ES 3.2)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)', 'Apple GPU', 'Adreno (TM) 740', 'Mali-G78', 'ANGLE (Intel, Intel(R) UHD Graphics Direct3D11)', 'WebKit WebGL']) expect(handDrawn(one), one).toBe(false)
})
