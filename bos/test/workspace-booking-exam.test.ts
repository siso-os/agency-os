// When a time is free, asked in every way we know: the cases stand in `exam/booking.json`, and say where they come from.
import { describe, expect, it } from 'vitest'
import { exam, sit } from './exam/booking.ts'

describe('the booking exam', () => {
  for (const one of exam.cases) it(`${one.from}/${one.id}: ${one.name}`, () => { expect(sit(one)).toEqual([]) })
})
