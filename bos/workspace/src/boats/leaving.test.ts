import { expect, it } from 'vitest'
import { departure, nextIn, overnight } from './leaving.ts'
const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime()
const shift = (d: number, end: number, who = 'me') => ({ who, start: at(d, 8), end: at(d, end) })
it('respects a split rota and ignores other people', () => {
  const plan = [shift(30, 12), { ...shift(30, 17), start: at(30, 14) }, shift(30, 20, 'someone')]
  expect(departure('me', at(30, 12), [], plan)).toBe('break')
  expect(departure('me', at(30, 17), [], plan)).toBe('home')
})
it('uses final punches only and asks when the pattern is unclear', () => {
  const days = [22, 23, 24, 25].flatMap((day) => [shift(day, 12), shift(day, 17)])
  expect(departure('me', at(30, 12), days, [])).toBe('break')
  expect(departure('me', at(30, 17), days, [])).toBe('home')
  expect(departure('me', at(30, 17), days.slice(2), [])).toBe('ask')
  expect(departure('me', at(30, 17), [...days, shift(27, 20), shift(28, 21)], [])).toBe('ask')
  expect(departure('other', at(30, 17), days, [])).toBe('ask')
})
it('says Monday on Friday, skipping known holidays and approved leave', () => {
  const no = () => false,
    days = [1, 2, 3, 4, 5],
    friday = at(18, 17)
  expect(nextIn(friday, [], days, no, no)).toBe(at(21, 0))
  expect(
    nextIn(
      friday,
      [],
      days,
      (d) => d === at(21, 0),
      (d) => d === at(22, 0),
    ),
  ).toBe(at(23, 0))
  expect(nextIn(friday, [], undefined, no, no)).toBeUndefined()
  expect(nextIn(friday, [shift(19, 14)], days, no, no)).toBe(at(19, 0))
  expect(nextIn(friday, [shift(17, 17)], days, no, no)).toBeUndefined()
})
it('does not turn an early morning or a night shift into dusk', () => {
  expect(overnight(at(18, 22), at(19, 6))).toBe(true)
  expect(overnight(at(19, 1), at(19, 6))).toBe(true)
  expect(overnight(at(19, 9), at(19, 17))).toBe(false)
})
