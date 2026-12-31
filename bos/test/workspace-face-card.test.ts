// origin: siso build. Where the card on a face stands (people/use-face-card.ts): it once lay over the places at the bottom of a phone.
import { describe, expect, it } from 'vitest'
import { cardAt } from '../workspace/src/people/use-face-card.ts'
import { placeFor } from '../workspace/src/people/page/place.tsx'

const TALL = 300, face = (top: number, left = 24) => ({ top, bottom: top + 42, left })
/** From where to where it stands, at its tallest. */
const spanOf = (top: number, foot: number, wide: number, high: number, left?: number) => { const at = cardAt(face(top, left), foot, wide, high), from = 'top' in at ? at.top : high - at.bottom - TALL; return { from, to: from + TALL, left: at.left, under: 'top' in at } }

describe('the card on a face', () => {
  it.each([['a phone', 390, 844, 764], ['a small phone', 375, 667, 587], ['a desk', 1440, 900, 900]] as const)('leaves the edge and the bar of places free, wherever the face is: %s', (_, wide, high, foot) => {
    for (let top = 0; top < foot - 42; top += 7) { const one = spanOf(top, foot, wide, high); expect(one.from).toBeGreaterThanOrEqual(10); expect(one.to).toBeLessThanOrEqual(foot - 8) }
  })
  it('stands under the face where there is room, and over it low on a phone', () => {
    expect(spanOf(120, 764, 390, 844)).toMatchObject({ under: true, from: 170 })
    expect(spanOf(474, 764, 390, 844)).toMatchObject({ under: false, to: 466 })
  })
  it('keeps inside the window at the right', () => expect(spanOf(120, 900, 1440, 900, 1400).left + 304).toBeLessThanOrEqual(1430))
  it('has a place by their name, and a town only for whoever chose one', () => {
    const team = Array.from({ length: 400 }, (_, n) => placeFor(undefined, `person-${n}`)); expect([...new Set(team)].sort()).toEqual(['forest', 'hills', 'lake', 'sea'])
    expect([placeFor(undefined, 'bram'), placeFor(undefined, 'owen'), placeFor('world:city', 'bram'), placeFor('#224466', 'bram')]).toEqual(['sea', 'hills', 'city', undefined])
  })
})
