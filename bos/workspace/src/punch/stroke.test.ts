import { expect, it } from 'vitest'
import { angle, feed, release } from './stroke.ts'
it('resists near the catch and cannot lift out of the machine', () => {
  expect(feed(-30)).toBe(0)
  expect(feed(70) - feed(35)).toBeLessThan(feed(35))
  expect(feed(400)).toBeLessThan(55)
})
it('ignores short pulls, upward strokes and lateral swipes', () => {
  expect(release(3, 4)).toBe('tap')
  expect(release(32, 0)).toBe('return')
  expect(release(-52, 3)).toBe('return')
  expect(release(58, 92)).toBe('return')
  expect(release(58, 2)).toBe('catch')
})
it('retains the angle of a stamp, even after the second stamp', () => {
  const at = Date.UTC(2026, 11, 30, 8)
  expect(angle(at)).not.toEqual(angle(at + 60000))
  expect(Math.abs(angle(at))).toBeLessThanOrEqual(3.4)
})
