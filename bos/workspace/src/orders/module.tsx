// origin: siso build. Orders page module row for `pages.tsx`.
import { ShoppingBag } from 'lucide-react'
import { askIn } from '../asks-late.ts'
import type { Lang } from '../base/kind.ts'
import { late } from '../base/late.ts'
import type { Module } from '../modules.tsx'

const SOLD = [
  late(() => import('./card.tsx').then((all) => ({ default: all.Sold }))),
  late(() => import('./card.tsx').then((all) => ({ default: all.Out }))),
]

export const ordersModule = (lang: Lang, t: (en: string, vi: string) => string): Module => ({
  id: 'orders',
  label: t('Orders', 'Đơn hàng'),
  icon: <ShoppingBag />,
  cards: SOLD,
  page: late(() => import('./orders.tsx')),
  bleed: true,
  farTexts: true,
  deep: (path) => (path[0] === 'bills' || path[0] === 'quotes' ? 0 : path.length),
  asks: askIn(lang, 'orders'),
})
