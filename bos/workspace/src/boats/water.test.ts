import { describe, expect, it } from 'vitest'
import { finisher, firstDay, route, skips } from './water.ts'
describe('the lake on Home', () => {
  it('flies the pennant of the person who ticked a shared task, never a later editor', () => {
    expect(finisher({ by: 'priya', at: 4999 }, 5000, 'leo')).toBe('priya')
    expect(finisher({ by: 'ines', at: 5001 }, 5000, 'leo')).toBe('leo')
    expect(finisher({ by: 'ines', at: 12 }, 5000, 'leo')).toBe('leo')
  })
  it('leaves taps and vertical scrolling alone', () => {
    expect(skips(12, 0, 35)).toBe(0)
    expect(skips(60, -100, 95)).toBe(0)
  })
  it('rewards speed and flat throws in both directions', () => {
    expect(skips(-150, 0, 100)).toBe(skips(150, 0, 100))
    expect(skips(150, 0, 100)).toBeGreaterThan(skips(150, 0, 300))
    expect(skips(150, 0, 100)).toBeGreaterThan(skips(150, 80, 100))
  })
  it('spends height and forward speed, and stops at the bank', () => {
    const hops = route(300, 20, 7)
    expect(hops.at(-1)!.to).toBeCloseTo(20)
    for (const [i, hop] of hops.entries()) {
      if (!i) continue
      const before = hops[i - 1]!
      expect(hop.height).toBeLessThan(before.height)
      expect(hop.from).toBe(before.to)
      expect((hop.from - hop.to) / hop.duration).toBeLessThan((before.from - before.to) / before.duration)
    }
  })
  it('brings out the week on Friday evening on the house clock', () => {
    expect(firstDay('2027-01-01', 16)).toBe('2027-01-01')
    expect(firstDay('2027-01-01', 17)).toBe('2026-12-28')
    expect(firstDay('2027-01-02', 0)).toBe('2027-01-02')
  })
})
