// The white round a product's photo falls away where it stands in a room; the white of the thing itself stays.
import { describe, expect, it } from 'vitest'
import { cutLive, cutOut } from '../workspace/src/shop/cut-live.ts'
import { spoken } from '../workspace/src/base/spoken.ts'

const SIDE = 60, at = (x: number, y: number) => y * SIDE + x
/** A photo of 60 by 60, each spot a grey from what is said about it. */
const photo = (of: (x: number, y: number) => number) => { const px = new Uint8ClampedArray(SIDE * SIDE * 4); for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) px.set([of(x, y), of(x, y), of(x, y), 255], at(x, y) * 4); return px }
const seen = (px: Uint8ClampedArray, x: number, y: number) => px[at(x, y) * 4 + 3]!
const inBox = (x: number, y: number, from: number, to: number) => x >= from && x <= to && y >= from && y <= to

describe('a thing cut out of its photo', () => {
  it('loses the white round it, and stays whole itself', () => {
    const px = photo((x, y) => (inBox(x, y, 15, 45) ? 90 : 255)); expect(cutOut(px, SIDE, SIDE)).toBe(true)
    expect([seen(px, 2, 2), seen(px, 57, 30), seen(px, 13, 30)]).toEqual([0, 0, 0]); expect([seen(px, 30, 30), seen(px, 16, 16), seen(px, 15, 30)]).toEqual([255, 255, 255])
  })
  it('keeps the shine of a white lamp, which fades into the lamp', () => {
    const px = photo((x, y) => { const far = Math.hypot(x - 30, y - 30); return far > 20 ? 255 : far > 18 ? 190 : Math.min(255, Math.round(262 - far * 2)) }); cutOut(px, SIDE, SIDE)
    expect([seen(px, 30, 30), seen(px, 32, 28)]).toEqual([255, 255]); expect(seen(px, 5, 5)).toBe(0)
  })
  it('opens what one can see through: the back of a chair', () => {
    const px = photo((x, y) => (inBox(x, y, 15, 45) && !inBox(x, y, 22, 38) ? 60 : 255)); cutOut(px, SIDE, SIDE)
    expect(seen(px, 30, 30)).toBe(0); expect(seen(px, 18, 30)).toBe(255)
  })
  it('makes a soft shadow on the ground a shadow, not a white patch', () => {
    const px = photo((x, y) => (inBox(x, y, 15, 40) ? 70 : y > 44 && y < 54 && x > 8 && x < 52 ? 255 - Math.max(0, 5 - Math.abs(y - 49)) * 2 : 255)); cutOut(px, SIDE, SIDE)
    const dark = seen(px, 30, 49); expect(dark).toBeGreaterThan(0); expect(dark).toBeLessThan(30); expect(px[at(30, 49) * 4]).toBe(0)
  })
  it('takes the half-white rim along, in the colour of the thing', () => {
    const px = photo((x, y) => (inBox(x, y, 16, 44) ? 60 : inBox(x, y, 15, 45) ? 158 : 255)); cutOut(px, SIDE, SIDE)
    const p = at(15, 30) * 4; expect(px[p]).toBeLessThan(110); expect(px[p + 3]).toBeGreaterThan(80); expect(px[p + 3]).toBeLessThan(220)
  })
  it('leaves a photo of a room, and one that is cut out already, as they are', () => {
    const room = photo((x, y) => 120 + ((x + y) % 60)), was = room.slice(); expect(cutOut(room, SIDE, SIDE)).toBe(false); expect(room).toEqual(was)
    const done = photo(() => 255); for (let i = 0; i < 900; i++) done[i * 4 + 3] = 0; expect(cutOut(done, SIDE, SIDE)).toBe(false)
  })
  it('leaves white on white alone, where its edge cannot be told', () => {
    const px = photo((x, y) => (inBox(x, y, 15, 45) ? 244 : 255)), was = px.slice(); expect(cutOut(px, SIDE, SIDE)).toBe(false); expect(px).toEqual(was)
  })
  it('goes to the page as text that names nothing outside itself', () => {
    const run = new Function(`return ${spoken(cutOut)}`)() as typeof cutOut, px = photo((x, y) => (inBox(x, y, 15, 45) ? 90 : 255)); expect(run(px, SIDE, SIDE)).toBe(true); expect(seen(px, 2, 2)).toBe(0)
    expect(() => new Function(`return ${spoken(cutLive)}`)()).not.toThrow()
  })
})
