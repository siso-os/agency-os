// origin: siso build. One reading of every phone number: what somebody types, in whatever way, is the same line, and one field can hold two.
import { describe, expect, it } from 'vitest'
import { linesOf, numberOf, samePhone, sureOf } from '../workspace/src/base/phones.ts'
import { fillsOf } from '../workspace/src/customers/join.ts'

const at = (currency: string) => ({ one: () => ({ currency }) }) as unknown as Parameters<typeof linesOf>[0], dong = at('VND')

describe('a phone number', () => {
  it('is one line however it is written', () => {
    for (const said of ['0912345678', '0912 345 678', '0912.345.678', '(0912) 345-678', '912345678', '84912345678', '+84 912 345 678', '+84 0912 345 678', '0084 912 345 678', '０９１２ ３４５ ６７８', '＋84912345678', 'tel:0912345678', '0912345678 ext 12']) expect(linesOf(dong, said), said).toEqual(['84912345678'])
  })
  it('takes 84 for the country only where a whole number follows', () => { expect(linesOf(dong, '841234567')).toEqual(['84841234567']); expect(linesOf(dong, '12')).toEqual([]) })
  it('is two where two stand in one field', () => {
    for (const said of ['0944 000 201 / 0987 000 201', '0944000201-0987000201', '09440002010987000201', '0944000201, 0987.000.201', '+84944000201 +84987000201', '0944 000 201 0987 000 201', '0944000201 nhà 0987000201']) expect(linesOf(dong, said), said).toEqual(['84944000201', '84987000201'])
    expect(samePhone('0944000201 / 0987000201', '0987 000 201')).toBe(true); expect(samePhone('0944000201 / 0987000201', '0987 000 202')).toBe(false)
  })
  it('writes to the first of two, never to both run together', () => { expect(numberOf(dong, '0944 000 201 / 0987 000 201')).toBe('84944000201'); expect(sureOf(dong, '0944 000 201 / 0987 000 201')).toBe('84944000201') })
  it('of another country is read by that country', () => {
    expect(linesOf(at('GBP'), '+44 (0)113 496 0123, 020 7946 0110')).toEqual(['441134960123', '442079460110']); expect(linesOf(at('USD'), '(415) 555-0132')).toEqual(['14155550132'])
    expect(linesOf(at('EUR'), '020 555 0167')).toEqual(['205550167'])
  })
})

it('two numbers of nothing but zeros are not one line', () => {
  expect([samePhone('0000000000', '0000000000'), samePhone('000 000 000', '0000 000 000'), samePhone('0000000000 / 0987000201', '0000000000 / 0987000202')]).toEqual([false, false, false])
  expect([samePhone('0000000123', '000 000 0123'), samePhone('0900000000', '0900 000 000'), samePhone('0000000000 / 0987000201', '0987 000 201')]).toEqual([true, true, true])
})
it('two customers put together do not get their stand-in twice, and a real number still joins it', () => {
  const box = { one: () => undefined }, table = { id: 'people', fields: [{ id: 'p', name: 'Phone', type: 'phone' }] } as never, row = (p: string) => ({ id: p, values: { p } }) as never
  expect(fillsOf(box, table, row('0000000000'), row('000 000 0000'))).toEqual({}); expect(fillsOf(box, table, row('0987000201'), row('0000000000'))).toEqual({})
  expect(fillsOf(box, table, row('0987000201'), row('0987000202'))).toEqual({ p: '0987000201 / 0987000202' })
})
