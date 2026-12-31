// origin: siso build. The clock and the pay of the made-up shop: about ten weeks of hours, what each of them is paid, and the shares of what they
// sell. What the weeks and the months come to is counted once everything stands (`weeks.ts`).
import type { Held, Lang, Leave, Share, Shift, Terms } from '../../base/model.ts'
import { monthOf } from '../../pay/run.ts'
import { monthOn } from '../../profit/period.ts'
import { say } from './words.ts'
import { dayOf, midnight } from './year.ts'

const HOUR = 3_600_000, MINUTE = 60_000, DAY = 24 * HOUR
/** By the hour: how much, the day they are off beside Sunday, and when they begin. */
const CLOCK: [who: string, cents: number, dong: number, off: number, from: number][] = [['lena', 1480, 46_000, 1, 9], ['tomas', 1450, 45_000, 2, 9], ['ayla', 1420, 44_000, 1, 9.5], ['duc', 1420, 44_000, 3, 9.5], ['finn', 1390, 42_000, 6, 7], ['rosa', 1390, 42_000, 6, 8], ['kofi', 1520, 47_000, 6, 7.5], ['jory', 1410, 43_500, 2, 9]]
const MONTHLY: [who: string, cents: number, dong: number][] = [['idris', 315_000, 26_000_000], ['mai', 298_000, 24_000_000], ['petra', 305_000, 25_000_000], ['owen', 290_000, 23_000_000], ['suki', 285_000, 22_500_000], ['bram', 240_000, 18_000_000]]
export function paidOf(held: Held, { now, lang, currency }: { now: number; lang: Lang; currency: string }): Pick<Held, 'shift' | 'terms' | 'share' | 'wage' | 'leave' | 'person'> {
  const t = (en: string, vi: string) => say(lang, [en, vi]), much = (cents: number, dong: number) => (currency === 'VND' ? dong : cents), today = dayOf(now), year = Number(today.slice(0, 4)), last = monthOn(monthOf(today), -1), first = monthOn(last, -1), long = Math.round((midnight(now) - new Date(`${first}-01T00:00`).getTime()) / DAY), base = { by: 'nora', at: midnight(now, -long - 40) }, from = `${monthOn(first, -8)}-01`
  const gone = new Map(held.person!.flatMap((one) => (one.left ? [[one.id, one.left] as const] : [])))
  const shift = CLOCK.flatMap(([who, , , off, start], k): Shift[] => Array.from({ length: long }, (_, n) => n + 1).flatMap((back): Shift[] => {
    const day = midnight(now, -back), week = new Date(day).getDay(); if (!week || week === off || day > (gone.get(who) ?? Infinity) || (back + k * 5) % 41 === 7) return []
    const begins = day + start * HOUR + ((back * 7 + k * 3) % 9) * MINUTE; return [{ id: `sh-${who}-${back}`, who, start: begins, end: begins + 8 * HOUR + ((back * 11 + k * 5) % 34) * MINUTE, rest: 30 }]
  }))
  const terms: Terms[] = [
    ...CLOCK.filter(([who]) => who !== 'lena').map(([who, cents, dong]): Terms => ({ ...base, id: `t-${who}`, who, from, is: 'hour', cents: much(cents, dong), ...(who === 'rosa' ? { over: { after: 36, bps: 15_000 } } : who === 'finn' ? { pause: { over: 360, takes: 30 } } : {}), ...(who === 'kofi' ? { always: [{ id: 'phone', words: t('Phone', 'Điện thoại'), cents: much(1500, 200_000) }] } : {}) })),
    // She is paid by what she sells at the counter, and by nothing else.
    { ...base, id: 't-lena', who: 'lena', from, is: 'sales', cents: 0 },
    { ...base, id: 't-tomas-2', who: 'tomas', from: `${last}-16`, is: 'hour', cents: much(1520, 47_000), at: midnight(now, -30) },
    ...MONTHLY.map(([who, cents, dong]): Terms => ({ ...base, id: `t-${who}`, who, from, is: 'month', cents: much(cents, dong), ...(who === 'petra' ? { in: currency === 'VND' ? 'USD' : 'EUR' } : who === 'bram' ? { always: [{ id: 'car', words: t('Travel', 'Đi lại'), cents: much(12_000, 1_500_000) }] } : {}) })),
  ]
  const share: Share[] = [{ ...base, id: 's-lena', from, bps: 1200, who: 'lena' }, { ...base, id: 's-counter', from, bps: 100, channel: 'shop' }, { ...base, id: 's-trade', from, bps: 200, who: 'bram', channel: 'trade', steps: [{ over: much(80_000, 20_000_000), bps: 300 }] }, { ...base, id: 's-hotel', from, bps: 250, who: 'bram', kind: 'hotel' }]
  // When each of them came: the days off of a year follow from it.
  const came: Record<string, string> = { idris: `${year - 8}-03-01`, mai: `${year - 6}-05-15`, petra: `${year - 5}-09-01`, owen: `${year - 3}-01-10`, suki: `${year - 2}-06-01`, bram: `${year - 11}-02-01`, lena: `${year - 5}-04-01`, tomas: `${year - 2}-10-01`, ayla: `${year - 1}-08-15`, duc: `${year}-06-08`, finn: `${year - 4}-02-01`, rosa: `${year - 1}-03-01`, kofi: `${year - 7}-11-01` }
  const person = held.person!.map((one) => (came[one.id] ? { ...one, since: came[one.id]! } : one)), off = (id: number, who: string, from: number, long: number, state: Leave['state'], note?: string, more: Partial<Leave> = {}): Leave => ({ id: `off-${id}`, who, from: dayOf(midnight(now, from)), until: dayOf(midnight(now, from + long - 1)), kind: 'holiday', state, at: midnight(now, Math.min(-1, from - 20)) + 10 * HOUR, ...(note ? { note } : {}), ...(state === 'yes' ? { by: ['mai', 'finn', 'rosa', 'kofi'].includes(who) ? 'nora' : 'idris' } : {}), ...more })
  const leave = [off(1, 'idris', -120, 8, 'yes'), off(2, 'lena', -95, 6, 'yes'), off(3, 'tomas', -70, 5, 'yes'), off(4, 'kofi', -140, 12, 'yes'), off(5, 'mai', 8, 4, 'asked', t('My sister is in town.', 'Chị tôi về chơi.')), off(6, 'petra', 5, 1, 'asked', t('The dentist, back after lunch.', 'Đi nha sĩ, chiều quay lại.'), { half: 'am' }), off(7, 'duc', -30, 4, 'yes'), off(8, 'bram', 6, 23, 'asked', t('Three weeks at home, it was booked long ago.', 'Ba tuần về quê, đã đặt vé từ lâu.'), { over: true }), off(9, 'bram', -160, 7, 'yes'), off(10, 'finn', -200, 6, 'yes'), off(11, 'suki', -2, 4, 'yes', undefined, { kind: 'sick' })]
  return { person, leave, shift, terms, share, wage: CLOCK.map(([who, cents, dong]) => ({ ...base, id: who, cents: who === 'tomas' ? much(1520, 47_000) : much(cents, dong) })) }
}
