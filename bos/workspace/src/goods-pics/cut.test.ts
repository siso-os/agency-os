// origin: siso build
import { expect, it } from 'vitest'
import { cutWhite, pictureInk } from '../base/thing-ink.ts'

it('cuts only the outside and softens a one-pixel inset without losing enclosed white', () => {
  const frame = [42, 113, 64, 255], white = [255, 255, 255, 255]
  const dots = { width: 11, height: 11, data: new Uint8ClampedArray(Array.from({ length: 121 }, (_, i) =>
    i === 60 || i < 11 || i >= 110 || !(i % 11) || i % 11 === 10 ? white : frame).flat()) }
  expect(pictureInk(dots)).toBe('#2a7140')
  expect(cutWhite(dots)).toBe(true)
  expect(dots.data[3]).toBe(0)
  expect(dots.data[16 * 4 + 3]).toBeGreaterThan(0)
  expect(dots.data[16 * 4 + 3]).toBeLessThan(128)
  expect([...dots.data.slice(240, 244)]).toEqual(white)
})
it('keeps an uncertain white image intact and ignores transparent pixels', () => {
  const data = new Uint8ClampedArray(64).fill(255)
  expect(cutWhite({ data, width: 4, height: 4 })).toBe(false)
  expect(data.every(c => c === 255)).toBe(true)
  expect(pictureInk({ data: new Uint8ClampedArray([20, 20, 20, 0]) })).toBeUndefined()
})
