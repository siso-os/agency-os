import { afterEach, expect, it, vi } from 'vitest'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { dueFor } from '../workspace/src/home/due.ts'
import { soldAt, takingsOf } from '../workspace/src/today/board.ts'

afterEach(() => { vi.useRealTimers() })

for (const lang of ['en', 'vi'] as const) {
  it.each([0, 30, 1410])('fills the agency Home in ' + lang + ' at minute %i', (minute) => {
    const start = +new Date(2026, 11, 31), tomorrow = +new Date(2027, 0, 1), now = start + minute * 60_000
    vi.useFakeTimers().setSystemTime(now)
    const data = agency({ lang }), me = data.house![0]!.me
    const orders = data.order!.filter((one) => (soldAt(one) ?? 0) >= start)
    const { sold } = takingsOf(orders, 'GBP', now)
    expect(sold.cents).toBeGreaterThan(0)
    expect(sold.many).toBe(orders.length)
    const paid = data.payment!.filter((one) => orders.some(({ id }) => id === one.order) && one.dir === 'in' && one.currency === 'GBP' && one.at <= now)
    expect(paid.reduce((sum, one) => sum + one.amount, 0)).toBe(sold.cents)
    const mine = data.day!.filter((one) => one.people.includes(me))
    expect(mine.filter(({ start: at }) => at >= start && at < tomorrow)).toHaveLength(2)
    expect(mine.some(({ start: at }) => at >= tomorrow && at < +new Date(2027, 0, 2))).toBe(true)
    expect(dueFor(data.table!, data.row!, me).some(({ at }) => at > tomorrow)).toBe(true)
  })
}
