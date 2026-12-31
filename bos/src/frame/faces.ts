// origin: kit build. What the drawn faces wear in one business (`house.faces`): its colours behind them, and on its own people a
// shirt in its colour with its logo on the chest. A customer keeps their own shirt, so in a talk it is plain who is on which side.
import type { FaceDress } from '@siso-blocks/ui'
import { isLogo, squareOf, type Logo } from './logo.ts'
import type { Faces } from './looks.ts'
import { actOf, hexFrom, hexOf, lchOf } from './own-look.ts'

export interface Dressed { name: string; look?: string; second?: string; logo?: Logo; faces?: Faces }
/** A picture inside a picture has to be written out in it, and every face carries it: a big one, or one at an address, gives its first letter. */
const small = (url: string | undefined) => (url?.startsWith('data:') && url.length < 24_000 ? url : undefined)
/** A pale, a middle and a deeper tone of a colour, for the ground behind a face; a grey stays a grey. */
const tones = (hex: string) => { const { c, h } = lchOf(hex); return ([[.89, .34], [.83, .5], [.935, .2]] as const).map(([l, part]) => hexFrom({ l, c: Math.min(Math.max(c * part, Math.min(c, .04)), .09), h })) }

export function faceDress(house: Dressed, ours?: (name: string) => boolean): FaceDress | undefined {
  if (house.faces === 'letters') return { letters: true }
  if (house.faces !== 'house') return undefined
  const { fill, on } = actOf(house.look), shirt = hexFrom(fill), second = hexOf(house.second), [pale, middle, light] = tones(shirt) as [string, string, string]
  const logo = isLogo(house.logo) ? squareOf(house.logo) : undefined
  return {
    grounds: second ? [pale, tones(second)[0]!, middle, tones(second)[1]!, light] : [pale, middle, light], ours,
    uniform: { shirt, on: hexFrom(on), logo: logo && logo.reads !== 'dark' ? small(logo.tab) ?? small(logo.day) ?? small(logo.url) : undefined, letter: [...house.name.trim()][0]?.toLocaleUpperCase() },
  }
}
