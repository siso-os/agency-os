// origin: siso build. What a shop begins with when it first offers a price for several, or points: a small step, and nothing anybody promised yet.
import type { Deal } from './deals.ts'
import type { Plan } from './rewards.ts'

export const FIRST_DEAL: Deal = { packs: [{ many: 1, off: 0 }, { many: 3, off: 10 }] }
/** One point for a round sum of that money, and one gift worth five of those. */
export const firstPlan = (currency: string): Plan => { const per = currency === 'VND' ? 10_000 : 100; return { per, tiers: [{ id: 'start', name: { en: 'Start', vi: 'Bắt đầu' }, from: 0, times: 100 }], gifts: [{ id: 'first', name: { en: 'Money off', vi: 'Giảm tiền' }, points: 100, off: per * 5 }] } }
