// origin: siso build. Pay terms and sales shares for everyone at Common, matching the hourly rates in sample-rota.ts and the real shifts in sample-work.ts.
import { minorDigits } from '@siso-blocks/bos'
import type { Held, Lang, Share, Terms } from '../../base/model.ts'
import { dayStart } from '../../base/words.ts'
import { dayKey } from '../../fields/values.ts'
import { daysOn } from '../../time/hours.ts'

const say = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
const on = (days: number) => dayKey(daysOn(dayStart(Date.now()), days) + 43_200_000)

export function payOf(currency: string, lang: Lang = 'en'): Pick<Held, 'terms' | 'share'> {
  const small = minorDigits(currency) === 0
  const money = (cents: number, vnd: number) => (small ? vnd : cents)
  const at = daysOn(dayStart(Date.now()), -60)
  const base = { by: 'ines', at }
  const from = on(-180)
  const monthStart = `${on(0).slice(0, 7)}-01`
  const joined = on(-1)

  const terms: Terms[] = [
    // Office & leadership: monthly salary.
    { ...base, id: 'tm-ines', who: 'ines', from, is: 'month', cents: money(680_000, 48_000_000) },
    { ...base, id: 'tm-tom', who: 'tom', from, is: 'month', cents: money(560_000, 38_000_000) },
    { ...base, id: 'tm-priya', who: 'priya', from, is: 'month', cents: money(580_000, 40_000_000) },
    // Delivery, customers, product, office: hourly, matching sample-rota.ts wages (3100, 2900, 3300, 2800, 2600, 1900).
    { ...base, id: 'tm-marcus', who: 'marcus', from, is: 'hour', cents: money(3100, 95_000), pause: { over: 360, takes: 30 } },
    { ...base, id: 'tm-hana', who: 'hana', from, is: 'hour', cents: money(2900, 90_000) },
    { ...base, id: 'tm-leo', who: 'leo', from, is: 'hour', cents: money(3100, 95_000) },
    { ...base, id: 'tm-leo-2', who: 'leo', from: monthStart, is: 'hour', cents: money(3300, 102_000), at: daysOn(dayStart(Date.now()), -14) },
    { ...base, id: 'tm-amara', who: 'amara', from, is: 'hour', cents: money(2800, 86_000) },
    { ...base, id: 'tm-linh', who: 'linh', from, is: 'hour', cents: money(2600, 80_000), over: { after: 40, bps: 15_000 }, always: [{ id: 'van-phone', words: say(lang, 'Phone allowance', 'Phụ cấp điện thoại'), cents: money(2500, 350_000) }] },
    { ...base, id: 'tm-noor', who: 'noor', from: joined, is: 'hour', cents: money(1900, 58_000), at: daysOn(dayStart(Date.now()), -1) },
  ]

  const share: Share[] = [
    { ...base, id: 'sh-counter', from, bps: 150, channel: 'shop' },
    { ...base, id: 'sh-hana', from, bps: 300, who: 'hana', steps: [{ over: money(100_000, 25_000_000), bps: 450 }] },
    { ...base, id: 'sh-linh', from, bps: 200, who: 'linh', channel: 'shop' },
  ]

  return { terms, share }
}
