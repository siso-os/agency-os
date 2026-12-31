import { expect, it } from 'vitest'
import { asText, codeAt, fromText, stepOf, stepAt } from '../workspace/src/server/code.ts'
import { langOf } from '../workspace/src/masks/reply.ts'
import { numbersIn, daysIn } from '../workspace/src/masks/numbers.ts'
import { Masks } from '../workspace/src/masks/mask.ts'
import { asksPersonal, checkSaid } from '../workspace/src/masks/stranger.ts'

it('rejects a valid code when the sign-in expired during verification', async () => {
  const key = Uint8Array.from({ length: 20 }, (_, i) => i), now = Date.UTC(2026, 0, 1)
  const step = stepAt(now), code = await codeAt(key, step)
  expect(await stepOf(key, code, step - 1, now, () => false)).toBeNull()
  expect(await stepOf(key, code, step, now)).toBeNull()
})
it('round trips partial base32 blocks and rejects non-alphabet characters', () => {
  for (let n = 0; n < 17; n++) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => 255 - 13 * i)
    expect(fromText(asText(bytes).toLowerCase())).toEqual(bytes)
  }
  expect(() => fromText('A!')).toThrow()
})
it('keeps an order quantity visible after a private phone and recognises time zones', () => {
  expect(numbersIn('09o5550100 2', () => undefined)).toEqual([{ start: 0, end: 10, is: 'phone' }])
  expect(daysIn('2026-05-01T14:00:01.25+02:00')).toEqual([{ start: 0, end: 28 }])
})
it('removes the postcode with the street and masks social profile paths', () => {
  const masks = new Masks(), input = '9 Example Road, London, AB1 2CD; https://m.facebook.com/example.test'
  const hidden = masks.hide(input, [], { free: true })
  expect(hidden).toMatch(/^\[PLACE_\w+\]; \[NUMBER_\w+\]$/)
  expect(masks.show(hidden)).toBe(input)
})
it('keeps order questions private, including a reference in a different format', () => {
  expect(asksPersonal('ab 123-456', ['AB123456'])).toBe(true)
  expect(asksPersonal('đơn hàng của tôi')).toBe(true)
  expect(checkSaid('Call 090 555 0100', { goods: [], sums: [], found: [], currency: 'USD', text: '' })).toEqual({ ok: false, why: 'person' })
})
it('chooses the language of the privacy notice before using the house language', () => {
  expect(langOf('Hi, đơn của tôi?', 'en')).toBe('vi')
  expect(langOf('My order', 'vi')).toBe('en')
  expect(langOf('123', 'vi')).toBe('vi')
})
