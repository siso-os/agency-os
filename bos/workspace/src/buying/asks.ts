// origin: siso build. What Buying puts on Home and phone badges. Loaded lazily via `asks-late.ts`.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { minor } from '../money/sums.ts'
import { nightsFor, noNight, worthOfNight, yesNight } from './night.ts'

export function buyingAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return nightsFor(box).map((one): Ask => {
    const worth = worthOfNight(box, one), n = one.lines.length, forOrder = one.sells && ((one.order && box.one('order', one.order)?.number) || one.sells.sale)
    return {
      id: `night ${one.id}`,
      need: 'rest',
      at: one.at,
      title: forOrder ? t(`Order from ${one.who} for ${forOrder}?`, `Đặt hàng ${one.who} cho đơn ${forOrder}?`) : t(`Order from ${one.who}?`, `Đặt hàng ${one.who}?`),
      line: [n === 1 ? one.lines[0]!.words : t(`${one.lines[0]!.words} and ${n - 1} more`, `${one.lines[0]!.words} và ${n - 1} món nữa`), worth === undefined ? '' : minor(worth, one.currency)].filter(Boolean).join(' · '),
      href: to('buying', one.id),
      yes: { label: t('Order it', 'Đặt hàng'), run: () => { yesNight(box, one.id) } },
      no: { label: t('No', 'Không'), run: () => { noNight(box, one.id) } },
    }
  })
}
