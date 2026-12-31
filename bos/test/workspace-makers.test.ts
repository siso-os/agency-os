// Whose logo a file is, by what it is called.
import { describe, expect, it } from 'vitest'
import { brandOf } from '../workspace/src/goods/logos.ts'

const NAMES = ['Smeg', 'Bosch', 'Joseph Joseph', 'De’Longhi', 'La Côte', 'Oven & Co', 'Oven', '1200 Grad']
describe('a logo finds its brand by the name of its file', () => {
  it.each([
    ['smeg.png', 'Smeg'], ['Logo_SMEG-white' + '@2x.svg', 'Smeg'], ['bosch logo (1).webp', 'Bosch'], ['joseph-joseph-logo-600x300.png', 'Joseph Joseph'], ['josephjoseph.png', 'Joseph Joseph'],
    ['DeLonghi.png', 'De’Longhi'], ['la-cote.jpg', 'La Côte'], ['La Côte.jpg', 'La Côte'], ['1200grad.png', '1200 Grad'],
  ])('%s', (file, brand) => expect(brandOf(file, NAMES)).toBe(brand))
  it('of two that fit takes the longer name', () => { expect(brandOf('oven-co-logo.png', NAMES)).toBe('Oven & Co'); expect(brandOf('oven.png', NAMES)).toBe('Oven') })
  it('does not guess from a piece of a name', () => { for (const file of ['bo.png', 'IMG_2041.jpg', 'logo.png', 'boschetti.png', 'joseph.png']) expect(brandOf(file, NAMES)).toBeUndefined() })
})

