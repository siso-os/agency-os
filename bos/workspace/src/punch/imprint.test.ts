import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { Shift } from '../base/model.ts'
import { Imprint } from './imprint.tsx'
const at = (hours: number) => new Date(2026, 11, 30, hours).getTime()
const night = { id: 'night', who: 'me', start: at(22), end: at(26) }
function print(shift: Shift, day = 0, by?: string) {
  return renderToStaticMarkup(createElement(Imprint, { shift, day: at(day), until: at(day + 24), by }))
}
it('prints an overnight shift on both days without inventing a midnight stamp', () => {
  const before = print(night),
    after = print(night, 24)
  expect(before).toContain('22:00')
  expect(before).not.toContain('02:00')
  expect(after).toContain('02:00')
  expect(after).not.toContain('22:00')
  expect((before + after).match(/<time /g)).toHaveLength(2)
})
it('leaves the second box blank while a shift is open', () => {
  expect(print({ ...night, end: undefined }).match(/<time /g)).toHaveLength(1)
})
it('shows the original, correction and author without duplicating the unchanged start', () => {
  const shift = {
    ...night,
    start: at(8),
    end: at(17),
    fixes: [{ id: 'fix', at: at(18), by: 'lead', why: 'Left earlier', was: { start: at(8), end: at(18) } }],
  }
  const html = print(shift, 0, 'Priya')
  expect(html).toMatch(/<s>.*18:00.*<\/s>/)
  expect(html).toContain('17:00')
  expect(html).toContain('Priya')
  expect(html.match(/>08:00</g)).toHaveLength(1)
})
