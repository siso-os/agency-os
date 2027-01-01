// origin: siso build. The clock and the pay of the made-up shop: about ten weeks of hours, what each of them is paid, and the shares of what they
// sell. What the weeks and the months come to is counted once everything stands (`weeks.ts`).
import type { Held, Lang, Share, Shift, Terms } from '../../base/model.ts'
import { monthOf } from '../../pay/run.ts'
import { monthOn } from '../../profit/period.ts'
import { calendarOf, dayOf, midnight } from './availability.ts'
import { say } from './words.ts'

const HOUR = 3_600_000, MINUTE = 60_000, DAY = 24 * HOUR
/** By the hour: how much, and when they begin. The days they are there stand in `availability.ts`. */
const CLOCK: [who: string, cents: number, dong: number, from: number][] = [['lena', 1480, 46_000, 9], ['tomas', 1450, 45_000, 9], ['ayla', 1420, 44_000, 9.5], ['duc', 1420, 44_000, 9.5], ['finn', 1390, 42_000, 8], ['rosa', 1390, 42_000, 8], ['kofi', 1520, 47_000, 7.5], ['jory', 1410, 43_500, 9]]
const MONTHLY: [who: string, cents: number, dong: number][] = [['idris', 315_000, 26_000_000], ['mai', 298_000, 24_000_000], ['petra', 305_000, 25_000_000], ['owen', 290_000, 23_000_000], ['suki', 285_000, 22_500_000], ['bram', 240_000, 18_000_000]]
export function paidOf(held: Held, { now, lang, currency }: { now: number; lang: Lang; currency: string }): Pick<Held, 'shift' | 'terms' | 'share' | 'wage'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), much = (cents: number, dong: number) => (currency === 'VND' ? dong : cents), today = dayOf(now), year = Number(today.slice(0, 4)), last = monthOn(monthOf(today), -1), first = monthOn(last, -1), long = Math.round((midnight(now) - new Date(`${first}-01T00:00`).getTime()) / DAY), base = { by: 'nora', at: midnight(now, -long - 40) }, from = `${monthOn(first, -8)}-01`
  const crew = calendarOf(now), shift = CLOCK.flatMap(([who, , , start], k): Shift[] => Array.from({ length: long }, (_, n) => n + 1).flatMap((back): Shift[] => {
    // Whoever has the first till stands there from opening to closing, and whoever drives until the last door; the others have their eight hours.
    const day = midnight(now, -back); if (!crew.here(who, day)) return []
    const { mill, quay } = crew.tills(day), first = who === mill || who === quay, drives = who === crew.van(day), early = ((back * 7 + k * 3) % 9) * MINUTE, late = ((back * 11 + k * 5) % 34) * MINUTE, begins = day + (first ? 9 : drives ? ([1, 4].includes(new Date(day).getDay()) ? 7.75 : 12) : start) * HOUR - early
    return [{ id: `sh-${who}-${back}`, who, start: begins, end: first || drives ? day + 18.25 * HOUR + late / 4 : begins + 8.25 * HOUR + late, rest: first ? 45 : 30 }]
  }))
  const terms: Terms[] = [
    ...CLOCK.filter(([who]) => who !== 'lena').map(([who, cents, dong]): Terms => ({ ...base, id: `t-${who}`, who, from, is: 'hour', cents: much(cents, dong), ...(who === 'rosa' ? { over: { after: 36, bps: 15_000 } } : who === 'finn' ? { pause: { over: 360, takes: 30 } } : {}), ...(who === 'kofi' ? { always: [{ id: 'phone', words: t('Phone', 'Điện thoại'), cents: much(1500, 200_000) }] } : {}) })),
    // No hours are counted for her: she has a base, and twelve of every hundred she takes at the counter.
    { ...base, id: 't-lena', who: 'lena', from, is: 'sales', cents: 0, always: [{ id: 'base', words: t('Base pay', 'Lương cơ bản'), cents: much(180_000, 9_000_000) }] },
    { ...base, id: 't-tomas-2', who: 'tomas', from: `${last}-16`, is: 'hour', cents: much(1520, 47_000), at: midnight(now, -30) },
    ...MONTHLY.map(([who, cents, dong]): Terms => ({ ...base, id: `t-${who}`, who, from, is: 'month', cents: much(cents, dong), ...(who === 'petra' ? { in: currency === 'VND' ? 'USD' : 'EUR' } : who === 'bram' ? { always: [{ id: 'car', words: t('Travel', 'Đi lại'), cents: much(12_000, 1_500_000) }] } : {}) })),
  ]
  const share: Share[] = [{ ...base, id: 's-lena', from, bps: 1200, who: 'lena' }, { ...base, id: 's-counter', from, bps: 100, channel: 'shop' }, { ...base, id: 's-trade', from, bps: 200, who: 'bram', channel: 'trade', steps: [{ over: much(80_000, 20_000_000), bps: 300 }] }, { ...base, id: 's-hotel', from, bps: 250, who: 'bram', kind: 'hotel' }]
  return { shift, terms, share, wage: CLOCK.map(([who, cents, dong]) => ({ ...base, id: who, cents: who === 'tomas' ? much(1520, 47_000) : much(cents, dong) })) }
}
